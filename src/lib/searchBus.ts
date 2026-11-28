// Opens the global search modal from anywhere, remembers recently viewed prompts,
// and lets the modal push a query into the Home gallery filter.

const OPEN = 'pg:open-search';
const APPLY = 'pg:apply-search';
const RECENT_KEY = 'pg_recent_prompts';
const RECENT_MAX = 12;

export function openSearch() {
  window.dispatchEvent(new Event(OPEN));
}

export function onOpenSearch(cb: () => void) {
  window.addEventListener(OPEN, cb);
  return () => window.removeEventListener(OPEN, cb);
}

let pendingQuery: string | null = null;

export function applySearchToGallery(query: string) {
  pendingQuery = query;
  window.dispatchEvent(new CustomEvent(APPLY, { detail: query }));
}

export function takePendingSearch(): string | null {
  const q = pendingQuery;
  pendingQuery = null;
  return q;
}

export function onApplySearch(cb: (query: string) => void) {
  const h = (e: Event) => { pendingQuery = null; cb((e as CustomEvent<string>).detail); };
  window.addEventListener(APPLY, h);
  return () => window.removeEventListener(APPLY, h);
}

export function getRecentPromptIds(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function recordRecentPrompt(id: string) {
  try {
    const next = [id, ...getRecentPromptIds().filter((x) => x !== id)].slice(0, RECENT_MAX);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch { /* ignore */ }
}

export function clearRecentPrompts() {
  try { localStorage.removeItem(RECENT_KEY); } catch { /* ignore */ }
}
