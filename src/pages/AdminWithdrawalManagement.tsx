import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Wallet, Clock, CheckCircle2, XCircle, Search, Copy, Check, X, Loader2,
  Landmark, Users, Sparkles, BadgeCheck, Download, AlertCircle, Phone, Mail,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { verifyAdminSession, getStoredSessionToken } from '../lib/adminAuth';
import { AdminLayout } from '../components/AdminLayout';
import { toCsv, downloadCsv } from '../lib/csv';

type Kind = 'affiliate' | 'contributor';
type Status = 'pending' | 'approved' | 'completed' | 'rejected';

interface Withdrawal {
  id: string;
  kind: Kind;
  user_id: string;
  user_name: string;
  user_email: string;
  user_phone: string;
  amount: number;
  status: Status;
  payment_method: string;
  bank_name: string;
  bank_account_number: string;
  bank_account_name: string;
  account_details: string;
  notes: string | null;
  admin_notes: string | null;
  created_at: string;
  processed_at: string | null;
}

const STATUS_META: Record<Status, { label: string; chip: string; icon: typeof Clock }> = {
  pending: { label: 'Menunggu', chip: 'bg-amber-50 text-amber-700', icon: Clock },
  approved: { label: 'Diluluskan', chip: 'bg-gray-100 text-gray-800', icon: BadgeCheck },
  completed: { label: 'Dibayar', chip: 'bg-emerald-50 text-emerald-700', icon: CheckCircle2 },
  rejected: { label: 'Ditolak', chip: 'bg-red-50 text-red-600', icon: XCircle },
};

