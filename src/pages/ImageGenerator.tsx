import { useState, useCallback, useRef, useEffect } from 'react';
import {
  Upload,
  RefreshCw,
  Zap,
  Sparkles,
  X,
  AlertCircle,
  CheckCircle,
  Loader,
  ChevronRight,
  Search,
  BookOpen,
  Download,
  LayoutGrid,
  Wand2,
  Image as ImageIcon,
  Lock,
  Crown,
  Film,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';

// ─── Constants ────────────────────────────────────────────────────────────────

type ModelProvider = 'kie';

const AI_MODELS: { id: string; label: string; emoji: string; description: string; provider: ModelProvider; kieModel?: string; badge?: string }[] = [
  { id: 'nano-banana',     label: 'Nano Banana',     emoji: '🍌', description: 'Google Gemini 2.5 Flash Image',  provider: 'kie', kieModel: 'google/nano-banana' },
  { id: 'nano-banana-pro', label: 'Nano Banana Pro', emoji: '🌟', description: 'Google Gemini 3 Pro Image 4K',   provider: 'kie', kieModel: 'nano-banana-pro',    badge: 'PRO' },
  { id: 'chatgpt-2',       label: 'Chat GPT 2.0',    emoji: '🤖', description: 'OpenAI GPT Image 2',             provider: 'kie', kieModel: 'gpt-image-2-text-to-image' },
];

const ASPECT_RATIOS = [
  { label: '1:1',   width: 1024, height: 1024 },
  { label: '9:16',  width: 720,  height: 1280 },
  { label: '16:9',  width: 1280, height: 720  },
  { label: '3:4',   width: 768,  height: 1024 },
  { label: '4:3',   width: 1024, height: 768  },
  { label: '21:9',  width: 1344, height: 576  },
];

const STYLE_PRESETS = [
  { label: 'Auto',                   value: '__auto__' },
  { label: 'Cinematic',              value: 'cinematic, dramatic lighting, film grain, movie still' },
  { label: 'Commercial Advertising', value: 'commercial advertising, professional product photography, studio lighting, high-end brand aesthetic' },
  { label: 'POV',                    value: 'POV shot, first person perspective, point of view, immersive angle' },
  { label: 'UGC',                    value: 'UGC style, user generated content, casual authentic photo, natural lighting, smartphone quality' },
  { label: '45 Degree View',         value: '45 degree angle view, elevated perspective, three-quarter view, isometric style' },
  { label: '3D Character',           value: '3D character render, stylized 3D, Pixar style, clay render, octane render' },
  { label: 'Infographic',            value: 'infographic style, clean layout, data visualization, flat design, informational graphic' },
];

const TOKEN_COST_KIE = 20;

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

// ─── Types ────────────────────────────────────────────────────────────────────

type GeneratedImage = {
  url: string;
  prompt: string;
  style: string;
  model: string;
  ratio: string;
  timestamp: number;
};

type AlertState = { type: 'error' | 'success'; message: string } | null;

type Prompt = {
  id: string;
  title: string;
  content: string;
  category?: string;
  image_url?: string;
  is_locked?: boolean;
};

type Sheet = 'model' | 'ratio' | 'style' | 'gallery' | null;

// ─── Prompt Gallery Panel ─────────────────────────────────────────────────────

function PromptGallerySheet({
  onSelect,
  onClose,
}: {
  onSelect: (text: string) => void;
  onClose: () => void;
}) {
  const { user, userTier } = useAuth();
  const isFreeTier = !user || (userTier && userTier.tier_slug === 'free');
  const [prompts, setPrompts] = useState<Prompt[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('Semua');
  const [categories, setCategories] = useState<string[]>([]);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from('prompts')
        .select('id, title, content, category, image_url, is_locked')
        .order('copy_count', { ascending: false });
      if (data) {
        setPrompts(data);
        const cats = [...new Set(data.map(p => p.category).filter(Boolean))] as string[];
        cats.sort((a, b) => a.localeCompare(b));
        setCategories(cats);
      }
      setLoading(false);
    })();
  }, []);

  const filtered = prompts.filter((p) => {
    const q = search.toLowerCase();
    const matchSearch = !search ||
      p.title.toLowerCase().includes(q) ||
      p.content.toLowerCase().includes(q) ||
      (p.category && p.category.toLowerCase().includes(q));
    const matchCategory = selectedCategory === 'Semua' || p.category === selectedCategory;
    return matchSearch && matchCategory;
  });

  return (
    <BottomSheet onClose={onClose} title="Prompt Galerix" subtitle={`${prompts.length} prompt tersedia`}>
      <div className="px-4 pb-3 space-y-3">
        {/* Search */}
        <div className="relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari prompt..."
            className="w-full pl-9 pr-9 py-2.5 bg-gray-100 rounded-xl text-sm text-gray-700 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-gray-300 transition"
          />
          {search && (
            <button
              onClick={() => setSearch('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-gray-300 flex items-center justify-center"
            >
              <X size={10} className="text-white" />
            </button>
          )}
        </div>
        {/* Category tabs */}
        <div className="relative -mx-4 px-4">
          <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide" style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
            {['Semua', ...categories].map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`flex-shrink-0 px-3.5 py-1.5 rounded-full text-[11px] font-semibold transition whitespace-nowrap ${
                  selectedCategory === cat
                    ? 'bg-gray-900 text-white shadow-md'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200 active:scale-95'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          <div className="absolute right-0 top-0 bottom-2 w-8 bg-gradient-to-l from-white to-transparent pointer-events-none" />
        </div>
      </div>
      <div className="overflow-y-auto px-4 space-y-1 flex-1" style={{ maxHeight: '60vh' }}>
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader size={20} className="animate-spin text-gray-400" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-sm text-gray-400">Tiada prompt ditemui</p>
          </div>
        ) : (
          <>
            <p className="text-[10px] font-medium text-gray-400 px-1 pb-1">{filtered.length} hasil</p>
            {filtered.map((p) => {
              const locked = p.is_locked && isFreeTier;
              return (
              <button
                key={p.id}
                onClick={() => {
                  if (locked) return;
                  onSelect(p.content);
                  onClose();
                }}
                className={`w-full flex items-start gap-3 p-3 rounded-2xl transition text-left group ${locked ? 'opacity-60' : 'hover:bg-gray-100'}`}
              >
                {p.image_url ? (
                  <div className="relative w-10 h-10 flex-shrink-0">
                    <img src={p.image_url} alt="" className={`w-10 h-10 rounded-xl object-cover ${locked ? 'blur-[2px]' : ''}`} />
                    {locked && (
                      <div className="absolute inset-0 flex items-center justify-center">
                        <div className="w-5 h-5 rounded-full bg-white/90 flex items-center justify-center shadow-sm">
                          <Lock size={10} className="text-gray-700" strokeWidth={2.5} />
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="relative w-10 h-10 rounded-xl bg-gray-100 flex items-center justify-center flex-shrink-0">
                    {locked ? (
                      <Lock size={14} className="text-gray-400" strokeWidth={2.5} />
                    ) : (
                      <Sparkles size={16} className="text-gray-400" />
                    )}
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-gray-900 truncate">{p.title}</p>
                    {p.category && (
                      <span className="text-[9px] font-medium text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded flex-shrink-0">{p.category}</span>
                    )}
                  </div>
                  {locked ? (
                    <div className="flex items-center gap-1.5 mt-1">
                      <Lock size={10} className="text-amber-500" />
                      <span className="text-[11px] font-semibold text-amber-600">Premium sahaja</span>
                    </div>
                  ) : (
                    <p className="text-xs text-gray-500 line-clamp-2 mt-0.5 leading-relaxed">{p.content}</p>
                  )}
                </div>
                {locked ? (
                  <div className="flex-shrink-0 mt-1">
                    <Crown size={14} className="text-amber-400" />
                  </div>
                ) : (
                  <ChevronRight size={14} className="text-gray-300 group-hover:text-gray-500 flex-shrink-0 mt-1 transition-colors" />
                )}
              </button>
              );
            })}
          </>
        )}
      </div>
    </BottomSheet>
  );
}

// ─── Generic Bottom Sheet ─────────────────────────────────────────────────────

function BottomSheet({
  children,
  onClose,
  title,
  subtitle,
}: {
  children: React.ReactNode;
  onClose: () => void;
  title: string;
  subtitle?: string;
}) {
  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-[2px]"
        onClick={onClose}
      />
      {/* Sheet */}
      <div className="relative bg-white w-full rounded-t-[28px] shadow-2xl flex flex-col max-w-lg mx-auto animate-slide-up">
        {/* Drag handle */}
        <div className="flex justify-center pt-3 pb-0.5">
          <div className="w-9 h-[3px] bg-gray-200 rounded-full" />
        </div>
        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-3 pb-3">
          <div>
            <h3 className="text-[17px] font-bold text-gray-900 tracking-tight">{title}</h3>
            {subtitle && <p className="text-xs text-gray-400 mt-0.5">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center transition-colors"
          >
            <X size={14} className="text-gray-500" />
          </button>
        </div>
        {children}
        {/* Safe area spacer */}
        <div className="h-6" />
      </div>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export function ImageGenerator({ onTurnIntoVideo }: { onTurnIntoVideo?: (imageUrl: string) => void }) {
  const { user, tokenBalance, refreshTokenBalance } = useAuth();

  const [prompt, setPrompt] = useState('');
  const [selectedModel, setSelectedModel] = useState(AI_MODELS[0]);
  const [selectedStyle, setSelectedStyle] = useState(STYLE_PRESETS[0]);
  const [selectedRatio, setSelectedRatio] = useState(ASPECT_RATIOS[0]);
  const [enhance, setEnhance] = useState(true);
  const [count, setCount] = useState(1);
  const [refImages, setRefImages] = useState<{ file: File; preview: string }[]>([]);

  const [generating, setGenerating] = useState(false);
  const [genProgress, setGenProgress] = useState(0);
  const [genStage, setGenStage] = useState('');
  const [currentImage, setCurrentImage] = useState<GeneratedImage | null>(null);
  const [history, setHistory] = useState<GeneratedImage[]>([]);
  const [openSheet, setOpenSheet] = useState<Sheet>(null);
  const [alert, setAlert] = useState<AlertState>(null);
  const [imageLoading, setImageLoading] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const balance = tokenBalance?.balance ?? 0;
  const TOKEN_COST = TOKEN_COST_KIE;
  const totalCost = TOKEN_COST * count;
  const hasEnoughTokens = balance >= totalCost;

  function showAlert(type: 'error' | 'success', message: string) {
    setAlert({ type, message });
    setTimeout(() => setAlert(null), 3500);
  }

  function handleImageFiles(files: FileList | null) {
    if (!files) return;
    const validFiles = Array.from(files)
      .filter(f => f.type.startsWith('image/'))
      .slice(0, 5 - refImages.length);
    validFiles.forEach(file => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const dataUrl = e.target?.result as string;
        if (dataUrl) {
          setRefImages(prev => [...prev, { file, preview: dataUrl }].slice(0, 5));
        }
      };
      reader.readAsDataURL(file);
    });
  }

  function removeRefImage(index: number) {
    setRefImages(prev => prev.filter((_, i) => i !== index));
  }

  const generate = useCallback(async () => {
    if (!prompt.trim()) { showAlert('error', 'Masukkan prompt dahulu.'); return; }
    if (!user) { showAlert('error', 'Sila log masuk.'); return; }
    if (!hasEnoughTokens) { showAlert('error', `Perlu ${totalCost} token. Baki: ${balance}.`); return; }

    setGenerating(true);
    setImageLoading(true);
    setGenProgress(5);
    setGenStage('Menyediakan permintaan...');

    const { data: tokenResult } = await supabase.rpc('use_user_tokens', {
      p_user_id: user.id,
      p_amount: totalCost,
      p_description: `AI Image Generator (${selectedModel.label}) x${count}`,
    });

    if (!tokenResult?.success) {
      showAlert('error', tokenResult?.message || 'Token tidak mencukupi.');
      setGenerating(false);
      setImageLoading(false);
      return;
    }

    await refreshTokenBalance();
    setGenProgress(10);

    let fullPrompt = prompt.trim();

    if (selectedStyle.value === '__auto__') {
      setGenStage('AI sedang memperbaiki prompt anda...');
      setGenProgress(12);
      try {
        const aiResp = await fetch(`${SUPABASE_URL}/functions/v1/ai-chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
          body: JSON.stringify({
            model: 'gemini-2.0-flash',
            messages: [
              { role: 'user', content: `You are an expert AI image prompt engineer. Enhance the following image generation prompt to make it more detailed, vivid, and optimized for AI image generation. Add style keywords, lighting, composition, mood, and technical quality terms. Keep it concise (under 100 words). Only output the enhanced prompt, nothing else.\n\nOriginal prompt: "${fullPrompt}"` }
            ],
            userId: user.id,
            tokenCost: 0,
          }),
        });
        const aiData = await aiResp.json();
        if (aiResp.ok && aiData.reply) {
          fullPrompt = aiData.reply.trim();
        }
      } catch {
        // fallback to original prompt if AI fails
      }
    } else {
      const styleSuffix = selectedStyle.value ? `, ${selectedStyle.value}` : '';
      fullPrompt = `${fullPrompt}${styleSuffix}`;
    }

    setGenStage(`Menghantar ${count} permintaan ke model AI...`);

    const generatedImages: GeneratedImage[] = [];

    for (let imgIdx = 0; imgIdx < count; imgIdx++) {
      if (count > 1) {
        setGenStage(`Menjana gambar ${imgIdx + 1} daripada ${count}...`);
      }
      const baseProgress = 10 + (imgIdx / count) * 85;
      setGenProgress(baseProgress);

      const resp = await fetch(
        `${SUPABASE_URL}/functions/v1/kie-image-generate`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
          },
          body: JSON.stringify({
            model: selectedModel.kieModel,
            prompt: fullPrompt,
            aspect_ratio: selectedRatio.label,
            ...(refImages.length > 0 ? { reference_images_data: refImages.map(img => img.preview) } : {}),
          }),
        }
      );
      const createData = await resp.json();
      if (!resp.ok || createData.error) {
        if (generatedImages.length === 0) {
          showAlert('error', createData.error || 'Gagal cipta tugas.');
          setGenerating(false);
          setImageLoading(false);
          return;
        }
        break;
      }
      const taskId: string = createData.taskId;

      setGenProgress(baseProgress + 5);
      if (count > 1) {
        setGenStage(`Memproses gambar ${imgIdx + 1} daripada ${count}...`);
      } else {
        setGenStage('Model sedang memproses...');
      }

      const pollStages = [
        'Menganalisis prompt & rujukan...',
        'Menjana komposisi imej...',
        'Membina butiran visual...',
        'Memperhalus tekstur & warna...',
        'Mengoptimumkan kualiti akhir...',
      ];
      let imageUrl = '';
      for (let i = 0; i < 30; i++) {
        await new Promise((r) => setTimeout(r, 3000));
        const segmentProgress = baseProgress + 5 + ((i + 1) / 30) * ((85 / count) - 5);
        setGenProgress(Math.min(segmentProgress, 95));
        if (count === 1) {
          const stageIdx = Math.min(Math.floor(i / 6), pollStages.length - 1);
          setGenStage(pollStages[stageIdx]);
        }

        const pollResp = await fetch(
          `${SUPABASE_URL}/functions/v1/kie-image-generate/status?taskId=${taskId}`,
          { headers: { Authorization: `Bearer ${SUPABASE_ANON_KEY}` } }
        );
        const pollData = await pollResp.json();
        if (pollData.status === 'done' && pollData.url) {
          imageUrl = pollData.url;
          break;
        }
        if (pollData.status === 'failed') {
          if (generatedImages.length === 0) {
            showAlert('error', pollData.error || 'Penjanaan gagal.');
            setGenerating(false);
            setImageLoading(false);
            return;
          }
          break;
        }
      }

      if (imageUrl) {
        const newImage: GeneratedImage = {
          url: imageUrl,
          prompt: prompt.trim(),
          style: selectedStyle.label,
          model: selectedModel.label,
          ratio: selectedRatio.label,
          timestamp: Date.now(),
        };
        generatedImages.push(newImage);
        setCurrentImage(newImage);
        setHistory((prev) => [newImage, ...prev].slice(0, 20));
      }
    }

    setGenProgress(100);
    setGenStage('Siap!');
    setGenerating(false);

    if (generatedImages.length > 0) {
      showAlert('success', `${generatedImages.length} gambar dijana! ${totalCost} token digunakan.`);
    } else {
      showAlert('error', 'Masa tamat. Cuba lagi.');
    }
    setImageLoading(false);
  }, [prompt, selectedModel, selectedStyle, selectedRatio, enhance, count, user, hasEnoughTokens, totalCost, balance, refreshTokenBalance, refImages]);

  async function handleDownload() {
    if (!currentImage) return;
    try {
      let blob: Blob | null = null;
      try {
        const response = await fetch(currentImage.url);
        if (response.ok) blob = await response.blob();
      } catch {
        blob = null;
      }
      if (!blob) {
        const proxyUrl = `${SUPABASE_URL}/functions/v1/kie-image-generate/download?url=${encodeURIComponent(currentImage.url)}`;
        const response = await fetch(proxyUrl, {
          headers: { Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
        });
        if (!response.ok) throw new Error('proxy failed');
        blob = await response.blob();
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `galerix-${currentImage.timestamp}.jpg`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showAlert('success', 'Gambar dimuat turun.');
    } catch {
      showAlert('error', 'Gagal memuat turun.');
    }
  }

  return (
    <div className="flex flex-col min-h-full bg-[#f0f2f5]">

      {/* Alert */}
      {alert && (
        <div className={`fixed top-4 left-1/2 -translate-x-1/2 z-[70] flex items-center gap-2.5 px-4 py-3 rounded-2xl shadow-xl text-sm font-medium w-[calc(100%-2rem)] max-w-sm ${
          alert.type === 'error' ? 'bg-gray-900 text-white' : 'bg-gray-900 text-white'
        }`}>
          {alert.type === 'error' ? <AlertCircle size={15} className="text-red-400 flex-shrink-0" /> : <CheckCircle size={15} className="text-emerald-400 flex-shrink-0" />}
          <span className="flex-1 text-xs">{alert.message}</span>
          <button onClick={() => setAlert(null)}><X size={13} className="opacity-50 hover:opacity-100" /></button>
        </div>
      )}

      {/* Sheets */}
      {openSheet === 'gallery' && (
        <PromptGallerySheet onSelect={(t) => setPrompt(t)} onClose={() => setOpenSheet(null)} />
      )}

      {openSheet === 'model' && (
        <BottomSheet onClose={() => setOpenSheet(null)} title="Model AI" subtitle="Pilih model untuk jana gambar">
          <div className="px-4 space-y-2.5 pb-2">
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest px-1 pt-1">Google & OpenAI via KIE</p>
            {AI_MODELS.map((m) => {
              const isSelected = selectedModel.id === m.id;
              return (
                <button
                  key={m.id}
                  onClick={() => { setSelectedModel(m); setOpenSheet(null); }}
                  className={`w-full flex items-center gap-4 px-4 py-4 rounded-2xl transition active:scale-[0.98] ${
                    isSelected ? 'bg-gray-900 shadow-lg shadow-gray-900/20' : 'bg-gray-100 hover:bg-gray-200'
                  }`}
                >
                  <div className={`w-11 h-11 rounded-2xl flex items-center justify-center text-2xl flex-shrink-0 ${
                    isSelected ? 'bg-white/15' : 'bg-white shadow-sm'
                  }`}>
                    {m.emoji}
                  </div>
                  <div className="flex-1 text-left">
                    <div className="flex items-center gap-2">
                      <p className={`font-bold text-[15px] leading-tight ${isSelected ? 'text-white' : 'text-gray-900'}`}>{m.label}</p>
                      {m.badge && (
                        <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${
                          m.badge === 'PRO'
                            ? (isSelected ? 'bg-amber-400/30 text-amber-200' : 'bg-amber-100 text-amber-600')
                            : (isSelected ? 'bg-emerald-400/30 text-emerald-200' : 'bg-emerald-100 text-emerald-600')
                        }`}>{m.badge}</span>
                      )}
                    </div>
                    <p className={`text-xs mt-0.5 ${isSelected ? 'text-white/60' : 'text-gray-400'}`}>{m.description}</p>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${isSelected ? 'bg-white/20 text-white/70' : 'bg-blue-100 text-blue-600'}`}>20 token</span>
                    {isSelected && (
                      <div className="w-6 h-6 rounded-full bg-white/20 flex items-center justify-center">
                        <CheckCircle size={14} className="text-white" />
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </BottomSheet>
      )}

      {openSheet === 'ratio' && (
        <BottomSheet onClose={() => setOpenSheet(null)} title="Nisbah Saiz" subtitle="Pilih dimensi gambar">
          <div className="px-4 grid grid-cols-3 gap-2.5">
            {ASPECT_RATIOS.map((r) => {
              const isSelected = selectedRatio.label === r.label;
              const isWide = r.width > r.height;
              const isTall = r.height > r.width;
              return (
                <button
                  key={r.label}
                  onClick={() => { setSelectedRatio(r); setOpenSheet(null); }}
                  className={`flex flex-col items-center gap-2.5 py-5 px-2 rounded-2xl transition active:scale-95 ${
                    isSelected ? 'bg-gray-900 shadow-lg shadow-gray-900/20' : 'bg-gray-100 hover:bg-gray-200'
                  }`}
                >
                  <div className={`rounded-[4px] border-[2.5px] flex-shrink-0 ${
                    isWide ? 'w-9 h-[22px]' : isTall ? 'w-[22px] h-9' : 'w-7 h-7'
                  } ${isSelected ? 'border-white/70 bg-white/20' : 'border-gray-400'}`} />
                  <span className={`text-xs font-bold ${isSelected ? 'text-white' : 'text-gray-700'}`}>{r.label}</span>
                  <span className={`text-[10px] leading-none ${isSelected ? 'text-white/50' : 'text-gray-400'}`}>{r.width}×{r.height}</span>
                </button>
              );
            })}
          </div>
        </BottomSheet>
      )}

      {openSheet === 'style' && (
        <BottomSheet onClose={() => setOpenSheet(null)} title="Gaya Gambar" subtitle="Pilih gaya untuk jana gambar">
          <div className="px-4 grid grid-cols-2 gap-2.5">
            {STYLE_PRESETS.map((s) => {
              const isSelected = selectedStyle.label === s.label;
              const isAuto = s.value === '__auto__';
              return (
                <button
                  key={s.label}
                  onClick={() => { setSelectedStyle(s); setOpenSheet(null); }}
                  className={`flex items-center justify-between px-4 py-3.5 rounded-2xl transition active:scale-95 text-left ${
                    isAuto && isSelected ? 'bg-gradient-to-r from-blue-600 to-cyan-500 shadow-lg shadow-blue-500/25' :
                    isAuto && !isSelected ? 'bg-gradient-to-r from-blue-50 to-cyan-50 border border-blue-200 hover:border-blue-300' :
                    isSelected ? 'bg-gray-900 shadow-lg shadow-gray-900/20' : 'bg-gray-100 hover:bg-gray-200'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {isAuto && <Sparkles size={14} className={isSelected ? 'text-white' : 'text-blue-500'} />}
                    <span className={`text-sm font-semibold ${
                      isAuto && isSelected ? 'text-white' :
                      isAuto && !isSelected ? 'text-blue-700' :
                      isSelected ? 'text-white' : 'text-gray-800'
                    }`}>{s.label}</span>
                  </div>
                  {isAuto && !isSelected && (
                    <span className="text-[9px] font-bold text-blue-500 bg-blue-100 px-1.5 py-0.5 rounded-full">AI</span>
                  )}
                  {isSelected && (
                    <div className={`w-4 h-4 rounded-full flex items-center justify-center flex-shrink-0 ${isAuto ? 'bg-white/30' : 'bg-white/20'}`}>
                      <CheckCircle size={10} className="text-white" />
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </BottomSheet>
      )}

      {/* ── Main Canvas ── */}
      <div className="flex-1 flex flex-col items-center justify-center px-4 pb-52 pt-4 min-h-[calc(100vh-120px)]">

        {/* History toggle */}
        {history.length > 0 && (
          <div className="w-full max-w-md mb-3 flex justify-end">
            <button
              onClick={() => setShowHistory(!showHistory)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                showHistory ? 'bg-gray-900 text-white' : 'bg-white text-gray-600 border border-gray-200'
              }`}
            >
              <LayoutGrid size={11} />
              {showHistory ? 'Sembunyi Sejarah' : `Sejarah (${history.length})`}
            </button>
          </div>
        )}

        {/* History grid */}
        {showHistory && history.length > 0 && (
          <div className="w-full max-w-md mb-4">
            <div className="grid grid-cols-3 gap-2">
              {history.map((img) => (
                <button
                  key={img.timestamp}
                  onClick={() => { setCurrentImage(img); setImageLoading(true); setShowHistory(false); }}
                  className={`relative aspect-square rounded-2xl overflow-hidden bg-gray-200 group transition ${
                    currentImage?.timestamp === img.timestamp ? 'ring-2 ring-gray-900' : 'hover:ring-2 hover:ring-gray-400'
                  }`}
                >
                  <img src={img.url} alt="" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Image canvas */}
        {generating ? (
          <div className="w-full max-w-md flex flex-col items-center justify-center gap-4 py-12 px-6 bg-white rounded-3xl shadow-sm border border-gray-100">
            {/* Animated icon */}
            <div className="relative w-24 h-24 flex items-center justify-center">
              <div className="absolute inset-0 rounded-full border-[3px] border-gray-100" />
              <svg className="absolute inset-0 w-24 h-24 -rotate-90" viewBox="0 0 96 96">
                <circle
                  cx="48" cy="48" r="44"
                  fill="none"
                  stroke="url(#progress-gradient)"
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeDasharray={`${2 * Math.PI * 44}`}
                  strokeDashoffset={`${2 * Math.PI * 44 * (1 - genProgress / 100)}`}
                  className="transition duration-300 ease-out"
                />
                <defs>
                  <linearGradient id="progress-gradient" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#2563eb" />
                    <stop offset="100%" stopColor="#06b6d4" />
                  </linearGradient>
                </defs>
              </svg>
              <div className="w-14 h-14 rounded-full bg-gradient-to-br from-blue-500 to-cyan-500 flex items-center justify-center shadow-lg shadow-blue-200">
                <Wand2 size={22} className="text-white animate-pulse" />
              </div>
            </div>

            {/* Progress percentage */}
            <div className="text-center">
              <p className="text-2xl font-bold text-gray-900">{Math.round(genProgress)}%</p>
              <p className="text-sm text-gray-500 mt-1 font-medium">{genStage}</p>
            </div>

            {/* Progress bar */}
            <div className="w-full max-w-[260px] h-1.5 bg-gray-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-blue-500 to-cyan-500 rounded-full transition duration-300 ease-out"
                style={{ width: `${genProgress}%` }}
              />
            </div>

            {/* Model info */}
            <div className="flex items-center gap-2 mt-1">
              <span className="text-lg">{selectedModel.emoji}</span>
              <span className="text-xs font-medium text-gray-400">{selectedModel.label}</span>
            </div>
          </div>
        ) : currentImage ? (
          <div className="w-full max-w-md">
            <div className="relative rounded-3xl overflow-hidden bg-gray-200 shadow-sm">
              {imageLoading && (
                <div className="absolute inset-0 flex items-center justify-center bg-gray-100 z-10">
                  <Loader size={24} className="text-gray-400 animate-spin" />
                </div>
              )}
              <img
                src={currentImage.url}
                alt={currentImage.prompt}
                className="w-full object-cover transition-opacity duration-300"
                style={{ opacity: imageLoading ? 0 : 1 }}
                onLoad={() => setImageLoading(false)}
                onError={() => setImageLoading(false)}
              />
              {/* Overlay actions */}
              {!imageLoading && (
                <div className="absolute top-3 right-3 flex flex-col gap-2">
                  <button
                    onClick={handleDownload}
                    className="w-9 h-9 bg-black/50 backdrop-blur-md rounded-full flex items-center justify-center hover:bg-black/70 transition-colors"
                  >
                    <Download size={15} className="text-white" />
                  </button>
                  <button
                    onClick={generate}
                    disabled={!hasEnoughTokens}
                    className="w-9 h-9 bg-black/50 backdrop-blur-md rounded-full flex items-center justify-center hover:bg-black/70 transition-colors disabled:opacity-40"
                  >
                    <RefreshCw size={15} className="text-white" />
                  </button>
                  {onTurnIntoVideo && (
                    <button
                      onClick={() => onTurnIntoVideo(currentImage.url)}
                      className="w-9 h-9 bg-gradient-to-br from-blue-500 to-cyan-500 rounded-full flex items-center justify-center hover:from-blue-600 hover:to-cyan-600 transition shadow-lg shadow-blue-500/30"
                      title="Turn into Video"
                    >
                      <Film size={15} className="text-white" />
                    </button>
                  )}
                </div>
              )}
            </div>
            {/* Meta */}
            <div className="mt-2.5 px-1 flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-semibold text-gray-500">{currentImage.model}</span>
              <span className="text-gray-300">·</span>
              <span className="text-[11px] text-gray-400">{currentImage.style}</span>
              <span className="text-gray-300">·</span>
              <span className="text-[11px] text-gray-400">{currentImage.ratio}</span>
            </div>
            <p className="mt-1 px-1 text-xs text-gray-400 line-clamp-2 leading-relaxed">{currentImage.prompt}</p>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center gap-3 py-12">
            <div className="w-16 h-16 rounded-3xl bg-gray-200 flex items-center justify-center">
              <ImageIcon size={28} className="text-gray-400" strokeWidth={1.5} />
            </div>
            <div className="text-center">
              <p className="font-semibold text-gray-700">Tiada gambar lagi</p>
              <p className="text-sm text-gray-400 mt-0.5">Gambar terbaru anda akan muncul di sini.</p>
            </div>
          </div>
        )}
      </div>

      {/* ── Floating Toolbar ── */}
      <div className="fixed bottom-28 left-0 right-0 z-40 flex flex-col items-center px-4 gap-2.5">

        {/* Main input card */}
        <div className="w-full max-w-md bg-white rounded-3xl shadow-xl border border-gray-200/80 overflow-hidden">

          {/* Prompt row */}
          <div className="flex items-center gap-2 px-3 py-3">
            <button
              onClick={() => fileInputRef.current?.click()}
              className="w-10 h-10 rounded-2xl bg-gray-100 hover:bg-gray-200 flex items-center justify-center flex-shrink-0 transition-colors"
            >
              <Upload size={17} className="text-gray-500" />
            </button>

            {/* Inline reference thumbnails */}
            {refImages.length > 0 && (
              <div className="flex items-center gap-1 flex-shrink-0">
                {refImages.map((img, i) => (
                  <div key={i} className="relative flex-shrink-0" style={{ zIndex: refImages.length - i }}>
                    <div
                      className="rounded-full border-2 border-gray-100"
                      style={{
                        width: 28,
                        height: 28,
                        backgroundImage: `url(${img.preview})`,
                        backgroundSize: 'cover',
                        backgroundPosition: 'center',
                      }}
                    />
                    <button
                      onClick={() => removeRefImage(i)}
                      className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-red-500 rounded-full flex items-center justify-center"
                    >
                      <X size={7} className="text-white" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Huraikan gambar yang anda ingin jana..."
              className="flex-1 text-sm text-gray-800 placeholder-gray-400 bg-transparent focus:outline-none min-w-0"
              onKeyDown={(e) => { if (e.key === 'Enter') generate(); }}
              onPaste={(e) => {
                const items = e.clipboardData?.items;
                if (!items) return;
                const imageItems = Array.from(items).filter(item => item.type.startsWith('image/'));
                if (imageItems.length > 0) {
                  e.preventDefault();
                  const files = imageItems
                    .map(item => item.getAsFile())
                    .filter((f): f is File => f !== null);
                  const dt = new DataTransfer();
                  files.forEach(f => dt.items.add(f));
                  handleImageFiles(dt.files);
                }
              }}
            />
            {/* Enhance toggle */}
            <div className="flex items-center gap-1.5 flex-shrink-0">
              <span className="text-[9px] font-bold text-gray-400 uppercase tracking-wider hidden sm:block">Enhance</span>
              <button
                onClick={() => setEnhance(!enhance)}
                className={`relative rounded-full transition-colors duration-200 flex-shrink-0 ${enhance ? 'bg-gray-800' : 'bg-gray-300'}`}
                style={{ height: '22px', width: '40px' }}
              >
                <div
                  className="absolute top-[2px] bg-white rounded-full shadow-sm transition-transform duration-200"
                  style={{ width: '18px', height: '18px', transform: enhance ? 'translateX(20px)' : 'translateX(2px)' }}
                />
              </button>
            </div>
          </div>

          {/* Toolbar row */}
          <div className="border-t border-gray-100 flex items-center gap-1.5 px-3 py-2.5 overflow-x-auto no-scrollbar">

            {/* Model */}
            <button
              onClick={() => setOpenSheet('model')}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl transition-colors flex-shrink-0 bg-blue-50 hover:bg-blue-100 border border-blue-200"
            >
              <span className="text-sm leading-none">{selectedModel.emoji}</span>
              <span className="text-xs font-semibold whitespace-nowrap text-blue-700">{selectedModel.label}</span>
              {selectedModel.badge && (
                <span className="text-[8px] font-bold bg-blue-600 text-white px-1 py-0.5 rounded-full leading-none">{selectedModel.badge}</span>
              )}
            </button>

            {/* Ratio */}
            <button
              onClick={() => setOpenSheet('ratio')}
              className="flex items-center gap-1.5 px-2.5 py-1.5 bg-gray-100 hover:bg-gray-200 rounded-xl transition-colors flex-shrink-0"
            >
              <div className={`border-[2px] border-gray-500 rounded-[3px] flex-shrink-0 ${
                selectedRatio.width > selectedRatio.height ? 'w-4 h-2.5' :
                selectedRatio.height > selectedRatio.width ? 'w-2.5 h-4' : 'w-3 h-3'
              }`} />
              <span className="text-xs font-semibold text-gray-700 whitespace-nowrap">{selectedRatio.label}</span>
            </button>

            {/* Count */}
            <button
              onClick={() => setCount(count === 1 ? 2 : count === 2 ? 4 : 1)}
              className="flex items-center gap-1 px-2.5 py-1.5 bg-gray-100 hover:bg-gray-200 rounded-xl transition-colors flex-shrink-0"
            >
              <span className="text-[10px] font-bold text-gray-400">#</span>
              <span className="text-xs font-semibold text-gray-700">{count}</span>
            </button>

            {/* Style - hidden when Auto */}
            {selectedStyle.value !== '__auto__' && (
              <button
                onClick={() => setOpenSheet('style')}
                className="flex items-center gap-1.5 px-2.5 py-1.5 bg-gray-100 hover:bg-gray-200 rounded-xl transition-colors flex-shrink-0"
              >
                <Sparkles size={13} className="text-gray-500" />
                <span className="text-xs font-semibold text-gray-700 whitespace-nowrap">{selectedStyle.label}</span>
              </button>
            )}

            {/* Prompt Galerix */}
            <button
              onClick={() => setOpenSheet('gallery')}
              className="flex items-center gap-1.5 px-2.5 py-1.5 bg-gray-100 hover:bg-gray-200 rounded-xl transition-colors flex-shrink-0"
            >
              <BookOpen size={13} className="text-gray-500" />
            </button>
          </div>

          {/* Generate button row */}
          <div className="border-t border-gray-100 px-3 py-2.5">
            <button
              onClick={generate}
              disabled={generating || !user || !hasEnoughTokens || !prompt.trim()}
              className="w-full flex items-center justify-center gap-2 py-3 bg-gray-900 hover:bg-gray-800 text-white font-bold text-sm rounded-2xl disabled:opacity-40 disabled:cursor-not-allowed transition active:scale-[0.98]"
            >
              {generating ? (
                <Loader size={16} className="animate-spin" />
              ) : (
                <>
                  <Wand2 size={16} />
                  Generate
                  <span className="flex items-center gap-1 text-xs font-medium opacity-70">
                    <Zap size={11} strokeWidth={2.5} />{totalCost} token
                  </span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Token warning inline */}
        {user && !hasEnoughTokens && (
          <div className="w-full max-w-md flex items-center gap-2 px-3 py-2 bg-amber-50 border border-amber-200 rounded-2xl">
            <Zap size={13} className="text-amber-500 flex-shrink-0" />
            <p className="text-xs text-amber-700 font-medium">Token tidak mencukupi — perlu {totalCost}, baki {balance}</p>
          </div>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => { handleImageFiles(e.target.files); e.target.value = ''; }}
      />
    </div>
  );
}
