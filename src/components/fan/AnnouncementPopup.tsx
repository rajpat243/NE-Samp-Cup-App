"use client";

import { useEffect, useState } from "react";
import { latestUndismissed, type AnnouncementView } from "@/lib/data/fan-shape";

const KEY = "dismissed-announcements";

function readDismissed(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(KEY) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}

/** Shows the newest announcement this member hasn't closed yet. */
export function AnnouncementPopup({ announcements }: { announcements: AnnouncementView[] }) {
  const [current, setCurrent] = useState<AnnouncementView | null>(null);

  useEffect(() => {
    // localStorage only exists in the browser, so this has to run after mount
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCurrent(latestUndismissed(announcements, readDismissed()));
  }, [announcements]);

  if (!current) return null;

  const dismiss = () => {
    const d = readDismissed();
    d.add(current.id);
    try {
      localStorage.setItem(KEY, JSON.stringify([...d].slice(-50)));
    } catch {
      // private mode: it just shows again next visit
    }
    setCurrent(latestUndismissed(announcements, d));
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="announcement-title"
      className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-5"
      onClick={dismiss}
    >
      <div
        className="w-full max-w-md rounded-3xl border border-card-border bg-card p-6 shadow-card"
        onClick={(e) => e.stopPropagation()}
      >
        <p className="text-xs font-bold tracking-[0.2em] text-orange uppercase">Announcement</p>
        <h2 id="announcement-title" className="mt-2 text-2xl font-bold text-navy">
          {current.title || "Tournament update"}
        </h2>
        <p className="mt-3 text-base leading-relaxed whitespace-pre-line text-text">{current.body}</p>
        <p className="mt-3 text-sm text-muted">{current.when}</p>
        <button
          type="button"
          autoFocus
          onClick={dismiss}
          className="mt-6 w-full rounded-full bg-orange py-3.5 text-lg font-semibold text-white"
        >
          Got it
        </button>
      </div>
    </div>
  );
}
