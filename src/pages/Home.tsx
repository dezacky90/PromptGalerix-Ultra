import { useEffect, useState, useCallback, useMemo, memo, useRef } from 'react';
import { Sparkles, Search, X, Zap, Crown, ArrowRight, Lock, Star } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { supabase, Prompt } from '../lib/supabase';
import { PROMPTS_CACHE_KEY, PROMPTS_CACHE_TS_KEY, PROMPTS_INVALIDATED } from '../lib/promptsCache';
import { PromptCard } from '../components/PromptCard';
import { CategoryFilter } from '../components/CategoryFilter';
import { SkeletonGrid } from '../components/SkeletonCard';
import { useAuth } from '../contexts/AuthContext';
import { fetchCategories, PROMPT_CATEGORIES_FALLBACK } from '../config/categories';
import { takePendingCategory, onCategoryRequest, announceCategory } from '../lib/categoryBus';
import { openSearch, onApplySearch, takePendingSearch } from '../lib/searchBus';
import { SalesLanding } from '../components/SalesLanding';

import { tr, trf } from '../lib/i18n';
import { Wordmark } from '../components/Wordmark';
const CACHE_KEY = PROMPTS_CACHE_KEY;
const CACHE_TIMESTAMP_KEY = PROMPTS_CACHE_TS_KEY;
const CACHE_TTL = 30 * 60 * 1000; // 30 minutes

// Module-level in-memory store so data survives component remounts
let memoryPrompts: Prompt[] | null = null;
let memoryFetchedAt = 0;
let fetchInProgress: Promise<Prompt[] | null> | null = null;
const PAGE_SIZE = 1000; // Supabase returns at most 1,000 rows per request

// Forget the in-memory copy when an admin changes prompts (this tab or another tab)
if (typeof window !== 'undefined') {
  const reset = () => { memoryPrompts = null; memoryFetchedAt = 0; };
  window.addEventListener(PROMPTS_INVALIDATED, reset);
  window.addEventListener('storage', (e) => { if (e.key === 'pg_prompts_changed') reset(); });
}

