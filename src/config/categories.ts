import { supabase } from '../lib/supabase';

export const PROMPT_CATEGORIES_FALLBACK = [
  'General',
  'Fashion',
  'Food',
  'Product',
  'Personal',
  'Video',
  'Coding',
  'Marketing',
  'Agent',
  'Free',
  'Model',
  'Hand',
  'Studio',
  'Photography',
  'Cinematic',
  'Advertising',
  'Affiliate',
  'Storyboard',
  'Pose',
  'Outfits',
  'Effect',
  'Filter',
] as const;

export type PromptCategory = string;

export async function fetchCategories(): Promise<string[]> {
  try {
    const adminToken = localStorage.getItem('admin_session_token');
    let query = supabase
      .from('prompt_categories')
      .select('name')
      .eq('is_active', true)
      .order('display_order', { ascending: true });

    if (adminToken) {
      query = query.setHeader('x-admin-token', adminToken);
    }

    const { data, error } = await query;

    if (error || !data || data.length === 0) {
      return [...PROMPT_CATEGORIES_FALLBACK];
    }

    return data.map(c => c.name);
  } catch {
    return [...PROMPT_CATEGORIES_FALLBACK];
  }
}

export function invalidateCategoryCache() {
  // no-op, kept for backward compat
}

// Keep backward compat exports
export const PROMPT_CATEGORIES = PROMPT_CATEGORIES_FALLBACK;
export const CATEGORIES = PROMPT_CATEGORIES_FALLBACK.map((category) => ({
  id: category,
  name: category
}));
