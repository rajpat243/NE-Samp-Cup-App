"use client";

import { MoonIcon, SunIcon } from "./icons";
import { useThemePref } from "./theme";

/** Round button in the header. Icon is chosen by CSS from [data-theme], so no hydration flash. */
export function ThemeToggle() {
  const [, setPref] = useThemePref();
  const toggle = () => {
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    setPref(isDark ? "light" : "dark");
  };
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="Toggle dark mode"
      className="grid h-11 w-11 place-items-center rounded-full bg-card text-[#f2a614] shadow-card"
    >
      <MoonIcon className="theme-icon-moon" size={22} />
      <SunIcon className="theme-icon-sun" size={22} />
    </button>
  );
}
