import { parseContent, parseTimeline, splitBold } from "@/lib/data/fan-shape";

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

/** Vertical line with a ring at each stop: time in the display face, then what happens. */
function Timeline({ stops }: { stops: NonNullable<ReturnType<typeof parseTimeline>> }) {
  return (
    <ol className="relative ml-2.5 border-l-[3px] border-orange/70 pl-6">
      {stops.map((s, i) => (
        <li key={i} className="relative pb-6 last:pb-0">
          <span
            aria-hidden
            className="absolute top-1 -left-[34px] h-[18px] w-[18px] rounded-full border-[4px] border-orange bg-card"
          />
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            {s.time && (
              <span className="font-display text-[15px] font-black tracking-tight whitespace-nowrap text-navy uppercase">
                {s.time}
              </span>
            )}
            {s.title && (
              <span className="text-base leading-snug text-text">
                <Inline text={s.title} />
              </span>
            )}
          </div>
          {s.items.length > 0 && (
            <ul className="mt-2 space-y-1">
              {s.items.map((item, j) => (
                <li key={j} className="flex gap-2.5 text-[15px] text-muted">
                  <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-orange" />
                  <span>
                    <Inline text={item} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ol>
  );
}

/**
 * Renders admin written text (event schedule, food menu). Text with times
 * becomes a timeline; anything else falls back to headings, bullets and paragraphs.
 */
export function ContentText({ text, title, icon }: { text: string; title?: string; icon?: React.ReactNode }) {
  const stops = parseTimeline(text);
  return (
    <div>
      {title && (
        <h3 className="mb-5 flex items-center gap-2.5 text-navy">
          {icon}
          <span className="wordmark text-2xl uppercase">{title}</span>
        </h3>
      )}
      {stops ? (
        <Timeline stops={stops} />
      ) : (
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
      )}
    </div>
  );
}
