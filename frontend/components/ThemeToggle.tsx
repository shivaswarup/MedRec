"use client";

import { useEffect, useState } from "react";

export default function ThemeToggle() {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [mounted, setMounted] = useState(false);

  const applyTheme = (next: "light" | "dark") => {
    const root = document.documentElement;
    root.classList.toggle("dark", next === "dark");
    document.body.classList.toggle("dark", next === "dark");
    root.dataset.theme = next;
    root.style.colorScheme = next;
    localStorage.setItem("pv-theme", next);
    window.dispatchEvent(new CustomEvent("pv-theme-change", { detail: next }));
  };

  useEffect(() => {
    setMounted(true);
    const saved = localStorage.getItem("pv-theme");
    const initial: "light" | "dark" = saved === "dark" ? "dark" : "light";
    setTheme(initial);
    applyTheme(initial);

    const onStorage = (e: StorageEvent) => {
      if (e.key === "pv-theme" && (e.newValue === "light" || e.newValue === "dark")) {
        setTheme(e.newValue);
        applyTheme(e.newValue);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const toggleTheme = () => {
    const next = theme === "light" ? "dark" : "light";
    setTheme(next);
    applyTheme(next);
  };

  if (!mounted) return null;

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={theme === "light" ? "Switch to dark mode" : "Switch to light mode"}
      className="fixed bottom-4 right-4 z-50 inline-flex items-center gap-2 rounded-lg border border-[var(--ms-border)] bg-[var(--ms-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--ms-ink)] hover:bg-[var(--ms-subtle)] transition-colors"
    >
      {theme === "dark" ? (
        <svg viewBox="0 0 24 24" className="w-4 h-4 text-[var(--ms-accent-ink)]" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" className="w-4 h-4 text-[var(--ms-accent-ink)]" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
        </svg>
      )}
      <span>{theme === "dark" ? "Light Mode" : "Dark Mode"}</span>
    </button>
  );
}
