import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Heart, Search, X, ArrowRight, Plus, Lock, ChevronDown, Check,
  Copy, Trash2, Pencil, MoreHorizontal, FolderPlus, Crown,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';

import { tr, trf } from '../lib/i18n';
import { canUseFavorites } from '../lib/planFeatures';
import { useCopyQuota } from '../hooks/useCopyQuota';
import { CopyLimitModal } from '../components/CopyLimitModal';
interface SavedPrompt {
  id: string;
  saved_at: string;
  prompt: {
    id: string;
    title: string;
    content: string;
    category: string;
    image_url: string | null;
    is_locked: boolean;
    created_at: string;
    copy_count: number;
  };
}
interface Board { id: string; name: string; is_public?: boolean; created_at: string }
interface BoardItem { id: string; collection_id: string; prompt_id: string }

type Filter = 'all' | 'images' | 'videos' | 'coding' | 'song' | 'text';

/* ── Board tile: 2x2 mosaic of the latest images ── */
function BoardTile({
  board, images, count, active, dropActive, onOpen, onDragOver, onDragLeave, onDrop,
}: {
  board: Board; images: string[]; count: number; active: boolean; dropActive: boolean;
  onOpen: () => void; onDragOver: (e: React.DragEvent) => void; onDragLeave: () => void; onDrop: (e: React.DragEvent) => void;
}) {
  const cells = [0, 1, 2];
  return (
    <button
      onClick={onOpen}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className="group w-[168px] sm:w-[190px] shrink-0 text-left focus:outline-none"
    >
      <div className={`grid grid-cols-[1.4fr_1fr] grid-rows-2 gap-0.5 aspect-[4/3] rounded-2xl overflow-hidden bg-gray-100 transition duration-200 ${
        dropActive ? 'ring-2 ring-gray-900 ring-offset-2 scale-[1.03]' : active ? 'ring-2 ring-gray-900' : 'group-hover:opacity-90'
      }`}>
        {cells.map((i) => (
          <div key={i} className={`relative bg-gray-200/70 ${i === 0 ? 'row-span-2' : ''}`}>
            {images[i] && <img src={images[i]} alt="" className="absolute inset-0 w-full h-full object-cover" draggable={false} />}
          </div>
        ))}
      </div>
      <div className="mt-2 px-0.5">
        <p className="flex items-center gap-1.5 text-sm font-medium text-gray-900 truncate">
          <span className="truncate">{board.name}</span>
          {!board.is_public && <Lock size={12} className="text-gray-400 shrink-0" />}
        </p>
        <p className="text-xs text-gray-500">{trf('{n} simpanan', { n: count })}</p>
      </div>
    </button>
  );
}

function FavoriteImage({ src, alt, eager }: { src: string; alt: string; eager: boolean }) {
  const [loaded, setLoaded] = useState(false);
  const imageRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    if (imageRef.current?.complete && imageRef.current.naturalWidth > 0) setLoaded(true);
  }, [src]);

  return (
    <div className="relative w-full overflow-hidden bg-gray-100">
      <img
        ref={imageRef}
        src={src}
        alt={alt}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        draggable={false}
        className={`w-full h-auto block pointer-events-none transition-[filter,opacity,transform] duration-500 ease-out ${
          loaded ? 'opacity-100 scale-100 favorite-image-reveal' : 'opacity-80 scale-[1.06] blur-xl'
        }`}
        onLoad={() => setLoaded(true)}
        onError={(event) => {
          event.currentTarget.style.display = 'none';
          setLoaded(true);
        }}
      />
      {!loaded && (
        <div className="absolute inset-x-4 bottom-4 z-[2] h-1 overflow-hidden rounded-full bg-white/30">
          <div className="loading-progress-bar h-full w-2/5 rounded-full bg-gradient-to-r from-cyan-300 to-white" />
        </div>
      )}
    </div>
  );
}

