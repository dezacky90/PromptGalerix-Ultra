import { useEffect, useMemo, useRef, useState } from 'react';
import { X, Upload, FileSpreadsheet, Download, CheckCircle2, AlertCircle, Loader2, RotateCcw } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { parseCsv, toCsv, downloadCsv } from '../lib/csv';
import { importUsersBatch, ImportRow, ImportResult } from '../lib/userImportApi';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BATCH = 50;

/* Column names we accept (lower-case, spaces/underscores ignored) */
const ALIASES: Record<keyof Omit<ImportRow, 'row'>, string[]> = {
  full_name: ['fullname', 'name', 'nama', 'namapenuh'],
  email: ['email', 'emel', 'e-mail', 'mail'],
  phone: ['phone', 'phonenumber', 'telefon', 'notelefon', 'no.telefon', 'nophone', 'mobile', 'hp'],
  plan: ['plan', 'pakej', 'tier', 'membership', 'package'],
  status: ['status'],
  password: ['password', 'katalaluan'],
};
const norm = (s: string) => s.toLowerCase().replace(/[\s_]/g, '');

type Parsed = ImportRow & { problem?: string; exists?: boolean };

export function downloadUserTemplate() {
  downloadCsv(
    'templat-import-pengguna.csv',
    toCsv(
      ['full_name', 'email', 'phone', 'plan', 'status', 'password'],
      [
        ['Ali Ahmad', 'ali@contoh.com', '0123456789', 'free', 'approved', ''],
        ['Siti Aminah', 'siti@contoh.com', '0198765432', 'basic', 'approved', ''],
      ],
    ),
  );
}

