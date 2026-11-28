import { useEffect, useMemo, useRef, useState } from 'react';
import { X, Upload, FileSpreadsheet, Download, CheckCircle2, AlertCircle, Loader2, RotateCcw } from 'lucide-react';
import { parseCsv, toCsv, downloadCsv } from '../lib/csv';
import { createPrompts, updatePrompt, ensureCategories, PromptCsvRow, PromptImportResult } from '../lib/promptImportApi';

const BATCH = 50;

const ALIASES: Record<string, string[]> = {
  id: ['id'],
  title: ['title', 'tajuk', 'prompttitle', 'name', 'nama'],
  subtitle: ['subtitle', 'subtajuk', 'description', 'penerangan'],
  content: ['content', 'prompt', 'kandungan', 'promptcontent', 'prompttext', 'text'],
  category: ['category', 'kategori'],
  tags: ['tags', 'tag', 'keywords'],
  ai_model: ['aimodel', 'model', 'modelai'],
  created_by: ['createdby', 'author', 'penulis', 'oleh'],
  is_locked: ['islocked', 'locked', 'kunci', 'dikunci'],
  image_url: ['imageurl', 'image', 'gambar', 'urlgambar', 'thumbnail', 'thumbnailurl', 'imagelink', 'img', 'photo', 'imgurl', 'picture', 'coverurl', 'cover'],
};
const norm = (s: string) => s.toLowerCase().replace(/[\s_]/g, '');
const parseBool = (v: string): boolean | null => {
  const s = v.trim().toLowerCase();
  if (['1', 'true', 'yes', 'ya', 'y', 'locked', 'kunci', 'dikunci'].includes(s)) return true;
  if (['0', 'false', 'no', 'tidak', 't', 'n', 'unlocked', 'terbuka'].includes(s)) return false;
  return null;
};

export const PROMPT_CSV_HEADERS = ['id', 'title', 'subtitle', 'content', 'category', 'tags', 'ai_model', 'created_by', 'is_locked', 'image_url'];

export function downloadPromptTemplate() {
  downloadCsv('templat-import-prompt.csv', toCsv(PROMPT_CSV_HEADERS, [
    ['', 'Nasi Lemak Studio', 'Food shot dengan cahaya lembut', 'A top-down food photo of nasi lemak on a banana leaf, soft window light, 50mm, ultra detailed', 'Food', 'nasi lemak|food|studio', 'Midjourney', 'Admin', 'no', 'https://contoh.com/nasi-lemak.jpg'],
    ['', 'Poster Jualan Raya', 'Poster promosi bertema raya', 'Create a festive Hari Raya sale poster with green and gold palette, bold headline space, 4:5', 'Marketing', 'poster|raya', 'ChatGPT', 'Admin', 'yes', 'https://contoh.com/poster-raya.jpg'],
  ]));
}

type Existing = { id: string; title: string };
type Parsed = PromptCsvRow & { problem?: string; action: 'create' | 'update' | 'skip'; matchId?: string; newCategory?: boolean; foreignId?: boolean };

