import { createPortal } from 'react-dom';
import { useEffect } from 'react';
import { tr, trf } from '../lib/i18n';

/* Set to true only in the hosted preview, where embedded players are blocked. */
const NO_EMBED = false;
import { X, ExternalLink } from 'lucide-react';
import { extractVimeoHashFromUrl, getVimeoDirectUrl } from '../utils/vimeoHelpers';

interface VideoPlayerProps {
  videoUrl: string;
  thumbnailUrl?: string;
  title: string;
  onClose: () => void;
}

function extractYouTubeVideoId(url: string): string | null {
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/embed\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/,
    /m\.youtube\.com\/watch\?v=([a-zA-Z0-9_-]{11})/,
    /youtube-nocookie\.com\/embed\/([a-zA-Z0-9_-]{11})/,
  ];

  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match && match[1]) {
      return match[1];
    }
  }
  return null;
}

function extractVimeoVideoId(url: string): string | null {
  const patterns = [
    /vimeo\.com\/(\d+)/,
    /vimeo\.com\/video\/(\d+)/,
    /player\.vimeo\.com\/video\/(\d+)/,
  ];

  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match && match[1]) {
      return match[1];
    }
  }
  return null;
}

function getYouTubeEmbedUrl(videoId: string): string {
  // autoplay: the player only opens after the user taps Play, so browsers allow it.
  // origin: YouTube refuses to play some embeds (error 153) when it cannot tell which site embeds it.
  const params = new URLSearchParams({
    rel: '0',
    modestbranding: '1',
    playsinline: '1',
    autoplay: '1',
    origin: window.location.origin,
  });
  return `https://www.youtube.com/embed/${videoId}?${params.toString()}`;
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
  if (hash) {
    params.set('h', hash);
  }
  return `https://player.vimeo.com/video/${videoId}?${params.toString()}`;
}

export function VideoPlayer({ videoUrl, title, onClose }: VideoPlayerProps) {
  const ytId = extractYouTubeVideoId(videoUrl);
  const vimeoId = extractVimeoVideoId(videoUrl);
  const vimeoHash = extractVimeoHashFromUrl(videoUrl);

  const embedUrl = ytId
    ? getYouTubeEmbedUrl(ytId)
    : vimeoId
      ? getVimeoEmbedUrl(vimeoId, vimeoHash ?? undefined)
      : null;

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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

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
          {embedUrl && !NO_EMBED ? (
            <iframe
              src={embedUrl}
              title={title}
              className="absolute inset-0 w-full h-full"
              frameBorder="0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-6 text-center">
              <p className="text-white/70 text-sm max-w-sm">
                {NO_EMBED && embedUrl
                  ? tr('Pratonton ini tidak boleh memainkan video. Di laman sebenar, video dimainkan terus di sini.')
                  : tr('Video ini tidak boleh dimainkan terus.')}
              </p>
              <button
                onClick={openVideoDirectly}
                className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-white text-gray-900 text-sm font-semibold hover:bg-white/90"
              >
                <ExternalLink size={16} /> {trf('Buka di {name}', { name: getPlatformName() })}
              </button>
            </div>
          )}
        </div>

        {embedUrl && !NO_EMBED && (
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
