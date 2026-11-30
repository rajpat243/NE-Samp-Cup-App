"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { saveThemePref } from "@/lib/session-actions";

export type ThemePref = "light" | "dark" | "system";

export const THEME_STORAGE_KEY = "theme-pref";

/**
 * Runs inline in <head> before first paint (see root layout). Applies the saved
 * theme, and marks the intro as skipped if it already played this session.
 * Keep it tiny and dependency free; every access is wrapped because storage can throw.
 */
export const PRE_PAINT_SCRIPT = `(function(){var d=document.documentElement;try{var p=localStorage.getItem("${THEME_STORAGE_KEY}")||"system";var t=p==="system"?(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"):p;d.setAttribute("data-theme",t)}catch(e){}try{if(sessionStorage.getItem("bbIntroSeen"))d.classList.add("bb-skip")}catch(e){}try{d.style.setProperty("--bb-s",String(Math.min(innerWidth/390,innerHeight/844)))}catch(e){}})()`;

const listeners = new Set<() => void>();

function readPref(): ThemePref {
  try {
    const v = localStorage.getItem(THEME_STORAGE_KEY);
    return v === "light" || v === "dark" ? v : "system";
  } catch {
    return "system";
  }
}

function systemIsDark() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function apply(pref: ThemePref) {
  const resolved = pref === "system" ? (systemIsDark() ? "dark" : "light") : pref;
  document.documentElement.setAttribute("data-theme", resolved);
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** Current preference plus a setter. Server snapshot is "system". */
export function useThemePref(): [ThemePref, (p: ThemePref) => void] {
  const pref = useSyncExternalStore(subscribe, readPref, () => "system" as ThemePref);
  const set = useCallback((p: ThemePref) => {
    try {
      if (p === "system") localStorage.removeItem(THEME_STORAGE_KEY);
      else localStorage.setItem(THEME_STORAGE_KEY, p);
    } catch {
      // storage blocked: still apply for this page view
    }
    apply(p);
    listeners.forEach((l) => l());
    // Also remember it on the member's profile so it follows them to other devices.
    saveThemePref(p).catch(() => {});
  }, []);
  return [pref, set];
}

/**
 * After sign in on a new device: if this browser has no saved choice yet, use
 * the one stored on the member's profile.
 */
export function ProfileThemeSync({ pref }: { pref: ThemePref }) {
  useEffect(() => {
    if (pref === "system") return;
    try {
      if (localStorage.getItem(THEME_STORAGE_KEY)) return;
      localStorage.setItem(THEME_STORAGE_KEY, pref);
    } catch {
      return;
    }
    apply(pref);
    listeners.forEach((l) => l());
  }, [pref]);
  return null;
}

/** Follows OS changes while the preference is "system". Mounted once in the root layout. */
export function ThemeSync() {
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      if (readPref() === "system") apply("system");
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return null;
}
