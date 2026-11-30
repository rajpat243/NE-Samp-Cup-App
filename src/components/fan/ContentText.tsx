import { parseContent, splitBold } from "@/lib/data/fan-shape";

function Inline({ text }: { text: string }) {
  return (
    <>
      {splitBold(text).map((p, i) =>
        p.bold ? (
          <strong key={i} className="font-bold text-text">
            {p.text}
          </strong>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </>
  );
}

/** Renders admin written text (event schedule, food menu): headings, bullets, paragraphs. */
export function ContentText({ text }: { text: string }) {
  return (
    <div className="space-y-3 text-base leading-relaxed text-muted">
      {parseContent(text).map((b, i) => {
        if (b.kind === "heading")
          return (
            <h3 key={i} className="pt-2 text-lg font-bold text-navy first:pt-0">
              <Inline text={b.text} />
            </h3>
          );
        if (b.kind === "bullets")
          return (
            <ul key={i} className="space-y-1.5">
              {b.items.map((item, j) => (
                <li key={j} className="flex gap-3">
                  <span aria-hidden className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-orange" />
                  <span>
                    <Inline text={item} />
                  </span>
                </li>
              ))}
            </ul>
          );
        return (
          <p key={i}>
            <Inline text={b.text} />
          </p>
        );
      })}
    </div>
  );
}
