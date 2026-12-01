import { useEffect, useRef, useState, KeyboardEvent, ClipboardEvent as ReactClipboardEvent } from 'react';
import { X, ImagePlus, RefreshCw, Check, ChevronDown, ClipboardPaste, Copy, Loader2, Trash2, Plus, Sparkles } from 'lucide-react';
import { getStoredSessionToken } from '../lib/adminAuth';
import { Prompt, supabase, AI_MODELS } from '../lib/supabase';
import { fetchCategories, PROMPT_CATEGORIES_FALLBACK } from '../config/categories';
import { compressImage, formatFileSize } from '../utils/imageCompression';

type PromptEditorProps = {
  mode: 'create' | 'edit';
  isOpen: boolean;
  prompt?: Prompt | null;
  onClose: () => void;
  /** edit mode: saves through the admin RPC in the parent */
  onSave?: (id: string, updates: Partial<Prompt>) => Promise<void>;
  /** create mode: called after a successful insert */
  onSuccess?: () => void;
};

type CategoryRow = { id: string; name: string };
type ModelRow = { id: string; name: string };

const inputClass =
  'w-full h-11 px-3.5 bg-white border border-gray-200 rounded-xl text-sm text-gray-900 placeholder-gray-400 outline-none transition-shadow focus:border-gray-400 focus:ring-4 focus:ring-gray-100';
const labelClass = 'block text-[13px] font-medium text-gray-700 mb-1.5';

