import { getStoredSessionToken } from './adminAuth';

export type ImportRow = { row: number; full_name: string; email: string; phone: string; plan: string; status: string; password: string };
export type ImportResult = { row: number; email: string; result: 'created' | 'updated' | 'skipped' | 'error'; message?: string };

/* Sends one batch (max 200) to the admin-import-users edge function. */
export async function importUsersBatch(
  rows: ImportRow[],
  opts: { updateExisting: boolean; defaultStatus: 'approved' | 'pending' },
): Promise<ImportResult[]> {
  const token = getStoredSessionToken() || localStorage.getItem('admin_session_token');
  if (!token) throw new Error('Sesi admin tiada. Sila log masuk semula.');
  const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/admin-import-users`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
      apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
    },
    body: JSON.stringify({ admin_token: token, rows, update_existing: opts.updateExisting, default_status: opts.defaultStatus }),
  });
  const data = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
  if (!res.ok || data.error) throw new Error(data.error || 'Import gagal');
  return data.results as ImportResult[];
}
