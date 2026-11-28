import { EN, MS } from './i18nDict';

export type Lang = 'ms' | 'en';
const KEY = 'pg_lang';
const SWITCH_KEY = 'pg_lang_switch';

function detect(): Lang {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'en' || saved === 'ms') return saved;
  } catch { /* ignore */ }
  const langs = (typeof navigator !== 'undefined' && (navigator.languages?.length ? navigator.languages : [navigator.language])) || [];
  return String(langs[0] || '').toLowerCase().startsWith('en') ? 'en' : 'ms';
}

export const lang: Lang = detect();
if (typeof document !== 'undefined') document.documentElement.lang = lang === 'en' ? 'en' : 'ms';

/* State carried across the reload when the language changes, so the
   user lands on the same tab and scroll position. */
type SwitchState = { tab?: string; y?: number; my?: number; t: number };
function readSwitch(): SwitchState | null {
  try {
    const raw = sessionStorage.getItem(SWITCH_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as SwitchState;
    return Date.now() - s.t < 15000 ? s : null;
  } catch { return null; }
}
export const langSwitch: SwitchState | null = readSwitch();

export function getLang(): Lang { return lang; }

const reduceMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function setLang(next: Lang) {
  if (next === lang) return;
  try {
    localStorage.setItem(KEY, next);
    const main = document.querySelector('main');
    const state: SwitchState = {
      tab: sessionStorage.getItem('pg_tab') || undefined,
      y: window.scrollY,
      my: main ? main.scrollTop : 0,
      t: Date.now(),
    };
    sessionStorage.setItem(SWITCH_KEY, JSON.stringify(state));
  } catch { /* ignore */ }
  if (reduceMotion()) { window.location.reload(); return; }
  document.documentElement.classList.add('pg-lang-out');
  window.setTimeout(() => window.location.reload(), 110);
}

/* Called once after the app mounts: restore scroll, then fade the page in. */
export function finishLangSwitch() {
  const root = document.documentElement;
  if (!root.classList.contains('pg-lang-in')) return;
  const s = langSwitch;
  try { sessionStorage.removeItem(SWITCH_KEY); } catch { /* ignore */ }
  const restore = () => {
    if (!s) return;
    const main = document.querySelector('main');
    if (main && s.my) main.scrollTop = s.my;
    if (s.y) window.scrollTo(0, s.y);
  };
  // Content loads async; nudge the scroll a few times before revealing.
  let n = 0;
  const tick = () => {
    restore();
    if (++n < 3) { window.setTimeout(tick, 30); return; }
    root.classList.add('pg-lang-ready');
    window.setTimeout(() => root.classList.remove('pg-lang-in', 'pg-lang-ready'), 250);
  };
  requestAnimationFrame(tick);
}

export function tr(text: string): string {
  return lang === 'en' ? (EN[text] ?? text) : (MS[text] ?? text);
}

export function trf(template: string, vars: Record<string, string | number | null | undefined>): string {
  return tr(template).replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? '') + '');
}

export const locale = lang === 'en' ? 'en-MY' : 'ms-MY';
