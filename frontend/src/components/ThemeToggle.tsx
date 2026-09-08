"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import { IconMoon, IconSun } from "@/components/icons";
import {
  applyTheme,
  getActiveTheme,
  getStoredTheme,
  toggleTheme,
  type ThemeMode,
} from "@/lib/theme";

type Props = {
  className?: string;
};

/** Shared light/dark toggle — syncs with html.dark + localStorage. */
export function ThemeToggle({ className = "" }: Props) {
  const [theme, setTheme] = useState<ThemeMode>("light");

  useLayoutEffect(() => {
    const stored = getStoredTheme();
    if (stored) applyTheme(stored);
    setTheme(getActiveTheme());
  }, []);

  useEffect(() => {
    const onTheme = () => setTheme(getActiveTheme());
    window.addEventListener("pc-theme-changed", onTheme);
    return () => window.removeEventListener("pc-theme-changed", onTheme);
  }, []);

  return (
    <button
      type="button"
      onClick={() => setTheme(toggleTheme())}
      className={
        className ||
        "rounded-xl border border-line p-2 text-mute transition hover:bg-ink hover:text-fg"
      }
      aria-label={theme === "dark" ? "تم روشن" : "تم تاریک"}
      title={theme === "dark" ? "تم روشن" : "تم تاریک"}
    >
      {theme === "dark" ? (
        <IconSun className="h-5 w-5" />
      ) : (
        <IconMoon className="h-5 w-5" />
      )}
    </button>
  );
}