/* One simple flow for adding and editing a prompt: image → details → prompt text → save. */
export function PromptEditor({ mode, isOpen, prompt, onClose, onSave, onSuccess }: PromptEditorProps) {
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [content, setContent] = useState('');
  const [storyboard, setStoryboard] = useState('');
  const [category, setCategory] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagDraft, setTagDraft] = useState('');
  const [aiModel, setAiModel] = useState('');
  const [createdBy, setCreatedBy] = useState('');
  const [categoryList, setCategoryList] = useState<string[]>([...PROMPT_CATEGORIES_FALLBACK]);
  const [categoryRows, setCategoryRows] = useState<CategoryRow[]>([]);

  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [existingImageUrl, setExistingImageUrl] = useState<string | null>(null);
  const [sizes, setSizes] = useState<{ from: number; to: number } | null>(null);
  const [processing, setProcessing] = useState(false);
  const [aiAssisting, setAiAssisting] = useState(false);
  const [dragging, setDragging] = useState(false);

  const [showMore, setShowMore] = useState(false);
  const [addingCat, setAddingCat] = useState(false);
  const [modelList, setModelList] = useState<string[]>([...AI_MODELS]);
  const [modelRows, setModelRows] = useState<ModelRow[]>([]);
  const [addingModel, setAddingModel] = useState(false);
  const [newModel, setNewModel] = useState('');
  const [savingModel, setSavingModel] = useState(false);
  const [newCat, setNewCat] = useState('');
  const [savingCat, setSavingCat] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const [removingCat, setRemovingCat] = useState<string | null>(null);
  const [removingModel, setRemovingModel] = useState<string | null>(null);
  const [deletingCat, setDeletingCat] = useState(false);
  const [deletingModel, setDeletingModel] = useState(false);

  const adminToken = getStoredSessionToken() || '';

  // Load categories and reset the form each time it opens
  // Model list: saved list (ai_models) + built-in defaults + any model already used on a prompt
  useEffect(() => {
    if (!isOpen) return;
    let alive = true;
    (async () => {
      const activeNames: string[] = [];
      const activeRows: ModelRow[] = [];
      const { data: saved } = await supabase
        .from('ai_models')
        .select('id, name, display_order, is_active')
        .order('display_order', { ascending: true });
      (saved as { id: string; name: string; is_active: boolean }[] | null)?.forEach((m) => {
        activeRows.push({ id: m.id, name: m.name });
        if (m.is_active !== false) activeNames.push(m.name);
      });
      if (!activeNames.length) activeNames.push(...AI_MODELS);
      const { data: used } = await supabase.from('prompts').select('ai_model').not('ai_model', 'is', null).limit(1000);
      ((used as { ai_model: string | null }[]) || []).forEach((r) => r.ai_model && activeNames.push(r.ai_model));
      const seen = new Set<string>();
      const list = activeNames.map((n) => n.trim()).filter((n) => n && !seen.has(n.toLowerCase()) && seen.add(n.toLowerCase()));
      if (alive) {
        setModelList(list);
        setModelRows(activeRows);
      }
    })();
    return () => { alive = false; };
  }, [isOpen]);

  async function createModel() {
    const name = newModel.trim().replace(/\s+/g, ' ');
    if (!name) return;
    const existing = modelList.find((m) => m.toLowerCase() === name.toLowerCase());
    if (existing) { setAiModel(existing); setNewModel(''); setAddingModel(false); return; }
    setSavingModel(true);
    const { data, error: rpcErr } = await supabase.rpc('admin_add_ai_model', { p_session_token: adminToken, p_name: name });
    setSavingModel(false);
    // If the list table is not installed yet, still let the admin use the name on this prompt
    if (rpcErr && !/function|not find|does not exist|PGRST202/i.test(`${rpcErr.message} ${rpcErr.code}`)) {
      setError('Gagal menambah model AI.');
      return;
    }
    if (data && data.success === false) { setError(data.message || 'Gagal menambah model AI.'); return; }
    const saved = (data && data.name) || name;
    setModelList((prev) => (prev.some((m) => m.toLowerCase() === saved.toLowerCase()) ? prev : [...prev, saved]));
    if (data && data.id) setModelRows((prev) => [...prev, { id: data.id, name: saved }]);
    setAiModel(saved);
    setNewModel('');
    setAddingModel(false);
  }

  useEffect(() => {
    if (!isOpen) return;
    fetchCategories().then((list) => {
      setCategoryList(list);
      if (mode === 'create') setCategory((c) => c || list[0] || 'General');
    });

    // Also load full category rows (id + name) for admin delete controls
    supabase
      .from('prompt_categories')
      .select('id, name, is_active')
      .order('display_order', { ascending: true })
      .then(({ data }) => {
        const rows = (data as { id: string; name: string; is_active: boolean }[] | null) || [];
        const activeRows = rows.filter((r) => r.is_active !== false).map((r) => ({ id: r.id, name: r.name }));
        setCategoryRows(activeRows);
      });

    setError('');
    setTagDraft('');
    setImageFile(null);
    setImagePreview(null);
    setSizes(null);
    setShowMore(false);

    if (mode === 'edit' && prompt) {
      setTitle(prompt.title);
      setSubtitle(prompt.subtitle || '');
      setContent(prompt.content);
      setCategory(prompt.category);
      setTags(prompt.tags || []);
      setAiModel(prompt.ai_model || '');
      setExistingImageUrl(prompt.image_url || null);
      setStoryboard('');
      setCreatedBy('');
    } else if (mode === 'create') {
      setTitle('');
      setSubtitle('');
      setContent('');
      setStoryboard('');
      setTags([]);
      setAiModel('');
      setCreatedBy('');
      setExistingImageUrl(null);
    }
  }, [isOpen, mode, prompt]);

  // Esc closes, and the page behind does not scroll
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape' || saving) return;
      if ((document.activeElement as HTMLElement | null)?.dataset?.noEsc) return; // closing an inline field first
      if (removingCat || removingModel) return;
      onClose();
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [isOpen, saving, onClose, removingCat, removingModel]);

  async function takeImage(file: File | undefined | null) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Sila pilih fail gambar (JPG, PNG, WebP atau GIF).');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('Saiz gambar mesti kurang daripada 10MB.');
      return;
    }
    setError('');
    setProcessing(true);
    let finalFile = file;
    try {
      if (file.type !== 'image/gif') finalFile = await compressImage(file, 1);
    } catch {
      finalFile = file;
    }
    setImageFile(finalFile);
    setSizes({ from: file.size, to: finalFile.size });
    const reader = new FileReader();
    reader.onloadend = () => {
      setImagePreview(reader.result as string);
      setProcessing(false);
    };
    reader.readAsDataURL(finalFile);
  }

  function onPasteAnywhere(e: ReactClipboardEvent) {
    const item = Array.from(e.clipboardData?.items || []).find((i) => i.type.startsWith('image/'));
    if (item) {
      e.preventDefault();
      takeImage(item.getAsFile());
    }
  }

  async function pasteText() {
    try {
      const text = await navigator.clipboard.readText();
      if (text) setContent((c) => (c ? `${c}\n${text}` : text));
    } catch {
      setError('Tidak dapat baca papan klip. Tampal secara manual (Ctrl/⌘ + V).');
    }
  }

  async function assistWithImage() {
    if (!imagePreview || aiAssisting) return;
    setAiAssisting(true);
    setError('');
    try {
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
      const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
      const response = await fetch(`${supabaseUrl}/functions/v1/admin-prompt-assist`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${anonKey}`,
          'Apikey': anonKey,
          'x-admin-token': adminToken,
        },
        body: JSON.stringify({
          imageDataUrl: imagePreview,
          categories: categoryList.filter((c) => c !== 'All'),
          models: modelList,
        }),
      });
      const result = await response.json() as {
        title?: string;
        description?: string;
        category?: string;
        ai_model?: string;
        tags?: string[];
        error?: string;
      };
      if (!response.ok || result.error || !result.title || !result.description) {
        throw new Error(result.error || 'AI tidak dapat menghasilkan cadangan.');
      }
      setTitle(result.title);
      setSubtitle(result.description);
      const matchedCategory = categoryList.find((item) => item.toLowerCase() === result.category?.toLowerCase());
      if (matchedCategory) setCategory(matchedCategory);
      const matchedModel = modelList.find((item) => item.toLowerCase() === result.ai_model?.toLowerCase());
      if (matchedModel) setAiModel(matchedModel);
      if (result.tags?.length) setTags(Array.from(new Set(result.tags)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI tidak dapat menganalisis gambar.');
    } finally {
      setAiAssisting(false);
    }
  }

  async function createCategory() {
    const name = newCat.trim().replace(/\s+/g, ' ');
    if (!name) return;
    const existing = categoryList.find((c) => c.toLowerCase() === name.toLowerCase());
    if (existing) {
      setCategory(existing);
      setNewCat('');
      setAddingCat(false);
      return;
    }
    setSavingCat(true);
    setError('');
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || `kategori-${Date.now()}`;
    const { data, error: catErr } = await supabase.rpc('admin_insert_category', {
      p_session_token: adminToken,
      p_name: name,
      p_slug: slug,
    });
    setSavingCat(false);
    if (catErr || (data && data.success === false)) {
      setError(data?.message || 'Gagal menambah kategori. Cuba di halaman Kategori.');
      return;
    }
    setCategoryList((prev) => [...prev, name]);
    if (data && data.id) setCategoryRows((prev) => [...prev, { id: data.id, name }]);
    setCategory(name);
    setNewCat('');
    setAddingCat(false);
  }

  async function confirmDeleteCategory() {
    if (!removingCat) return;
    const row = categoryRows.find((r) => r.id === removingCat);
    if (!row) return;
    setDeletingCat(true);
    setError('');
    try {
      const { data, error: delErr } = await supabase.rpc('admin_deactivate_category', {
        p_session_token: adminToken,
        p_category_id: removingCat,
      });
      if (delErr) throw delErr;
      if (data && data.success === false) throw new Error(data.message || 'Gagal memadam kategori.');
      setCategoryList((prev) => prev.filter((c) => c.toLowerCase() !== row.name.toLowerCase()));
      setCategoryRows((prev) => prev.filter((r) => r.id !== removingCat));
      setCategory((c) => (c && c.toLowerCase() === row.name.toLowerCase() ? (categoryList.find((x) => x.toLowerCase() !== row.name.toLowerCase()) || 'General') : c));
      setRemovingCat(null);
    } catch (err: any) {
      setError(err?.message || 'Gagal memadam kategori.');
    } finally {
      setDeletingCat(false);
    }
  }

  async function confirmDeleteModel() {
    if (!removingModel) return;
    const row = modelRows.find((r) => r.id === removingModel);
    if (!row) return;
    setDeletingModel(true);
    setError('');
    try {
      const { data, error: delErr } = await supabase.rpc('admin_deactivate_ai_model', {
        p_session_token: adminToken,
        p_model_id: removingModel,
      });
      if (delErr) throw delErr;
      if (data && data.success === false) throw new Error(data.message || 'Gagal memadam model AI.');
      setModelList((prev) => prev.filter((m) => m.toLowerCase() !== row.name.toLowerCase()));
      setModelRows((prev) => prev.filter((r) => r.id !== removingModel));
      setAiModel((m) => (m && m.toLowerCase() === row.name.toLowerCase() ? '' : m));
      setRemovingModel(null);
    } catch (err: any) {
      setError(err?.message || 'Gagal memadam model AI.');
    } finally {
      setDeletingModel(false);
    }
  }

  function addTag(raw: string) {
    const parts = raw.split(',').map((t) => t.trim()).filter(Boolean);
    if (!parts.length) return;
    setTags((prev) => Array.from(new Set([...prev, ...parts])));
    setTagDraft('');
  }

  function onTagKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addTag(tagDraft);
    } else if (e.key === 'Backspace' && !tagDraft && tags.length) {
      setTags((prev) => prev.slice(0, -1));
    }
  }

  async function uploadToStorage(file: File): Promise<{ url: string; path: string }> {
    const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
    const path = mode === 'edit'
      ? `prompts/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`
      : `${Math.random().toString(36).slice(2)}-${Date.now()}.${ext}`;
    const { error: upErr } = await supabase.storage.from('prompt-images').upload(path, file, { cacheControl: '3600', upsert: false });
    if (upErr) throw upErr;
    const { data } = supabase.storage.from('prompt-images').getPublicUrl(path);
    return { url: data.publicUrl, path };
  }

  const shownImage = imagePreview || existingImageUrl;
  const pendingTags = tagDraft.trim() ? [...tags, ...tagDraft.split(',').map((t) => t.trim()).filter(Boolean)] : tags;
  const checks = [
    { label: 'Gambar', ok: !!shownImage },
    { label: 'Tajuk', ok: !!title.trim() },
    { label: 'Prompt', ok: !!content.trim() },
  ];
  const ready = checks.every((c) => c.ok) && !processing;

  async function handleSave() {
    if (!ready) {
      setError('Lengkapkan gambar, tajuk dan prompt dahulu.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const finalTags = Array.from(new Set(pendingTags));

      if (mode === 'edit' && prompt && onSave) {
        let imageUrl = existingImageUrl;
        if (imageFile) imageUrl = (await uploadToStorage(imageFile)).url;
        await onSave(prompt.id, {
          title: title.trim(),
          subtitle: subtitle.trim() || null,
          content,
          category,
          tags: finalTags,
          image_url: imageUrl ?? undefined,
          ai_model: aiModel || null,
        });
        onClose();
        return;
      }

      // create
      const { data: dup } = await supabase.from('prompts').select('id').eq('title', title.trim()).limit(1);
      if (dup && dup.length > 0) {
        setError(`Prompt bertajuk "${title.trim()}" sudah wujud. Guna tajuk lain.`);
        setSaving(false);
        return;
      }
      if (!imageFile) throw new Error('Gambar diperlukan');
      const { url, path } = await uploadToStorage(imageFile);
      const { data: created, error: insErr } = await supabase.rpc('admin_insert_prompt', {
        p_session_token: adminToken,
        p_title: title.trim(),
        p_subtitle: subtitle.trim() || null,
        p_content: content,
        p_storyboard: storyboard.trim() || null,
        p_category: category,
        p_tags: finalTags,
        p_created_by: createdBy.trim() || 'Admin',
        p_image_url: url,
        p_image_path: path,
        p_ai_model: aiModel || null,
      });
      if (insErr) throw insErr;
      if (!created?.success) throw new Error(created?.error || 'Gagal menyimpan prompt');
      onSuccess?.();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Gagal menyimpan. Sila cuba lagi.');
    } finally {
      setSaving(false);
    }
  }

  if (!isOpen || (mode === 'edit' && !prompt)) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center sm:p-6" onPaste={onPasteAnywhere}>
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm animate-fade-in" onClick={() => !saving && onClose()} />

      <div className="relative w-full sm:max-w-5xl max-h-[100dvh] sm:max-h-[90vh] flex flex-col bg-white sm:rounded-3xl rounded-t-3xl shadow-2xl overflow-hidden animate-scale-in">
        {/* Header */}
        <div className="flex items-center gap-3 px-5 sm:px-6 h-16 border-b border-gray-100 shrink-0">
          <div className="flex-1 min-w-0">
            <h2 className="text-[17px] font-semibold text-gray-900 tracking-tight">{mode === 'create' ? 'Tambah prompt' : 'Edit prompt'}</h2>
            <p className="text-xs text-gray-500 truncate">
              {mode === 'create' ? 'Gambar, butiran, prompt, kemudian simpan.' : prompt?.title}
            </p>
          </div>
          <button
            onClick={onClose}
            disabled={saving}
            className="w-9 h-9 rounded-xl flex items-center justify-center text-gray-400 hover:text-gray-900 hover:bg-gray-100 transition-colors"
            aria-label="Tutup"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto">
          <div className="grid lg:grid-cols-[360px,1fr]">
            {/* Left: image + live preview */}
            <div className="lg:border-r border-gray-100 bg-gray-50">
             <div className="p-5 sm:p-6 lg:sticky lg:top-0">
              <p className={labelClass}>
                <span className="inline-flex w-5 h-5 mr-1.5 rounded-full bg-gray-900 text-white text-[11px] items-center justify-center">1</span>
                Gambar
              </p>

              <input ref={fileRef} type="file" accept="image/gif,image/jpeg,image/png,image/webp,image/*" className="hidden" onChange={(e) => { takeImage(e.target.files?.[0]); e.target.value = ''; }} />

              <div
                onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => { e.preventDefault(); setDragging(false); takeImage(e.dataTransfer.files?.[0]); }}
                className={`relative rounded-2xl overflow-hidden border transition-colors ${
                  dragging ? 'border-gray-900 ring-4 ring-gray-100' : shownImage ? 'border-transparent w-fit max-w-full mx-auto' : 'border-dashed border-gray-300 hover:border-gray-400 bg-white'
                }`}
              >
                {shownImage ? (
                  <div className="group relative">
                    <img src={shownImage} alt="" className="block w-auto max-w-full h-auto max-h-[44vh] lg:max-h-[58vh] rounded-2xl" />
                    {processing && (
                      <div className="absolute inset-0 bg-white/70 flex items-center justify-center">
                        <Loader2 size={22} className="animate-spin text-gray-500" />
                      </div>
                    )}
                    <div className="absolute top-2.5 right-2.5 flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => fileRef.current?.click()}
                        className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-black/55 backdrop-blur text-xs font-medium text-white hover:bg-black/70 shadow-sm"
                      >
                        <RefreshCw size={13} /> Tukar
                      </button>
                      {imageFile && (
                        <button
                          type="button"
                          onClick={() => { setImageFile(null); setImagePreview(null); setSizes(null); }}
                          className="w-8 h-8 rounded-lg bg-black/55 backdrop-blur text-white hover:bg-red-600 flex items-center justify-center shadow-sm"
                          aria-label="Buang gambar baru"
                          title={mode === 'edit' ? 'Guna semula gambar asal' : 'Buang gambar'}
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <button type="button" onClick={() => fileRef.current?.click()} className="w-full aspect-[4/3] lg:aspect-[4/5] flex flex-col items-center justify-center gap-3 text-center px-6">
                    {processing ? (
                      <Loader2 size={24} className="animate-spin text-gray-400" />
                    ) : (
                      <>
                        <span className="w-12 h-12 rounded-2xl bg-gray-100 flex items-center justify-center">
                          <ImagePlus size={20} className="text-gray-600" />
                        </span>
                        <span>
                          <span className="block text-sm font-medium text-gray-900">Pilih atau seret gambar ke sini</span>
                          <span className="block text-xs text-gray-400 mt-1">JPG, PNG, WebP atau GIF · maks 10MB</span>
                        </span>
                      </>
                    )}
                  </button>
                )}
              </div>
              {shownImage && (
                <div className="mt-3 rounded-xl bg-white border border-gray-100 px-3.5 py-3">
                  <p className="text-[10px] uppercase tracking-wider text-gray-400 mb-1">Pratonton kad</p>
                  <p className="text-sm font-semibold text-gray-900 truncate">{title || 'Tajuk prompt'}</p>
                  <p className="text-xs text-gray-500 truncate">{subtitle || 'Penerangan ringkas'}</p>
                  {category && <span className="inline-flex mt-2 h-5 px-2 items-center rounded-md bg-gray-100 text-[10px] font-medium text-gray-700">{category}</span>}
                </div>
              )}
              {sizes && (
                <p className="text-[11px] text-gray-400 mt-2">
                  Dimampatkan {formatFileSize(sizes.from)} → <span className="text-emerald-600 font-medium">{formatFileSize(sizes.to)}</span>
                </p>
              )}
             </div>
            </div>

            {/* Right: details */}
            <div className="p-5 sm:p-6 space-y-6">
              <section className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <p className={labelClass + ' !mb-0'}>
                    <span className="inline-flex w-5 h-5 mr-1.5 rounded-full bg-gray-900 text-white text-[11px] items-center justify-center">2</span>
                    Butiran
                  </p>
                  <button
                    type="button"
                    onClick={assistWithImage}
                    disabled={!imagePreview || aiAssisting || processing}
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-gray-900 text-white text-xs font-medium hover:bg-gray-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                    title={!imagePreview ? 'Pilih gambar dahulu' : 'Biarkan AI mengisi butiran berdasarkan gambar'}
                  >
                    {aiAssisting ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
                    {aiAssisting ? 'Menganalisis...' : 'AI bantu isi'}
                  </button>
                </div>
                {imagePreview && !aiAssisting && (
                  <p className="-mt-2 text-[11px] text-gray-400">AI akan cadangkan tajuk, penerangan, kategori, model dan tag berdasarkan gambar.</p>
                )}
                <div>
                  <label htmlFor="pe-title" className={labelClass}>Tajuk</label>
                  <input id="pe-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="cth. Roti Canai Kari Ayam" className={inputClass} />
                </div>
                <div>
                  <label htmlFor="pe-sub" className={labelClass}>
                    Penerangan ringkas <span className="font-normal text-gray-400">(pilihan)</span>
                  </label>
                  <input id="pe-sub" value={subtitle} onChange={(e) => setSubtitle(e.target.value)} placeholder="Dipaparkan bawah tajuk pada kad" className={inputClass} />
                </div>
                <div>
                  <p className={labelClass}>Kategori</p>
                  <div className="flex flex-wrap gap-1.5">
                    {categoryList.filter((c) => c !== 'All').map((c) => {
                      const row = categoryRows.find((r) => r.name.toLowerCase() === c.toLowerCase());
                      const canDelete = !!row;
                      return (
                        <span key={c} className={`group relative inline-flex items-center h-8 pl-3 rounded-full text-[13px] border transition-colors ${category === c ? 'bg-gray-900 border-gray-900 text-white' : 'bg-white border-gray-200 text-gray-600 hover:border-gray-300 hover:text-gray-900'}`}>
                          <button type="button" onClick={() => setCategory(c)} className="pr-1">
                            {c}
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => setRemovingCat(row.id)}
                              className={`w-5 h-5 rounded-full flex items-center justify-center transition-colors ${category === c ? 'text-white/70 hover:text-white hover:bg-white/20' : 'text-gray-300 hover:text-red-500 hover:bg-red-50'}`}
                              aria-label={`Padam ${c}`}
                              title={`Padam ${c}`}
                            >
                              <X size={11} />
                            </button>
                          )}
                        </span>
                      );
                    })}
                    {addingCat ? (
                      <span className="inline-flex items-center gap-1 h-8 pl-3 pr-1 rounded-full border border-gray-400 bg-white ring-4 ring-gray-100">
                        <input
                          autoFocus
                          data-no-esc="1"
                          value={newCat}
                          onChange={(e) => setNewCat(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') { e.preventDefault(); createCategory(); }
                            if (e.key === 'Escape') { e.stopPropagation(); setAddingCat(false); setNewCat(''); }
                          }}
                          placeholder="Nama kategori"
                          maxLength={30}
                          className="w-28 text-[13px] bg-transparent outline-none text-gray-900"
                        />
                        <button
                          type="button"
                          onClick={createCategory}
                          disabled={!newCat.trim() || savingCat}
                          className="w-6 h-6 rounded-full bg-gray-900 text-white flex items-center justify-center disabled:opacity-40"
                          aria-label="Tambah kategori"
                        >
                          {savingCat ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} strokeWidth={3} />}
                        </button>
                        <button
                          type="button"
                          onClick={() => { setAddingCat(false); setNewCat(''); }}
                          className="w-6 h-6 rounded-full text-gray-400 hover:text-gray-900 flex items-center justify-center"
                          aria-label="Batal"
                        >
                          <X size={12} />
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setAddingCat(true)}
                        className="inline-flex items-center gap-1 h-8 px-3 rounded-full text-[13px] border border-dashed border-gray-300 text-gray-500 hover:border-gray-400 hover:text-gray-900 transition-colors"
                      >
                        <Plus size={13} /> Kategori baru
                      </button>
                    )}
                  </div>
                </div>
                <div>
                  <p className={labelClass}>
                    Model AI <span className="font-normal text-gray-400">(pilihan)</span>
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {['', ...modelList, ...(aiModel && !modelList.some((m) => m.toLowerCase() === aiModel.toLowerCase()) ? [aiModel] : [])].map((m) => {
                      const row = modelRows.find((r) => r.name.toLowerCase() === (m || '').toLowerCase());
                      const canDelete = !!row;
                      return (
                        <span key={m || 'none'} className={`group relative inline-flex items-center h-8 pl-3 rounded-full text-[13px] border transition-colors ${aiModel === m ? 'bg-gray-900 border-gray-900 text-white' : 'bg-white border-gray-200 text-gray-600 hover:border-gray-300 hover:text-gray-900'}`}>
                          <button type="button" onClick={() => setAiModel(m)} className="pr-1">
                            {m || 'Tiada'}
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => setRemovingModel(row.id)}
                              className={`w-5 h-5 rounded-full flex items-center justify-center transition-colors ${aiModel === m ? 'text-white/70 hover:text-white hover:bg-white/20' : 'text-gray-300 hover:text-red-500 hover:bg-red-50'}`}
                              aria-label={`Padam ${m}`}
                              title={`Padam ${m}`}
                            >
                              <X size={11} />
                            </button>
                          )}
                        </span>
                      );
                    })}
                    {addingModel ? (
                      <span className="inline-flex items-center gap-1 h-8 pl-3 pr-1 rounded-full border border-gray-400 bg-white ring-4 ring-gray-100">
                        <input
                          autoFocus
                          data-no-esc="1"
                          value={newModel}
                          onChange={(e) => setNewModel(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') { e.preventDefault(); createModel(); }
                            if (e.key === 'Escape') { e.stopPropagation(); setAddingModel(false); setNewModel(''); }
                          }}
                          placeholder="Nama model"
                          maxLength={40}
                          className="w-28 text-[13px] bg-transparent outline-none text-gray-900"
                        />
                        <button
                          type="button"
                          onClick={createModel}
                          disabled={!newModel.trim() || savingModel}
                          className="w-6 h-6 rounded-full bg-gray-900 text-white flex items-center justify-center disabled:opacity-40"
                          aria-label="Tambah model"
                        >
                          {savingModel ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} strokeWidth={3} />}
                        </button>
                        <button
                          type="button"
                          onClick={() => { setAddingModel(false); setNewModel(''); }}
                          className="w-6 h-6 rounded-full text-gray-400 hover:text-gray-900 flex items-center justify-center"
                          aria-label="Batal"
                        >
                          <X size={12} />
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setAddingModel(true)}
                        className="inline-flex items-center gap-1 h-8 px-3 rounded-full text-[13px] border border-dashed border-gray-300 text-gray-500 hover:border-gray-400 hover:text-gray-900 transition-colors"
                      >
                        <Plus size={13} /> Model baru
                      </button>
                    )}
                  </div>
                </div>
              </section>

              <section>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="pe-content" className="text-[13px] font-medium text-gray-700">
                    <span className="inline-flex w-5 h-5 mr-1.5 rounded-full bg-gray-900 text-white text-[11px] items-center justify-center">3</span>
                    Prompt
                  </label>
                  <div className="flex items-center gap-1">
                    <button type="button" onClick={pasteText} className="inline-flex items-center gap-1 h-7 px-2 rounded-lg text-xs text-gray-500 hover:bg-gray-100 hover:text-gray-900">
                      <ClipboardPaste size={13} /> Tampal
                    </button>
                    {content && (
                      <button type="button" onClick={() => navigator.clipboard?.writeText(content)} className="inline-flex items-center gap-1 h-7 px-2 rounded-lg text-xs text-gray-500 hover:bg-gray-100 hover:text-gray-900">
                        <Copy size={13} /> Salin
                      </button>
                    )}
                  </div>
                </div>
                <textarea
                  id="pe-content"
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  rows={7}
                  placeholder="Tulis atau tampal prompt penuh di sini..."
                  className={`${inputClass} h-auto py-3 leading-relaxed resize-y font-mono text-[13px]`}
                />
                <p className="text-[11px] text-gray-400 text-right mt-1 tabular-nums">{content.length.toLocaleString('en-US')} aksara</p>
              </section>

              <section>
                <button
                  type="button"
                  onClick={() => setShowMore((v) => !v)}
                  className="flex items-center gap-1.5 text-[13px] font-medium text-gray-700 hover:text-gray-900"
                >
                  <ChevronDown size={15} className={`transition-transform ${showMore ? 'rotate-180' : ''}`} />
                  Pilihan lanjut
                  <span className="font-normal text-gray-400">· tag{mode === 'create' ? ', storyboard, pencipta' : ''}</span>
                </button>
                {showMore && (
                  <div className="mt-4 space-y-4">
                    <div>
                      <label htmlFor="pe-tags" className={labelClass}>Tag</label>
                      <div className="flex flex-wrap items-center gap-1.5 min-h-11 px-2 py-1.5 bg-white border border-gray-200 rounded-xl focus-within:border-gray-400 focus-within:ring-4 focus-within:ring-gray-100">
                        {tags.map((t) => (
                          <span key={t} className="inline-flex items-center gap-1 h-7 pl-2.5 pr-1 rounded-lg bg-gray-100 text-xs text-gray-700">
                            {t}
                            <button type="button" onClick={() => setTags((p) => p.filter((x) => x !== t))} className="w-5 h-5 rounded flex items-center justify-center text-gray-400 hover:text-gray-900" aria-label={`Buang ${t}`}>
                              <X size={12} />
                            </button>
                          </span>
                        ))}
                        <input
                          id="pe-tags"
                          value={tagDraft}
                          onChange={(e) => setTagDraft(e.target.value)}
                          onKeyDown={onTagKey}
                          onBlur={() => addTag(tagDraft)}
                          placeholder={tags.length ? '' : 'Taip dan tekan Enter'}
                          className="flex-1 min-w-[120px] h-7 px-1 text-sm outline-none bg-transparent"
                        />
                      </div>
                    </div>
                    {mode === 'create' && (
                      <>
                        <div>
                          <label htmlFor="pe-story" className={labelClass}>Storyboard <span className="font-normal text-gray-400">(untuk video)</span></label>
                          <textarea id="pe-story" value={storyboard} onChange={(e) => setStoryboard(e.target.value)} rows={3} className={`${inputClass} h-auto py-3 resize-y`} />
                        </div>
                        <div>
                          <label htmlFor="pe-by" className={labelClass}>Dicipta oleh</label>
                          <input id="pe-by" value={createdBy} onChange={(e) => setCreatedBy(e.target.value)} placeholder="cth. PromptGalerix" className={inputClass} />
                        </div>
                      </>
                    )}
                  </div>
                )}
              </section>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="shrink-0 border-t border-gray-100 bg-white px-5 sm:px-6 py-3 flex flex-col sm:flex-row sm:items-center gap-3 pb-[max(12px,env(safe-area-inset-bottom))]">
          <div className="flex-1 min-w-0">
            {error ? (
              <p className="text-[13px] text-red-600">{error}</p>
            ) : (
              <div className="flex items-center gap-3">
                {checks.map((c) => (
                  <span key={c.label} className={`inline-flex items-center gap-1 text-xs ${c.ok ? 'text-gray-700' : 'text-gray-400'}`}>
                    <span className={`w-4 h-4 rounded-full flex items-center justify-center ${c.ok ? 'bg-emerald-500 text-white' : 'border border-gray-300'}`}>
                      {c.ok && <Check size={10} strokeWidth={3} />}
                    </span>
                    {c.label}
                  </span>
                ))}
              </div>
            )}
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} disabled={saving} className="flex-1 sm:flex-none h-11 px-4 rounded-xl border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors">
              Batal
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || !ready}
              className="flex-[2] sm:flex-none inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {saving ? <><Loader2 size={15} className="animate-spin" /> Menyimpan...</> : mode === 'create' ? 'Terbitkan prompt' : 'Simpan perubahan'}
            </button>
          </div>
        </div>
      </div>

      {/* Confirm delete category modal */}
      {removingCat && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm animate-fade-in" onClick={() => !deletingCat && setRemovingCat(null)} />
          <div className="relative w-full max-w-sm bg-white rounded-2xl shadow-2xl p-6 animate-scale-in">
            <div className="flex items-center gap-3 mb-3">
              <span className="w-10 h-10 rounded-full bg-red-50 text-red-600 flex items-center justify-center">
                <Trash2 size={18} />
              </span>
              <h3 className="text-base font-semibold text-gray-900">Padam kategori?</h3>
            </div>
            <p className="text-sm text-gray-600 mb-5">
              Kategori <span className="font-medium text-gray-900">{categoryRows.find((r) => r.id === removingCat)?.name}</span> akan dialih keluar dari senarai. Prompt sedia ada yang menggunakan kategori ini kekal dipaparkan tanpa perubahan.
            </p>
            <div className="flex gap-2 justify-end">
              <button type="button" onClick={() => setRemovingCat(null)} disabled={deletingCat} className="h-10 px-4 rounded-xl border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50">
                Batal
              </button>
              <button type="button" onClick={confirmDeleteCategory} disabled={deletingCat} className="h-10 px-4 rounded-xl bg-red-600 text-white text-sm font-medium hover:bg-red-700 inline-flex items-center gap-2 disabled:opacity-50">
                {deletingCat ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
                {deletingCat ? 'Memadam...' : 'Padam'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm delete model modal */}
      {removingModel && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm animate-fade-in" onClick={() => !deletingModel && setRemovingModel(null)} />
          <div className="relative w-full max-w-sm bg-white rounded-2xl shadow-2xl p-6 animate-scale-in">
            <div className="flex items-center gap-3 mb-3">
              <span className="w-10 h-10 rounded-full bg-red-50 text-red-600 flex items-center justify-center">
                <Trash2 size={18} />
              </span>
              <h3 className="text-base font-semibold text-gray-900">Padam model AI?</h3>
            </div>
            <p className="text-sm text-gray-600 mb-5">
              Model <span className="font-medium text-gray-900">{modelRows.find((r) => r.id === removingModel)?.name}</span> akan dialih keluar dari senarai. Prompt sedia ada yang menggunakan model ini kekal dipaparkan tanpa perubahan.
            </p>
            <div className="flex gap-2 justify-end">
              <button type="button" onClick={() => setRemovingModel(null)} disabled={deletingModel} className="h-10 px-4 rounded-xl border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50">
                Batal
              </button>
              <button type="button" onClick={confirmDeleteModel} disabled={deletingModel} className="h-10 px-4 rounded-xl bg-red-600 text-white text-sm font-medium hover:bg-red-700 inline-flex items-center gap-2 disabled:opacity-50">
                {deletingModel ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
                {deletingModel ? 'Memadam...' : 'Padam'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
