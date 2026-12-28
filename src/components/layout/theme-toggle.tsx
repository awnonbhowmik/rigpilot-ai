"use client";

import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ThemeToggle() {
  function toggleTheme() {
    const target = document.documentElement;
    const theme = target.dataset.theme === "light" ? "dark" : "light";
    target.dataset.theme = theme;
    try {
      localStorage.setItem("rigpilot-theme", theme);
    } catch {
      // The current document can still change theme when browser storage is disabled.
    }
  }
  return (
    <Button
      variant="ghost"
      size="icon"
      type="button"
      onClick={toggleTheme}
      aria-label="Toggle color theme"
    >
      <Sun className="icon-for-dark" size={18} />
      <Moon className="icon-for-light" size={18} />
    </Button>
  );
}
