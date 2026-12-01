/* Shared signal for the gallery's prompt cache. Admin pages call invalidatePromptsCache()
   after adding, importing, editing or deleting prompts so the gallery reloads them. */

export const PROMPTS_CACHE_KEY = 'prompts_cache';
export const PROMPTS_CACHE_TS_KEY = 'prompts_cache_timestamp';
export const PROMPTS_INVALIDATED = 'pg:prompts-invalidated';

export function invalidatePromptsCache() {
  try {
    localStorage.removeItem(PROMPTS_CACHE_KEY);
    localStorage.removeItem(PROMPTS_CACHE_TS_KEY);
    // Other open tabs of the site pick this up through the storage event
    localStorage.setItem('pg_prompts_changed', String(Date.now()));
  } catch { /* ignore */ }
  window.dispatchEvent(new Event(PROMPTS_INVALIDATED));
}