export function UserImportModal({
  open, onClose, existingEmails, onDone,
}: { open: boolean; onClose: () => void; existingEmails: Set<string>; onDone: () => void }) {
  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState<Parsed[]>([]);
  const [parseError, setParseError] = useState('');
  const [tiers, setTiers] = useState<{ slug: string; name: string }[]>([]);
  const [updateExisting, setUpdateExisting] = useState(false);
  const [defaultStatus, setDefaultStatus] = useState<'approved' | 'pending'>('approved');
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(0);
  const [results, setResults] = useState<ImportResult[] | null>(null);
  const [fatal, setFatal] = useState('');
  const [drag, setDrag] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    supabase.from('membership_tiers').select('slug,name').then(({ data }) => setTiers((data as { slug: string; name: string }[]) || []));
  }, [open]);

  useEffect(() => {
    if (!open) { setFileName(''); setRows([]); setParseError(''); setResults(null); setDone(0); setFatal(''); setRunning(false); }
  }, [open]);

  const planKeys = useMemo(() => new Set(tiers.flatMap((t) => [t.slug.toLowerCase(), t.name.toLowerCase()])), [tiers]);

  // Re-validate when plans load or the existing-user setting changes
  const checked = useMemo(() => {
    const seen = new Set<string>();
    return rows.map((r) => {
      let problem: string | undefined;
      const email = r.email.trim().toLowerCase();
      if (!EMAIL_RE.test(email)) problem = 'Emel tidak sah';
      else if (seen.has(email)) problem = 'Berulang dalam fail';
      else if (r.plan && planKeys.size && !planKeys.has(r.plan.trim().toLowerCase())) problem = `Pakej "${r.plan}" tidak wujud`;
      else if (r.password && r.password.length < 6) problem = 'Kata laluan kurang 6 aksara';
      seen.add(email);
      return { ...r, email, problem, exists: existingEmails.has(email) };
    });
  }, [rows, planKeys, existingEmails]);

  const stats = useMemo(() => {
    const bad = checked.filter((r) => r.problem).length;
    const exists = checked.filter((r) => !r.problem && r.exists).length;
    const fresh = checked.filter((r) => !r.problem && !r.exists).length;
    return { bad, exists, fresh, toSend: fresh + (updateExisting ? exists : 0) };
  }, [checked, updateExisting]);

  function readFile(file: File) {
    setParseError(''); setResults(null); setFatal('');
    if (!/\.csv$/i.test(file.name) && file.type !== 'text/csv') { setParseError('Sila pilih fail .csv'); return; }
    if (file.size > 5 * 1024 * 1024) { setParseError('Fail terlalu besar (maks 5MB)'); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const table = parseCsv(String(reader.result || ''));
      if (table.length < 2) { setParseError('Fail kosong atau tiada baris data'); return; }
      const header = table[0].map(norm);
      const idx = Object.fromEntries(
        (Object.keys(ALIASES) as (keyof typeof ALIASES)[]).map((k) => [k, header.findIndex((h) => h === norm(k) || ALIASES[k].includes(h))]),
      ) as Record<keyof typeof ALIASES, number>;
      if (idx.email < 0) { setParseError('Lajur "email" tidak dijumpai. Guna templat untuk format yang betul.'); return; }
      if (table.length - 1 > 2000) { setParseError('Maksimum 2,000 pengguna setiap import'); return; }
      const get = (r: string[], k: keyof typeof ALIASES) => (idx[k] >= 0 ? (r[idx[k]] || '').trim() : '');
      setRows(table.slice(1).map((r, i) => ({
        row: i + 2,
        full_name: get(r, 'full_name'), email: get(r, 'email'), phone: get(r, 'phone'),
        plan: get(r, 'plan'), status: get(r, 'status'), password: get(r, 'password'),
      })));
      setFileName(file.name);
    };
    reader.onerror = () => setParseError('Gagal membaca fail');
    reader.readAsText(file);
  }

  async function runImport() {
    const send = checked.filter((r) => !r.problem && (!r.exists || updateExisting))
      .map(({ row, full_name, email, phone, plan, status, password }) => ({ row, full_name, email, phone, plan, status, password }));
    const local: ImportResult[] = checked.filter((r) => r.problem).map((r) => ({ row: r.row, email: r.email, result: 'error', message: r.problem }));
    if (!updateExisting) local.push(...checked.filter((r) => !r.problem && r.exists).map((r) => ({ row: r.row, email: r.email, result: 'skipped' as const, message: 'Sudah wujud' })));

    setRunning(true); setDone(0); setFatal('');
    const out: ImportResult[] = [];
    try {
      for (let i = 0; i < send.length; i += BATCH) {
        const batch = send.slice(i, i + BATCH);
        out.push(...(await importUsersBatch(batch, { updateExisting, defaultStatus })));
        setDone(Math.min(i + BATCH, send.length));
      }
    } catch (e) {
      setFatal((e as Error).message);
    }
    setResults([...out, ...local].sort((a, b) => a.row - b.row));
    setRunning(false);
    if (out.some((r) => r.result === 'created' || r.result === 'updated')) onDone();
  }

  function downloadReport() {
    if (!results) return;
    const label: Record<ImportResult['result'], string> = { created: 'Dicipta', updated: 'Dikemas kini', skipped: 'Dilangkau', error: 'Gagal' };
    downloadCsv(`laporan-import-${new Date().toISOString().slice(0, 10)}.csv`,
      toCsv(['baris', 'email', 'keputusan', 'nota'], results.map((r) => [r.row, r.email, label[r.result], r.message || ''])));
  }

  if (!open) return null;

  const count = (k: ImportResult['result']) => results?.filter((r) => r.result === k).length || 0;
  const sending = checked.filter((r) => !r.problem && (!r.exists || updateExisting)).length;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => !running && onClose()} />
      <div className="relative w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl bg-white border border-gray-100 shadow-2xl">
        <div className="flex items-center justify-between px-6 h-16 border-b border-gray-100 shrink-0">
          <div>
            <h2 className="text-base font-semibold text-gray-900">Import pengguna</h2>
            <p className="text-xs text-gray-500">Tambah ramai pengguna sekali gus dari fail CSV.</p>
          </div>
          <button onClick={onClose} disabled={running} className="w-9 h-9 rounded-xl flex items-center justify-center text-gray-400 hover:text-gray-900 hover:bg-gray-100 disabled:opacity-40" aria-label="Tutup"><X size={18} /></button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {/* Results */}
          {results ? (
            <div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-5">
                {([['created', 'Dicipta', 'text-emerald-600'], ['updated', 'Dikemas kini', 'text-gray-900'], ['skipped', 'Dilangkau', 'text-gray-500'], ['error', 'Gagal', 'text-red-600']] as const).map(([k, l, c]) => (
                  <div key={k} className="rounded-xl border border-gray-100 bg-gray-50 px-4 py-3">
                    <p className={`text-2xl font-semibold tabular-nums ${c}`}>{count(k)}</p>
                    <p className="text-xs text-gray-500">{l}</p>
                  </div>
                ))}
              </div>
              {fatal && <div className="mb-4 rounded-xl bg-red-50 border border-red-100 px-3.5 py-2.5 text-[13px] text-red-700">Import terhenti: {fatal}</div>}
              {count('created') > 0 && (
                <p className="mb-4 text-[13px] text-gray-500">Akaun baru tanpa kata laluan dalam fail boleh tetapkan kata laluan sendiri melalui "Lupa kata laluan", atau guna butang Reset kata laluan.</p>
              )}
              {results.some((r) => r.result === 'error' || r.message) && (
                <div className="rounded-xl border border-gray-100 overflow-hidden">
                  <div className="max-h-56 overflow-y-auto divide-y divide-gray-100">
                    {results.filter((r) => r.result === 'error' || r.message).map((r) => (
                      <div key={`${r.row}-${r.email}`} className="flex items-center gap-3 px-3.5 py-2 text-[13px]">
                        <span className="w-12 text-gray-400 tabular-nums">#{r.row}</span>
                        <span className="flex-1 truncate text-gray-900">{r.email || '—'}</span>
                        <span className={r.result === 'error' ? 'text-red-600' : 'text-gray-500'}>{r.message}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : !fileName ? (
            /* Step 1: pick file */
            <div>
              <div
                onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
                onDragLeave={() => setDrag(false)}
                onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) readFile(f); }}
                onClick={() => inputRef.current?.click()}
                className={`cursor-pointer rounded-2xl border-2 border-dashed px-6 py-12 text-center transition-colors ${drag ? 'border-gray-900 bg-gray-50' : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'}`}
              >
                <span className="w-12 h-12 rounded-xl bg-gray-100 text-gray-700 flex items-center justify-center mx-auto mb-3"><Upload size={20} /></span>
                <p className="text-sm font-medium text-gray-900">Seret fail CSV ke sini, atau klik untuk pilih</p>
                <p className="text-xs text-gray-500 mt-1">Maks 2,000 pengguna · 5MB</p>
                <input ref={inputRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) readFile(f); e.target.value = ''; }} />
              </div>
              {parseError && <div className="mt-3 rounded-xl bg-red-50 border border-red-100 px-3.5 py-2.5 text-[13px] text-red-700">{parseError}</div>}
              <div className="mt-5 rounded-xl border border-gray-100 bg-gray-50 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-gray-900">Format fail</p>
                    <p className="text-[13px] text-gray-500 mt-0.5">Lajur: <code className="text-gray-700">full_name, email, phone, plan, status, password</code>. Hanya <b>email</b> wajib.</p>
                    <ul className="text-[12px] text-gray-500 mt-2 space-y-0.5 list-disc pl-4">
                      <li><b>plan</b>: free, basic, premium atau lifetime (kosong = Free)</li>
                      <li><b>status</b>: approved atau pending (kosong = ikut pilihan di langkah seterusnya)</li>
                      <li><b>password</b>: pilihan, min 6 aksara. Kosong = pengguna tetapkan sendiri</li>
                    </ul>
                  </div>
                  <button onClick={downloadUserTemplate} className="shrink-0 inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-gray-200 bg-white text-[13px] font-medium text-gray-700 hover:bg-gray-50">
                    <Download size={14} /> Templat
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* Step 2: preview */
            <div>
              <div className="flex items-center gap-3 mb-4">
                <span className="w-10 h-10 rounded-xl bg-gray-100 text-gray-700 flex items-center justify-center"><FileSpreadsheet size={18} /></span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900 truncate">{fileName}</p>
                  <p className="text-xs text-gray-500">{checked.length} baris</p>
                </div>
                {!running && <button onClick={() => { setFileName(''); setRows([]); }} className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-[13px] text-gray-600 hover:bg-gray-100"><RotateCcw size={14} /> Tukar fail</button>}
              </div>

              <div className="grid grid-cols-3 gap-2.5 mb-4">
                <div className="rounded-xl border border-gray-100 bg-gray-50 px-4 py-3"><p className="text-xl font-semibold text-emerald-600 tabular-nums">{stats.fresh}</p><p className="text-xs text-gray-500">Pengguna baru</p></div>
                <div className="rounded-xl border border-gray-100 bg-gray-50 px-4 py-3"><p className="text-xl font-semibold text-gray-900 tabular-nums">{stats.exists}</p><p className="text-xs text-gray-500">Sudah wujud</p></div>
                <div className="rounded-xl border border-gray-100 bg-gray-50 px-4 py-3"><p className={`text-xl font-semibold tabular-nums ${stats.bad ? 'text-red-600' : 'text-gray-900'}`}>{stats.bad}</p><p className="text-xs text-gray-500">Ada masalah</p></div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 mb-4">
                <div className="flex-1 rounded-xl border border-gray-100 p-3">
                  <p className="text-[12px] text-gray-500 mb-2">Status akaun baru (jika lajur status kosong)</p>
                  <div className="inline-flex bg-gray-100 p-1 rounded-lg">
                    {([['approved', 'Diluluskan'], ['pending', 'Menunggu']] as const).map(([v, l]) => (
                      <button key={v} disabled={running} onClick={() => setDefaultStatus(v)} className={`h-8 px-3 rounded-md text-[13px] font-medium ${defaultStatus === v ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'}`}>{l}</button>
                    ))}
                  </div>
                </div>
                <label className="flex-1 rounded-xl border border-gray-100 p-3 flex items-start gap-3 cursor-pointer">
                  <input type="checkbox" disabled={running} checked={updateExisting} onChange={(e) => setUpdateExisting(e.target.checked)} className="mt-0.5 w-4 h-4 accent-gray-900" />
                  <span>
                    <span className="block text-[13px] font-medium text-gray-900">Kemas kini pengguna sedia ada</span>
                    <span className="block text-[12px] text-gray-500">Tukar nama, telefon, pakej dan status ikut fail. Jika tidak, mereka dilangkau.</span>
                  </span>
                </label>
              </div>

              <div className="rounded-xl border border-gray-100 overflow-hidden">
                <div className="max-h-64 overflow-auto">
                  <table className="w-full text-[13px]">
                    <thead className="bg-gray-50 text-gray-500 sticky top-0">
                      <tr>
                        <th className="text-left font-medium px-3 py-2 w-12">#</th>
                        <th className="text-left font-medium px-3 py-2">Nama</th>
                        <th className="text-left font-medium px-3 py-2">Emel</th>
                        <th className="text-left font-medium px-3 py-2">Pakej</th>
                        <th className="text-left font-medium px-3 py-2">Semakan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {checked.slice(0, 200).map((r) => (
                        <tr key={r.row}>
                          <td className="px-3 py-2 text-gray-400 tabular-nums">{r.row}</td>
                          <td className="px-3 py-2 text-gray-900 truncate max-w-[160px]">{r.full_name || '—'}</td>
                          <td className="px-3 py-2 text-gray-700 truncate max-w-[220px]">{r.email || '—'}</td>
                          <td className="px-3 py-2 text-gray-700">{r.plan || 'free'}</td>
                          <td className="px-3 py-2">
                            {r.problem ? <span className="inline-flex items-center gap-1 text-red-600"><AlertCircle size={13} /> {r.problem}</span>
                              : r.exists ? <span className="text-gray-500">{updateExisting ? 'Akan dikemas kini' : 'Sudah wujud · dilangkau'}</span>
                              : <span className="inline-flex items-center gap-1 text-emerald-600"><CheckCircle2 size={13} /> Baru</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {checked.length > 200 && <p className="px-3 py-2 text-xs text-gray-500 bg-gray-50 border-t border-gray-100">Menunjukkan 200 baris pertama daripada {checked.length}.</p>}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 px-6 h-16 border-t border-gray-100 shrink-0">
          {results ? (
            <>
              <button onClick={downloadReport} className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50"><Download size={15} /> Muat turun laporan</button>
              <button onClick={onClose} className="h-10 px-5 rounded-xl bg-gray-900 text-white text-sm font-medium hover:bg-gray-800">Selesai</button>
            </>
          ) : (
            <>
              <p className="text-xs text-gray-500">
                {running ? `Mengimport ${done} / ${sending}...` : fileName ? `${sending} akan dihantar${stats.bad ? `, ${stats.bad} diabaikan` : ''}` : ''}
              </p>
              <div className="flex items-center gap-2">
                <button onClick={onClose} disabled={running} className="h-10 px-4 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-100 disabled:opacity-40">Batal</button>
                <button onClick={runImport} disabled={!fileName || running || sending === 0}
                  className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 disabled:opacity-40">
                  {running ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />}
                  {running ? 'Mengimport...' : `Import ${sending || ''} pengguna`}
                </button>
              </div>
            </>
          )}
        </div>
        {running && (
          <div className="absolute left-0 right-0 bottom-16 h-0.5 bg-gray-100">
            <div className="h-full bg-gray-900 transition" style={{ width: `${sending ? (done / sending) * 100 : 0}%` }} />
          </div>
        )}
      </div>
    </div>
  );
}
