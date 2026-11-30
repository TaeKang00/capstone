import { useCallback, useEffect, useState } from "react";

// Screen theme: "dark" (original look) or "light" (white mode).
// The choice is saved per device; with no saved choice the device setting decides.
const KEY = "salon-desk-theme";
const BAR_COLOR = { dark: "#09090b", light: "#f2f5fa" };

function storedTheme() {
  try {
    const value = localStorage.getItem(KEY);
    return value === "light" || value === "dark" ? value : null;
  } catch {
    return null;
  }
}

function systemTheme() {
  return typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: light)").matches
    ? "light"
    : "dark";
}

export function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", BAR_COLOR[theme]);
}

export function initTheme() {
  applyTheme(storedTheme() || systemTheme());
}

export function useTheme() {
  const [theme, setTheme] = useState(() =>
    document.documentElement.dataset.theme === "light" ? "light" : "dark",
  );

  // Follow the device setting until someone picks a mode here.
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return undefined;
    const query = window.matchMedia("(prefers-color-scheme: light)");
    const onChange = () => {
      if (storedTheme()) return;
      const next = query.matches ? "light" : "dark";
      applyTheme(next);
      setTheme(next);
    };
    query.addEventListener?.("change", onChange);
    return () => query.removeEventListener?.("change", onChange);
  }, []);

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
