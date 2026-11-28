import { X, Play, Check, Bookmark, Clock, ExternalLink, BarChart3, Plus } from 'lucide-react';
import { VideoPlayer } from './VideoPlayer';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { tr } from '../lib/i18n';

interface VideoDetailModalProps {
  id?: string;
  title: string;
  description: string;
  content: string;
  videoUrl?: string;
  thumbnailUrl?: string;
  duration?: number;
  difficulty?: string;
  category: string;
  isCompleted?: boolean;
  isBookmarked?: boolean;
  onClose: () => void;
  onMarkComplete?: () => void;
  onToggleBookmark?: () => void;
  onAddToList?: () => void;
  isInList?: boolean;
}

const LEVELS: Record<string, { label: string; dot: string }> = {
  beginner: { label: 'Asas', dot: 'bg-emerald-500' },
  intermediate: { label: 'Pertengahan', dot: 'bg-amber-500' },
  advanced: { label: 'Lanjutan', dot: 'bg-red-500' },
};

function levelLabel(v?: string) {
  if (!v) return null;
  const m = LEVELS[v.toLowerCase()];
  return m ? { label: tr(m.label), dot: m.dot } : { label: v, dot: 'bg-gray-400' };
}

function extractYouTubeVideoId(url: string): string | null {
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/embed\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/,
  ];
  for (const p of patterns) {
    const m = url.match(p);
    if (m && m[1]) return m[1];
  }
  return null;
}

function extractVimeoVideoId(url: string): string | null {
  const m = url.match(/(?:player\.)?vimeo\.com\/(?:video\/)?(\d+)/);
  return m ? m[1] : null;
}