export default function MyFavorites() {
  const navigate = useNavigate();
  const { user, userTier } = useAuth();
  const [savedPrompts, setSavedPrompts] = useState<SavedPrompt[]>([]);
  const [boards, setBoards] = useState<Board[]>([]);
  const [items, setItems] = useState<BoardItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [activeBoardId, setActiveBoardId] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState('');
  const [boardMenu, setBoardMenu] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [openMenuFor, setOpenMenuFor] = useState<string | null>(null);
  // Touch devices: first tap reveals a card's actions, second tap opens it
  const [revealedId, setRevealedId] = useState<string | null>(null);
  const canHover = useMemo(() => typeof window !== 'undefined' && window.matchMedia?.('(hover: hover)').matches, []);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [dragPromptId, setDragPromptId] = useState<string | null>(null);
  const [dropBoardId, setDropBoardId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>();
  const { canCopy, isBlockedCached, showLimitModal: showCopyLimitModal, setShowLimitModal: setShowCopyLimitModal, quotaInfo: copyQuotaInfo } = useCopyQuota();

  const showToast = (msg: string) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2200);
  };

  useEffect(() => {
    if (!user) {
      navigate('/login');
      return;
    }
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, navigate]);

  // Hide revealed actions when tapping elsewhere
  useEffect(() => {
    if (!revealedId) return;
    const hide = (e: Event) => {
      const el = (e.target as HTMLElement | null)?.closest?.('[data-card-id]');
      if (!el || el.getAttribute('data-card-id') !== revealedId) setRevealedId(null);
    };
    window.addEventListener('pointerdown', hide);
    return () => window.removeEventListener('pointerdown', hide);
  }, [revealedId]);

  // Close "Simpan ke" menu on outside click
  useEffect(() => {
    if (!openMenuFor && !boardMenu) return;
    const close = () => { setOpenMenuFor(null); setBoardMenu(false); };
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [openMenuFor, boardMenu]);

  async function loadAll() {
    if (!user) return;
    const savedRequest = (async () => supabase
      .from('user_saved_prompts')
      .select('id, saved_at, prompt:prompts (id, title, content, category, image_url, is_locked, created_at, copy_count)')
      .eq('user_id', user.id)
      .order('saved_at', { ascending: false }))();
    const boardsRequest = (async () => supabase
      .from('saved_collections')
      .select('id, name, is_public, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true }))();

    try {
      const savedRes = await savedRequest;
      if (savedRes.error) {
        console.error('Error loading saved prompts:', savedRes.error);
        showToast(tr('Gagal memuatkan kegemaran'));
        return;
      }

      const saved = ((savedRes.data as unknown as SavedPrompt[]) || []).filter((sp) => sp.prompt);
      setSavedPrompts(saved);
      setLoading(false);

      const boardsRes = await boardsRequest;
      if (boardsRes.error) {
        console.error('Error loading boards:', boardsRes.error);
        showToast(tr('Gagal memuatkan board'));
        return;
      }

      const bs = (boardsRes.data as Board[]) || [];
      setBoards(bs);

      if (bs.length) {
        const itemsRes = await supabase
          .from('collection_items')
          .select('id, collection_id, prompt_id')
          .in('collection_id', bs.map((b) => b.id));
        if (itemsRes.error) {
          console.error('Error loading board items:', itemsRes.error);
          showToast(tr('Gagal memuatkan kandungan board'));
          return;
        }
        setItems((itemsRes.data as BoardItem[]) || []);
      }
    } catch (error) {
      console.error('Error loading favorites:', error);
    } finally {
      setLoading(false);
    }
  }

  /* ── board actions ── */
  async function createBoard(name: string, thenAddPromptId?: string) {
    if (!user || !name.trim()) return;
    const { data, error } = await supabase
      .from('saved_collections')
      .insert({ user_id: user.id, name: name.trim(), is_public: false })
      .select('id, name, is_public, created_at')
      .maybeSingle();
    if (error || !data) { showToast(tr('Gagal cipta board')); return; }
    setBoards((prev) => [...prev, data as Board]);
    setCreating(false);
    setNewName('');
    if (thenAddPromptId) { setOpenMenuFor(null); await addToBoard((data as Board).id, thenAddPromptId); }
    else showToast(`Board "${(data as Board).name}" dicipta`);
  }

  async function addToBoard(boardId: string, promptId: string) {
    if (items.some((i) => i.collection_id === boardId && i.prompt_id === promptId)) return;
    const temp: BoardItem = { id: `tmp-${Date.now()}`, collection_id: boardId, prompt_id: promptId };
    setItems((prev) => [...prev, temp]);
    const { data, error } = await supabase
      .from('collection_items')
      .insert({ collection_id: boardId, prompt_id: promptId })
      .select('id, collection_id, prompt_id')
      .maybeSingle();
    if (error || !data) {
      setItems((prev) => prev.filter((i) => i.id !== temp.id));
      showToast(tr('Gagal simpan ke board'));
      return;
    }
    setItems((prev) => prev.map((i) => (i.id === temp.id ? (data as BoardItem) : i)));
    showToast(trf('Disimpan ke {name}', { name: boards.find((b) => b.id === boardId)?.name || 'board' }));
  }

  async function removeFromBoard(boardId: string, promptId: string) {
    const prev = items;
    setItems((cur) => cur.filter((i) => !(i.collection_id === boardId && i.prompt_id === promptId)));
    const { error } = await supabase.from('collection_items').delete().eq('collection_id', boardId).eq('prompt_id', promptId);
    if (error) { setItems(prev); showToast(tr('Gagal buang dari board')); }
  }

  async function renameBoard() {
    if (!activeBoardId || !renameValue.trim()) return;
    const name = renameValue.trim();
    setBoards((prev) => prev.map((b) => (b.id === activeBoardId ? { ...b, name } : b)));
    setRenaming(false);
    await supabase.from('saved_collections').update({ name, updated_at: new Date().toISOString() }).eq('id', activeBoardId);
  }

  async function deleteBoard() {
    if (!activeBoardId) return;
    const id = activeBoardId;
    setBoards((prev) => prev.filter((b) => b.id !== id));
    setItems((prev) => prev.filter((i) => i.collection_id !== id));
    setActiveBoardId(null);
    setConfirmDelete(false);
    await supabase.from('saved_collections').delete().eq('id', id);
    showToast(tr('Board dipadam'));
  }

  /* ── save actions ── */
  async function unsave(promptId: string) {
    if (!user) return;
    setSavedPrompts((prev) => prev.filter((sp) => sp.prompt.id !== promptId));
    setItems((prev) => prev.filter((i) => i.prompt_id !== promptId));
    await supabase.from('user_saved_prompts').delete().eq('user_id', user.id).eq('prompt_id', promptId);
    const boardIds = boards.map((b) => b.id);
    if (boardIds.length) await supabase.from('collection_items').delete().eq('prompt_id', promptId).in('collection_id', boardIds);
    showToast(tr('Dibuang dari kegemaran'));
  }

  function copyPrompt(sp: SavedPrompt) {
    if (isBlockedCached()) {
      void canCopy();
      return;
    }

    setCopiedId(sp.prompt.id);
    setTimeout(() => setCopiedId(null), 1800);

    void navigator.clipboard.writeText(sp.prompt.content).catch((error) => {
      console.error('Copy failed:', error);
      showToast(tr('Gagal menyalin prompt'));
    });

    void supabase.rpc('increment_copy_count', { prompt_id: sp.prompt.id }).then(({ error }) => {
      if (error) console.error('Failed to increment copy count:', error);
    });
  }

  /* ── derived ── */
  const boardImages = (boardId: string) =>
    items
      .filter((i) => i.collection_id === boardId)
      .map((i) => savedPrompts.find((sp) => sp.prompt.id === i.prompt_id)?.prompt.image_url)
      .filter((u): u is string => !!u)
      .slice(-3)
      .reverse();
  const boardCount = (boardId: string) => items.filter((i) => i.collection_id === boardId).length;
  const activeBoard = boards.find((b) => b.id === activeBoardId) || null;

  const visible = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const inBoard = activeBoardId ? new Set(items.filter((i) => i.collection_id === activeBoardId).map((i) => i.prompt_id)) : null;
    return savedPrompts.filter((sp) => {
      if (inBoard && !inBoard.has(sp.prompt.id)) return false;
      const category = sp.prompt.category?.trim().toLowerCase() || '';
      const isVideo = category === 'video';
      const isCoding = category === 'coding';
      const isSong = ['song', 'music', 'audio'].includes(category);
      const isText = ['text', 'writing'].includes(category);
      if (filter === 'videos' && !isVideo) return false;
      if (filter === 'images' && isVideo) return false;
      if (filter === 'coding' && !isCoding) return false;
      if (filter === 'song' && !isSong) return false;
      if (filter === 'text' && !isText) return false;
      if (q && !(`${sp.prompt.title} ${sp.prompt.content} ${sp.prompt.category}`.toLowerCase().includes(q))) return false;
      return true;
    });
  }, [savedPrompts, items, activeBoardId, filter, searchQuery]);

  if (!user) return null;

  // Favourites is a Premium feature
  if (userTier && !canUseFavorites(userTier.tier_slug)) {
    return (
      <div className="min-h-screen pb-24 lg:pb-12 bg-gray-50 flex items-center justify-center px-4">
        <div className="w-full max-w-sm rounded-3xl bg-white border border-gray-100 p-7 text-center">
          <span className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-500 flex items-center justify-center mx-auto mb-4"><Heart size={24} fill="currentColor" /></span>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full mb-2"><Crown size={11} /> Premium</span>
          <h1 className="text-xl font-semibold text-gray-900">{tr('Kegemaran untuk ahli Premium')}</h1>
          <p className="mt-2 text-sm text-gray-500 leading-relaxed">{tr('Simpan prompt kegemaran dan susun ikut board dengan pakej Premium. Dapat juga copy prompt tanpa had dan akses penuh kelas Mastery.')}</p>
          <button onClick={() => navigate('/membership?checkout=premium')} className="mt-6 w-full h-11 rounded-xl bg-gray-900 text-white text-sm font-semibold hover:bg-gray-800">{trf('Upgrade ke {plan}', { plan: 'Premium' })}</button>
          <button onClick={() => navigate('/membership')} className="mt-2 w-full h-11 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-100">{tr('Lihat semua pakej')}</button>
        </div>
      </div>
    );
  }

  const dragProps = (boardId: string) => ({
    onDragOver: (e: React.DragEvent) => { if (dragPromptId) { e.preventDefault(); setDropBoardId(boardId); } },
    onDragLeave: () => setDropBoardId((cur) => (cur === boardId ? null : cur)),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      const pid = e.dataTransfer.getData('text/plain') || dragPromptId;
      setDropBoardId(null);
      setDragPromptId(null);
      if (pid) addToBoard(boardId, pid);
    },
  });

  return (
    <>
    <CopyLimitModal
      open={showCopyLimitModal}
      onClose={() => setShowCopyLimitModal(false)}
      used={copyQuotaInfo?.used ?? 0}
      limit={copyQuotaInfo?.limit ?? null}
      tierSlug={copyQuotaInfo?.tier_slug ?? 'free'}
    />
    <div className="min-h-screen pb-24 lg:pb-12 bg-gray-50">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* ── Boards ── */}
        <div className="pt-4 sm:pt-6">
          <button
            onClick={() => (activeBoard ? setActiveBoardId(null) : window.history.length > 1 ? navigate(-1) : navigate('/profile'))}
            className="inline-flex items-center justify-center w-9 h-9 -ml-2 mb-1 rounded-full text-gray-600 hover:bg-gray-100"
            aria-label={tr('Kembali')}
          >
            <ArrowLeft size={18} />
          </button>
          <h1 className="text-2xl sm:text-[28px] font-semibold text-gray-900 tracking-tight mb-4">{tr('Board')}</h1>

          <div className="flex gap-3 sm:gap-4 overflow-x-auto scrollbar-hide -mx-4 px-4 sm:mx-0 sm:px-0 pb-1">
            {boards.map((b) => (
              <BoardTile
                key={b.id}
                board={b}
                images={boardImages(b.id)}
                count={boardCount(b.id)}
                active={activeBoardId === b.id}
                dropActive={dropBoardId === b.id}
                onOpen={() => { setActiveBoardId(b.id === activeBoardId ? null : b.id); setRenaming(false); }}
                {...dragProps(b.id)}
              />
            ))}

            {/* Create tile */}
            <div className="w-[168px] sm:w-[190px] shrink-0">
              <div className="relative grid grid-cols-[1.4fr_1fr] grid-rows-2 gap-0.5 aspect-[4/3] rounded-2xl overflow-hidden bg-gray-100">
                <div className="row-span-2 bg-gray-200/60" />
                <div className="bg-gray-200/60" />
                <div className="bg-gray-200/60" />
                <div className="absolute inset-0 flex items-center justify-center p-3">
                  {creating ? (
                    <form
                      onSubmit={(e) => { e.preventDefault(); createBoard(newName); }}
                      className="w-full bg-white rounded-xl shadow-sm p-2 space-y-2"
                    >
                      <input
                        autoFocus
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Escape') { setCreating(false); setNewName(''); } }}
                        placeholder={tr('Nama board')}
                        maxLength={40}
                        className="w-full h-8 px-2.5 rounded-lg border border-gray-200 text-[13px] text-gray-900 outline-none focus:border-gray-400"
                      />
                      <div className="flex gap-1.5">
                        <button type="button" onClick={() => { setCreating(false); setNewName(''); }} className="flex-1 h-7 rounded-lg text-xs text-gray-600 hover:bg-gray-100">{tr('Batal')}</button>
                        <button type="submit" disabled={!newName.trim()} className="flex-1 h-7 rounded-lg bg-gray-900 text-white text-xs font-medium disabled:opacity-40">{tr('Cipta')}</button>
                      </div>
                    </form>
                  ) : (
                    <button
                      onClick={() => setCreating(true)}
                      className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-white text-sm font-medium text-gray-900 shadow-sm hover:shadow transition-shadow"
                    >
                      <Plus size={15} /> {tr('Cipta')}
                    </button>
                  )}
                </div>
              </div>
              {boards.length === 0 && !creating && (
                <p className="mt-2 px-0.5 text-xs text-gray-500 leading-snug">{tr('Susun simpanan anda ikut projek atau tema.')}</p>
              )}
            </div>
          </div>
        </div>

        {/* ── Saves header ── */}
        <div className="mt-9 mb-4 flex flex-wrap items-end gap-x-3 gap-y-3">
          <div className="flex items-baseline gap-3 min-w-0 mr-auto">
            {activeBoard ? (
              renaming ? (
                <form onSubmit={(e) => { e.preventDefault(); renameBoard(); }} className="flex items-center gap-2">
                  <input
                    autoFocus
                    value={renameValue}
                    onChange={(e) => setRenameValue(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Escape') setRenaming(false); }}
                    maxLength={40}
                    className="h-9 px-3 rounded-lg border border-gray-300 text-lg font-semibold text-gray-900 outline-none focus:border-gray-500 w-56"
                  />
                  <button type="submit" className="h-9 px-3 rounded-lg bg-gray-900 text-white text-sm font-medium">{tr('Simpan')}</button>
                </form>
              ) : (
                <>
                  <h2 className="text-xl sm:text-2xl font-semibold text-gray-900 tracking-tight truncate">{activeBoard.name}</h2>
                  <div className="relative" onClick={(e) => e.stopPropagation()}>
                    <button onClick={() => setBoardMenu((v) => !v)} className="w-8 h-8 rounded-full flex items-center justify-center text-gray-500 hover:bg-gray-100" aria-label={tr('Pilihan board')}>
                      <MoreHorizontal size={17} />
                    </button>
                    {boardMenu && (
                      <div className="absolute left-0 top-9 z-30 w-44 rounded-xl bg-white border border-gray-100 shadow-lg p-1">
                        <button onClick={() => { setRenameValue(activeBoard.name); setRenaming(true); setBoardMenu(false); }} className="w-full flex items-center gap-2 h-9 px-2.5 rounded-lg text-sm text-gray-700 hover:bg-gray-50">
                          <Pencil size={14} /> {tr('Tukar nama')}
                        </button>
                        <button onClick={() => { setConfirmDelete(true); setBoardMenu(false); }} className="w-full flex items-center gap-2 h-9 px-2.5 rounded-lg text-sm text-red-600 hover:bg-red-50">
                          <Trash2 size={14} /> {tr('Padam board')}
                        </button>
                      </div>
                    )}
                  </div>
                </>
              )
            ) : (
              <>
                <h2 className="text-xl sm:text-2xl font-semibold text-gray-900 tracking-tight">{tr('Simpanan')}</h2>
                {savedPrompts.length > 0 && boards.length > 0 && (
                  <span className="hidden sm:inline text-[13px] text-gray-500">{tr('Seret kad ke board untuk susun')}</span>
                )}
              </>
            )}
          </div>

          {savedPrompts.length > 0 && (
            <div className="flex max-w-full items-center gap-1 overflow-x-auto scrollbar-hide">
              {(['all', 'images', 'videos', 'coding', 'song', 'text'] as Filter[]).map((f) => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className={`h-8 shrink-0 px-3 rounded-lg text-[13px] transition-colors ${filter === f ? 'bg-gray-200/70 text-gray-900 font-medium' : 'text-gray-500 hover:text-gray-900'}`}
                >
                  {f === 'all' ? tr('Semua') : f === 'images' ? tr('Gambar') : f === 'videos' ? tr('Video') : f === 'coding' ? tr('Coding') : f === 'song' ? tr('Song') : tr('Text')}
                </button>
              ))}
              {searchOpen ? (
                <div className="relative ml-1">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" size={14} />
                  <input
                    autoFocus
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari..."
                    className="h-8 w-40 sm:w-52 pl-8 pr-7 rounded-lg bg-white border border-gray-200 text-[13px] text-gray-900 outline-none focus:border-gray-300"
                  />
                  <button onClick={() => { setSearchQuery(''); setSearchOpen(false); }} className="absolute right-1.5 top-1/2 -translate-y-1/2 w-5 h-5 flex items-center justify-center text-gray-400 hover:text-gray-700" aria-label={tr('Tutup carian')}>
                    <X size={13} />
                  </button>
                </div>
              ) : (
                <button onClick={() => setSearchOpen(true)} className="w-8 h-8 ml-1 rounded-lg flex items-center justify-center text-gray-500 hover:bg-gray-100 hover:text-gray-900" aria-label={tr('Cari simpanan')}>
                  <Search size={15} />
                </button>
              )}
            </div>
          )}
        </div>

        {confirmDelete && activeBoard && (
          <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl bg-red-50 border border-red-100 px-4 py-3 text-sm text-red-800">
            <span className="flex-1 min-w-[200px]">{trf('Padam board "{name}"? Simpanan anda tak akan dipadam.', { name: activeBoard.name })}</span>
            <button onClick={() => setConfirmDelete(false)} className="h-8 px-3 rounded-lg text-red-700 hover:bg-red-100">{tr('Batal')}</button>
            <button onClick={deleteBoard} className="h-8 px-3 rounded-lg bg-red-600 text-white font-medium hover:bg-red-700">{tr('Padam')}</button>
          </div>
        )}

        {/* ── Saves grid ── */}
        {loading ? (
          <div className="columns-2 sm:columns-3 lg:columns-4 gap-3">
            {[...Array(8)].map((_, i) => (
              <div key={i} className="break-inside-avoid mb-3 rounded-2xl bg-gray-200/70" style={{ height: [220, 280, 180, 300][i % 4] }} />
            ))}
          </div>
        ) : savedPrompts.length === 0 ? (
          <div className="bg-white rounded-3xl border border-gray-100 px-6 py-14 sm:py-20 text-center">
            <div className="relative w-28 h-24 mx-auto mb-6">
              <span className="absolute left-1 top-3 w-16 h-20 rounded-xl bg-gray-100 -rotate-12" />
              <span className="absolute right-1 top-3 w-16 h-20 rounded-xl bg-gray-100 rotate-12" />
              <span className="absolute left-1/2 -translate-x-1/2 top-0 w-16 h-20 rounded-xl bg-white border border-gray-200 shadow-sm flex items-center justify-center">
                <Heart size={22} className="text-rose-500" fill="currentColor" />
              </span>
            </div>
            <h2 className="text-lg font-semibold text-gray-900 mb-1.5">{tr('Belum ada prompt disimpan')}</h2>
            <p className="text-sm text-gray-500 max-w-xs mx-auto mb-6">
              {tr('Tekan ikon')} <Heart size={13} className="inline -mt-0.5" /> {tr('pada mana-mana prompt di galeri untuk simpan di sini.')}
            </p>
            <button onClick={() => navigate('/')} className="inline-flex items-center gap-2 h-10 px-5 rounded-full bg-gray-900 text-white text-sm font-medium hover:bg-gray-800">
              {tr('Layari galeri')} <ArrowRight size={15} />
            </button>
          </div>
        ) : visible.length === 0 ? (
          <div className="text-center py-16 bg-white rounded-2xl border border-gray-100">
            {activeBoard && !searchQuery && filter === 'all' ? (
              <>
                <FolderPlus size={24} className="mx-auto text-gray-300 mb-3" />
                <p className="text-sm font-medium text-gray-900 mb-1">{tr('Board ini masih kosong')}</p>
                <p className="text-[13px] text-gray-500 mb-4">{tr('Guna butang "Simpan ke" pada kad, atau seret kad ke board.')}</p>
                <button onClick={() => setActiveBoardId(null)} className="h-9 px-4 rounded-full border border-gray-200 text-sm text-gray-700 hover:bg-gray-50">{tr('Lihat semua simpanan')}</button>
              </>
            ) : (
              <>
                <p className="text-sm font-medium text-gray-900 mb-1">{tr('Tiada simpanan dijumpai')}</p>
                <p className="text-[13px] text-gray-500 mb-4">{tr('Cuba perkataan atau penapis lain.')}</p>
                <button onClick={() => { setSearchQuery(''); setFilter('all'); }} className="h-9 px-4 rounded-full border border-gray-200 text-sm text-gray-700 hover:bg-gray-50">{tr('Kosongkan penapis')}</button>
              </>
            )}
          </div>
        ) : (
          <div className="columns-2 sm:columns-3 lg:columns-4 gap-3">
            {visible.map((sp, index) => {
              const p = sp.prompt;
              const inBoards = items.filter((i) => i.prompt_id === p.id).map((i) => i.collection_id);
              const menuOpen = openMenuFor === p.id;
              const shown = menuOpen || revealedId === p.id;
              // visible when revealed (tap) or on hover for mouse devices
              const reveal = shown
                ? 'opacity-100'
                : 'opacity-0 pointer-events-none [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-hover:pointer-events-auto';
              return (
                <div
                  key={sp.id}
                  data-card-id={p.id}
                  draggable
                  onDragStart={(e) => { e.dataTransfer.setData('text/plain', p.id); e.dataTransfer.effectAllowed = 'copy'; setDragPromptId(p.id); }}
                  onDragEnd={() => { setDragPromptId(null); setDropBoardId(null); }}
                  className={`group relative break-inside-avoid mb-3 rounded-2xl overflow-hidden bg-gray-100 cursor-grab active:cursor-grabbing transition-opacity ${dragPromptId === p.id ? 'opacity-40' : ''} ${menuOpen ? 'z-20' : ''}`}
                >
                  <button
                    onClick={() => {
                      if (!canHover && revealedId !== p.id) { setRevealedId(p.id); return; }
                      navigate(`/prompt/${p.id}`);
                    }}
                    className="block w-full"
                    aria-label={p.title}
                  >
                    {p.image_url ? (
                      <FavoriteImage src={p.image_url} alt={p.title} eager={index < 8} />
                    ) : (
                      <div className="aspect-[4/5] flex items-center justify-center p-4 text-sm text-gray-500 text-center">{p.title}</div>
                    )}
                  </button>

                  {/* hover shade */}
                  <div className={`pointer-events-none absolute inset-0 bg-gradient-to-b from-black/30 via-transparent to-black/40 transition-opacity duration-200 ${shown ? 'opacity-100' : 'opacity-0 [@media(hover:hover)]:group-hover:opacity-100'}`} />

                  {/* Save to */}
                  <div
                    className="absolute top-2.5 right-2.5 z-10"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      onClick={() => setOpenMenuFor(menuOpen ? null : p.id)}
                      className="inline-flex items-center gap-1 h-8 pl-3 pr-2 rounded-full bg-white/95 text-[13px] font-medium text-gray-900 shadow-sm hover:bg-white"
                    >
                      {inBoards.length > 0 ? `${inBoards.length} board` : tr('Simpan ke')} <ChevronDown size={14} />
                    </button>
                    {menuOpen && (
                      <div className="absolute right-0 top-10 w-52 rounded-xl bg-white border border-gray-100 shadow-xl p-1 text-left">
                        {boards.length > 0 && <p className="px-2.5 pt-1.5 pb-1 text-[11px] text-gray-400">{tr('Simpan ke board')}</p>}
                        {boards.map((b) => {
                          const on = inBoards.includes(b.id);
                          return (
                            <button
                              key={b.id}
                              onClick={() => (on ? removeFromBoard(b.id, p.id) : addToBoard(b.id, p.id))}
                              className="w-full flex items-center gap-2 h-9 px-2.5 rounded-lg text-sm text-gray-700 hover:bg-gray-50"
                            >
                              <span className={`w-4 h-4 rounded border flex items-center justify-center ${on ? 'bg-gray-900 border-gray-900' : 'border-gray-300'}`}>
                                {on && <Check size={11} className="text-white" strokeWidth={3} />}
                              </span>
                              <span className="truncate">{b.name}</span>
                            </button>
                          );
                        })}
                        <QuickCreate onCreate={(name) => createBoard(name, p.id)} />
                      </div>
                    )}
                  </div>

                  {/* bottom actions */}
                  <div className={`absolute inset-x-2.5 bottom-2.5 flex items-center justify-between transition-opacity duration-200 ${reveal}`}>
                    <button
                      onClick={(e) => { e.stopPropagation(); copyPrompt(sp); }}
                      className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-[13px] font-medium shadow-sm transition-colors ${copiedId === p.id ? 'bg-emerald-500 text-white' : 'bg-white/95 text-gray-900 hover:bg-white'}`}
                    >
                      {copiedId === p.id ? <><Check size={13} strokeWidth={3} /> {tr('Disalin')}</> : <><Copy size={13} /> {tr('Salin')}</>}
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); if (activeBoardId) removeFromBoard(activeBoardId, p.id); else unsave(p.id); }}
                      className="w-8 h-8 rounded-full flex items-center justify-center bg-black/40 text-white hover:bg-black/60 backdrop-blur-sm"
                      aria-label={activeBoardId ? tr('Buang dari board') : tr('Buang dari kegemaran')}
                      title={activeBoardId ? tr('Buang dari board') : tr('Buang dari kegemaran')}
                    >
                      {activeBoardId ? <X size={15} /> : <Trash2 size={14} />}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Toast */}
      <div className={`fixed left-1/2 -translate-x-1/2 bottom-24 lg:bottom-8 z-50 transition duration-300 ${toast ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2 pointer-events-none'}`}>
        <div className="inline-flex items-center gap-2 h-10 px-4 rounded-full bg-gray-900 text-white text-sm shadow-lg">
          <Check size={14} className="text-emerald-400" strokeWidth={3} /> {toast}
        </div>
      </div>
    </div>
    </>
  );
}

/* Inline "new board" row inside the Save-to menu */
function QuickCreate({ onCreate }: { onCreate: (name: string) => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="w-full flex items-center gap-2 h-9 px-2.5 rounded-lg text-sm text-gray-900 font-medium hover:bg-gray-50 border-t border-gray-100 mt-1 pt-1">
        <Plus size={15} /> {tr('Board baru')}
      </button>
    );
  }
  return (
    <form
      onSubmit={(e) => { e.preventDefault(); if (name.trim()) onCreate(name); }}
      className="flex gap-1.5 p-1.5 border-t border-gray-100 mt-1"
    >
      <input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder={tr('Nama board')}
        maxLength={40}
        className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border border-gray-200 text-[13px] text-gray-900 outline-none focus:border-gray-400"
      />
      <button type="submit" disabled={!name.trim()} className="h-8 px-2.5 rounded-lg bg-gray-900 text-white text-xs font-medium disabled:opacity-40">{tr('Cipta')}</button>
    </form>
  );
}