export function PromptImportModal({
  open, onClose, existing, categories, onDone,
}: { open: boolean; onClose: () => void; existing: Existing[]; categories: string[]; onDone: () => void }) {
  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState<PromptCsvRow[]>([]);
  const [parseError, setParseError] = useState('');
  const [updateExisting, setUpdateExisting] = useState(true);
  const [createCats, setCreateCats] = useState(true);
  const [allowNoImage, setAllowNoImage] = useState(true);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(0);
  const [results, setResults] = useState<PromptImportResult[] | null>(null);
  const [fatal, setFatal] = useState('');
  const [drag, setDrag] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) { setFileName(''); setRows([]); setParseError(''); setResults(null); setDone(0); setFatal(''); setRunning(false); }
  }, [open]);

  const byId = useMemo(() => new Map(existing.map((p) => [p.id, p])), [existing]);
  const byTitle = useMemo(() => new Map(existing.map((p) => [p.title.trim().toLowerCase(), p])), [existing]);
  const catSet = useMemo(() => new Set(categories.map((c) => c.toLowerCase())), [categories]);

  const checked: Parsed[] = useMemo(() => {
    const seen = new Set<string>();
    return rows.map((r) => {
      const key = r.title.trim().toLowerCase();
      // Match by id first, then by title. An id that is not in this site (e.g. a file
      // exported from another copy of the site) is ignored and the row is treated as new.
      const idMatch = r.id ? byId.get(r.id) : undefined;
      const match = idMatch || byTitle.get(key);
      const foreignId = !!r.id && !idMatch;
      const newCategory = !!r.category && !catSet.has(r.category.trim().toLowerCase());
      let problem: string | undefined;
      if (!r.title.trim()) problem = 'Tajuk kosong';
      else if (!r.content.trim()) problem = 'Prompt kosong';
      else if (!r.category.trim()) problem = 'Kategori kosong';
      else if (seen.has(key)) problem = 'Tajuk berulang dalam fail';
      else if (!match && !r.image_url.trim() && !allowNoImage) problem = 'Tiada gambar (image_url)';
      else if (newCategory && !createCats) problem = `Kategori "${r.category}" tiada`;
      seen.add(key);
      const action: Parsed['action'] = problem ? 'skip' : match ? (updateExisting ? 'update' : 'skip') : 'create';
      return { ...r, problem, action, matchId: match?.id, newCategory, foreignId };
    });
  }, [rows, byId, byTitle, catSet, updateExisting, createCats, allowNoImage]);

  const stats = useMemo(() => ({
    create: checked.filter((r) => r.action === 'create').length,
    update: checked.filter((r) => r.action === 'update').length,
    exists: checked.filter((r) => !r.problem && r.matchId).length,
    bad: checked.filter((r) => r.problem).length,
    newCats: [...new Set(checked.filter((r) => !r.problem && r.newCategory).map((r) => r.category.trim()))],
    foreign: checked.filter((r) => r.foreignId && r.action === 'create').length,
    noImage: checked.filter((r) => r.action === 'create' && !r.image_url.trim()).length,
    noImageAll: checked.filter((r) => !r.matchId && !r.image_url.trim() && r.title.trim()).length,
  }), [checked]);
  const sending = stats.create + stats.update;

  function readFile(file: File) {
    setParseError(''); setResults(null); setFatal('');
    if (!/\.csv$/i.test(file.name) && file.type !== 'text/csv') { setParseError('Sila pilih fail .csv'); return; }
    if (file.size > 20 * 1024 * 1024) { setParseError('Fail terlalu besar (maks 20MB)'); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const table = parseCsv(String(reader.result || ''));
      if (table.length < 2) { setParseError('Fail kosong atau tiada baris data'); return; }
      const header = table[0].map(norm);
      const idx: Record<string, number> = {};
      for (const k of Object.keys(ALIASES)) idx[k] = header.findIndex((h) => h === norm(k) || ALIASES[k].includes(h));
      const missing = ['title', 'content', 'category'].filter((k) => idx[k] < 0);
      if (missing.length) { setParseError(`Lajur tiada: ${missing.join(', ')}. Guna templat untuk format yang betul.`); return; }
      if (table.length - 1 > 5000) { setParseError('Maksimum 5,000 prompt setiap import'); return; }
      const get = (r: string[], k: string) => (idx[k] >= 0 ? (r[idx[k]] ?? '') : '');
      // Storage path column, used when there is no image URL (e.g. a Supabase table export)
      const pathIdx = header.findIndex((h) => ['imagepath', 'storagepath', 'filepath'].includes(h));
      setRows(table.slice(1).map((r, i) => ({
        row: i + 2,
        id: get(r, 'id').trim(),
        title: get(r, 'title').trim(),
        subtitle: get(r, 'subtitle').trim(),
        content: get(r, 'content').trim(),
        category: get(r, 'category').trim(),
        tags: get(r, 'tags').split(/[|;,]/).map((t) => t.trim()).filter(Boolean),
        ai_model: get(r, 'ai_model').trim(),
        created_by: get(r, 'created_by').trim(),
        is_locked: parseBool(get(r, 'is_locked')),
        image_url: (get(r, 'image_url').trim() || (pathIdx >= 0 ? (r[pathIdx] || '').trim() : '')),
      })));
      setFileName(file.name);
    };
    reader.onerror = () => setParseError('Gagal membaca fail');
    reader.readAsText(file);
  }

  async function runImport() {
    setRunning(true); setDone(0); setFatal('');
    const out: PromptImportResult[] = checked
      .filter((r) => r.action === 'skip')
      .map((r) => ({ row: r.row, title: r.title, result: r.problem ? 'error' as const : 'skipped' as const, message: r.problem || 'Sudah wujud' }));
    try {
      if (createCats && stats.newCats.length) {
        const failed = await ensureCategories(stats.newCats);
        if (failed.length) throw new Error(`Gagal cipta kategori: ${failed.join(', ')}`);
      }
      const creates = checked.filter((r) => r.action === 'create');
      const updates = checked.filter((r) => r.action === 'update');
      let n = 0;
      for (let i = 0; i < creates.length; i += BATCH) {
        out.push(...(await createPrompts(creates.slice(i, i + BATCH))));
        n += Math.min(BATCH, creates.length - i); setDone(n);
      }
      for (let i = 0; i < updates.length; i += 5) {
        const chunk = updates.slice(i, i + 5);
        out.push(...(await Promise.all(chunk.map((r) => updatePrompt({ ...r, id: r.matchId! })))));
        n += chunk.length; setDone(n);
      }
    } catch (e) {
      setFatal((e as Error).message);
    }
    setResults(out.sort((a, b) => a.row - b.row));
    setRunning(false);
    if (out.some((r) => r.result === 'created' || r.result === 'updated')) onDone();
  }

  function downloadReport() {
    if (!results) return;
    const label = { created: 'Dicipta', updated: 'Dikemas kini', skipped: 'Dilangkau', error: 'Gagal' } as const;
    downloadCsv(`laporan-import-prompt-${new Date().toISOString().slice(0, 10)}.csv`,
      toCsv(['baris', 'tajuk', 'keputusan', 'nota'], results.map((r) => [r.row, r.title, label[r.result], r.message || ''])));
  }

  if (!open) return null;
  const count = (k: PromptImportResult['result']) => results?.filter((r) => r.result === k).length || 0;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => !running && onClose()} />
      <div className="relative w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl bg-white border border-gray-100 shadow-2xl">
        <div className="flex items-center justify-between px-6 h-16 border-b border-gray-100 shrink-0">
          <div>
            <h2 className="text-base font-semibold text-gray-900">Import prompt</h2>
            <p className="text-xs text-gray-500">Tambah atau kemas kini banyak prompt sekali gus dari fail CSV.</p>
          </div>
          <button onClick={onClose} disabled={running} className="w-9 h-9 rounded-xl flex items-center justify-center text-gray-400 hover:text-gray-900 hover:bg-gray-100 disabled:opacity-40" aria-label="Tutup"><X size={18} /></button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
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
              {results.some((r) => r.message) && (
                <div className="rounded-xl border border-gray-100 overflow-hidden">
                  <div className="max-h-56 overflow-y-auto divide-y divide-gray-100">
                    {results.filter((r) => r.message).map((r) => (
                      <div key={`${r.row}-${r.title}`} className="flex items-center gap-3 px-3.5 py-2 text-[13px]">
                        <span className="w-12 text-gray-400 tabular-nums">#{r.row}</span>
                        <span className="flex-1 truncate text-gray-900">{r.title || '—'}</span>
                        <span className={r.result === 'error' ? 'text-red-600' : 'text-gray-500'}>{r.message}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : !fileName ? (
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
                <p className="text-xs text-gray-500 mt-1">Maks 5,000 prompt · 20MB</p>
                <input ref={inputRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) readFile(f); e.target.value = ''; }} />
              </div>
              {parseError && <div className="mt-3 rounded-xl bg-red-50 border border-red-100 px-3.5 py-2.5 text-[13px] text-red-700">{parseError}</div>}
              <div className="mt-5 rounded-xl border border-gray-100 bg-gray-50 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-gray-900">Format fail</p>
                    <p className="text-[13px] text-gray-500 mt-0.5">Wajib: <b>title</b>, <b>content</b> dan <b>category</b>. <b>image_url</b> disyorkan untuk prompt baru.</p>
                    <ul className="text-[12px] text-gray-500 mt-2 space-y-0.5 list-disc pl-4">
                      <li><b>id</b>: biar kosong untuk prompt baru. Isi (dari fail muat turun) untuk kemas kini prompt sedia ada</li>
                      <li><b>tags</b>: pisahkan dengan <code>|</code>, contoh <code>food|studio</code></li>
                      <li><b>is_locked</b>: yes / no · <b>image_url</b>: pautan gambar https://</li>
                      <li>Tip: muat turun CSV dahulu, edit dalam Excel, kemudian import semula</li>
                    </ul>
                  </div>
                  <button onClick={downloadPromptTemplate} className="shrink-0 inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-gray-200 bg-white text-[13px] font-medium text-gray-700 hover:bg-gray-50">
                    <Download size={14} /> Muat turun templat CSV
                  </button>
                </div>
              </div>
            </div>
          ) : (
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
                <div className="rounded-xl border border-gray-100 bg-gray-50 px-4 py-3"><p className="text-xl font-semibold text-emerald-600 tabular-nums">{stats.create}</p><p className="text-xs text-gray-500">Prompt baru</p></div>
                <div className="rounded-xl border border-gray-100 bg-gray-50 px-4 py-3"><p className="text-xl font-semibold text-gray-900 tabular-nums">{stats.exists}</p><p className="text-xs text-gray-500">Sudah wujud</p></div>
                <div className="rounded-xl border border-gray-100 bg-gray-50 px-4 py-3"><p className={`text-xl font-semibold tabular-nums ${stats.bad ? 'text-red-600' : 'text-gray-900'}`}>{stats.bad}</p><p className="text-xs text-gray-500">Ada masalah</p></div>
              </div>

              {stats.noImageAll > 0 && (
                <label className="mb-4 flex items-start gap-3 rounded-xl bg-amber-50 border border-amber-100 px-3.5 py-2.5 text-[13px] text-amber-800 cursor-pointer">
                  <input type="checkbox" disabled={running} checked={allowNoImage} onChange={(e) => setAllowNoImage(e.target.checked)} className="mt-0.5 w-4 h-4 accent-gray-900" />
                  <span>{stats.noImageAll} prompt baru tiada gambar. Import juga tanpa gambar (boleh tambah gambar kemudian melalui Edit).</span>
                </label>
              )}
              {stats.foreign > 0 && (
                <div className="mb-4 rounded-xl bg-amber-50 border border-amber-100 px-3.5 py-2.5 text-[13px] text-amber-800">
                  {stats.foreign} baris ada ID yang tiada dalam laman ini (mungkin dieksport dari laman lain). Ia akan dicipta sebagai prompt baru.
                </div>
              )}
              <div className="flex flex-col sm:flex-row gap-3 mb-4">
                <label className="flex-1 rounded-xl border border-gray-100 p-3 flex items-start gap-3 cursor-pointer">
                  <input type="checkbox" disabled={running} checked={updateExisting} onChange={(e) => setUpdateExisting(e.target.checked)} className="mt-0.5 w-4 h-4 accent-gray-900" />
                  <span>
                    <span className="block text-[13px] font-medium text-gray-900">Kemas kini prompt sedia ada</span>
                    <span className="block text-[12px] text-gray-500">Padan ikut id atau tajuk. Jika tidak, ia dilangkau.</span>
                  </span>
                </label>
                <label className="flex-1 rounded-xl border border-gray-100 p-3 flex items-start gap-3 cursor-pointer">
                  <input type="checkbox" disabled={running} checked={createCats} onChange={(e) => setCreateCats(e.target.checked)} className="mt-0.5 w-4 h-4 accent-gray-900" />
                  <span>
                    <span className="block text-[13px] font-medium text-gray-900">Cipta kategori baru</span>
                    <span className="block text-[12px] text-gray-500">{stats.newCats.length ? `Akan dicipta: ${stats.newCats.join(', ')}` : 'Semua kategori dalam fail sudah wujud.'}</span>
                  </span>
                </label>
              </div>

              <div className="rounded-xl border border-gray-100 overflow-hidden">
                <div className="max-h-64 overflow-auto">
                  <table className="w-full text-[13px]">
                    <thead className="bg-gray-50 text-gray-500 sticky top-0">
                      <tr>
                        <th className="text-left font-medium px-3 py-2 w-12">#</th>
                        <th className="text-left font-medium px-3 py-2">Tajuk</th>
                        <th className="text-left font-medium px-3 py-2">Kategori</th>
                        <th className="text-left font-medium px-3 py-2">Semakan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {checked.slice(0, 200).map((r) => (
                        <tr key={r.row}>
                          <td className="px-3 py-2 text-gray-400 tabular-nums">{r.row}</td>
                          <td className="px-3 py-2 text-gray-900 truncate max-w-[260px]">{r.title || '—'}</td>
                          <td className="px-3 py-2 text-gray-700">{r.category || '—'}{r.newCategory && !r.problem && <span className="ml-1.5 text-[11px] text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">baru</span>}</td>
                          <td className="px-3 py-2">
                            {r.problem ? <span className="inline-flex items-center gap-1 text-red-600"><AlertCircle size={13} /> {r.problem}</span>
                              : r.action === 'update' ? <span className="text-gray-700">Akan dikemas kini</span>
                              : r.action === 'skip' ? <span className="text-gray-500">Sudah wujud · dilangkau</span>
                              : <span className="inline-flex items-center gap-1 text-emerald-600"><CheckCircle2 size={13} /> Baru{!r.image_url.trim() && <span className="text-amber-600 font-normal">· tiada gambar</span>}{r.foreignId && <span className="text-gray-400 font-normal">· ID lain diabaikan</span>}</span>}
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
              <p className="text-xs text-gray-500">{running ? `Memproses ${done} / ${sending}...` : fileName ? `${stats.create} baru, ${stats.update} kemas kini${stats.bad ? `, ${stats.bad} diabaikan` : ''}` : ''}</p>
              <div className="flex items-center gap-2">
                <button onClick={onClose} disabled={running} className="h-10 px-4 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-100 disabled:opacity-40">Batal</button>
                <button onClick={runImport} disabled={!fileName || running || sending === 0}
                  className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 disabled:opacity-40">
                  {running ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />}
                  {running ? 'Mengimport...' : `Import ${sending || ''} prompt`}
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
