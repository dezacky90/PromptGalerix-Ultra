// Light / dark theme with an "auto" mode that follows the time of day.
// auto: dark from 7pm to 7am (device local time), light otherwise.
// Switching animates with a circular reveal (View Transitions API) or a colour fade fallback.
import { useEffect, useState } from 'react';

export type ThemeMode = 'auto' | 'light' | 'dark';
type Origin = { x: number; y: number };

const KEY = 'pg_theme';
const NIGHT_START = 19; // 7pm
const NIGHT_END = 7;    // 7am
const EVT = 'pg:theme-change';
const AUTO_EVT = 'pg:theme-auto-switch';

export function getThemeMode(): ThemeMode {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' || v === 'auto' ? v : 'auto';
  } catch {
    return 'auto';
  }
}

export function isNight(date = new Date()) {
  const h = date.getHours();
  return h >= NIGHT_START || h < NIGHT_END;
}

export function resolveDark(mode: ThemeMode) {
  return mode === 'dark' || (mode === 'auto' && isNight());
}

function setDarkClass(dark: boolean) {
  const root = document.documentElement;
  root.classList.toggle('dark', dark);
  root.style.colorScheme = dark ? 'dark' : 'light';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', dark ? '#0b0c0f' : '#ffffff');
}

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Apply the theme. With animate, a change is shown as a circular reveal from origin. */
export function applyTheme(mode: ThemeMode = getThemeMode(), opts: { animate?: boolean; origin?: Origin } = {}) {
  const dark = resolveDark(mode);
  const root = document.documentElement;
  const changing = root.classList.contains('dark') !== dark;
  if (!changing || !opts.animate || reducedMotion()) {
    setDarkClass(dark);
    return;
  }

  const x = opts.origin?.x ?? window.innerWidth - 40;
  const y = opts.origin?.y ?? 40;
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));

  const doc = document as Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void>; finished: Promise<void> } };
  if (typeof doc.startViewTransition === 'function') {
    root.classList.add('theme-vt');
    const t = doc.startViewTransition(() => setDarkClass(dark));
    t.ready
      .then(() => {
        root.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
          { duration: 750, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', pseudoElement: '::view-transition-new(root)' },
        );
      })
      .catch(() => {});
    t.finished.catch(() => {}).finally(() => root.classList.remove('theme-vt'));
    return;
  }

  // Fallback: soft colour fade
  root.classList.add('theme-anim');
  setDarkClass(dark);
  window.setTimeout(() => root.classList.remove('theme-anim'), 700);
}

export function setThemeMode(mode: ThemeMode, origin?: Origin) {
  try { localStorage.setItem(KEY, mode); } catch { /* ignore */ }
  applyTheme(mode, { animate: true, origin });
  window.dispatchEvent(new CustomEvent(EVT, { detail: mode }));
}

/** Call once at startup: applies the theme and keeps "auto" in sync with the clock. */
export function initTheme() {
  applyTheme();
  const tick = () => {
    if (getThemeMode() !== 'auto') return;
    const wasDark = document.documentElement.classList.contains('dark');
    const nowDark = resolveDark('auto');
    if (wasDark !== nowDark) {
      applyTheme('auto', { animate: !document.hidden });
      window.dispatchEvent(new CustomEvent(AUTO_EVT, { detail: nowDark }));
      window.dispatchEvent(new CustomEvent(EVT, { detail: 'auto' }));
    }
  };
  window.setInterval(tick, 30_000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
}

export function onAutoThemeSwitch(cb: (dark: boolean) => void) {
  const h = (e: Event) => cb((e as CustomEvent<boolean>).detail);
  window.addEventListener(AUTO_EVT, h);
  return () => window.removeEventListener(AUTO_EVT, h);
}

/** Origin for the reveal from a click/press event. */
export function originFrom(e?: { clientX: number; clientY: number; currentTarget?: EventTarget | null }): Origin | undefined {
  if (!e) return undefined;
  if (e.clientX || e.clientY) return { x: e.clientX, y: e.clientY };
  const el = e.currentTarget as HTMLElement | null;
  if (el?.getBoundingClientRect) {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  return undefined;
}

export function useThemeMode(): [ThemeMode, (m: ThemeMode, origin?: Origin) => void, boolean] {
  const [mode, setMode] = useState<ThemeMode>(getThemeMode);
  const [dark, setDark] = useState(() => resolveDark(getThemeMode()));
  useEffect(() => {
    const onChange = () => { const m = getThemeMode(); setMode(m); setDark(resolveDark(m)); };
    window.addEventListener(EVT, onChange);
    const t = window.setInterval(onChange, 60_000);
    return () => { window.removeEventListener(EVT, onChange); window.clearInterval(t); };
  }, []);
  return [mode, setThemeMode, dark];
}