const rm = (n: number) => `RM${(Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtDate = (d?: string | null) => (d ? new Date(d).toLocaleDateString('ms-MY', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const fmtDateTime = (d?: string | null) => (d ? new Date(d).toLocaleString('ms-MY', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
const normStatus = (s: string): Status => (s === 'paid' ? 'completed' : (['pending', 'approved', 'completed', 'rejected'].includes(s) ? s : 'pending') as Status);

/* Load both lists. Uses the unified RPC; falls back to the two older ones if it is not installed yet. */
async function loadAll(token: string): Promise<Withdrawal[]> {
  const { data, error } = await supabase.rpc('admin_get_withdrawals', { p_session_token: token });
  if (!error && Array.isArray(data)) {
    return (data as Withdrawal[]).map((w) => ({ ...w, amount: Number(w.amount) || 0, status: normStatus(w.status) }));
  }
  const [a, c] = await Promise.all([
    supabase.rpc('admin_get_affiliate_withdrawals_v2', { p_session_token: token }),
    supabase.rpc('admin_get_contributor_withdrawals', { p_session_token: token }),
  ]);
  if (a.error && c.error) throw a.error;
  const aff = ((a.data as Record<string, unknown>[]) || []).map((r) => ({
    id: String(r.id), kind: 'affiliate' as const, user_id: String(r.affiliate_id || ''),
    user_name: String(r.affiliate_name || ''), user_email: String(r.affiliate_email || ''), user_phone: '',
    amount: Number(r.amount) || 0, status: normStatus(String(r.status)), payment_method: String(r.payment_method || 'bank_transfer'),
    bank_name: String(r.bank_name || ''), bank_account_number: String(r.bank_account_number || ''), bank_account_name: String(r.bank_account_name || ''),
    account_details: '', notes: (r.notes as string) || null, admin_notes: (r.admin_notes as string) || null,
    created_at: String(r.created_at), processed_at: (r.processed_at as string) || null,
  }));
  const con = ((c.data as Record<string, unknown>[]) || []).map((r) => ({
    id: String(r.id), kind: 'contributor' as const, user_id: String(r.contributor_id || ''),
    user_name: String(r.user_name || ''), user_email: String(r.user_email || ''), user_phone: '',
    amount: Number(r.amount) || 0, status: normStatus(String(r.status)), payment_method: String(r.payment_method || 'bank_transfer'),
    bank_name: String(r.bank_name || ''), bank_account_number: String(r.bank_account_number || ''), bank_account_name: String(r.bank_account_name || ''),
    account_details: String(r.account_details || ''), notes: (r.notes as string) || null, admin_notes: (r.admin_notes as string) || null,
    created_at: String(r.created_at), processed_at: (r.processed_at as string) || null,
  }));
  return [...aff, ...con].sort((x, y) => +new Date(y.created_at) - +new Date(x.created_at));
}

async function processOne(token: string, w: Withdrawal, status: Exclude<Status, 'pending'>, notes: string) {
  const { data, error } = await supabase.rpc('admin_process_withdrawal', {
    p_session_token: token, p_kind: w.kind, p_request_id: w.id, p_status: status, p_admin_notes: notes || null,
  });
  if (error && /function|not find|does not exist|PGRST202/i.test(`${error.message} ${error.code}`)) {
    // Older database: use the per-type functions
    const fn = w.kind === 'affiliate' ? 'admin_process_affiliate_withdrawal' : 'admin_process_contributor_withdrawal';
    const res = await supabase.rpc(fn, { p_request_id: w.id, p_status: status, p_admin_notes: notes || null, p_session_token: token });
    if (res.error) throw res.error;
    const r = typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
    if (r && r.success === false) throw new Error(r.error || 'Gagal memproses');
    return;
  }
  if (error) throw error;
  const r = typeof data === 'string' ? JSON.parse(data) : data;
  if (r && r.success === false) throw new Error(r.error || 'Gagal memproses');
}

function CopyBtn({ value }: { value: string }) {
  const [done, setDone] = useState(false);
  if (!value) return null;
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); navigator.clipboard?.writeText(value); setDone(true); setTimeout(() => setDone(false), 1200); }}
      className="w-7 h-7 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-900 hover:bg-gray-100"
      aria-label="Salin"
    >
      {done ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
    </button>
  );
}

function KindChip({ kind }: { kind: Kind }) {
  return kind === 'affiliate'
    ? <span className="inline-flex items-center gap-1 text-[11px] font-medium text-gray-700 bg-gray-100 px-2 py-0.5 rounded-full"><Users size={11} /> Affiliate</span>
    : <span className="inline-flex items-center gap-1 text-[11px] font-medium text-gray-700 bg-gray-100 px-2 py-0.5 rounded-full"><Sparkles size={11} /> Contributor</span>;
}

function StatusChip({ status }: { status: Status }) {
  const m = STATUS_META[status];
  const Icon = m.icon;
  return <span className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full ${m.chip}`}><Icon size={11} /> {m.label}</span>;
}

