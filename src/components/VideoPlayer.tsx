import { createPortal } from 'react-dom';
import { useEffect, useRef, useState } from 'react';
import { tr, trf } from '../lib/i18n';
import { extractYouTubeVideoId } from '../utils/youtubeHelpers';
import { X, ExternalLink, Play } from 'lucide-react';
import { extractVimeoHashFromUrl, getVimeoDirectUrl } from '../utils/vimeoHelpers';

interface VideoPlayerProps {
  videoUrl: string;
  thumbnailUrl?: string;
  title: string;
  onClose: () => void;
}

function extractVimeoVideoId(url: string): string | null {
  const patterns = [
    /vimeo\.com\/(\d+)/,
    /vimeo\.com\/video\/(\d+)/,
    /player\.vimeo\.com\/video\/(\d+)/,
  ];
  for (const p of patterns) {
    const m = url.match(p);
    if (m && m[1]) return m[1];
  }
  return null;
}

function buildYouTubeEmbedUrl(videoId: string): string {
  const params = new URLSearchParams({
    rel: '0',
    modestbranding: '1',
    playsinline: '1',
    autoplay: '1',
    enablejsapi: '1',       // lets the player send postMessage events
    origin: window.location.origin,
  });
  return `https://www.youtube.com/embed/${videoId}?${params.toString()}`;
}

function buildVimeoEmbedUrl(videoId: string, hash?: string): string {
  const params = new URLSearchParams({
    title: '0',
    byline: '0',
    portrait: '0',
    dnt: '1',
    playsinline: '1',
    autoplay: '1',
  });
  if (hash) params.set('h', hash);
  return `https://player.vimeo.com/video/${videoId}?${params.toString()}`;
}

export function VideoPlayer({ videoUrl, thumbnailUrl, title, onClose }: VideoPlayerProps) {
  const ytId = extractYouTubeVideoId(videoUrl);
  const vimeoId = extractVimeoVideoId(videoUrl);
  const vimeoHash = extractVimeoHashFromUrl(videoUrl);

  const embedUrl = ytId
    ? buildYouTubeEmbedUrl(ytId)
    : vimeoId
      ? buildVimeoEmbedUrl(vimeoId, vimeoHash ?? undefined)
      : null;

  // 'loading' → waiting; 'ready' → playing; 'blocked' → show fallback
  const [status, setStatus] = useState<'loading' | 'ready' | 'blocked'>('loading');
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!embedUrl) { setStatus('blocked'); return; }

    // For Vimeo we can't get a ready signal easily — trust the iframe loads
    if (vimeoId && !ytId) {
      timeoutRef.current = setTimeout(() => setStatus((s) => s === 'loading' ? 'blocked' : s), 6000);
      setStatus('ready');
      return;
    }

    // YouTube: listen for the player's postMessage handshake
    const onMsg = (e: MessageEvent) => {
      // YouTube sends from youtube.com or googleusercontent
      if (!e.origin.includes('youtube.com')) return;
      try {
        const d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data;
        // 'infoDelivery', 'initialDelivery', 'ready', 'onReady' are all success signals
        const ev = d?.event ?? d?.info?.event;
        if (ev === 'infoDelivery' || ev === 'initialDelivery' || ev === 'ready' || d?.info != null) {
          setStatus('ready');
          if (timeoutRef.current) clearTimeout(timeoutRef.current);
        }
      } catch { /* ignore parse errors */ }
    };
    window.addEventListener('message', onMsg);

    // Fallback: if no postMessage arrives in 5s, the player is blocked
    timeoutRef.current = setTimeout(() => {
      setStatus((s) => s === 'loading' ? 'blocked' : s);
    }, 5000);

    return () => {
      window.removeEventListener('message', onMsg);
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [embedUrl, ytId, vimeoId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  function openDirectly() {
    if (ytId) { window.open(`https://www.youtube.com/watch?v=${ytId}`, '_blank', 'noopener,noreferrer'); return; }
    if (vimeoId) { window.open(getVimeoDirectUrl(vimeoId, vimeoHash ?? undefined), '_blank'); return; }
    window.open(videoUrl, '_blank');
  }

  const platformName = ytId ? 'YouTube' : vimeoId ? 'Vimeo' : 'Video';
  const thumb = thumbnailUrl || (ytId ? `https://img.youtube.com/vi/${ytId}/hqdefault.jpg` : '');

  return createPortal(
    <div className="fixed inset-0 z-[10000] bg-black/95 flex items-center justify-center p-4" onClick={onClose}>
      <div className="w-full max-w-4xl" onClick={(e) => e.stopPropagation()}>

        {/* Header */}
        <div className="flex items-center justify-between gap-4 mb-3">
          <h2 className="text-base sm:text-lg font-semibold text-white truncate">{title}</h2>
          <button onClick={onClose} aria-label={tr('Tutup')}
            className="shrink-0 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors">
            <X size={20} />
          </button>
        </div>

        {/* Player area */}
        <div className="relative rounded-2xl overflow-hidden bg-black aspect-video">

          {/* Thumbnail shown while loading or when blocked */}
          {thumb && status !== 'ready' && (
            <img src={thumb} alt="" className="absolute inset-0 w-full h-full object-cover"
              style={{ opacity: status === 'blocked' ? 0.3 : 1 }} />
          )}

          {/* Loading spinner */}
          {status === 'loading' && (
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="w-12 h-12 rounded-full border-4 border-white/20 border-t-white animate-spin" />
            </div>
          )}

          {/* Iframe — always mounted so it can receive messages; hidden until ready */}
          {embedUrl && (
            <iframe
              key={embedUrl}
              src={embedUrl}
              title={title}
              className="absolute inset-0 w-full h-full transition-opacity duration-300"
              style={{ opacity: status === 'ready' ? 1 : 0, pointerEvents: status === 'ready' ? 'auto' : 'none' }}
              frameBorder="0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          )}

          {/* Fallback overlay when blocked */}
          {status === 'blocked' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 z-10">
              <button onClick={openDirectly}
                className="group w-20 h-20 rounded-full bg-red-600 hover:bg-red-500 flex items-center justify-center shadow-2xl transition-all hover:scale-105"
                aria-label={trf('Tonton di {name}', { name: platformName })}>
                <Play size={36} fill="white" className="text-white ml-1" />
              </button>
              <p className="text-white font-semibold text-base">{trf('Tonton di {name}', { name: platformName })}</p>
              <button onClick={openDirectly}
                className="inline-flex items-center gap-2 h-11 px-6 rounded-xl bg-white text-gray-900 text-sm font-semibold hover:bg-white/90 transition-colors">
                <ExternalLink size={16} /> {trf('Buka di {name}', { name: platformName })}
              </button>
            </div>
          )}
        </div>

        {/* Footer link */}
        <p className="mt-3 text-center text-[13px] text-white/50">
          {tr('Video tak keluar?')}{' '}
          <button onClick={openDirectly} className="inline-flex items-center gap-1 text-white/80 hover:text-white underline underline-offset-4">
            {trf('Buka di {name}', { name: platformName })} <ExternalLink size={12} />
          </button>
        </p>
      </div>
    </div>,
    document.body
  );
}
