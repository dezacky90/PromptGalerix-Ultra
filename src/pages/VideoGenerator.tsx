import { useState, useCallback, useRef, useEffect } from 'react';
import { Wand2, Download, RefreshCw, Zap, ImagePlus, X, AlertCircle, CheckCircle, Loader, Play, Pause, Clock, LayoutGrid, Search, Sparkles, ChevronRight, BookOpen, Film, Music, Frame as FrameIcon, Lock, Crown } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';

// ─── Engine / Model definitions ──────────────────────────────────────────────

interface VideoEngine {
  id: string;
  kieModel: string;
  name: string;
  provider: string;
  description: string;
  tokenCost: number;
  gradient: string;
  badge: string;
  badgeColor: string;
  icon: string;
  maxDuration: number;
  comingSoon?: boolean;
  supportsVideo?: boolean;
  supportsAudio?: boolean;
  supportsFirstLastFrame?: boolean;
}

const VIDEO_ENGINES: VideoEngine[] = [
  {
    id: 'grok',
    kieModel: 'grok-imagine/text-to-video',
    name: 'Grok',
    provider: 'xAI',
    description: 'Aurora by xAI — kreativiti tinggi, gaya artistik unik',
    tokenCost: 50,
    gradient: 'from-gray-700 to-gray-900',
    badge: 'Aurora',
    badgeColor: 'bg-gray-100 text-gray-700 border-gray-300',
    icon: '⚡',
    maxDuration: 8,
    supportsFirstLastFrame: true,
  },
  {
    id: 'kling',
    kieModel: 'kling-2.6/text-to-video',
    name: 'Kling',
    provider: 'Kuaishou',
    description: 'Kling 2.6 — resolusi tinggi, gerakan sinemasik & realistik',
    tokenCost: 40,
    gradient: 'from-orange-500 to-rose-500',
    badge: 'v2.6',
    badgeColor: 'bg-orange-50 text-orange-700 border-orange-200',
    icon: '🔥',
    maxDuration: 10,
    supportsFirstLastFrame: true,
    comingSoon: true,
  },
  {
    id: 'kling-motion',
    kieModel: 'kling-2.6/motion-control',
    name: 'Kling Motion',
    provider: 'Kuaishou',
    description: 'Motion Control — kawalan gerakan dari video rujukan',
    tokenCost: 45,
    gradient: 'from-orange-400 to-amber-500',
    badge: 'Motion',
    badgeColor: 'bg-amber-50 text-amber-700 border-amber-200',
    icon: '🎯',
    maxDuration: 10,
    supportsVideo: true,
    comingSoon: true,
  },
  {
    id: 'veo',
    kieModel: 'veo3_fast',
    name: 'Veo 3',
    provider: 'Google',
    description: 'Google Veo 3 — sinematik, audio asli, realisme tinggi',
    tokenCost: 100,
    gradient: 'from-blue-500 to-cyan-400',
    badge: 'v3.1',
    badgeColor: 'bg-blue-50 text-blue-700 border-blue-200',
    icon: '🎬',
    maxDuration: 8,
    supportsFirstLastFrame: true,
  },
  {
    id: 'infinitalk',
    kieModel: 'infinitalk/from-audio',
    name: 'Infinitalk',
    provider: 'KIE',
    description: 'Lipsync AI — animate wajah dari audio, sesuai untuk avatar',
    tokenCost: 150,
    gradient: 'from-emerald-500 to-teal-500',
    badge: 'Lipsync',
    badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    icon: '🗣️',
    maxDuration: 30,
    supportsAudio: true,
  },
  {
    id: 'seedance',
    kieModel: 'bytedance/seedance-2.0/text-to-video',
    name: 'Seedance',
    provider: 'ByteDance',
    description: 'Seedance 2.0 — multimodal, audio asli, kamera sinematik',
    tokenCost: 55,
    gradient: 'from-rose-500 to-pink-500',
    badge: 'v2.0',
    badgeColor: 'bg-rose-50 text-rose-700 border-rose-200',
    icon: '🌱',
    maxDuration: 10,
    comingSoon: true,
  },
];

const DURATION_OPTIONS = [
  { label: '4s', seconds: 4 },
  { label: '5s', seconds: 5 },
  { label: '6s', seconds: 6 },
  { label: '8s', seconds: 8 },
];

const RATIO_OPTIONS = [
  { label: '16:9', value: '16:9', icon: '▬' },
  { label: '9:16', value: '9:16', icon: '▮' },
  { label: '1:1', value: '1:1', icon: '■' },
];

// ─── Types ───────────────────────────────────────────────────────────────────

type GeneratedVideo = {
  url: string;
  prompt: string;
  timestamp: number;
  engine: string;
  duration: number;
};

type Sheet = 'engine' | 'duration' | 'ratio' | 'gallery' | null;

