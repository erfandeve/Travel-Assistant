import asyncio

import pytest

from apps.chat.ai.json_stream import JsonStringFieldStreamer
from apps.chat.ai.orchestrator import SSEEvent
from apps.chat.sse import async_stream, format_sse


def test_format_sse_is_utf8_json():
    assert (
        format_sse(SSEEvent("delta", {"text": "سلام"}))
        == 'event: delta\ndata: {"text": "سلام"}\n\n'
    )


@pytest.mark.parametrize("chunk", [1, 2, 3, 7, 50])
def test_json_text_streamer_handles_any_chunking(chunk):
    import json

    text = 'خط اول\nنقل «قول» و "کوتیشن" و \\ و ایموجی 😀‌'
    for ensure_ascii in (True, False):
        doc = json.dumps({"text": text, "blocks": [{"text": "not me"}]}, ensure_ascii=ensure_ascii)
        streamer, out = JsonStringFieldStreamer(), ""
        for i in range(0, len(doc), chunk):
            out += streamer.feed(doc[i : i + chunk])
        assert out == text
        assert streamer.done


def test_async_bridge_streams_and_cancels():
    produced, closed = [], []

    def make_events(is_cancelled):
        for i in range(1000):
            if is_cancelled():
                produced.append("stopped")
                return
            produced.append(i)
            yield SSEEvent("delta", {"text": str(i)})
            import time

            time.sleep(0.001)

    async def consume():
        chunks = []
        stream = async_stream(make_events, lambda: closed.append(True))
        async for chunk in stream:
            chunks.append(chunk)
            if len(chunks) >= 4:
                break
        await stream.aclose()
        await asyncio.sleep(0.2)
        return chunks

    chunks = asyncio.run(consume())
    assert chunks[0] == ": stream-open\n\n"
    assert chunks[1].startswith("event: delta")
    assert "stopped" in produced  # worker noticed the disconnect
    assert closed == [True]