export function VideoDetailModal({
  title,
  description,
  content,
  videoUrl,
  thumbnailUrl,
  duration,
  difficulty,
  category,
  isCompleted,
  isBookmarked,
  onClose,
  onMarkComplete,
  onToggleBookmark,
  onAddToList,
  isInList,
}: VideoDetailModalProps) {
  const [showPlayer, setShowPlayer] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !showPlayer) onClose(); };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [onClose, showPlayer]);

  const platform = !videoUrl ? null
    : /youtu\.?be/.test(videoUrl) ? 'YouTube'
    : /vimeo\.com/.test(videoUrl) ? 'Vimeo'
    : null;

  function openExternally() {
    if (!videoUrl) return;
    const yt = /youtu\.?be/.test(videoUrl) ? extractYouTubeVideoId(videoUrl) : null;
    const vm = /vimeo\.com/.test(videoUrl) ? extractVimeoVideoId(videoUrl) : null;
    const url = yt ? `https://www.youtube.com/watch?v=${yt}` : vm ? `https://vimeo.com/${vm}` : videoUrl;
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  // Category and difficulty are often the same value (e.g. "beginner"); show one level chip.
  const level = levelLabel(difficulty) || levelLabel(category);
  const showCategory = category && category.toLowerCase() !== (difficulty || '').toLowerCase() && !LEVELS[category.toLowerCase()];
  const about = content && content.trim() && content.trim() !== description?.trim() ? content.trim() : '';

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-6" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm animate-fade-in" onClick={onClose} />

      <div className="relative w-full sm:max-w-2xl max-h-[92vh] flex flex-col bg-white sm:rounded-3xl rounded-t-3xl shadow-2xl overflow-hidden animate-slide-up">
        {/* Media */}
        <div className="relative aspect-video bg-gray-100 shrink-0">
          {thumbnailUrl ? (
            <img src={thumbnailUrl} alt="" className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-gray-300"><Play size={40} /></div>
          )}
          {videoUrl && (
            <button
              onClick={() => setShowPlayer(true)}
              className="group absolute inset-0 flex items-center justify-center bg-black/10 hover:bg-black/20 transition-colors"
              aria-label={tr('Tonton video')}
            >
              <span className="w-16 h-16 rounded-full bg-white/95 text-black flex items-center justify-center shadow-xl group-hover:scale-105 transition-transform">
                <Play size={26} fill="currentColor" className="ml-1" />
              </span>
            </button>
          )}
          {isCompleted && (
            <span className="absolute top-4 left-4 inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-emerald-500 text-white text-xs font-semibold shadow">
              <Check size={13} strokeWidth={3} /> {tr('Selesai')}
            </span>
          )}
          <button
            onClick={onClose}
            className="absolute top-4 right-4 w-9 h-9 rounded-full bg-black/50 hover:bg-black/70 text-white flex items-center justify-center backdrop-blur"
            aria-label={tr('Tutup')}
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 sm:px-8 pt-6 pb-4">
          <div className="flex items-center gap-2 flex-wrap mb-3">
            {level && (
              <span className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-gray-100 text-gray-700 text-xs font-medium">
                <span className={`w-1.5 h-1.5 rounded-full ${level.dot}`} /> {level.label}
              </span>
            )}
            {showCategory && (
              <span className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-gray-100 text-gray-700 text-xs font-medium">
                <BarChart3 size={12} /> {category}
              </span>
            )}
            {!!duration && (
              <span className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-gray-100 text-gray-700 text-xs font-medium">
                <Clock size={12} /> {duration} {tr('minit')}
              </span>
            )}
          </div>

          <h2 className="text-2xl font-semibold text-gray-900 tracking-tight leading-snug">{title}</h2>
          {description && <p className="mt-2 text-[15px] text-gray-600 leading-relaxed">{description}</p>}

          {about && (
            <div className="mt-6 pt-5 border-t border-gray-100">
              <h3 className="text-sm font-semibold text-gray-900 mb-2">{tr('Tentang pelajaran ini')}</h3>
              <p className="text-sm text-gray-600 leading-relaxed whitespace-pre-line">{about}</p>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="shrink-0 border-t border-gray-100 px-6 sm:px-8 py-4 flex items-center gap-2 flex-wrap">
          {videoUrl && (
            <button
              onClick={() => setShowPlayer(true)}
              className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-gray-900 text-white text-sm font-semibold hover:bg-gray-800 flex-1 sm:flex-none whitespace-nowrap"
            >
              <Play size={16} fill="currentColor" /> {tr('Tonton video')}
            </button>
          )}
          {videoUrl && platform && (
            <button
              onClick={openExternally}
              className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              <ExternalLink size={15} /> <span className="hidden sm:inline">{platform}</span>
            </button>
          )}

          <div className="flex items-center gap-2 ml-auto">
            {onAddToList && (
              <button
                onClick={onAddToList}
                className="w-11 h-11 rounded-xl border border-gray-200 text-gray-700 flex items-center justify-center hover:bg-gray-50"
                title={isInList ? tr('Disimpan') : tr('Simpan pelajaran')}
              >
                {isInList ? <Check size={17} /> : <Plus size={17} />}
              </button>
            )}
            {onToggleBookmark && (
              <button
                onClick={onToggleBookmark}
                className={`w-11 h-11 rounded-xl border flex items-center justify-center ${isBookmarked ? 'border-gray-900 text-gray-900' : 'border-gray-200 text-gray-700 hover:bg-gray-50'}`}
                title={isBookmarked ? tr('Buang dari simpanan') : tr('Simpan pelajaran')}
                aria-pressed={!!isBookmarked}
              >
                <Bookmark size={17} className={isBookmarked ? 'fill-current' : ''} />
              </button>
            )}
            {onMarkComplete && !isCompleted && (
              <button
                onClick={onMarkComplete}
                className="inline-flex items-center gap-1.5 h-11 px-4 rounded-xl border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                <Check size={16} /> {tr('Tanda selesai')}
              </button>
            )}
          </div>
        </div>
      </div>

      {showPlayer && videoUrl && (
        <VideoPlayer videoUrl={videoUrl} title={title} onClose={() => setShowPlayer(false)} />
      )}
    </div>,
    document.body
  );
}
