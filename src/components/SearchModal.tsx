import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { Search, X, Lock, ArrowRight, Clock, Hash } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { fetchCategories, PROMPT_CATEGORIES_FALLBACK } from '../config/categories';
import { requestCategory } from '../lib/categoryBus';
import {
  onOpenSearch, getRecentPromptIds, clearRecentPrompts, applySearchToGallery, recordRecentPrompt,
} from '../lib/searchBus';

import { tr, trf } from '../lib/i18n';
type SearchPrompt = {
  id: string;
  title: string;
  subtitle?: string | null;
  content?: string;
  category: string;
  tags?: string[] | null;
  image_url?: string | null;
  is_locked?: boolean;
  copy_count?: number;
};

let cache: SearchPrompt[] | null = null;

async function loadPrompts(): Promise<SearchPrompt[]> {
  if (cache) return cache;
  const { data } = await supabase
    .from('prompts')
    .select('id,title,subtitle,content,category,tags,image_url,is_locked,copy_count')
    .order('created_at', { ascending: false });
  cache = (data as SearchPrompt[]) || [];
  return cache;
}

interface SearchModalProps {
  /** Called before navigating to Home so the gallery tab is shown. */
  onGoHome: () => void;
}

export function SearchModal({ onGoHome }: SearchModalProps) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [prompts, setPrompts] = useState<SearchPrompt[]>(cache || []);
  const [loading, setLoading] = useState(false);
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [categories, setCategories] = useState<string[]>([...PROMPT_CATEGORIES_FALLBACK]);
  const inputRef = useRef<HTMLInputElement>(null);

  // open triggers: event + Cmd/Ctrl+K
  useEffect(() => onOpenSearch(() => setOpen(true)), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // on open: load data, focus, lock background scroll
  useEffect(() => {
    if (!open) return;
    setRecentIds(getRecentPromptIds());
    if (!cache) {
      setLoading(true);
      loadPrompts().then((p) => { setPrompts(p); setLoading(false); }).catch(() => setLoading(false));
    }
    fetchCategories().then((c) => { if (c && c.length) setCategories(c); }).catch(() => {});
    const t = setTimeout(() => inputRef.current?.focus(), 30);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => { clearTimeout(t); window.removeEventListener('keydown', onKey); };
  }, [open]);

  const close = () => { setOpen(false); setQuery(''); };

  const recent = useMemo(
    () => recentIds.map((id) => prompts.find((p) => p.id === id)).filter(Boolean) as SearchPrompt[],
    [recentIds, prompts],
  );

  const popular = useMemo(
    () => [...prompts].sort((a, b) => (b.copy_count || 0) - (a.copy_count || 0)).slice(0, 8),
    [prompts],
  );

  const activeCats = useMemo(() => {
    const present = new Set(prompts.map((p) => p.category));
    return categories.filter((c) => present.has(c));
  }, [categories, prompts]);

  const q = query.trim().toLowerCase();
  const results = useMemo(() => {
    if (!q) return [];
    const words = q.split(/\s+/);
    return prompts
      .map((p) => {
        const title = p.title.toLowerCase();
        const hay = [p.title, p.subtitle, p.category, ...(p.tags || []), p.content].join(' ').toLowerCase();
        if (!words.every((w) => hay.includes(w))) return null;
        const score = (title.startsWith(q) ? 3 : 0) + (title.includes(q) ? 2 : 0) + (p.category.toLowerCase() === q ? 2 : 0);
        return { p, score };
      })
      .filter(Boolean)
      .sort((a, b) => b!.score - a!.score)
      .map((r) => r!.p);
  }, [q, prompts]);

  const matchingCats = q ? activeCats.filter((c) => c.toLowerCase().includes(q)) : [];

  const openPrompt = (p: SearchPrompt) => {
    recordRecentPrompt(p.id);
    close();
    navigate(`/prompt/${p.id}`);
  };

  const pickCategory = (cat: string) => {
    close();
    onGoHome();
    requestCategory(cat);
  };

  const showAllInGallery = () => {
    const value = query.trim();
    close();
    onGoHome();
    requestCategory('All');
    applySearchToGallery(value);
  };

  if (!open) return null;

  const Tile = ({ p }: { p: SearchPrompt }) => (
    <button
      onClick={() => openPrompt(p)}
      className="group relative aspect-square rounded-xl overflow-hidden bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-900"
      title={p.title}
    >
      {p.image_url ? (
        <img src={p.image_url} alt={p.title} loading="lazy" className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-105" />
      ) : (
        <span className="absolute inset-0 flex items-center justify-center p-2 text-xs text-gray-500 text-center">{p.title}</span>
      )}
      <span className="absolute inset-x-0 bottom-0 p-2 pt-6 bg-gradient-to-t from-black/70 to-transparent text-left text-[11px] font-medium text-white line-clamp-1 opacity-0 group-hover:opacity-100 transition-opacity">
        {p.title}
      </span>
      {p.is_locked && (
        <span className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/50 flex items-center justify-center">
          <Lock size={11} className="text-white" />
        </span>
      )}
    </button>
  );

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-start justify-center sm:pt-[12vh]" role="dialog" aria-modal="true" aria-label={tr('Cari prompt')}>
      <div className="absolute inset-0 bg-white/40 backdrop-blur-xl" onClick={close} />

      <div className="relative w-full h-full sm:h-auto sm:max-h-[72vh] sm:max-w-3xl sm:mx-4 flex flex-col bg-white sm:rounded-2xl shadow-[0_24px_80px_rgba(0,0,0,0.18)] sm:border border-gray-100 overflow-hidden">
        {/* input */}
        <div className="flex items-center gap-3 px-4 sm:px-5 h-16 border-b border-gray-100 shrink-0">
          <Search size={20} className="text-gray-400 shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && q) showAllInGallery(); }}
            placeholder={tr('Cari prompt, kategori atau tag...')}
            className="flex-1 min-w-0 bg-transparent text-base sm:text-lg text-gray-900 placeholder-gray-400 outline-none"
            autoComplete="off"
            spellCheck={false}
          />
          {query && (
            <button onClick={() => { setQuery(''); inputRef.current?.focus(); }} className="text-xs text-gray-400 hover:text-gray-700 px-2">
              {tr('Kosongkan')}
            </button>
          )}
          <span className="hidden sm:inline-flex items-center h-6 px-1.5 rounded-md border border-gray-200 text-[11px] text-gray-400">Esc</span>
          <button onClick={close} className="w-9 h-9 -mr-1 rounded-full flex items-center justify-center text-gray-500 hover:bg-gray-100" aria-label={tr('Tutup carian')}>
            <X size={18} />
          </button>
        </div>

        {/* body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-5 space-y-6">
          {loading && prompts.length === 0 ? (
            <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
              {Array.from({ length: 7 }).map((_, i) => <div key={i} className="aspect-square rounded-xl bg-gray-100 animate-pulse" />)}
            </div>
          ) : q ? (
            <>
              {matchingCats.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {matchingCats.map((c) => (
                    <button key={c} onClick={() => pickCategory(c)} className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full border border-gray-200 text-[13px] text-gray-700 hover:border-gray-300 hover:bg-gray-50">
                      <Hash size={13} className="text-gray-400" /> {c}
                    </button>
                  ))}
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-3">
                  <p className="text-[13px] font-semibold text-gray-900">
                    {results.length > 0 ? trf('{n} hasil untuk “{q}”', { n: results.length, q: query.trim() }) : trf('Tiada hasil untuk “{q}”', { q: query.trim() })}
                  </p>
                  {results.length > 0 && (
                    <button onClick={showAllInGallery} className="inline-flex items-center gap-1 text-[13px] font-medium text-gray-500 hover:text-gray-900">
                      {tr('Lihat dalam galeri')} <ArrowRight size={14} />
                    </button>
                  )}
                </div>
                {results.length > 0 ? (
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                    {results.slice(0, 20).map((p) => <Tile key={p.id} p={p} />)}
                  </div>
                ) : (
                  <p className="text-[13px] text-gray-500">{tr('Cuba perkataan lain, atau pilih satu kategori di bawah.')}</p>
                )}
              </div>

              {results.length === 0 && activeCats.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {activeCats.map((c) => (
                    <button key={c} onClick={() => pickCategory(c)} className="h-8 px-3 rounded-full bg-gray-100 text-[13px] text-gray-700 hover:bg-gray-200">{c}</button>
                  ))}
                </div>
              )}
            </>
          ) : (
            <>
              {recent.length > 0 && (
                <section>
                  <div className="flex items-center justify-between mb-3">
                    <p className="flex items-center gap-1.5 text-[13px] font-semibold text-gray-900"><Clock size={14} className="text-gray-400" /> {tr('Baru dilihat')}</p>
                    <button onClick={() => { clearRecentPrompts(); setRecentIds([]); }} className="text-xs text-gray-400 hover:text-gray-700">{tr('Padam')}</button>
                  </div>
                  <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                    {recent.slice(0, 7).map((p) => <Tile key={p.id} p={p} />)}
                  </div>
                </section>
              )}

              {activeCats.length > 0 && (
                <section>
                  <p className="text-[13px] font-semibold text-gray-900 mb-3">{tr('Kategori')}</p>
                  <div className="flex flex-wrap gap-2">
                    {activeCats.map((c) => (
                      <button key={c} onClick={() => pickCategory(c)} className="h-8 px-3 rounded-full bg-gray-100 text-[13px] text-gray-700 hover:bg-gray-200 transition-colors">{c}</button>
                    ))}
                  </div>
                </section>
              )}

              {popular.length > 0 && (
                <section>
                  <p className="text-[13px] font-semibold text-gray-900 mb-3">{tr('Popular')}</p>
                  <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                    {popular.map((p) => <Tile key={p.id} p={p} />)}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
