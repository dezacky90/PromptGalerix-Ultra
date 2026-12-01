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
    enablejsapi: '1',
    widget_referrer: window.location.href,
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
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!embedUrl) { setStatus('blocked'); return; }

    // Vimeo does not expose the same ready handshake, so allow its player to appear after loading.
    if (vimeoId && !ytId) {
      timeoutRef.current = setTimeout(() => setStatus((s) => s === 'loading' ? 'blocked' : s), 6000);
      setStatus('ready');
      return;
    }

    // YouTube: listen only for the player's real onReady event.
    const onMsg = (e: MessageEvent) => {
      // YouTube sends from youtube.com or googleusercontent
      if (!e.origin.includes('youtube.com')) return;
      try {
        const d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data;
        if (d?.event === 'onReady') {
          setStatus('ready');
          if (timeoutRef.current) clearTimeout(timeoutRef.current);
        }
      } catch { /* ignore parse errors */ }
    };
    window.addEventListener('message', onMsg);

    // A blocked embed must never replace the visible thumbnail with a blank error page.
    timeoutRef.current = setTimeout(() => {
      setStatus((s) => s === 'loading' ? 'blocked' : s);
    }, 3000);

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

          {/* The direct play action is available immediately while inline playback loads. */}
          {status === 'loading' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 z-10 bg-black/10">
              <button
                onClick={openDirectly}
                className="group w-16 h-16 rounded-full bg-red-600 hover:bg-red-500 flex items-center justify-center shadow-xl transition-transform hover:scale-105"
                aria-label={trf('Tonton di {name}', { name: platformName })}
              >
                <Play size={30} fill="white" className="text-white ml-1" />
              </button>
              <span className="rounded-full bg-black/70 px-3 py-1.5 text-xs text-white/90">
                {trf('Tonton di {name}', { name: platformName })}
              </span>
            </div>
          )}

          {/* Iframe — always mounted so it can receive messages; hidden until ready */}
          {embedUrl && (
            <iframe
              ref={iframeRef}
              key={embedUrl}
              src={embedUrl}
              title={title}
              className="absolute inset-0 w-full h-full transition-opacity duration-300"
              style={{ opacity: status === 'ready' ? 1 : 0, pointerEvents: status === 'ready' ? 'auto' : 'none' }}
              frameBorder="0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
              onLoad={() => {
                iframeRef.current?.contentWindow?.postMessage(
                  JSON.stringify({ event: 'listening', id: 'promptgalerix-player', channel: 'promptgalerix' }),
                  'https://www.youtube.com',
                );
              }}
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