/** Loads every prompt in pages and exposes the first page immediately. */
async function loadAllPrompts(onFirstPage?: (prompts: Prompt[]) => void): Promise<Prompt[]> {
  const all: Prompt[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from('prompts')
      .select('*')
      .order('created_at', { ascending: false })
      .order('id', { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw error;

    const page = (data as Prompt[]) || [];
    all.push(...page);
    if (from === 0) onFirstPage?.(page);
    if (!data || data.length < PAGE_SIZE) break;
  }
  return all;
}

/** Cheap check: has a prompt been added or removed since the cached copy was taken? */
async function cacheLooksStale(cached: Prompt[]): Promise<boolean> {
  try {
    const { count, error } = await supabase.from('prompts').select('id', { count: 'exact', head: true });
    if (error || typeof count !== 'number') return true;
    if (count !== cached.length) return true;
    const { data } = await supabase.from('prompts').select('id').order('created_at', { ascending: false }).limit(1);
    return !!data?.[0] && data[0].id !== cached[0]?.id;
  } catch {
    return true;
  }
}

function getInitialPrompts(): { prompts: Prompt[]; fromCache: boolean } {
  if (memoryPrompts && memoryPrompts.length > 0) {
    return { prompts: memoryPrompts, fromCache: true };
  }
  try {
    const cachedData = localStorage.getItem(CACHE_KEY);
    const cachedTimestamp = localStorage.getItem(CACHE_TIMESTAMP_KEY);
    if (cachedData && cachedTimestamp) {
      const timestamp = parseInt(cachedTimestamp, 10);
      if (Date.now() - timestamp < CACHE_TTL) {
        const parsed = JSON.parse(cachedData);
        memoryPrompts = parsed;
        memoryFetchedAt = timestamp;
        return { prompts: parsed, fromCache: true };
      }
    }
  } catch { /* ignore */ }
  return { prompts: [], fromCache: false };
}

function useColumnCount() {
  const get = () => {
    const w = typeof window !== 'undefined' ? window.innerWidth : 1280;
    return w >= 1024 ? 5 : w >= 768 ? 4 : w >= 640 ? 3 : 2;
  };
  const [cols, setCols] = useState(get);
  useEffect(() => {
    const onResize = () => setCols(get());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return cols;
}

export const Home = memo(function Home() {
  const { user, userTier, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const initialData = useRef(getInitialPrompts());
  const [allPrompts, setAllPrompts] = useState<Prompt[]>(initialData.current.prompts);
  const [selectedCategory, setSelectedCategory] = useState(() => takePendingCategory() || 'All');
  const [searchQuery, setSearchQuery] = useState(() => takePendingSearch() || '');
  const [loading, setLoading] = useState(!initialData.current.fromCache);
  const [copiedPromptId, setCopiedPromptId] = useState<string | null>(null);
  const [savedPromptIds, setSavedPromptIds] = useState<Set<string>>(new Set());
  const [dbCategories, setDbCategories] = useState<string[]>([]);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const maxCols = useColumnCount();
  const hasFetched = useRef(false);
  const savedFetchedForUser = useRef<string | null>(null);

  useEffect(() => {
    if (hasFetched.current) return;
    hasFetched.current = true;

    // Show the cached copy straight away, then make sure it is still current.
    if (memoryPrompts && memoryPrompts.length > 0) {
      setLoading(false);
      cacheLooksStale(memoryPrompts).then((stale) => { if (stale) fetchAllPrompts(); });
      return;
    }

    fetchAllPrompts();
  }, []);

  useEffect(() => {
    fetchCategories().then(setDbCategories);
  }, []);

  // Admin added / imported / deleted prompts: reload the gallery
  useEffect(() => {
    const reload = () => fetchAllPrompts();
    const onStorage = (e: StorageEvent) => { if (e.key === 'pg_prompts_changed') reload(); };
    window.addEventListener(PROMPTS_INVALIDATED, reload);
    window.addEventListener('storage', onStorage);
    return () => { window.removeEventListener(PROMPTS_INVALIDATED, reload); window.removeEventListener('storage', onStorage); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Sidebar category shortcuts (desktop)
  useEffect(() => onCategoryRequest((cat) => {
    setSelectedCategory(cat);
    setSearchQuery('');
  }), []);
  // Query pushed from the search modal (tr('Lihat dalam galeri'))
  useEffect(() => onApplySearch((q) => setSearchQuery(q)), []);
  useEffect(() => { announceCategory(selectedCategory); }, [selectedCategory]);

  // Fetch saved prompts only once per user
  useEffect(() => {
    if (user && savedFetchedForUser.current !== user.id) {
      savedFetchedForUser.current = user.id;
      fetchSavedPrompts();
    } else if (!user) {
      savedFetchedForUser.current = null;
      setSavedPromptIds(new Set());
    }
  }, [user]);

  // Keyboard shortcut to focus search (Cmd/Ctrl + K)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && searchQuery) {
        setSearchQuery('');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [searchQuery]);

  useEffect(() => {
    const channel = supabase
      .channel('prompts-changes')
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'prompts',
        },
        (payload) => {
          setAllPrompts((prev) => {
            const updated = prev.map((p) =>
              p.id === payload.new.id ? (payload.new as Prompt) : p
            );
            memoryPrompts = updated;
            return updated;
          });
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'prompts',
        },
        (payload) => {
          setAllPrompts((prev) => {
            if (prev.some((p) => p.id === (payload.new as Prompt).id)) return prev;
            const updated = [payload.new as Prompt, ...prev];
            memoryPrompts = updated;
            return updated;
          });
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'prompts',
        },
        (payload) => {
          setAllPrompts((prev) => {
            const updated = prev.filter((p) => p.id !== payload.old.id);
            memoryPrompts = updated;
            return updated;
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  async function fetchAllPrompts() {
    // Deduplicate concurrent fetches
    if (fetchInProgress) {
      const result = await fetchInProgress;
      if (result) {
        setAllPrompts(result);
        setLoading(false);
      }
      return;
    }

    fetchInProgress = (async () => {
      try {
        const data = await loadAllPrompts((firstPage) => {
          setAllPrompts((current) => current.length > 0 ? current : firstPage);
          setLoading(false);
        });

        if (data) {
          memoryPrompts = data;
          memoryFetchedAt = Date.now();
          try {
            localStorage.setItem(CACHE_KEY, JSON.stringify(data));
            localStorage.setItem(CACHE_TIMESTAMP_KEY, memoryFetchedAt.toString());
          } catch { /* ignore quota errors */ }
          return data;
        }
        return null;
      } catch (err) {
        console.error('Error fetching prompts:', err);
        return null;
      } finally {
        fetchInProgress = null;
      }
    })();

    const result = await fetchInProgress;
    if (result) {
      setAllPrompts(result);
    }
    setLoading(false);
  }

  async function fetchSavedPrompts() {
    if (!user) return;

    const { data, error } = await supabase
      .from('user_saved_prompts')
      .select('prompt_id')
      .eq('user_id', user.id);

    if (error) {
      console.error('Error fetching saved prompts:', error);
      return;
    }

    if (data) {
      setSavedPromptIds(new Set(data.map(item => item.prompt_id)));
    }
  }

  const filteredPrompts = useMemo(() => {
    let filtered = allPrompts;

    // Filter by category
    if (selectedCategory !== 'All') {
      filtered = filtered.filter((p) => p.category === selectedCategory);
    }

    // Filter by search query
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter((p) => {
        const titleMatch = p.title.toLowerCase().includes(query);
        const contentMatch = p.content?.toLowerCase().includes(query);
        const promptMatch = p.prompt?.toLowerCase().includes(query);
        const categoryMatch = p.category.toLowerCase().includes(query);
        const tagsMatch = p.tags?.some(tag => tag.toLowerCase().includes(query));

        return titleMatch || contentMatch || promptMatch || categoryMatch || tagsMatch;
      });
    }

    return filtered;
  }, [allPrompts, selectedCategory, searchQuery]);


  const categories = useMemo(() => {
    const activeCats = new Set(allPrompts.map(p => p.category));
    const source = dbCategories.length > 0 ? dbCategories : [...PROMPT_CATEGORIES_FALLBACK];
    return source.filter(cat => activeCats.has(cat));
  }, [allPrompts, dbCategories]);

  const handleCopy = useCallback((id: string) => {
    setAllPrompts((prev) =>
      prev.map((p) =>
        p.id === id ? { ...p, copy_count: p.copy_count + 1 } : p
      )
    );

    // Set this prompt as the one showing "Copied!"
    setCopiedPromptId(id);

    // Increment copy count
    void supabase.rpc('increment_copy_count', { prompt_id: id }).then(({ error }) => {
      if (error) console.error('Failed to increment copy count:', error);
    });

    // Track user activity if authenticated
    if (user) {
      supabase.rpc('record_prompt_copy', {
        p_user_id: user.id,
        p_prompt_id: id
      }).then(({ error }) => {
        if (error) console.error('Failed to record user copy activity:', error);
      });
    }
  }, [user]);

  const handleSaveToggle = useCallback((id: string, isSaved: boolean) => {
    setSavedPromptIds(prev => {
      const newSet = new Set(prev);
      if (isSaved) {
        newSet.add(id);
      } else {
        newSet.delete(id);
      }
      return newSet;
    });
  }, []);

  // Wait for the stored session to restore before deciding what to render.
  // Without this, a signed-in user (fresh visit or new browser) briefly sees
  // the guest sales page before the gallery appears.
  if (authLoading) {
    return (
      <div className="min-h-full flex items-center justify-center">
        <div className="w-11 h-11 rounded-xl bg-gray-900 flex items-center justify-center">
          <Sparkles size={20} className="text-white" strokeWidth={2.5} />
        </div>
      </div>
    );
  }

  if (!user) {
    return <SalesLanding />;
  }

  return (
    <div className="min-h-full pb-20 bg-gray-50">
      <div className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-gray-100">
        {/* Top row: logo + search */}
        <div className="flex items-center gap-3 px-4 pt-3 pb-2">
          <div className="flex lg:hidden items-center gap-2 flex-shrink-0">
            <div className="w-7 h-7 rounded-lg bg-gray-900 flex items-center justify-center">
              <Sparkles size={14} className="text-white" strokeWidth={2.5} />
            </div>
            <span className="hidden min-[380px]:inline text-[15px] font-semibold text-gray-900 tracking-tight whitespace-nowrap">
              <Wordmark />
            </span>
          </div>

          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" size={14} />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              readOnly
              onClick={() => openSearch()}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openSearch(); } }}
              placeholder={tr('Cari prompts...')}
              autoComplete="off"
              spellCheck="false"
              className="w-full pl-8 pr-8 lg:pr-14 py-1.5 bg-gray-100 rounded-full text-sm text-gray-800 placeholder-gray-400 cursor-pointer hover:bg-gray-200/70 focus:outline-none focus:ring-2 focus:ring-gray-300 transition"
            />
            {!searchQuery && (
              <span className="hidden lg:inline-flex absolute right-3 top-1/2 -translate-y-1/2 items-center h-5 px-1.5 rounded border border-gray-200 bg-white text-[10px] text-gray-400 pointer-events-none">⌘K</span>
            )}
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                type="button"
                aria-label={tr('Clear search')}
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>

        {/* Category pills row (desktop uses the sidebar list) */}
        <div className="pb-2.5 lg:hidden">
          <CategoryFilter
            categories={categories}
            selectedCategory={selectedCategory}
            onSelectCategory={setSelectedCategory}
          />
        </div>
      </div>

      <div className="w-full px-4 sm:px-6 lg:px-8 py-4">
        {/* Guest User - Limited Access Banner */}
        {!user && (
          <div className="mb-4 bg-gradient-to-r from-amber-50 to-yellow-50 rounded-xl border border-amber-200/50">
            <div className="px-4 py-3 flex items-center gap-4">
              <div className="w-10 h-10 bg-gradient-to-br from-amber-500 to-yellow-500 rounded-xl flex items-center justify-center flex-shrink-0 shadow-sm">
                <Lock className="text-white" size={18} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-gray-900">{tr('Limited Access')}</span>
                  <span className="text-xs px-2 py-0.5 bg-amber-200/80 text-amber-800 rounded-full font-medium">{tr('Guest')}</span>
                </div>
                <p className="text-xs text-gray-600 mt-0.5">
                  {tr('Sign in to unlock premium prompts and save favorites')}
                </p>
              </div>
              <div className="flex gap-2 flex-shrink-0">
                <button
                  onClick={() => navigate('/login')}
                  className="px-4 py-2 bg-white text-gray-700 font-medium rounded-lg border border-gray-200 hover:bg-gray-50 transition text-sm shadow-sm"
                >
                  {tr('Sign In')}
                </button>
                <button
                  onClick={() => navigate('/register')}
                  className="px-4 py-2 bg-gradient-to-r from-blue-600 to-cyan-600 text-white font-semibold rounded-lg hover:shadow-md transition text-sm"
                >
                  {tr('Get Started')}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Free Member - Upgrade Banner */}
        {user && userTier && userTier.tier_slug === 'free' && (
          <div className="mb-6 bg-gradient-to-r from-gray-900 via-slate-800 to-gray-900 rounded-2xl border border-gray-700/40 shadow-2xl overflow-hidden relative group">
            {/* Animated glow effect */}
            <div className="absolute inset-0 bg-gradient-to-r from-blue-600/0 via-cyan-500/5 to-blue-600/0 group-hover:via-cyan-500/10 transition duration-300"></div>
            <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-cyan-400 to-transparent opacity-60"></div>

            <div className="relative px-4 py-4 sm:px-6 sm:py-4">
              {/* Mobile Layout */}
              <div className="flex sm:hidden flex-col gap-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="relative">
                      <div className="w-11 h-11 bg-gradient-to-br from-blue-500 to-cyan-500 rounded-xl flex items-center justify-center shadow-lg shadow-blue-500/30">
                        <Zap className="text-white" size={18} strokeWidth={2.5} />
                      </div>
                      <div className="absolute -top-1 -right-1 w-4 h-4 bg-amber-400 rounded-full flex items-center justify-center animate-pulse">
                        <Star size={8} className="text-amber-900" fill="currentColor" />
                      </div>
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-white">{tr('Tawaran Khas')}</span>
                        <span className="px-1.5 py-0.5 bg-amber-500/20 text-amber-300 text-[9px] font-black rounded uppercase tracking-wide border border-amber-400/30">{tr('Terhad')}</span>
                      </div>
                      <p className="text-[11px] text-gray-400 mt-0.5">{tr('Naik taraf untuk lebih banyak ciri & manfaat')}</p>
                    </div>
                  </div>
                </div>

                {/* Usage progress */}
                <div className="flex items-center gap-3 bg-white/5 rounded-xl px-3 py-2.5 border border-white/5">
                  <div className="flex-1">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[10px] text-gray-400 font-medium">{tr('Save digunakan')}</span>
                      <span className="text-[10px] text-blue-300 font-bold">{trf('{n} had', { n: userTier.save_limit })}</span>
                    </div>
                    <div className="h-1.5 bg-gray-700 rounded-full overflow-hidden">
                      <div className="h-full bg-gradient-to-r from-blue-500 to-cyan-400 rounded-full transition duration-300" style={{ width: '70%' }}></div>
                    </div>
                  </div>
                  <div className="w-px h-8 bg-gray-700"></div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[10px] text-gray-400 font-medium">{tr('Upload digunakan')}</span>
                      <span className="text-[10px] text-cyan-300 font-bold">{trf('{n} had', { n: userTier.upload_limit })}</span>
                    </div>
                    <div className="h-1.5 bg-gray-700 rounded-full overflow-hidden">
                      <div className="h-full bg-gradient-to-r from-cyan-500 to-teal-400 rounded-full transition duration-300" style={{ width: '45%' }}></div>
                    </div>
                  </div>
                </div>

                <button
                  onClick={() => navigate('/membership')}
                  className="w-full py-3 bg-gradient-to-r from-amber-500 to-orange-500 text-white font-bold rounded-xl shadow-lg shadow-amber-500/25 active:scale-[0.97] transition text-sm flex items-center justify-center gap-2 hover:shadow-amber-500/40"
                >
                  <Crown size={15} strokeWidth={2.5} />
                  {tr('Naik Taraf Sekarang')}
                  <ArrowRight size={14} strokeWidth={2.5} />
                </button>
              </div>

              {/* Desktop Layout */}
              <div className="hidden sm:flex items-center gap-5">
                <div className="relative">
                  <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-cyan-500 rounded-xl flex items-center justify-center shadow-lg shadow-blue-500/30">
                    <Zap className="text-white" size={20} strokeWidth={2.5} />
                  </div>
                  <div className="absolute -top-1 -right-1 w-4 h-4 bg-amber-400 rounded-full flex items-center justify-center animate-pulse">
                    <Star size={8} className="text-amber-900" fill="currentColor" />
                  </div>
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2.5 mb-1">
                    <span className="text-base font-bold text-white">{tr('Tawaran Khas')}</span>
                    <span className="px-2 py-0.5 bg-amber-500/20 text-amber-300 text-[10px] font-black rounded-md uppercase tracking-wide border border-amber-400/30">{tr('Terhad')}</span>
                  </div>
                  <div className="flex items-center gap-4 text-sm">
                    <span className="text-gray-400">{tr('Had semasa:')}</span>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 bg-blue-500/15 text-blue-300 rounded text-xs font-bold border border-blue-400/20">{trf('{n} Saves', { n: userTier.save_limit })}</span>
                      <span className="px-2 py-0.5 bg-cyan-500/15 text-cyan-300 rounded text-xs font-bold border border-cyan-400/20">{trf('{n} Uploads', { n: userTier.upload_limit })}</span>
                    </div>
                    <span className="text-gray-500">|</span>
                    <span className="text-gray-400 text-xs"><span className="text-white font-semibold">{tr('Naik taraf untuk lebih banyak ciri & manfaat')}</span></span>
                  </div>
                </div>

                <button
                  onClick={() => navigate('/membership')}
                  className="px-5 py-2.5 bg-gradient-to-r from-amber-500 to-orange-500 text-white font-bold rounded-xl shadow-lg shadow-amber-500/25 hover:shadow-xl hover:shadow-amber-500/40 hover:scale-[1.03] active:scale-[0.97] transition text-sm flex-shrink-0 flex items-center gap-2"
                >
                  <Crown size={15} strokeWidth={2.5} />
                  {tr('Naik Taraf')}
                  <ArrowRight size={14} strokeWidth={2.5} />
                </button>
              </div>
            </div>
          </div>
        )}

        {loading ? (
          <SkeletonGrid count={8} />
        ) : filteredPrompts.length === 0 ? (
          <div className="text-center py-16">
            <Search className="mx-auto text-gray-300 mb-4" size={64} />
            <p className="text-gray-500 text-lg mb-2">{tr('No prompts found')}</p>
            <p className="text-gray-400 text-sm">
              {searchQuery ? tr('Try a different search term') : tr('Try a different category')}
            </p>
          </div>
        ) : (
          <>
            {(() => {
              // Balanced masonry: deal cards across columns in reading order.
              // With only a few results, use fewer columns and centre them.
              const cols = Math.max(1, Math.min(maxCols, filteredPrompts.length));
              const columns: Prompt[][] = Array.from({ length: cols }, () => []);
              filteredPrompts.forEach((p, i) => columns[i % cols].push(p));
              const narrow = filteredPrompts.length < maxCols;
              return (
                <div
                  className="masonry-grid flex items-start gap-2 lg:gap-2.5 mx-auto"
                  style={narrow ? { maxWidth: `${cols * 280}px` } : undefined}
                >
                  {columns.map((col, ci) => (
                    <div key={ci} className="flex-1 min-w-0 flex flex-col gap-2 lg:gap-2.5">
                      {col.map((prompt) => (
                        <div key={prompt.id} className="masonry-item">
                          <PromptCard
                            prompt={prompt}
                            onCopy={handleCopy}
                            isCopied={copiedPromptId === prompt.id}
                            onCopiedChange={(copied) => {
                              if (!copied) setCopiedPromptId(null);
                            }}
                            isSaved={savedPromptIds.has(prompt.id)}
                            onSaveToggle={handleSaveToggle}
                          />
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              );
            })()}
          </>
        )}
      </div>
    </div>
  );
});
