import { describe, expect, it } from "vitest";

import { readEventStream } from "@/lib/chat/sse";

function streamOf(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
}

async function collect(chunks: string[]) {
  const events = [];
  for await (const ev of readEventStream(streamOf(chunks))) events.push(ev);
  return events;
}

describe("readEventStream", () => {
  it("parses events split across arbitrary chunk boundaries", async () => {
    const raw =
      ': stream-open\n\nevent: meta\ndata: {"conversation_id":"c1","title":"سلام","user_message_id":"u","assistant_message_id":"a"}\n\n' +
      'event: delta\ndata: {"text":"سلام "}\n\nevent: delta\ndata: {"text":"دنیا"}\n\n' +
      'event: done\ndata: {"status":"complete","message_id":"a"}\n\n';
    for (const size of [1, 3, 7, 64]) {
      const chunks = raw.match(new RegExp(`[\\s\\S]{1,${size}}`, "g"))!;
      const events = await collect(chunks);
      expect(events.map((e) => e.event)).toEqual(["meta", "delta", "delta", "done"]);
      const text = events
        .filter((e) => e.event === "delta")
        .map((e) => (e.data as { text: string }).text);
      expect(text.join("")).toBe("سلام دنیا");
    }
  });

  it("handles CRLF line endings and ignores heartbeats and bad JSON", async () => {
    const events = await collect([
      ": ping\r\n\r\n",
      'event: status\r\ndata: {"stage":"tool","label":"در حال جستجو"}\r\n\r\n',
      "event: delta\r\ndata: {broken\r\n\r\n",
    ]);
    expect(events).toHaveLength(1);
    expect(events[0]).toEqual({ event: "status", data: { stage: "tool", label: "در حال جستجو" } });
  });

  it("decodes multi-byte characters split between chunks", async () => {
    const bytes = new TextEncoder().encode('event: delta\ndata: {"text":"گرگان"}\n\n');
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        for (let i = 0; i < bytes.length; i += 3) controller.enqueue(bytes.slice(i, i + 3));
        controller.close();
      },
    });
    const events = [];
    for await (const ev of readEventStream(stream)) events.push(ev);
    expect(events[0].data).toEqual({ text: "گرگان" });
  });
});
