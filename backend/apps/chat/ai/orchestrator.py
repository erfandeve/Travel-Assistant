"""One chat turn: tool-calling loop → structured reply → server validation → persistence.

``ChatTurn.run()`` is a synchronous generator of ``SSEEvent``s:

    meta → (status | delta)* → block* → suggestions → done        (success)
    meta → (status | delta)* → error                              (failure)

Text deltas come from incrementally decoding the ``text`` field of the structured JSON reply,
so the user sees the answer while blocks are still being generated. Blocks are sent only after
the server has validated and hydrated them from the database.
"""

import json
import logging
import time
from collections.abc import Callable, Iterator
from contextlib import closing
from dataclasses import dataclass

from django.db.models import F
from django.utils import timezone
from pydantic import ValidationError

from apps.places.models import Place

from ..models import Conversation, Message, MessageRole, MessageStatus
from .config import AIConfig, estimate_cost_usd
from .gateway import AIError, Completed, OpenAIGateway, TextDelta, Usage, ai_error
from .hydrate import hydrate_reply
from .json_stream import JsonStringFieldStreamer
from .memory import history_items, maybe_update_summary
from .prompts import build_instructions
from .schemas import AssistantReply, strict_schema
from .tools import TOOLS, ToolContext, run_tool, tool_definitions

logger = logging.getLogger(__name__)


@dataclass
class SSEEvent:
    event: str
    data: dict


def reply_text_format() -> dict:
    return {
        "type": "json_schema",
        "name": "assistant_reply",
        "schema": strict_schema(AssistantReply),
        "strict": True,
    }