type Prompt = {
  id: string;
  title: string;
  content: string;
  category?: string;
  image_url?: string;
  is_locked?: boolean;
};

// ─── Prompt Gallery Sheet ────────────────────────────────────────────────────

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

// ─── Bottom Sheet ─────────────────────────────────────────────────────────────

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
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-lg bg-white rounded-t-3xl shadow-2xl flex flex-col"
        style={{ maxHeight: '75vh' }}>
        <div className="flex items-center justify-between px-5 pt-5 pb-4 border-b border-gray-100 flex-shrink-0">
          <div>
            <h3 className="font-bold text-gray-900">{title}</h3>
            {subtitle && <p className="text-xs text-gray-400 mt-0.5">{subtitle}</p>}
          </div>
          <button onClick={onClose}
            className="w-8 h-8 rounded-xl bg-gray-100 hover:bg-gray-200 flex items-center justify-center transition-colors">
            <X size={14} className="text-gray-500" />
          </button>
        </div>
        <div className="overflow-y-auto flex-1 py-3">
          {children}
        </div>
        <div className="h-6" />
      </div>
    </div>
  );
}

// ─── Main Component ──────────────────────────────────────────────────────────

export function VideoGenerator({ initialRefImageUrl }: { initialRefImageUrl?: string | null }) {
  const { user, tokenBalance, refreshTokenBalance } = useAuth();
  const [prompt, setPrompt] = useState('');
  const [selectedEngine, setSelectedEngine] = useState<VideoEngine>(VIDEO_ENGINES[0]);
  const [selectedDuration, setSelectedDuration] = useState(DURATION_OPTIONS[1]);
  const [selectedRatio, setSelectedRatio] = useState(RATIO_OPTIONS[0]);
  const [generating, setGenerating] = useState(false);
  const [genStage, setGenStage] = useState('');
  const [genProgress, setGenProgress] = useState(0);
  const [currentVideo, setCurrentVideo] = useState<GeneratedVideo | null>(null);
  const [history, setHistory] = useState<GeneratedVideo[]>([]);
  const [openSheet, setOpenSheet] = useState<Sheet>(null);
  const [alert, setAlert] = useState<{ type: 'error' | 'success'; message: string } | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [refImages, setRefImages] = useState<{ file: File; preview: string }[]>([]);
  const [refVideo, setRefVideo] = useState<{ file: File; preview: string } | null>(null);
  const [refAudio, setRefAudio] = useState<{ file: File; name: string } | null>(null);
  const [resolution, setResolution] = useState<'480p' | '720p'>('720p');
  const [firstFrame, setFirstFrame] = useState<{ file: File; preview: string } | null>(null);
  const [lastFrame, setLastFrame] = useState<{ file: File; preview: string } | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const firstFrameInputRef = useRef<HTMLInputElement>(null);
  const lastFrameInputRef = useRef<HTMLInputElement>(null);

  const balance = tokenBalance?.balance ?? 0;
  const hasEnoughTokens = balance >= selectedEngine.tokenCost;
  const isInfinitalk = selectedEngine.id === 'infinitalk';
  const canGenerate = hasEnoughTokens && !generating && (isInfinitalk ? (refImages.length > 0 && !!refAudio) : !!prompt.trim());

  useEffect(() => {
    if (!initialRefImageUrl) return;
    fetch(initialRefImageUrl)
      .then(res => res.blob())
      .then(blob => {
        const file = new File([blob], 'reference-image.png', { type: blob.type || 'image/png' });
        const reader = new FileReader();
        reader.onload = (e) => {
          const dataUrl = e.target?.result as string;
          if (dataUrl) {
            setRefImages([{ file, preview: dataUrl }]);
          }
        };
        reader.readAsDataURL(file);
      })
      .catch(() => {});
  }, [initialRefImageUrl]);

  function showAlertMsg(type: 'error' | 'success', message: string) {
    setAlert({ type, message });
    setTimeout(() => setAlert(null), 4000);
  }

  function togglePlay() {
    if (!videoRef.current) return;
    if (isPlaying) videoRef.current.pause();
    else videoRef.current.play();
    setIsPlaying(!isPlaying);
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

  function removeImage(index: number) {
    setRefImages(prev => prev.filter((_, i) => i !== index));
  }

  function handleVideoFile(files: FileList | null) {
    if (!files || files.length === 0) return;
    const file = files[0];
    if (!file.type.startsWith('video/')) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      if (dataUrl) setRefVideo({ file, preview: dataUrl });
    };
    reader.readAsDataURL(file);
  }

  function handleAudioFile(files: FileList | null) {
    if (!files || files.length === 0) return;
    const file = files[0];
    if (!file.type.startsWith('audio/') && !file.name.endsWith('.mp3') && !file.name.endsWith('.wav')) return;
    setRefAudio({ file, name: file.name });
  }

  function handleFrameFile(files: FileList | null, type: 'first' | 'last') {
    if (!files || files.length === 0) return;
    const file = files[0];
    if (!file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      if (dataUrl) {
        if (type === 'first') setFirstFrame({ file, preview: dataUrl });
        else setLastFrame({ file, preview: dataUrl });
      }
    };
    reader.readAsDataURL(file);
  }

  const generate = useCallback(async () => {
    if (selectedEngine.id !== 'infinitalk' && !prompt.trim()) { showAlertMsg('error', 'Masukkan prompt dahulu.'); return; }
    if (!user) { showAlertMsg('error', 'Sila log masuk.'); return; }
    if (!hasEnoughTokens) { showAlertMsg('error', `Perlu ${selectedEngine.tokenCost} token. Baki: ${balance}.`); return; }
    if (selectedEngine.id === 'infinitalk' && (!refImages.length || !refAudio)) {
      showAlertMsg('error', 'Infinitalk memerlukan gambar wajah dan fail audio.');
      return;
    }

    setGenerating(true);
    setIsPlaying(false);
    setGenStage('Menolak token...');
    setGenProgress(5);

    const { data: tokenResult, error: tokenError } = await supabase.rpc('use_user_tokens', {
      p_user_id: user.id,
      p_amount: selectedEngine.tokenCost,
      p_description: `AI Video Generator (${selectedEngine.name})`,
    });

    if (tokenError) {
      console.error('Token RPC error:', tokenError);
      showAlertMsg('error', 'Ralat sistem token. Cuba semula.');
      setGenerating(false);
      setGenStage('');
      setGenProgress(0);
      return;
    }

    if (!tokenResult?.success) {
      showAlertMsg('error', tokenResult?.message || 'Token tidak mencukupi.');
      setGenerating(false);
      setGenStage('');
      setGenProgress(0);
      return;
    }

    await refreshTokenBalance();
    setGenStage('Menghantar ke AI...');
    setGenProgress(15);

    const apiUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/kie-video-generate`;
    const headers = {
      'Authorization': `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
      'Content-Type': 'application/json',
    };

    try {
      const payload: Record<string, unknown> = {
        model: selectedEngine.kieModel,
        prompt: prompt.trim() || (isInfinitalk ? 'A person talking naturally with accurate lip sync, natural head movements, and expressive facial expressions matching the audio.' : ''),
        aspect_ratio: selectedRatio.value,
        resolution,
      };

      if (selectedEngine.id !== 'infinitalk') {
        payload.duration = selectedDuration.seconds;
      }

      if (refImages.length > 0) {
        payload.reference_images_data = refImages.map(img => img.preview);
      }
      if (refVideo) {
        payload.reference_video_data = refVideo.preview;
      }
      if (refAudio) {
        const audioExt = refAudio.file.name.split('.').pop() || 'mp3';
        const audioPath = `audio-refs/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${audioExt}`;
        const { error: audioUpErr } = await supabase.storage
          .from('reference-images')
          .upload(audioPath, refAudio.file, { contentType: refAudio.file.type, upsert: true });
        if (audioUpErr) {
          throw new Error(`Audio upload gagal: ${audioUpErr.message}`);
        }
        const { data: audioUrlData } = supabase.storage.from('reference-images').getPublicUrl(audioPath);
        payload.reference_audio_data = audioUrlData.publicUrl;
      }
      if (firstFrame) {
        payload.first_frame_data = firstFrame.preview;
      }
      if (lastFrame) {
        payload.last_frame_data = lastFrame.preview;
      }

      const createRes = await fetch(apiUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });

      const createData = await createRes.json();
      if (!createData?.taskId) {
        // Refund tokens if AI service fails
        await supabase.rpc('use_user_tokens', {
          p_user_id: user.id,
          p_amount: -selectedEngine.tokenCost,
          p_description: `Refund: AI Video Generator gagal (${selectedEngine.name})`,
        });
        await refreshTokenBalance();
        showAlertMsg('error', 'Servis AI sedang sibuk. Token telah dikembalikan. Cuba semula.');
        setGenerating(false);
        setGenStage('');
        setGenProgress(0);
        return;
      }

      setGenStage('Menjana video...');
      setGenProgress(20);
      const taskId = createData.taskId;
      const statusUrl = `${apiUrl}/status?taskId=${taskId}&model=${encodeURIComponent(selectedEngine.kieModel)}`;
      let attempts = 0;
      const maxAttempts = 120;

      const poll = async (): Promise<string | null> => {
        while (attempts < maxAttempts) {
          attempts++;
          await new Promise(r => setTimeout(r, 3000));
          try {
            const res = await fetch(statusUrl, { headers });
            const data = await res.json();
            if (data.status === 'done' && data.url) {
              setGenProgress(100);
              setGenStage('Siap!');
              return data.url;
            }
            if (data.status === 'failed') {
              if (data.raw) console.warn('Video generation raw result:', data.raw);
              showAlertMsg('error', data.error || 'Penjanaan video gagal.');
              return null;
            }
            const progress = Math.min(20 + Math.round((attempts / maxAttempts) * 75), 95);
            setGenProgress(progress);
            if (attempts <= 10) setGenStage('Memproses prompt...');
            else if (attempts <= 40) setGenStage('Menjana bingkai...');
            else if (attempts <= 80) setGenStage('Merender video...');
            else setGenStage('Hampir siap...');
          } catch {
            // retry on network error
          }
        }
        showAlertMsg('error', 'Tamat masa. Cuba semula.');
        return null;
      };

      const videoUrl = await poll();
      if (!videoUrl) {
        await supabase.rpc('use_user_tokens', {
          p_user_id: user.id,
          p_amount: -selectedEngine.tokenCost,
          p_description: `Refund: Video gagal dijana (${selectedEngine.name})`,
        });
        await refreshTokenBalance();
        showAlertMsg('error', 'Video gagal dijana. Token telah dikembalikan. Sila cuba semula.');
        setGenerating(false);
        setGenStage('');
        setGenProgress(0);
        return;
      }

      const newVideo: GeneratedVideo = {
        url: videoUrl,
        prompt: prompt.trim(),
        timestamp: Date.now(),
        engine: selectedEngine.name,
        duration: selectedDuration.seconds,
      };

      setCurrentVideo(newVideo);
      setHistory(prev => [newVideo, ...prev].slice(0, 10));
      setGenerating(false);
      setGenStage('');
      setGenProgress(0);
      showAlertMsg('success', `Video dijana! ${selectedEngine.tokenCost} token digunakan.`);
    } catch (err) {
      await supabase.rpc('use_user_tokens', {
        p_user_id: user.id,
        p_amount: -selectedEngine.tokenCost,
        p_description: `Refund: Ralat rangkaian video (${selectedEngine.name})`,
      });
      await refreshTokenBalance();
      showAlertMsg('error', 'Ralat rangkaian. Token telah dikembalikan. Cuba semula.');
      setGenerating(false);
      setGenStage('');
      setGenProgress(0);
    }
  }, [prompt, selectedEngine, selectedDuration, selectedRatio, user, hasEnoughTokens, balance, refreshTokenBalance, refImages, refVideo, refAudio, firstFrame, lastFrame, resolution]);

  async function handleDownload() {
    if (!currentVideo) return;
    try {
      const response = await fetch(currentVideo.url, { mode: 'cors' });
      if (!response.ok) throw new Error('fetch failed');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ai-video-${currentVideo.timestamp}.mp4`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showAlertMsg('success', 'Muat turun bermula!');
    } catch {
      const a = document.createElement('a');
      a.href = currentVideo.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      showAlertMsg('success', 'Video dibuka dalam tab baru.');
    }
  }

  return (
    <div className="flex flex-col min-h-full bg-[#f0f2f5]">

      {/* Alert */}
      {alert && (
        <div className={`fixed top-4 left-1/2 -translate-x-1/2 z-[70] flex items-center gap-2.5 px-4 py-3 rounded-2xl shadow-xl text-sm font-medium w-[calc(100%-2rem)] max-w-sm bg-gray-900 text-white`}>
          {alert.type === 'error'
            ? <AlertCircle size={15} className="text-red-400 flex-shrink-0" />
            : <CheckCircle size={15} className="text-emerald-400 flex-shrink-0" />
          }
          <span className="flex-1 text-xs">{alert.message}</span>
          <button onClick={() => setAlert(null)}><X size={13} className="opacity-50 hover:opacity-100" /></button>
        </div>
      )}

      {/* ── Sheets ── */}
      {openSheet === 'engine' && (
        <BottomSheet onClose={() => setOpenSheet(null)} title="Enjin Video" subtitle="Pilih model untuk jana video">
          <div className="px-4 space-y-2.5">
            {VIDEO_ENGINES.map(e => {
              const isSel = selectedEngine.id === e.id;
              const disabled = !!e.comingSoon;
              return (
                <button
                  key={e.id}
                  onClick={() => { if (!disabled) { setSelectedEngine(e); setOpenSheet(null); } }}
                  disabled={disabled}
                  className={`w-full flex items-center gap-4 px-4 py-4 rounded-2xl transition ${
                    disabled ? 'bg-gray-50 opacity-60 cursor-not-allowed' :
                    isSel ? 'bg-gray-900 shadow-lg shadow-gray-900/20 active:scale-[0.98]' : 'bg-gray-100 hover:bg-gray-200 active:scale-[0.98]'
                  }`}
                >
                  <div className={`w-11 h-11 rounded-2xl flex items-center justify-center text-2xl flex-shrink-0 ${
                    disabled ? 'bg-gray-200' : isSel ? 'bg-white/15' : 'bg-white shadow-sm'
                  }`}>
                    {e.icon}
                  </div>
                  <div className="flex-1 text-left">
                    <div className="flex items-center gap-2">
                      <p className={`font-bold text-[15px] leading-tight ${disabled ? 'text-gray-500' : isSel ? 'text-white' : 'text-gray-900'}`}>{e.name}</p>
                      <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${
                        disabled ? 'bg-gray-200 text-gray-500' : isSel ? 'bg-white/20 text-white/70' : 'bg-gray-200 text-gray-600'
                      }`}>{e.badge}</span>
                      {disabled && (
                        <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 border border-amber-200">
                          Coming Soon
                        </span>
                      )}
                    </div>
                    <p className={`text-xs mt-0.5 ${disabled ? 'text-gray-400' : isSel ? 'text-white/60' : 'text-gray-400'}`}>{e.description}</p>
                    <div className="flex items-center gap-3 mt-1.5">
                      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                        disabled ? 'bg-gray-200 text-gray-500' : isSel ? 'bg-white/20 text-white/70' : 'bg-blue-100 text-blue-600'
                      }`}>
                        {e.tokenCost} token
                      </span>
                      <span className={`text-[10px] ${disabled ? 'text-gray-400' : isSel ? 'text-white/50' : 'text-gray-400'}`}>max {e.maxDuration}s</span>
                    </div>
                  </div>
                  {isSel && !disabled && (
                    <div className="w-6 h-6 rounded-full bg-white/20 flex items-center justify-center flex-shrink-0">
                      <CheckCircle size={14} className="text-white" />
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </BottomSheet>
      )}

      {openSheet === 'duration' && (
        <BottomSheet onClose={() => setOpenSheet(null)} title="Tempoh Video" subtitle="Pilih panjang video">
          <div className="px-4 grid grid-cols-3 gap-2.5">
            {DURATION_OPTIONS.map(d => {
              const isSel = selectedDuration.label === d.label;
              return (
                <button
                  key={d.label}
                  onClick={() => { setSelectedDuration(d); setOpenSheet(null); }}
                  className={`flex flex-col items-center gap-2 py-5 rounded-2xl transition active:scale-95 ${
                    isSel ? 'bg-gray-900 shadow-lg shadow-gray-900/20' : 'bg-gray-100 hover:bg-gray-200'
                  }`}
                >
                  <Clock size={20} className={isSel ? 'text-white' : 'text-gray-400'} strokeWidth={1.5} />
                  <span className={`text-sm font-bold ${isSel ? 'text-white' : 'text-gray-700'}`}>{d.label}</span>
                </button>
              );
            })}
          </div>
        </BottomSheet>
      )}

      {openSheet === 'ratio' && (
        <BottomSheet onClose={() => setOpenSheet(null)} title="Nisbah Video" subtitle="Pilih aspect ratio">
          <div className="px-4 grid grid-cols-3 gap-2.5">
            {RATIO_OPTIONS.map(r => {
              const isSel = selectedRatio.value === r.value;
              return (
                <button
                  key={r.value}
                  onClick={() => { setSelectedRatio(r); setOpenSheet(null); }}
                  className={`flex flex-col items-center gap-2 py-5 rounded-2xl transition active:scale-95 ${
                    isSel ? 'bg-gray-900 shadow-lg shadow-gray-900/20' : 'bg-gray-100 hover:bg-gray-200'
                  }`}
                >
                  <span className={`text-xl ${isSel ? 'text-white' : 'text-gray-400'}`}>{r.icon}</span>
                  <span className={`text-sm font-bold ${isSel ? 'text-white' : 'text-gray-700'}`}>{r.label}</span>
                </button>
              );
            })}
          </div>
        </BottomSheet>
      )}

      {openSheet === 'gallery' && (
        <PromptGallerySheet
          onSelect={(text) => setPrompt(text)}
          onClose={() => setOpenSheet(null)}
        />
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
              {history.map(vid => (
                <button
                  key={vid.timestamp}
                  onClick={() => { setCurrentVideo(vid); setIsPlaying(false); setShowHistory(false); }}
                  className={`relative aspect-video rounded-2xl overflow-hidden bg-gray-200 group transition ${
                    currentVideo?.timestamp === vid.timestamp ? 'ring-2 ring-gray-900' : 'hover:ring-2 hover:ring-gray-400'
                  }`}
                >
                  <video src={vid.url} className="w-full h-full object-cover" muted />
                  <div className="absolute inset-0 flex items-center justify-center bg-black/30 group-hover:bg-black/10 transition-colors">
                    <Play size={16} className="text-white" />
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Video canvas */}
        {generating ? (
          <div className="w-full max-w-sm mx-auto">
            <div className="relative bg-gray-900 rounded-3xl overflow-hidden shadow-2xl aspect-square flex flex-col items-center justify-center">
              {/* Animated background */}
              <div className="absolute inset-0 overflow-hidden">
                <div className="absolute inset-0 bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900" />
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[200%] h-[200%] animate-spin" style={{ animationDuration: '20s' }}>
                  <div className={`absolute top-1/4 left-1/4 w-1/3 h-1/3 rounded-full bg-gradient-to-r ${selectedEngine.gradient} opacity-10 blur-3xl`} />
                  <div className={`absolute bottom-1/4 right-1/4 w-1/4 h-1/4 rounded-full bg-gradient-to-l ${selectedEngine.gradient} opacity-10 blur-3xl`} />
                </div>
              </div>

              {/* Content */}
              <div className="relative z-10 flex flex-col items-center gap-5 px-8">
                {/* Engine icon with pulse */}
                <div className="relative">
                  <div className={`w-16 h-16 rounded-2xl bg-gradient-to-br ${selectedEngine.gradient} flex items-center justify-center shadow-2xl`}>
                    <span className="text-3xl">{selectedEngine.icon}</span>
                  </div>
                  <div className={`absolute inset-0 rounded-2xl bg-gradient-to-br ${selectedEngine.gradient} animate-ping opacity-20`} />
                </div>

                {/* Engine name and stage */}
                <div className="text-center">
                  <p className="text-white font-bold text-base">{selectedEngine.name}</p>
                  <p className="text-gray-400 text-xs mt-1">{genStage || 'Memulakan...'}</p>
                </div>

                {/* Circular progress */}
                <div className="relative w-20 h-20 flex items-center justify-center">
                  <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 100 100">
                    <circle cx="50" cy="50" r="42" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="6" />
                    <circle
                      cx="50" cy="50" r="42" fill="none" stroke="url(#progressGrad)" strokeWidth="6"
                      strokeLinecap="round"
                      strokeDasharray={`${genProgress * 2.64} 264`}
                      className="transition duration-300 ease-out"
                    />
                    <defs>
                      <linearGradient id="progressGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#3b82f6" />
                        <stop offset="100%" stopColor="#06b6d4" />
                      </linearGradient>
                    </defs>
                  </svg>
                  <span className="text-white text-xl font-black">{genProgress}%</span>
                </div>

                {/* Shimmer bar */}
                <div className="w-full max-w-[160px] h-1 bg-white/10 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-blue-500 to-cyan-400 transition duration-300 ease-out relative"
                    style={{ width: `${genProgress}%` }}
                  >
                    <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent animate-pulse" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : currentVideo ? (
          <div className="w-full max-w-md">
            <div className="relative rounded-3xl overflow-hidden bg-gray-900 shadow-lg">
              <video
                ref={videoRef}
                src={currentVideo.url}
                className="w-full"
                loop
                playsInline
                autoPlay
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
              />
              {/* Play/Pause overlay */}
              <button
                onClick={togglePlay}
                className="absolute inset-0 flex items-center justify-center bg-black/0 hover:bg-black/20 transition-colors group"
              >
                <div className="w-14 h-14 rounded-full bg-white/20 backdrop-blur-md flex items-center justify-center opacity-0 group-hover:opacity-100 transition duration-200 scale-90 group-hover:scale-100 border border-white/30">
                  {isPlaying
                    ? <Pause size={22} className="text-white" />
                    : <Play size={22} className="text-white ml-1" />
                  }
                </div>
              </button>
              {/* Regenerate button */}
              <div className="absolute top-3 right-3">
                <button
                  onClick={generate}
                  disabled={!hasEnoughTokens}
                  className="w-9 h-9 bg-black/50 backdrop-blur-md rounded-full flex items-center justify-center hover:bg-black/70 transition-colors disabled:opacity-40"
                >
                  <RefreshCw size={15} className="text-white" />
                </button>
              </div>
            </div>

            {/* Action bar below video */}
            <div className="mt-3 flex items-center gap-2">
              <button
                onClick={handleDownload}
                className="flex-1 flex items-center justify-center gap-2 py-3 bg-gray-900 hover:bg-gray-800 text-white rounded-2xl font-semibold text-sm transition active:scale-[0.98] shadow-md"
              >
                <Download size={16} />
                <span>Muat Turun Video</span>
              </button>
              <button
                onClick={generate}
                disabled={!hasEnoughTokens}
                className="flex items-center justify-center gap-1.5 px-4 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-2xl font-semibold text-sm transition active:scale-[0.98] disabled:opacity-40"
              >
                <RefreshCw size={14} />
                <span>Ulang</span>
              </button>
            </div>

            {/* Meta */}
            <div className="mt-2.5 px-1 flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-semibold text-gray-500">{currentVideo.engine}</span>
              <span className="text-gray-300">&middot;</span>
              <span className="text-[11px] text-gray-400">{currentVideo.duration}s</span>
            </div>
            <p className="mt-1 px-1 text-xs text-gray-400 line-clamp-2 leading-relaxed">{currentVideo.prompt}</p>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center gap-3 py-12">
            <div className={`w-16 h-16 rounded-3xl bg-gradient-to-br ${selectedEngine.gradient} flex items-center justify-center shadow-lg`}>
              <span className="text-2xl">{selectedEngine.icon}</span>
            </div>
            <div className="text-center">
              <p className="font-semibold text-gray-700">{selectedEngine.name}</p>
              <p className="text-sm text-gray-400 mt-0.5">{selectedEngine.description}</p>
            </div>
          </div>
        )}
      </div>

      {/* ── Floating Toolbar ── */}
      <div className={`fixed bottom-28 left-0 right-0 z-40 flex flex-col items-center px-4 gap-2.5 transition duration-300 ${generating ? 'opacity-0 pointer-events-none translate-y-4' : 'opacity-100 translate-y-0'}`}>

        {/* Main input card */}
        <div className="w-full max-w-md bg-white rounded-3xl shadow-xl border border-gray-200/80 overflow-hidden">

          {/* Prompt row */}
          <div className="flex items-start gap-2 px-3 py-3">
            <button
              onClick={() => setOpenSheet('engine')}
              className="w-10 h-10 rounded-2xl flex items-center justify-center flex-shrink-0 transition-colors bg-gray-100 hover:bg-gray-200 mt-0.5"
            >
              <span className="text-lg leading-none">{selectedEngine.icon}</span>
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
                      onClick={() => removeImage(i)}
                      className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-red-500 rounded-full flex items-center justify-center"
                    >
                      <X size={7} className="text-white" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <textarea
              value={prompt}
              onChange={e => { setPrompt(e.target.value); e.target.style.height = 'auto'; e.target.style.height = e.target.scrollHeight + 'px'; }}
              placeholder={isInfinitalk
                ? 'Huraikan rupa orang dalam gambar, cth: "Seorang wanita berhijab sedang bercakap di studio"'
                : 'Huraikan video yang anda ingin jana...'}
              className="flex-1 text-sm text-gray-800 placeholder-gray-400 bg-transparent focus:outline-none min-w-0 resize-none overflow-y-auto leading-relaxed"
              rows={1}
              style={{ maxHeight: '100px' }}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); generate(); } }}
            />
          </div>

          {/* Hidden file inputs */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={e => handleImageFiles(e.target.files)}
          />
          <input
            ref={videoInputRef}
            type="file"
            accept="video/mp4,video/webm,video/quicktime"
            className="hidden"
            onChange={e => handleVideoFile(e.target.files)}
          />
          <input
            ref={audioInputRef}
            type="file"
            accept="audio/mpeg,audio/wav,audio/mp3,audio/ogg"
            className="hidden"
            onChange={e => handleAudioFile(e.target.files)}
          />
          <input
            ref={firstFrameInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={e => handleFrameFile(e.target.files, 'first')}
          />
          <input
            ref={lastFrameInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={e => handleFrameFile(e.target.files, 'last')}
          />

          {/* Toolbar row — single scrollable line */}
          <div className="border-t border-gray-100 px-3 py-2">
            <div className="flex items-center gap-1.5 overflow-x-auto" style={{ scrollbarWidth: 'none' }}>

              {/* Engine — always has label */}
              <button onClick={() => setOpenSheet('engine')}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-blue-50 border border-blue-200 flex-shrink-0">
                <span className="text-sm leading-none">{selectedEngine.icon}</span>
                <span className="text-xs font-semibold text-blue-700 whitespace-nowrap">{selectedEngine.name}</span>
              </button>

              <div className="w-px h-4 bg-gray-200 flex-shrink-0" />

              {/* Image upload */}
              <button onClick={() => fileInputRef.current?.click()}
                className={`relative flex items-center justify-center w-8 h-8 rounded-xl flex-shrink-0 transition-colors ${
                  refImages.length > 0 ? 'bg-emerald-100 text-emerald-600' : 'bg-gray-100 hover:bg-gray-200 text-gray-500'
                }`}>
                <ImagePlus size={14} />
                {refImages.length > 0 && <span className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-emerald-500 rounded-full" />}
              </button>

              {/* Video upload */}
              {selectedEngine.supportsVideo && (
                <button onClick={() => refVideo ? setRefVideo(null) : videoInputRef.current?.click()}
                  className={`relative flex items-center justify-center w-8 h-8 rounded-xl flex-shrink-0 transition-colors ${
                    refVideo ? 'bg-blue-100 text-blue-600' : 'bg-gray-100 hover:bg-gray-200 text-gray-500'
                  }`}>
                  <Film size={14} />
                  {refVideo && <span className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-blue-500 rounded-full" />}
                </button>
              )}

              {/* Audio upload */}
              {selectedEngine.supportsAudio && (
                <button onClick={() => refAudio ? setRefAudio(null) : audioInputRef.current?.click()}
                  className={`relative flex items-center justify-center w-8 h-8 rounded-xl flex-shrink-0 transition-colors ${
                    refAudio ? 'bg-emerald-100 text-emerald-600' : 'bg-gray-100 hover:bg-gray-200 text-gray-500'
                  }`}>
                  <Music size={14} />
                  {refAudio && <span className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-emerald-500 rounded-full" />}
                </button>
              )}

              {/* First frame */}
              {selectedEngine.supportsFirstLastFrame && (
                <button onClick={() => firstFrame ? setFirstFrame(null) : firstFrameInputRef.current?.click()}
                  className={`relative flex items-center justify-center w-8 h-8 rounded-xl flex-shrink-0 transition-colors ${
                    firstFrame ? 'bg-sky-100 text-sky-600' : 'bg-gray-100 hover:bg-gray-200 text-gray-500'
                  }`}
                  title="First Frame">
                  <FrameIcon size={13} />
                  <span className="absolute bottom-0.5 left-0.5 text-[7px] font-black leading-none text-current">1</span>
                  {firstFrame && <span className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-sky-500 rounded-full" />}
                </button>
              )}

              {/* Last frame */}
              {selectedEngine.supportsFirstLastFrame && (
                <button onClick={() => lastFrame ? setLastFrame(null) : lastFrameInputRef.current?.click()}
                  className={`relative flex items-center justify-center w-8 h-8 rounded-xl flex-shrink-0 transition-colors ${
                    lastFrame ? 'bg-sky-100 text-sky-600' : 'bg-gray-100 hover:bg-gray-200 text-gray-500'
                  }`}
                  title="Last Frame">
                  <FrameIcon size={13} />
                  <span className="absolute bottom-0.5 right-0.5 text-[7px] font-black leading-none text-current">Z</span>
                  {lastFrame && <span className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-sky-500 rounded-full" />}
                </button>
              )}

              <div className="w-px h-4 bg-gray-200 flex-shrink-0" />

              {/* Duration — hidden for Infinitalk (length is determined by audio) */}
              {selectedEngine.id !== 'infinitalk' && (
                <button onClick={() => setOpenSheet('duration')}
                  className="flex items-center gap-1 px-2.5 py-1.5 bg-gray-100 hover:bg-gray-200 rounded-xl flex-shrink-0 transition-colors">
                  <Clock size={12} className="text-gray-500" />
                  <span className="text-xs font-semibold text-gray-700 whitespace-nowrap">{selectedDuration.label}</span>
                </button>
              )}

              {/* Ratio */}
              <button onClick={() => setOpenSheet('ratio')}
                className="flex items-center gap-1 px-2.5 py-1.5 bg-gray-100 hover:bg-gray-200 rounded-xl flex-shrink-0 transition-colors">
                <LayoutGrid size={12} className="text-gray-500" />
                <span className="text-xs font-semibold text-gray-700 whitespace-nowrap">{selectedRatio.label}</span>
              </button>

              {/* Resolution — for Infinitalk, Grok, and Veo */}
              {(selectedEngine.id === 'infinitalk' || selectedEngine.id === 'grok' || selectedEngine.id === 'veo') && (
                <button
                  onClick={() => setResolution(r => r === '480p' ? '720p' : '480p')}
                  className="flex items-center gap-1 px-2.5 py-1.5 bg-gray-100 hover:bg-gray-200 rounded-xl flex-shrink-0 transition-colors"
                >
                  <span className="text-xs font-semibold text-gray-700 whitespace-nowrap">{resolution}</span>
                </button>
              )}

              {/* Gallery */}
              <button onClick={() => setOpenSheet('gallery')}
                className="flex items-center justify-center w-8 h-8 bg-gray-100 hover:bg-gray-200 rounded-xl flex-shrink-0 transition-colors text-gray-500">
                <BookOpen size={14} />
              </button>

            </div>
          </div>

          <div className="px-3 pb-3">
            {/* Generate button - full width, prominent */}
            <button
              onClick={generate}
              disabled={!canGenerate}
              className={`w-full flex items-center justify-center gap-2.5 py-3 rounded-2xl font-bold text-sm transition active:scale-[0.98] ${
                !canGenerate
                  ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                  : 'bg-gradient-to-r from-gray-900 via-gray-800 to-gray-900 text-white shadow-lg shadow-gray-900/20 hover:shadow-xl hover:shadow-gray-900/30'
              }`}
            >
              {generating ? (
                <Loader size={16} className="animate-spin" />
              ) : (
                <Wand2 size={16} strokeWidth={2.5} />
              )}
              <span>{generating ? 'Menjana...' : 'Jana Video'}</span>
              {!generating && (
                <span className="flex items-center gap-0.5 opacity-70 text-xs">
                  <Zap size={11} strokeWidth={3} />{selectedEngine.tokenCost}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
