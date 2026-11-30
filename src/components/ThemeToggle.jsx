import React from "react";
import { Icon } from "./Icon";
import { useTheme } from "../theme";

// Header button that switches between dark mode and white mode.
export function ThemeToggle() {
  const [theme, toggle] = useTheme();
  const label = theme === "light" ? "다크 모드로 바꾸기" : "화이트 모드로 바꾸기";
  return (
    <button type="button" className="icon-btn theme-toggle" aria-label={label} title={label} onClick={toggle}>
      <Icon name={theme === "light" ? "moon" : "sun"} />
    </button>
  );
}