class ChatTurn:
    def __init__(
        self,
        *,
        conversation: Conversation,
        user_message: Message,
        assistant_message: Message,
        config: AIConfig,
        gateway: OpenAIGateway,
        serializer_context: dict | None = None,
        is_cancelled: Callable[[], bool] = lambda: False,
    ):
        self.conversation = conversation
        self.user_message = user_message
        self.assistant = assistant_message
        self.config = config
        self.gateway = gateway
        self.context = serializer_context or {}
        self.is_cancelled = is_cancelled
        self.usage = Usage()
        self.tool_ctx = ToolContext()
        self.streamed_text = ""

    # --- public ---------------------------------------------------------------------------

    def run(self) -> Iterator[SSEEvent]:
        started = time.monotonic()
        yield SSEEvent(
            "meta",
            {
                "conversation_id": str(self.conversation.pk),
                "title": self.conversation.title,
                "user_message_id": str(self.user_message.pk),
                "assistant_message_id": str(self.assistant.pk),
            },
        )
        try:
            reply = yield from self._loop()
            if reply is None:  # cancelled
                self._finish(MessageStatus.STOPPED, started)
                yield SSEEvent("done", {"status": "stopped", "message_id": str(self.assistant.pk)})
                return
            yield from self._finalise(reply, started)
        except GeneratorExit:
            # Consumer closed the stream (client disconnected under WSGI): keep partial text.
            self._finish(MessageStatus.STOPPED, started)
            raise
        except AIError as exc:
            self._finish(MessageStatus.ERROR, started, error_code=exc.code)
            yield SSEEvent(
                "error",
                {"code": exc.code, "message": exc.user_message, "retry_after": exc.retry_after},
            )
        except Exception:
            logger.exception("Chat turn failed")
            self._finish(MessageStatus.ERROR, started, error_code="server_error")
            yield SSEEvent(
                "error", {"code": "server_error", "message": ai_error("ai_error").user_message}
            )

    # --- loop -------------------------------------------------------------------------------

    def _loop(self):
        instructions, prompt_version = build_instructions(self.conversation.user.name)
        self.prompt_version = prompt_version
        input_items = history_items(
            self.conversation,
            self.config.history_messages,
            exclude_ids=[self.user_message.pk, self.assistant.pk],
        )
        input_items.append({"role": "user", "content": self.user_message.content})
        tools = tool_definitions()
        text_format = reply_text_format()

        for round_index in range(self.config.max_tool_rounds):
            last_round = round_index == self.config.max_tool_rounds - 1
            streamer = JsonStringFieldStreamer("text")
            completed: Completed | None = None
            with closing(
                self.gateway.stream(
                    instructions=instructions,
                    input_items=input_items,
                    tools=tools,
                    tool_choice="none" if last_round else "auto",
                    text_format=text_format,
                )
            ) as events:
                for event in events:
                    if self.is_cancelled():
                        return None  # closing() aborts the upstream OpenAI stream
                    if isinstance(event, TextDelta):
                        if event.phase not in (None, "final_answer"):
                            continue
                        if decoded := streamer.feed(event.delta):
                            self.streamed_text += decoded
                            yield SSEEvent("delta", {"text": decoded})
                    else:
                        completed = event
            if completed is None:
                raise ai_error("ai_bad_output")
            self.usage.add(completed.usage)

            if completed.status == "incomplete":
                raise ai_error(
                    "ai_too_long"
                    if completed.incomplete_reason == "max_output_tokens"
                    else "ai_error"
                )
            if not completed.function_calls:
                return self._parse_reply(completed)
            if self.usage.total_tokens >= self.config.max_tokens_per_request:
                logger.warning("Token cap reached for message %s", self.assistant.pk)
                raise ai_error("ai_too_long")

            input_items.extend(completed.output_items)
            for call in completed.function_calls:
                spec = TOOLS.get(call.name)
                yield SSEEvent(
                    "status",
                    {
                        "stage": "tool",
                        "tool": call.name,
                        "label": spec.status_label if spec else "",
                    },
                )
                output = run_tool(call.name, call.arguments, self.tool_ctx)
                input_items.append(
                    {"type": "function_call_output", "call_id": call.call_id, "output": output}
                )
            yield SSEEvent("status", {"stage": "thinking", "label": "در حال آماده کردن پاسخ…"})

        raise ai_error("ai_error")  # pragma: no cover - last round forbids tools

    def _parse_reply(self, completed: Completed) -> AssistantReply:
        if completed.refusal:
            return AssistantReply(
                text=completed.refusal,
                blocks=[],
                suggestions=[],
                intent={
                    "city": None,
                    "days": None,
                    "budget_toman": None,
                    "party_size": None,
                    "transport": None,
                    "accommodation": None,
                    "preferences": [],
                    "split": None,
                },
            )
        try:
            return AssistantReply.model_validate_json(completed.final_text)
        except ValidationError:
            logger.error("Invalid structured reply for message %s", self.assistant.pk)
            raise ai_error("ai_bad_output") from None

    # --- finalisation -----------------------------------------------------------------------

    def _finalise(self, reply: AssistantReply, started: float) -> Iterator[SSEEvent]:
        # Emit any text the incremental decoder didn't (e.g. refusals, unusual chunking).
        if reply.text.startswith(self.streamed_text) and len(reply.text) > len(self.streamed_text):
            rest = reply.text[len(self.streamed_text) :]
            self.streamed_text = reply.text
            yield SSEEvent("delta", {"text": rest})

        hydrated = hydrate_reply(reply, self.tool_ctx, self.context)
        for index, block in enumerate(hydrated.blocks):
            yield SSEEvent("block", {"index": index, "block": block})
        suggestions = [s.strip() for s in reply.suggestions if s.strip()][:4]
        if suggestions:
            yield SSEEvent("suggestions", {"items": suggestions})

        if hydrated.issues:
            logger.info(
                "Reply validation issues: %s", json.dumps(hydrated.issues, ensure_ascii=False)
            )
        self.assistant.content = reply.text
        self.assistant.blocks = hydrated.blocks
        self.assistant.suggestions = suggestions
        self.assistant.intent = reply.intent.model_dump()
        self.assistant.validation_issues = hydrated.issues
        self._finish(MessageStatus.COMPLETE, started)

        if hydrated.place_ids:
            from apps.core.ids import parse_object_id

            Place.objects.filter(pk__in=[parse_object_id(i) for i in hydrated.place_ids]).update(
                ai_recommendation_count=F("ai_recommendation_count") + 1
            )

        yield SSEEvent(
            "done",
            {
                "status": "complete",
                "message_id": str(self.assistant.pk),
                "usage": {
                    "input_tokens": self.usage.input_tokens,
                    "output_tokens": self.usage.output_tokens,
                },
            },
        )
        # Best-effort memory maintenance after the user already has the answer.
        summary_usage = maybe_update_summary(
            self.conversation, self.config.history_messages, self.gateway
        )
        if summary_usage:
            logger.debug("Updated conversation summary (%s tokens)", summary_usage.total_tokens)

    def _finish(self, status: str, started: float, error_code: str = "") -> None:
        message = self.assistant
        if status != MessageStatus.COMPLETE and not message.content:
            message.content = self.streamed_text
        message.status = status
        message.error_code = error_code
        message.tool_calls = self.tool_ctx.calls
        message.model = self.config.model
        message.input_tokens = self.usage.input_tokens
        message.cached_tokens = self.usage.cached_tokens
        message.output_tokens = self.usage.output_tokens
        message.reasoning_tokens = self.usage.reasoning_tokens
        message.total_tokens = self.usage.total_tokens
        message.cost_usd = estimate_cost_usd(
            self.config.model,
            self.usage.input_tokens,
            self.usage.cached_tokens,
            self.usage.output_tokens,
        )
        message.latency_ms = int((time.monotonic() - started) * 1000)
        message.save()
        Conversation.objects.filter(pk=self.conversation.pk).update(
            updated_at=timezone.now(), last_message_at=timezone.now()
        )


def start_turn(
    *,
    conversation: Conversation,
    content: str,
    config: AIConfig,
    gateway: OpenAIGateway,
    serializer_context: dict | None = None,
    is_cancelled: Callable[[], bool] = lambda: False,
    reuse_user_message: Message | None = None,
) -> ChatTurn:
    """Create the message rows for a turn and return the runnable ChatTurn."""
    user_message = reuse_user_message or Message.objects.create(
        conversation=conversation, role=MessageRole.USER, content=content
    )
    assistant = Message.objects.create(
        conversation=conversation,
        role=MessageRole.ASSISTANT,
        status=MessageStatus.STREAMING,
        model=config.model,
    )
    Conversation.objects.filter(pk=conversation.pk).update(
        message_count=F("message_count") + (1 if reuse_user_message else 2),
        updated_at=timezone.now(),
    )
    return ChatTurn(
        conversation=conversation,
        user_message=user_message,
        assistant_message=assistant,
        config=config,
        gateway=gateway,
        serializer_context=serializer_context,
        is_cancelled=is_cancelled,
    )
