import { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Copy, Check, Facebook, Instagram, Send, MessageCircle, ArrowLeft, Link2, Sparkles, Eye, Cpu, ImageOff } from 'lucide-react';
import { supabase, Prompt } from '../lib/supabase';
import { recordRecentPrompt } from '../lib/searchBus';
import { findCachedPrompt } from '../lib/promptsCache';
import { tr, trf } from '../lib/i18n';
import { useCopyQuota } from '../hooks/useCopyQuota';
import { CopyLimitModal } from '../components/CopyLimitModal';

// Blur-up image for the main hero photo
function DetailHeroImage({ src, alt }: { src: string; alt: string }) {
  const [loaded, setLoaded] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    setLoaded(false);
    if (imgRef.current?.complete && imgRef.current.naturalWidth > 0) setLoaded(true);
  }, [src]);

  return (
    <>
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        decoding="async"
        className={`absolute inset-0 z-10 block w-full h-full object-cover transition-[filter,opacity,transform] duration-500 ease-out ${
          loaded ? 'opacity-100 scale-100 image-loaded' : 'opacity-80 scale-[1.04] blur-xl'
        }`}
        onLoad={() => setLoaded(true)}
        onError={(e) => { e.currentTarget.style.display = 'none'; }}
      />
      {!loaded && (
        <div className="absolute inset-x-4 bottom-4 z-20 h-1 overflow-hidden rounded-full bg-white/30">
          <div className="loading-progress-bar h-full w-2/5 rounded-full bg-gradient-to-r from-cyan-300 to-white" />
        </div>
      )}
    </>
  );
}

// Blur-up image for related prompt cards
function RelatedImage({ src, alt }: { src: string; alt: string }) {
  const [loaded, setLoaded] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    if (imgRef.current?.complete && imgRef.current.naturalWidth > 0) setLoaded(true);
  }, [src]);

  return (
    <>
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        className={`absolute inset-0 w-full h-full object-cover transition-[filter,opacity,transform] duration-500 ease-out group-hover:scale-105 ${
          loaded ? 'opacity-100 scale-100' : 'opacity-75 scale-[1.06] blur-lg'
        }`}
        onLoad={() => setLoaded(true)}
      />
      {!loaded && (
        <div className="absolute inset-x-3 bottom-3 z-10 h-0.5 overflow-hidden rounded-full bg-white/30">
          <div className="loading-progress-bar h-full w-2/5 rounded-full bg-gradient-to-r from-cyan-300 to-white" />
        </div>
      )}
    </>
  );
}

