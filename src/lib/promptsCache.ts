/* Shared signal for the gallery's prompt cache. Admin pages call invalidatePromptsCache()
   after adding, importing, editing or deleting prompts so the gallery reloads them. */

import { Prompt } from './supabase';

export const PROMPTS_CACHE_KEY = 'prompts_cache';
export const PROMPTS_CACHE_TS_KEY = 'prompts_cache_timestamp';
export const PROMPTS_INVALIDATED = 'pg:prompts-invalidated';

// Module-level in-memory prompt store shared between Home and PromptDetail
// so navigating from the gallery to a detail page is instant.
export let sharedMemoryPrompts: Prompt[] | null = null;
export let sharedMemoryFetchedAt = 0;

export function setSharedMemoryPrompts(prompts: Prompt[], fetchedAt: number) {
  sharedMemoryPrompts = prompts;
  sharedMemoryFetchedAt = fetchedAt;
}

export function resetSharedMemoryPrompts() {
  sharedMemoryPrompts = null;
  sharedMemoryFetchedAt = 0;
}

export function findCachedPrompt(id: string): Prompt | null {
  if (!sharedMemoryPrompts) return null;
  return sharedMemoryPrompts.find((p) => p.id === id) ?? null;
}

export function invalidatePromptsCache() {
  try {
    localStorage.removeItem(PROMPTS_CACHE_KEY);
    localStorage.removeItem(PROMPTS_CACHE_TS_KEY);
    // Other open tabs of the site pick this up through the storage event
    localStorage.setItem('pg_prompts_changed', String(Date.now()));
  } catch { /* ignore */ }
  resetSharedMemoryPrompts();
  window.dispatchEvent(new Event(PROMPTS_INVALIDATED));
}
