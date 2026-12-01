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

/**
 * Vertical line with a ring at each stop, laid out as two columns: a fixed
 * width time column and a text column, so every event (and every menu item)
 * starts at the same x position whatever the width of its time label.
 */
const TIME_CLASS =
  "pt-px font-display text-[15px] leading-snug font-black tracking-tight whitespace-nowrap text-navy uppercase";

function Timeline({ stops }: { stops: NonNullable<ReturnType<typeof parseTimeline>> }) {
  return (
    <ol className="relative ml-2.5 border-l-[3px] border-orange/70 pl-6">
      {stops.map((s, i) => (
        <li key={i} className="relative grid grid-cols-[4.625rem_minmax(0,1fr)] gap-x-1.5 pb-6 last:pb-0">
          <span
            aria-hidden
            className="absolute top-1 -left-[34px] h-[18px] w-[18px] rounded-full border-[4px] border-orange bg-card"
          />
          {s.time ? (
            <>
              <span className={TIME_CLASS}>{s.time}</span>
              <div className="min-w-0">
                {s.title && (
                  <p className="text-base leading-snug text-text">
                    <Inline text={s.title} />
                  </p>
                )}
              </div>
            </>
          ) : (
            // A stop with no clock time ("All day") reads as the time itself.
            s.title && (
              <span className={`col-span-2 ${TIME_CLASS}`}>
                <Inline text={s.title} />
              </span>
            )
          )}
          {/* Menu items sit under the whole row, starting at the left like before, not in the text column. */}
          {s.items.length > 0 && (
            <ul className={`col-span-2 space-y-1 ${s.title ? "mt-2" : ""}`}>
              {s.items.map((item, j) => (
                <li key={j} className="flex gap-2.5 text-[15px] text-muted">
                  <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-orange" />
                  <span className="min-w-0">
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