export function PromptDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [prompt, setPrompt] = useState<Prompt | null>(() => (id ? findCachedPrompt(id) : null));
  const [loading, setLoading] = useState(() => !findCachedPrompt(id ?? ''));
  const [notFound, setNotFound] = useState(false);
  const [copied, setCopied] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [related, setRelated] = useState<Prompt[]>([]);
  const [imageError, setImageError] = useState(false);
  const { canCopy, showLimitModal, setShowLimitModal, quotaInfo } = useCopyQuota();

  useEffect(() => {
    if (!id) return;
    recordRecentPrompt(id);
    // Fire view count fire-and-forget
    supabase.rpc('increment_prompt_views', { p_prompt_id: id }).catch(() => {});

    const cached = findCachedPrompt(id);
    if (cached) {
      // Already displayed from cache; fetch fresh copy + related in background
      setImageError(false);
      supabase
        .from('prompts')
        .select('*')
        .eq('id', id)
        .maybeSingle()
        .then(({ data }) => { if (data) { setPrompt(data); setImageError(false); } });
      supabase
        .from('prompts')
        .select('*')
        .eq('category', cached.category)
        .neq('id', cached.id)
        .order('copy_count', { ascending: false })
        .limit(6)
        .then(({ data: rel }) => setRelated((rel as Prompt[]) || []));
      return;
    }

    // No cache — fetch blocking
    (async () => {
      try {
        const { data, error } = await supabase
          .from('prompts')
          .select('*')
          .eq('id', id)
          .maybeSingle();

        if (error || !data) {
          setNotFound(true);
          setLoading(false);
          return;
        }

        setPrompt(data);
        setLoading(false);
        setImageError(false);

        supabase
          .from('prompts')
          .select('*')
          .eq('category', data.category)
          .neq('id', data.id)
          .order('copy_count', { ascending: false })
          .limit(6)
          .then(({ data: rel }) => setRelated((rel as Prompt[]) || []));
      } catch {
        setNotFound(true);
        setLoading(false);
      }
    })();
  }, [id]);

  const handleCopyPrompt = async () => {
    if (!prompt) return;
    const allowed = await canCopy();
    if (!allowed) return;
    try {
      await navigator.clipboard.writeText(prompt.content);
      setCopied(true);
      supabase.rpc('increment_copy_count', { prompt_id: prompt.id }).catch(() => {});
      setTimeout(() => setCopied(false), 2000);
    } catch { /* ignore */ }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/prompt/${id}`);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
    } catch { /* ignore */ }
  };

  const shareToSocial = (platform: string) => {
    const shareUrl = `${window.location.origin}/prompt/${id}`;
    const shareText = prompt ? `${tr('Check out this prompt')}: ${prompt.title}` : tr('Check out this prompt');
    let url = '';
    switch (platform) {
      case 'facebook':
        url = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`;
        break;
      case 'instagram':
        alert(tr('Instagram sharing is available through the mobile app. Link has been copied to clipboard!'));
        navigator.clipboard.writeText(shareUrl);
        return;
      case 'whatsapp':
        url = `https://wa.me/?text=${encodeURIComponent(shareText + ' ' + shareUrl)}`;
        break;
      case 'telegram':
        url = `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareText)}`;
        break;
    }
    if (url) window.open(url, '_blank', 'noopener,noreferrer');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] gap-6 lg:gap-10">
          <div className="aspect-[4/5] rounded-3xl bg-gray-100" />
          <div className="space-y-4 pt-2">
            <div className="h-5 w-24 rounded-full bg-gray-100" />
            <div className="h-8 w-3/4 rounded-lg bg-gray-100" />
            <div className="h-32 rounded-2xl bg-gray-100" />
            <div className="h-12 rounded-xl bg-gray-100" />
          </div>
        </div>
      </div>
    );
  }

  if (notFound || !prompt) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
        <div className="text-center max-w-sm">
          <span className="w-14 h-14 rounded-2xl bg-white border border-gray-100 flex items-center justify-center mx-auto mb-4">
            <Sparkles size={22} className="text-gray-400" />
          </span>
          <h1 className="text-xl font-semibold text-gray-900 mb-1.5">{tr('Prompt tidak dijumpai')}</h1>
          <p className="text-sm text-gray-500 mb-6">{tr('Prompt ini mungkin telah dipadam atau pautannya salah.')}</p>
          <button onClick={() => navigate('/')} className="h-10 px-5 rounded-full bg-gray-900 text-white text-sm font-medium hover:bg-gray-800">
            {tr('Kembali ke galeri')}
          </button>
        </div>
      </div>
    );
  }

  const shareButtons = [
    { key: 'whatsapp', label: 'WhatsApp', icon: MessageCircle },
    { key: 'telegram', label: 'Telegram', icon: Send },
    { key: 'facebook', label: 'Facebook', icon: Facebook },
    { key: 'instagram', label: 'Instagram', icon: Instagram },
  ];

  const CopyButton = ({ className = '' }: { className?: string }) => (
    <button
      onClick={handleCopyPrompt}
      className={`h-12 rounded-xl text-[15px] font-semibold inline-flex items-center justify-center gap-2 transition duration-200 active:scale-[0.98] ${
        copied ? 'bg-emerald-500 text-white' : 'bg-gray-900 text-white hover:bg-gray-800'
      } ${className}`}
    >
      {copied ? <><Check size={18} strokeWidth={2.75} /> {tr('Prompt disalin')}</> : <><Copy size={17} /> {tr('Salin prompt')}</>}
    </button>
  );

  return (
    <>
      <CopyLimitModal
        open={showLimitModal}
        onClose={() => setShowLimitModal(false)}
        used={quotaInfo?.used ?? 0}
        limit={quotaInfo?.limit ?? null}
        tierSlug={quotaInfo?.tier_slug ?? 'free'}
      />
      <div className="min-h-screen bg-gray-50 pb-28 lg:pb-12">
        {/* Top bar */}
        <div className="sticky top-0 z-30 bg-gray-50/85 backdrop-blur-md">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between">
            <button
              onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
              className="inline-flex items-center gap-1.5 h-9 pl-2 pr-3 -ml-2 rounded-full text-sm text-gray-600 hover:bg-gray-100 hover:text-gray-900 transition-colors"
            >
              <ArrowLeft size={17} /> {tr('Galeri')}
            </button>
            <button
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full text-sm text-gray-600 hover:bg-gray-100 hover:text-gray-900 transition-colors"
            >
              {linkCopied ? <><Check size={15} className="text-emerald-600" /> {tr('Pautan disalin')}</> : <><Link2 size={15} /> {tr('Salin pautan')}</>}
            </button>
          </div>
        </div>

        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-1 lg:pt-4">
          <div className="grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] gap-6 lg:gap-12 items-start">
            {/* Image */}
            <div className="lg:sticky lg:top-[76px]">
              <div className="relative aspect-[4/5] overflow-hidden rounded-3xl bg-gray-100">
                {prompt.image_url && !imageError ? (
                  <DetailHeroImage
                    key={prompt.image_url}
                    src={prompt.image_url}
                    alt={prompt.title}
                  />
                ) : (
                  <div className="absolute inset-0 flex min-h-[360px] flex-col items-center justify-center gap-3 px-6 text-center text-gray-400">
                    <ImageOff size={30} strokeWidth={1.5} />
                    <p className="text-sm">{tr('Imej tidak tersedia')}</p>
                  </div>
                )}
              </div>
            </div>

            {/* Details */}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-3">
                <span className="inline-flex items-center h-7 px-3 rounded-full bg-white border border-gray-200 text-xs font-medium text-gray-700">
                  {prompt.category}
                </span>
                {prompt.ai_model && (
                  <span className="inline-flex items-center gap-1.5 h-7 px-3 rounded-full bg-white border border-gray-200 text-xs font-medium text-gray-700">
                    <Cpu size={12} className="text-gray-400" /> {prompt.ai_model}
                  </span>
                )}
              </div>

              <h1 className="text-2xl sm:text-[32px] font-semibold text-gray-900 tracking-tight leading-tight mb-2">{prompt.title}</h1>
              {prompt.subtitle && <p className="text-[15px] text-gray-500 leading-relaxed mb-4">{prompt.subtitle}</p>}

              <div className="flex items-center gap-4 text-[13px] text-gray-500 mb-6">
                <span className="inline-flex items-center gap-1.5"><Copy size={14} /> {trf('{n} salinan', { n: (prompt.copy_count || 0).toLocaleString('en-US') })}</span>
                {'view_count' in prompt && typeof (prompt as Prompt & { view_count?: number }).view_count === 'number' && (
                  <span className="inline-flex items-center gap-1.5"><Eye size={14} /> {trf('{n} tontonan', { n: ((prompt as Prompt & { view_count?: number }).view_count || 0).toLocaleString('en-US') })}</span>
                )}
              </div>

              {/* Prompt box */}
              <div className="rounded-2xl bg-white border border-gray-100 overflow-hidden mb-4">
                <div className="flex items-center justify-between px-4 h-11 border-b border-gray-100">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-500">
                    <Sparkles size={13} /> Prompt
                  </span>
                  <button
                    onClick={handleCopyPrompt}
                    className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg text-xs font-medium text-gray-600 hover:bg-gray-100 hover:text-gray-900 transition-colors"
                  >
                    {copied ? <><Check size={13} className="text-emerald-600" strokeWidth={2.75} /> {tr('Disalin')}</> : <><Copy size={13} /> {tr('Salin')}</>}
                  </button>
                </div>
                <p className="px-4 py-4 font-mono text-[13px] leading-relaxed text-gray-800 whitespace-pre-wrap break-words max-h-72 overflow-y-auto">
                  {prompt.content}
                </p>
              </div>

              <CopyButton className="hidden lg:flex w-full mb-8" />

              {/* Share */}
              <div className="mb-6">
                <p className="text-[13px] font-medium text-gray-900 mb-3">{tr('Kongsi prompt ini')}</p>
                <div className="grid grid-cols-4 gap-2">
                  {shareButtons.map((b) => {
                    const Icon = b.icon;
                    return (
                      <button
                        key={b.key}
                        onClick={() => shareToSocial(b.key)}
                        className="flex flex-col items-center justify-center gap-1.5 h-[68px] rounded-xl bg-white border border-gray-100 text-gray-600 hover:border-gray-200 hover:text-gray-900 transition-colors"
                      >
                        <Icon size={18} strokeWidth={1.75} />
                        <span className="text-[11px]">{b.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {prompt.tags && prompt.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {prompt.tags.map((tag, i) => (
                    <span key={i} className="h-7 px-2.5 inline-flex items-center rounded-full bg-gray-100 text-xs text-gray-600">#{tag}</span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Related */}
          {related.length > 0 && (
            <section className="mt-12 lg:mt-16">
              <div className="flex items-end justify-between mb-4">
                <h2 className="text-lg font-semibold text-gray-900">{trf('Lagi dalam {cat}', { cat: prompt.category })}</h2>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {related.map((r) => (
                  <button
                    key={r.id}
                    onClick={() => { navigate(`/prompt/${r.id}`); window.scrollTo?.(0, 0); document.querySelectorAll('main').forEach((m) => (m.scrollTop = 0)); }}
                    className="group text-left"
                  >
                    <div className="relative aspect-[4/5] rounded-2xl overflow-hidden bg-gray-100 mb-2">
                      {r.image_url && <RelatedImage src={r.image_url} alt={r.title} />}
                    </div>
                    <p className="text-[13px] font-medium text-gray-900 line-clamp-1">{r.title}</p>
                    <p className="text-xs text-gray-400">{trf('{n} salinan', { n: (r.copy_count || 0).toLocaleString('en-US') })}</p>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Mobile sticky copy bar */}
        <div className="lg:hidden fixed inset-x-0 bottom-0 z-40 bg-white/95 backdrop-blur border-t border-gray-100 px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">
          <CopyButton className="w-full" />
        </div>
      </div>
    </>
  );
}
