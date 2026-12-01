"use client";

import { useEffect, useState } from "react";

/** useState that survives leaving the page and coming back in the same tab (sessionStorage). */
export function useSessionState<T>(key: string, fallback: T): [T, (v: T | ((p: T) => T)) => void] {
  const [value, setValue] = useState<T>(() => {
    if (typeof window === "undefined") return fallback;
    try {
      const raw = sessionStorage.getItem(key);
      return raw === null ? fallback : (JSON.parse(raw) as T);
    } catch {
      return fallback;
    }
  });
  useEffect(() => {
    try {
      sessionStorage.setItem(key, JSON.stringify(value));
    } catch {
      // private mode or storage full: just don't remember
    }
  }, [key, value]);
  return [value, setValue];
}

/**
 * Remembers how far down a page the member scrolled and puts them back there
 * when they return (e.g. after opening a box score). Call once the list is rendered.
 */
export function useScrollMemory(key: string, ready: boolean) {
  useEffect(() => {
    if (!ready) return;
    let saved = 0;
    try {
      saved = Number(sessionStorage.getItem(key) ?? 0) || 0;
    } catch {
      saved = 0;
    }
    // Two tries: once now, once after images and late content settle.
    const restore = () => {
      if (saved > 0) window.scrollTo({ top: saved, behavior: "instant" as ScrollBehavior });
    };
    const raf = requestAnimationFrame(restore);
    const later = window.setTimeout(restore, 250);

    let pending = false;
    const save = () => {
      if (pending) return;
      pending = true;
      requestAnimationFrame(() => {
        pending = false;
        try {
          sessionStorage.setItem(key, String(Math.round(window.scrollY)));
        } catch {
          // ignore
        }
      });
    };
    window.addEventListener("scroll", save, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(later);
      window.removeEventListener("scroll", save);
    };
  }, [key, ready]);
}
