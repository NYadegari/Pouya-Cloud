const STORAGE_KEY = "pc-theme";

export type ThemeMode = "light" | "dark";

export function getStoredTheme(): ThemeMode | null {
  if (typeof window === "undefined") return null;
  const v = localStorage.getItem(STORAGE_KEY);
  return v === "dark" || v === "light" ? v : null;
}

export function getActiveTheme(): ThemeMode {
  if (typeof document === "undefined") return "light";
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

export function applyTheme(mode: ThemeMode) {
  const root = document.documentElement;
  if (mode === "dark") root.classList.add("dark");
  else root.classList.remove("dark");
  localStorage.setItem(STORAGE_KEY, mode);
  window.dispatchEvent(
    new CustomEvent("pc-theme-changed", { detail: { theme: mode } })
  );
}

export function toggleTheme(): ThemeMode {
  const next: ThemeMode = getActiveTheme() === "dark" ? "light" : "dark";
  applyTheme(next);
  return next;
}
