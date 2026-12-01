import { createPortal } from 'react-dom';
import { useEffect, useRef, useState } from 'react';
import { tr, trf } from '../lib/i18n';
import { extractYouTubeVideoId, getYouTubeEmbedUrl } from '../utils/youtubeHelpers';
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
  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match && match[1]) return match[1];
  }
  return null;
}

function getVimeoEmbedUrl(videoId: string, hash?: string): string {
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
    ? getYouTubeEmbedUrl(ytId, true, window.location.origin)
    : vimeoId
      ? getVimeoEmbedUrl(vimeoId, vimeoHash ?? undefined)
      : null;

  const [blocked, setBlocked] = useState(false);
  const [iframeReady, setIframeReady] = useState(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!embedUrl) return;
    // If the iframe doesn't signal ready within 4 seconds, treat it as blocked
    timeoutRef.current = setTimeout(() => {
      if (!iframeReady) setBlocked(true);
    }, 4000);
    return () => { if (timeoutRef.current) clearTimeout(timeoutRef.current); };
  }, [embedUrl]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  function openVideoDirectly() {
    if (ytId) {
      window.open(`https://www.youtube.com/watch?v=${ytId}`, '_blank', 'noopener,noreferrer');
      return;
    }
    if (vimeoId) {
      window.open(getVimeoDirectUrl(vimeoId, vimeoHash ?? undefined), '_blank');
      return;
    }
    window.open(videoUrl, '_blank');
  }

  function getPlatformName(): string {
    if (ytId) return 'YouTube';
    if (vimeoId) return 'Vimeo';
    return 'Video';
  }

  const thumb = thumbnailUrl || (ytId ? `https://img.youtube.com/vi/${ytId}/hqdefault.jpg` : '');

  return createPortal(
    <div className="fixed inset-0 z-[10000] bg-black/95 flex items-center justify-center p-4" onClick={onClose}>
      <div className="w-full max-w-4xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-4 mb-3">
          <h2 className="text-base sm:text-lg font-semibold text-white truncate">{title}</h2>
          <button
            onClick={onClose}
            aria-label={tr('Tutup')}
            className="shrink-0 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        <div className="relative rounded-2xl overflow-hidden bg-black aspect-video">
          {embedUrl && !blocked ? (
            <>
              {/* Thumbnail shown while iframe loads */}
              {!iframeReady && thumb && (
                <img src={thumb} alt="" className="absolute inset-0 w-full h-full object-cover" />
              )}
              <iframe
                key={embedUrl}
                src={embedUrl}
                title={title}
                className="absolute inset-0 w-full h-full"
                frameBorder="0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
                onLoad={() => {
                  setIframeReady(true);
                  if (timeoutRef.current) clearTimeout(timeoutRef.current);
                }}
                onError={() => setBlocked(true)}
              />
            </>
          ) : (
            /* Fallback: iframe blocked or no embed URL */
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-5">
              {thumb ? (
                <img src={thumb} alt="" className="absolute inset-0 w-full h-full object-cover opacity-30" />
              ) : null}
              <div className="relative z-10 flex flex-col items-center gap-4 px-6 text-center">
                <button
                  onClick={openVideoDirectly}
                  className="group w-20 h-20 rounded-full bg-red-600 hover:bg-red-500 flex items-center justify-center shadow-2xl transition-all hover:scale-105"
                  aria-label={trf('Tonton di {name}', { name: getPlatformName() })}
                >
                  <Play size={36} fill="white" className="text-white ml-1" />
                </button>
                <p className="text-white font-semibold text-base">{trf('Tonton di {name}', { name: getPlatformName() })}</p>
                <p className="text-white/50 text-xs max-w-xs">
                  {tr('Video akan dibuka di tab baru')}
                </p>
                <button
                  onClick={openVideoDirectly}
                  className="inline-flex items-center gap-2 h-11 px-6 rounded-xl bg-white text-gray-900 text-sm font-semibold hover:bg-white/90 transition-colors"
                >
                  <ExternalLink size={16} /> {trf('Buka di {name}', { name: getPlatformName() })}
                </button>
              </div>
            </div>
          )}
        </div>

        {embedUrl && !blocked && (
          <p className="mt-3 text-center text-[13px] text-white/50">
            {tr('Video tak keluar?')}{' '}
            <button onClick={openVideoDirectly} className="inline-flex items-center gap-1 text-white/80 hover:text-white underline underline-offset-4">
              {trf('Buka di {name}', { name: getPlatformName() })} <ExternalLink size={12} />
            </button>
          </p>
        )}
      </div>
    </div>,
    document.body
  );
}
