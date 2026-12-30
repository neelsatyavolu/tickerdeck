"use client";
import { useLayoutEffect } from "react";
import { applyTheme, setTheme, storedTheme, subscribeTheme, useTheme } from "@/lib/client/theme";
import { THEMES, type ThemeId } from "@/lib/theme";
import { canAnimate } from "./motion";

/**
 * Keeps <html data-theme> in step with the saved choice: after React's dev
 * remount clears the attribute the head script set, and when another tab
 * changes the theme.
 */
export function ThemeSync() {
  useLayoutEffect(() => {
    const sync = () => applyTheme(storedTheme());
    sync();
    return subscribeTheme(sync);
  }, []);
  return null;
}

/** One crossfade of the whole page, instead of every element changing on its own. */
function changeTheme(theme: ThemeId) {
  const root = document.documentElement;
  if (!document.startViewTransition || !canAnimate()) return setTheme(theme);
  root.dataset.vt = "theme";
  const t = document.startViewTransition(() => setTheme(theme));
  t.ready.catch(() => { /* skipped by a newer transition; the theme is applied either way */ });
  t.finished.finally(() => delete root.dataset.vt);
}

const Sample = ({ theme }: { theme: string }) => (
  <span data-theme={theme}>
    <i />
    <i />
    <svg viewBox="0 0 80 22" preserveAspectRatio="none"><path vectorEffect="non-scaling-stroke" d="M1 19 16 13l12 4 16-9 12 3L79 3" /></svg>
  </span>
);

export function ThemePicker() {
  const current = useTheme();
  return (
    <div className="theme-grid" role="group" aria-label="Theme">
      {THEMES.map((t) => (
        <button key={t.id} type="button" className="theme-option" aria-pressed={t.id === current} onClick={() => changeTheme(t.id)}>
          <span className="theme-swatch" aria-hidden="true">
            {t.id === "system" ? <><Sample theme="ink" /><Sample theme="paper" /></> : <Sample theme={t.id} />}
          </span>
          <span className="name">{t.label}</span>
          <span className="cap">{t.note}</span>
        </button>
      ))}
    </div>
  );
}
