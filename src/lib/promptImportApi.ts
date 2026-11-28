import { supabase } from './supabase';
import { getStoredSessionToken } from './adminAuth';

export type PromptCsvRow = {
  row: number;
  id: string;
  title: string;
  subtitle: string;
  content: string;
  category: string;
  tags: string[];
  ai_model: string;
  created_by: string;
  is_locked: boolean | null;
  image_url: string;
};
export type PromptImportResult = { row: number; title: string; result: 'created' | 'updated' | 'skipped' | 'error'; message?: string };

const adminToken = () => getStoredSessionToken() || localStorage.getItem('admin_session_token') || '';

/** Creates any categories in the list that do not exist yet. Returns the names that failed. */
export async function ensureCategories(names: string[]): Promise<string[]> {
  const wanted = [...new Set(names.map((n) => n.trim()).filter(Boolean))];
  if (!wanted.length) return [];
  const { data } = await supabase.from('prompt_categories').select('name');
  const have = new Set(((data as { name: string }[]) || []).map((c) => c.name.toLowerCase()));
  const failed: string[] = [];
  let order = have.size;
  for (const name of wanted) {
    if (have.has(name.toLowerCase())) continue;
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || `kategori-${Date.now()}`;
    const { data: res, error } = await supabase.rpc('admin_insert_category', {
      p_session_token: adminToken(), p_name: name, p_slug: slug, p_display_order: ++order,
    });
    if (error || (res && res.success === false)) failed.push(name);
    else have.add(name.toLowerCase());
  }
  return failed;
}

/* Turn whatever the CSV has into a usable image URL:
   - a full https:// link is used as is
   - a storage path (e.g. "prompts/abc.jpg", from image_path) becomes the public URL of the prompt-images bucket */
export function resolveImage(value: string): { image_url?: string; image_path?: string } {
  const v = (value || '').trim();
  if (!v) return {};
  if (/^https?:\/\//i.test(v)) return { image_url: v };
  const path = v.replace(/^\/+/, '').replace(/^prompt-images\//, '');
  const { data } = supabase.storage.from('prompt-images').getPublicUrl(path);
  return { image_url: data.publicUrl, image_path: path };
}

function toRecord(r: PromptCsvRow) {
  return {
    title: r.title.trim(),
    subtitle: r.subtitle.trim() || null,
    content: r.content,
    category: r.category.trim(),
    tags: r.tags,
    ai_model: r.ai_model.trim() || null,
    ...resolveImage(r.image_url),
    ...(r.is_locked !== null ? { is_locked: r.is_locked } : {}),
  };
}

/** Creates prompts through the database-validated admin RPC so CSV imports cannot bypass admin access. */
export async function createPrompts(rows: PromptCsvRow[]): Promise<PromptImportResult[]> {
  if (!rows.length) return [];
  const token = adminToken();
  if (!token) return rows.map((r) => ({ row: r.row, title: r.title, result: 'error' as const, message: 'Sesi admin tiada atau telah tamat' }));

  const results = await Promise.all(rows.map(async (r): Promise<PromptImportResult> => {
    const record = toRecord(r);
    const { data, error } = await supabase.rpc('admin_insert_prompt', {
      p_session_token: token,
      p_title: record.title,
      p_subtitle: record.subtitle,
      p_content: record.content,
      p_category: record.category,
      p_image_url: record.image_url || null,
      p_image_path: record.image_path || null,
      p_created_by: r.created_by.trim() || 'Admin',
      p_tags: record.tags,
      p_storyboard: null,
      p_ai_model: record.ai_model,
    });
    if (error) return { row: r.row, title: r.title, result: 'error', message: error.message };
    if (!data?.success) return { row: r.row, title: r.title, result: 'error', message: data?.error || 'Gagal menyimpan prompt' };
    return { row: r.row, title: r.title, result: 'created' };
  }));
  return results;
}

/** Updates an existing prompt (matched by id) through the admin RPC. */
export async function updatePrompt(r: PromptCsvRow): Promise<PromptImportResult> {
  const { data, error } = await supabase.rpc('admin_update_prompt', {
    p_session_token: adminToken(), p_prompt_id: r.id, p_updates: toRecord(r),
  });
  if (error || data?.error) return { row: r.row, title: r.title, result: 'error', message: error?.message || data?.error };
  return { row: r.row, title: r.title, result: 'updated' };
}
