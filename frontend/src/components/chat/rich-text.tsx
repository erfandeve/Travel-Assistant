import { Fragment, type ReactNode } from "react";

/**
 * Tiny, safe renderer for the assistant's prose: paragraphs, line breaks, **bold** and
 * "- " bullet lists. No HTML is ever injected.
 */
function inline(text: string, keyPrefix: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") && part.length > 4 ? (
      <strong key={`${keyPrefix}-${i}`} className="font-semibold">
        {part.slice(2, -2)}
      </strong>
    ) : (
      <Fragment key={`${keyPrefix}-${i}`}>{part}</Fragment>
    ),
  );
}

export function RichText({ text, caret = false }: { text: string; caret?: boolean }) {
  const paragraphs = text.split(/\n{2,}/);
  return (
    <div className="space-y-3 leading-8 break-words">
      {paragraphs.map((para, p) => {
        const lines = para.split("\n");
        const isList = lines.length > 0 && lines.every((l) => /^\s*([-•*]|\d+[.)])\s+/.test(l));
        const isLast = p === paragraphs.length - 1;
        if (isList) {
          return (
            <ul key={p} className="list-disc space-y-1 ps-5 marker:text-primary">
              {lines.map((line, i) => (
                <li key={i}>{inline(line.replace(/^\s*([-•*]|\d+[.)])\s+/, ""), `${p}-${i}`)}</li>
              ))}
            </ul>
          );
        }
        return (
          <p key={p}>
            {lines.map((line, i) => (
              <Fragment key={i}>
                {i > 0 && <br />}
                {inline(line, `${p}-${i}`)}
              </Fragment>
            ))}
            {caret && isLast && <StreamingCaret />}
          </p>
        );
      })}
    </div>
  );
}

function StreamingCaret() {
  return (
    <span
      aria-hidden
      className="ms-0.5 inline-block h-5 w-0.5 translate-y-1 animate-pulse rounded-full bg-primary"
    />
  );
}