/* Side panel with full details and the actions */
function WithdrawalPanel({
  w, onClose, onAction, busy,
}: {
  w: Withdrawal;
  onClose: () => void;
  onAction: (status: Exclude<Status, 'pending'>, notes: string) => void;
  busy: boolean;
}) {
  const [notes, setNotes] = useState('');
  const [rejecting, setRejecting] = useState(false);
  const open = w.status === 'pending' || w.status === 'approved';
  const hasBank = !!(w.bank_name || w.bank_account_number || w.bank_account_name);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  return (
    <div className="fixed inset-0 z-[70] flex justify-end">
      <div className="absolute inset-0 bg-black/30 backdrop-blur-[2px]" onClick={() => !busy && onClose()} />
      <aside className="relative w-full max-w-md h-full bg-white border-l border-gray-100 shadow-2xl flex flex-col">
        <div className="flex items-center justify-between px-6 h-16 border-b border-gray-100 shrink-0">
          <div className="flex items-center gap-2"><KindChip kind={w.kind} /><StatusChip status={w.status} /></div>
          <button onClick={onClose} disabled={busy} aria-label="Tutup" className="w-9 h-9 rounded-xl flex items-center justify-center text-gray-400 hover:text-gray-900 hover:bg-gray-100 disabled:opacity-40"><X size={18} /></button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          <div>
            <p className="text-xs text-gray-500">Jumlah dimohon</p>
            <p className="text-3xl font-semibold text-gray-900 tracking-tight tabular-nums">{rm(w.amount)}</p>
            <p className="text-xs text-gray-500 mt-1">Dimohon {fmtDateTime(w.created_at)}{w.processed_at ? ` · Diproses ${fmtDateTime(w.processed_at)}` : ''}</p>
          </div>

          <section className="rounded-2xl border border-gray-100 p-4">
            <p className="text-[11px] font-medium uppercase tracking-wide text-gray-400 mb-2">Pemohon</p>
            <p className="text-sm font-semibold text-gray-900">{w.user_name || 'Tanpa nama'}</p>
            {w.user_email && <p className="flex items-center gap-1.5 text-[13px] text-gray-600 mt-1"><Mail size={13} className="text-gray-400" /> {w.user_email} <CopyBtn value={w.user_email} /></p>}
            {w.user_phone && <p className="flex items-center gap-1.5 text-[13px] text-gray-600"><Phone size={13} className="text-gray-400" /> {w.user_phone} <CopyBtn value={w.user_phone} /></p>}
          </section>

          <section className={`rounded-2xl border p-4 ${hasBank ? 'border-gray-100' : 'border-amber-200 bg-amber-50'}`}>
            <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-gray-400 mb-2"><Landmark size={12} /> Akaun bank</p>
            {hasBank ? (
              <dl className="space-y-1.5 text-sm">
                {[['Bank', w.bank_name], ['No. akaun', w.bank_account_number], ['Nama pemegang', w.bank_account_name]].map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between gap-3">
                    <dt className="text-gray-500 text-[13px]">{k}</dt>
                    <dd className="flex items-center gap-1 font-medium text-gray-900 text-right">{v || '—'} <CopyBtn value={v} /></dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="flex items-start gap-2 text-[13px] text-amber-800"><AlertCircle size={15} className="shrink-0 mt-0.5" /> Pengguna belum isi butiran bank. Hubungi mereka sebelum membuat bayaran.</p>
            )}
            {w.account_details && <p className="mt-2 text-[13px] text-gray-600 whitespace-pre-line">{w.account_details}</p>}
          </section>

          {w.notes && (
            <section>
              <p className="text-[11px] font-medium uppercase tracking-wide text-gray-400 mb-1">Nota pengguna</p>
              <p className="text-sm text-gray-700 whitespace-pre-line">{w.notes}</p>
            </section>
          )}
          {w.admin_notes && (
            <section>
              <p className="text-[11px] font-medium uppercase tracking-wide text-gray-400 mb-1">Nota admin</p>
              <p className="text-sm text-gray-700 whitespace-pre-line">{w.admin_notes}</p>
            </section>
          )}

          {open && (
            <section>
              <label className="block text-[13px] font-medium text-gray-700 mb-1.5">
                {rejecting ? 'Sebab tolak (dihantar kepada pengguna)' : 'Nota / no. rujukan bayaran (pilihan)'}
              </label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
                placeholder={rejecting ? 'cth. Butiran bank tidak lengkap' : 'cth. DuitNow ref 123456'}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 bg-white text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-gray-900/10 focus:border-gray-400 resize-none"
              />
            </section>
          )}
        </div>

        {open && (
          <div className="shrink-0 border-t border-gray-100 p-4 space-y-2">
            {rejecting ? (
              <div className="flex gap-2">
                <button onClick={() => setRejecting(false)} disabled={busy} className="flex-1 h-11 rounded-xl border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50">Batal</button>
                <button onClick={() => onAction('rejected', notes)} disabled={busy || !notes.trim()} className="flex-1 inline-flex items-center justify-center gap-2 h-11 rounded-xl bg-red-600 text-white text-sm font-semibold hover:bg-red-700 disabled:opacity-40">
                  {busy && <Loader2 size={15} className="animate-spin" />} Tolak permohonan
                </button>
              </div>
            ) : (
              <>
                <button onClick={() => onAction('completed', notes)} disabled={busy} className="w-full inline-flex items-center justify-center gap-2 h-11 rounded-xl bg-gray-900 text-white text-sm font-semibold hover:bg-gray-800 disabled:opacity-40">
                  {busy ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={16} />} Tanda sudah dibayar
                </button>
                <div className="flex gap-2">
                  {w.status === 'pending' && (
                    <button onClick={() => onAction('approved', notes)} disabled={busy} className="flex-1 inline-flex items-center justify-center gap-1.5 h-10 rounded-xl border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-40">
                      <BadgeCheck size={15} /> Lulus dahulu
                    </button>
                  )}
                  <button onClick={() => setRejecting(true)} disabled={busy} className="flex-1 inline-flex items-center justify-center gap-1.5 h-10 rounded-xl border border-gray-200 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-40">
                    <XCircle size={15} /> Tolak
                  </button>
                </div>
                <p className="text-[11px] text-gray-400 text-center">"Tanda sudah dibayar" pindahkan jumlah ke baki dibayar pengguna.</p>
              </>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}

export default function AdminWithdrawalManagement() {
  const navigate = useNavigate();
  const [items, setItems] = useState<Withdrawal[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [kind, setKind] = useState<'all' | Kind>('all');
  const [status, setStatus] = useState<'all' | Status>('pending');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Withdrawal | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);

  const showToast = (text: string, tone: 'ok' | 'err' = 'ok') => { setToast({ text, tone }); setTimeout(() => setToast(null), 3000); };

  async function refresh() {
    const token = getStoredSessionToken();
    if (!token) { navigate('/admin/login'); return; }
    setLoading(true);
    try {
      setItems(await loadAll(token));
      setLoadError('');
    } catch (e) {
      setLoadError((e as Error).message || 'Gagal memuatkan permohonan');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    verifyAdminSession().then((ok) => (ok ? refresh() : navigate('/admin/login')));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function act(w: Withdrawal, next: Exclude<Status, 'pending'>, notes: string) {
    const token = getStoredSessionToken();
    if (!token) return;
    setBusy(true);
    try {
      await processOne(token, w, next, notes);
      setItems((prev) => prev.map((x) => (x.id === w.id && x.kind === w.kind
        ? { ...x, status: next, admin_notes: notes || x.admin_notes, processed_at: new Date().toISOString() } : x)));
      setSelected(null);
      showToast(next === 'completed' ? `${rm(w.amount)} ditanda dibayar` : next === 'approved' ? 'Permohonan diluluskan' : 'Permohonan ditolak');
    } catch (e) {
      showToast((e as Error).message || 'Gagal memproses', 'err');
    } finally {
      setBusy(false);
    }
  }

  const byKind = useMemo(() => (kind === 'all' ? items : items.filter((w) => w.kind === kind)), [items, kind]);

  const stats = useMemo(() => {
    const sum = (list: Withdrawal[]) => list.reduce((s, w) => s + w.amount, 0);
    const pending = byKind.filter((w) => w.status === 'pending');
    const approved = byKind.filter((w) => w.status === 'approved');
    const now = new Date();
    const paidMonth = byKind.filter((w) => w.status === 'completed' && w.processed_at && new Date(w.processed_at).getMonth() === now.getMonth() && new Date(w.processed_at).getFullYear() === now.getFullYear());
    const paidAll = byKind.filter((w) => w.status === 'completed');
    return {
      pending: { n: pending.length, amt: sum(pending) },
      approved: { n: approved.length, amt: sum(approved) },
      paidMonth: { n: paidMonth.length, amt: sum(paidMonth) },
      paidAll: { n: paidAll.length, amt: sum(paidAll) },
    };
  }, [byKind]);

  const counts = useMemo(() => ({
    all: byKind.length,
    pending: byKind.filter((w) => w.status === 'pending').length,
    approved: byKind.filter((w) => w.status === 'approved').length,
    completed: byKind.filter((w) => w.status === 'completed').length,
    rejected: byKind.filter((w) => w.status === 'rejected').length,
  }), [byKind]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return byKind
      .filter((w) => status === 'all' || w.status === status)
      .filter((w) => !q || [w.user_name, w.user_email, w.bank_account_number, w.bank_name].some((v) => (v || '').toLowerCase().includes(q)));
  }, [byKind, status, query]);

  function exportCsv() {
    downloadCsv(`pengeluaran-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(
      ['jenis', 'nama', 'emel', 'telefon', 'jumlah', 'status', 'bank', 'no_akaun', 'nama_pemegang', 'tarikh_mohon', 'tarikh_proses', 'nota_admin'],
      visible.map((w) => [w.kind, w.user_name, w.user_email, w.user_phone, w.amount.toFixed(2), STATUS_META[w.status].label, w.bank_name, w.bank_account_number, w.bank_account_name, fmtDate(w.created_at), fmtDate(w.processed_at), w.admin_notes || '']),
    ));
  }

  const KPIS = [
    { key: 'pending' as const, label: 'Menunggu', v: stats.pending, icon: Clock, accent: 'text-amber-600' },
    { key: 'approved' as const, label: 'Diluluskan, belum bayar', v: stats.approved, icon: BadgeCheck, accent: 'text-gray-500' },
    { key: 'completed' as const, label: 'Dibayar bulan ini', v: stats.paidMonth, icon: CheckCircle2, accent: 'text-emerald-600' },
    { key: 'completed' as const, label: 'Jumlah dibayar', v: stats.paidAll, icon: Wallet, accent: 'text-gray-400' },
  ];

  return (
    <AdminLayout title="Pengeluaran wang" breadcrumb="Operasi" onRefresh={refresh} refreshing={loading}>
      <div className="max-w-6xl mx-auto">
        {toast && (
          <div className={`fixed top-4 right-4 z-[80] rounded-xl px-4 py-2.5 text-sm font-medium shadow-lg ${toast.tone === 'ok' ? 'bg-gray-900 text-white' : 'bg-red-600 text-white'}`}>{toast.text}</div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 mb-5">
          <div>
            <h1 className="text-2xl font-semibold text-gray-900 tracking-tight">Pengeluaran wang</h1>
            <p className="text-sm text-gray-500 mt-0.5">Semak, bayar dan rekod permohonan pengeluaran affiliate dan contributor.</p>
          </div>
          <button onClick={exportCsv} disabled={!visible.length} className="inline-flex items-center gap-2 h-10 px-3.5 rounded-xl border border-gray-200 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-40 self-start sm:self-auto">
            <Download size={16} /> Muat turun CSV
          </button>
        </div>

        {loadError && (
          <div className="mb-4 rounded-xl bg-red-50 border border-red-100 px-4 py-3 text-sm text-red-700 flex items-start gap-2"><AlertCircle size={16} className="shrink-0 mt-0.5" /> {loadError}</div>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
          {KPIS.map((k, i) => {
            const Icon = k.icon;
            const active = i < 3 && status === k.key;
            return (
              <button
                key={k.label}
                onClick={() => setStatus(k.key)}
                className={`text-left rounded-2xl bg-white border p-4 transition-colors ${active ? 'border-gray-900' : 'border-gray-100 hover:border-gray-200'}`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[13px] text-gray-500">{k.label}</span>
                  <Icon size={16} className={k.accent} />
                </div>
                <p className="text-2xl font-semibold text-gray-900 tabular-nums">{rm(k.v.amt)}</p>
                <p className="text-xs text-gray-500 mt-0.5">{k.v.n} permohonan</p>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col lg:flex-row gap-3 mb-4">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari nama, emel atau no. akaun..." className="w-full h-10 pl-10 pr-3 rounded-xl border border-gray-200 bg-white text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-gray-900/10 focus:border-gray-400" />
          </div>
          <div className="inline-flex bg-gray-100 p-1 rounded-xl self-start">
            {([['all', 'Semua'], ['affiliate', 'Affiliate'], ['contributor', 'Contributor']] as const).map(([v, l]) => (
              <button key={v} onClick={() => setKind(v)} className={`h-8 px-3 rounded-lg text-[13px] font-medium ${kind === v ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-900'}`}>{l}</button>
            ))}
          </div>
        </div>

        <div className="flex gap-1.5 flex-wrap mb-4">
          {([['pending', 'Menunggu'], ['approved', 'Diluluskan'], ['completed', 'Dibayar'], ['rejected', 'Ditolak'], ['all', 'Semua']] as const).map(([v, l]) => (
            <button key={v} onClick={() => setStatus(v)} className={`h-8 px-3 rounded-full text-[13px] border transition-colors ${status === v ? 'bg-gray-900 border-gray-900 text-white' : 'bg-white border-gray-200 text-gray-600 hover:border-gray-300'}`}>
              {l} <span className={status === v ? 'text-white/70' : 'text-gray-400'}>{counts[v]}</span>
            </button>
          ))}
        </div>

        <div className="rounded-2xl bg-white border border-gray-100 overflow-hidden">
          {loading ? (
            <div className="py-16 flex items-center justify-center text-gray-400"><Loader2 size={20} className="animate-spin" /></div>
          ) : visible.length === 0 ? (
            <div className="py-16 text-center">
              <span className="w-12 h-12 rounded-2xl bg-gray-100 text-gray-400 flex items-center justify-center mx-auto mb-3"><Wallet size={20} /></span>
              <p className="text-sm font-medium text-gray-900">{status === 'pending' ? 'Tiada permohonan menunggu' : 'Tiada permohonan'}</p>
              <p className="text-xs text-gray-500 mt-0.5">{status === 'pending' ? 'Semua permohonan sudah diproses.' : 'Cuba tapisan lain.'}</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {visible.map((w) => {
                const hasBank = !!(w.bank_name || w.bank_account_number);
                const open = w.status === 'pending' || w.status === 'approved';
                return (
                  <div key={`${w.kind}-${w.id}`} role="button" tabIndex={0} onClick={() => setSelected(w)} onKeyDown={(e) => { if (e.key === 'Enter') setSelected(w); }}
                    className="flex items-center gap-4 px-4 sm:px-5 py-3.5 hover:bg-gray-50 cursor-pointer">
                    <span className="w-9 h-9 rounded-full bg-gray-100 text-gray-700 flex items-center justify-center text-sm font-semibold shrink-0">
                      {(w.user_name || w.user_email || '?').charAt(0).toUpperCase()}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-medium text-gray-900 truncate">{w.user_name || 'Tanpa nama'}</p>
                        <KindChip kind={w.kind} />
                      </div>
                      <p className="text-xs text-gray-500 truncate">
                        {hasBank ? `${w.bank_name || 'Bank'} · ${w.bank_account_number || '—'}` : <span className="text-amber-600">Tiada butiran bank</span>}
                        <span className="hidden sm:inline"> · {fmtDate(w.created_at)}</span>
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-semibold text-gray-900 tabular-nums">{rm(w.amount)}</p>
                      <div className="mt-0.5"><StatusChip status={w.status} /></div>
                    </div>
                    {open && (
                      <button
                        onClick={(e) => { e.stopPropagation(); setSelected(w); }}
                        className="hidden md:inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-gray-900 text-white text-[13px] font-medium hover:bg-gray-800 shrink-0"
                      >
                        Proses
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {selected && (
        <WithdrawalPanel w={selected} busy={busy} onClose={() => setSelected(null)} onAction={(s, n) => act(selected, s, n)} />
      )}
    </AdminLayout>
  );
}
