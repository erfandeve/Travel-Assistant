"""Server-Sent Events transport for chat turns (works under WSGI and ASGI).

Under ASGI, Django would buffer a *sync* streaming iterator completely, so the turn runs in a
dedicated worker thread that feeds an asyncio queue consumed by an async generator. When the
client disconnects (e.g. the user pressed "stop"), the async generator is cancelled and a flag
tells the worker to abort the upstream OpenAI stream.
"""

import asyncio
import json
import logging
import threading
from collections.abc import AsyncIterator, Callable, Iterator

from django.db import close_old_connections

from .ai.orchestrator import SSEEvent

logger = logging.getLogger(__name__)

HEARTBEAT_SECONDS = 15
_DONE = object()


def format_sse(event: SSEEvent) -> str:
    payload = json.dumps(event.data, ensure_ascii=False, default=str)
    return f"event: {event.event}\ndata: {payload}\n\n"


def sync_stream(events: Iterator[SSEEvent], on_close: Callable[[], None]) -> Iterator[str]:
    try:
        yield ": stream-open\n\n"
        for event in events:
            yield format_sse(event)
    finally:
        on_close()


async def async_stream(
    make_events: Callable[[Callable[[], bool]], Iterator[SSEEvent]],
    on_close: Callable[[], None],
) -> AsyncIterator[str]:
    loop = asyncio.get_running_loop()
    queue: asyncio.Queue = asyncio.Queue()
    cancelled = threading.Event()

    def worker():
        try:
            for event in make_events(cancelled.is_set):
                loop.call_soon_threadsafe(queue.put_nowait, format_sse(event))
                if cancelled.is_set():
                    break
        except Exception:
            logger.exception("Chat stream worker crashed")
            error = SSEEvent(
                "error",
                {"code": "server_error", "message": "خطای غیرمنتظره‌ای رخ داد. دوباره تلاش کنید."},
            )
            loop.call_soon_threadsafe(queue.put_nowait, format_sse(error))
        finally:
            close_old_connections()
            on_close()
            loop.call_soon_threadsafe(queue.put_nowait, _DONE)

    thread = threading.Thread(target=worker, name="chat-turn", daemon=True)
    thread.start()
    try:
        yield ": stream-open\n\n"
        while True:
            try:
                item = await asyncio.wait_for(queue.get(), timeout=HEARTBEAT_SECONDS)
            except TimeoutError:
                yield ": ping\n\n"  # keeps proxies from closing an idle connection
                continue
            if item is _DONE:
                break
            yield item
    finally:
        # Client went away (or we finished): tell the worker to stop at its next event.
        cancelled.set()
