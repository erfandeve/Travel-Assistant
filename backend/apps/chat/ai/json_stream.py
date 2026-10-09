"""Incrementally extract a top-level string field from streaming JSON.

The structured reply starts with ``{"text": "...`` — this extractor decodes that string as
deltas arrive, so the user sees the answer being written before the blocks are generated.
It is robust to deltas splitting escape sequences (``\\n``, ``\\u06cc``, surrogate pairs).
"""

import json


class JsonStringFieldStreamer:
    def __init__(self, field: str = "text"):
        self._needle = f'"{field}"'
        self._buffer = ""
        self._pos = 0  # scan position in buffer
        self._state = "seek"  # seek -> colon -> open -> string -> done
        self._pending_escape = ""
        self._pending_high_surrogate = ""

    @property
    def done(self) -> bool:
        return self._state == "done"

    def feed(self, chunk: str) -> str:
        """Add raw JSON text; return newly decoded characters of the field (may be '')."""
        if self._state == "done":
            return ""
        self._buffer += chunk
        out: list[str] = []
        while self._pos < len(self._buffer) and self._state != "done":
            if self._state == "seek":
                idx = self._buffer.find(self._needle, self._pos)
                if idx < 0:
                    # keep a tail in case the needle is split across chunks
                    self._pos = max(self._pos, len(self._buffer) - len(self._needle))
                    break
                self._pos = idx + len(self._needle)
                self._state = "colon"
            elif self._state in ("colon", "open"):
                ch = self._buffer[self._pos]
                self._pos += 1
                if ch.isspace():
                    continue
                if self._state == "colon" and ch == ":":
                    self._state = "open"
                elif self._state == "open" and ch == '"':
                    self._state = "string"
                else:  # not the field we want (e.g. key appeared as a value); keep seeking
                    self._state = "seek"
            elif self._state == "string":
                decoded = self._consume_string()
                if decoded:
                    out.append(decoded)
                break
        return "".join(out)

    def _consume_string(self) -> str:
        out: list[str] = []
        buf, i = self._buffer, self._pos
        while i < len(buf):
            ch = buf[i]
            i += 1
            if self._pending_escape:  # inside a backslash escape that may span chunks
                self._pending_escape += ch
                if self._escape_complete(self._pending_escape):
                    out.append(self._decode_escape(self._pending_escape))
                    self._pending_escape = ""
            elif ch == "\\":
                self._pending_escape = ch
            elif ch == '"':
                self._state = "done"
                break
            else:
                out.append(self._flush_surrogate() + ch)
        self._pos = i
        return "".join(out)

    @staticmethod
    def _escape_complete(seq: str) -> bool:
        if len(seq) < 2:
            return False
        if seq[1] == "u":
            return len(seq) >= 6
        return True

    def _decode_escape(self, seq: str) -> str:
        if seq[1] == "u":
            code = int(seq[2:6], 16)
            if 0xD800 <= code <= 0xDBFF:
                self._pending_high_surrogate = chr(code)
                return ""
            if 0xDC00 <= code <= 0xDFFF and self._pending_high_surrogate:
                pair = self._pending_high_surrogate + chr(code)
                self._pending_high_surrogate = ""
                return pair.encode("utf-16", "surrogatepass").decode("utf-16")
            return self._flush_surrogate() + chr(code)
        return self._flush_surrogate() + json.loads(f'"{seq}"')

    def _flush_surrogate(self) -> str:
        pending, self._pending_high_surrogate = self._pending_high_surrogate, ""
        return pending
