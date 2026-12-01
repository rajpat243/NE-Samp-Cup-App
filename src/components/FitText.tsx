"use client";

import { useLayoutEffect, useRef, type CSSProperties } from "react";

/**
 * Text that shrinks its font until it fits the available width, so long team
 * names never overlap or get cut off. By default it stays on one line; with
 * `wrap` it may break between words (never inside one), stacking the words.
 */
export function FitText({
  text,
  maxVh,
  minPx,
  wrap = false,
  className,
  style,
}: {
  text: string;
  maxVh: number;
  minPx: number;
  wrap?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      let size = Math.max(minPx, (window.innerHeight * maxVh) / 100);
      el.style.fontSize = `${size}px`;
      while (el.scrollWidth > el.clientWidth && size > minPx) {
        size = Math.max(minPx, size - 1);
        el.style.fontSize = `${size}px`;
      }
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    window.addEventListener("resize", fit);
    void document.fonts?.ready.then(fit);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, [text, maxVh, minPx, wrap]);
  return (
    <p
      ref={ref}
      className={className}
      // A little right padding so the slanted last letter of an italic name isn't clipped.
      style={{
        width: "100%",
        whiteSpace: wrap ? "normal" : "nowrap",
        overflowWrap: "normal",
        wordBreak: "normal",
        overflow: "hidden",
        paddingInline: "0.15em",
        ...style,
      }}
    >
      {text}
    </p>
  );
}
