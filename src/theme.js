import { useCallback, useState } from "react";

// Screen theme: "dark" (the default) or "light" (white mode).
// The app always starts in dark mode until someone picks white mode on that device;
// the choice is then saved per device.
const KEY = "salon-desk-theme";
const BAR_COLOR = { dark: "#0a0b10", light: "#f2f5fa" };

function storedTheme() {
  try {
    const value = localStorage.getItem(KEY);
    return value === "light" || value === "dark" ? value : null;
  } catch {
    return null;
  }
}

export function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", BAR_COLOR[theme]);
}

export function initTheme() {
  applyTheme(storedTheme() || "dark");
}

export function useTheme() {
  const [theme, setTheme] = useState(() =>
    document.documentElement.dataset.theme === "light" ? "light" : "dark",
  );

  const toggle = useCallback(() => {
    setTheme((current) => {
      const next = current === "light" ? "dark" : "light";
      applyTheme(next);
      try {
        localStorage.setItem(KEY, next);
      } catch {
        // Private mode or blocked storage: the switch still works for this visit.
      }
      return next;
    });
  }, []);

  return [theme, toggle];
}
