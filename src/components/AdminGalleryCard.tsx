import { Pencil, Trash2, Lock, Unlock, Share2, Copy, Check } from 'lucide-react';
import { useState } from 'react';
import { Prompt } from '../lib/supabase';
import { SharePreviewModal } from './SharePreviewModal';

interface AdminGalleryCardProps {
  prompt: Prompt;
  isSelected: boolean;
  isToggling: boolean;
  onSelect: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onToggleLock: () => void;
  formatDate: (date: string) => string;
}

/* Clean admin card: full image, quick actions on hover (always visible on touch), lock switch in the footer. */
export function AdminGalleryCard({
  prompt,
  isSelected,
  isToggling,
  onSelect,
  onEdit,
  onDelete,
  onToggleLock,
  formatDate,
}: AdminGalleryCardProps) {
  const [showShareModal, setShowShareModal] = useState(false);
  const [loaded, setLoaded] = useState(false);

  return (
    <>
      <div
        className={`group relative rounded-2xl bg-white border overflow-hidden transition duration-200 ${
          isSelected ? 'border-gray-900 ring-2 ring-gray-900/10' : 'border-gray-100 hover:border-gray-200 hover:shadow-[0_8px_24px_-12px_rgba(0,0,0,0.18)]'
        }`}
      >
        <div className="relative aspect-[4/3] bg-gray-100 overflow-hidden">
          {prompt.image_url ? (
            <>
              {!loaded && <div className="absolute inset-0 img-skeleton" />}
              <img
                src={prompt.image_url}
                alt={prompt.title}
                loading="lazy"
                onLoad={() => setLoaded(true)}
                onClick={onEdit}
                className={`absolute inset-0 w-full h-full object-cover cursor-pointer transition duration-300 group-hover:scale-[1.03] ${loaded ? 'opacity-100' : 'opacity-0'}`}
              />
            </>
          ) : (
            <button onClick={onEdit} className="absolute inset-0 flex items-center justify-center text-xs text-gray-400">Tiada gambar</button>
          )}

          <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-black/20 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />

          {/* Select */}
          <label
            className={`absolute top-2.5 left-2.5 w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer transition ${
              isSelected
                ? 'bg-gray-900 text-white opacity-100'
                : 'bg-white/90 backdrop-blur text-transparent opacity-100 [@media(hover:hover)]:opacity-0 group-hover:opacity-100'
            }`}
            title="Pilih"
          >
            <input type="checkbox" checked={isSelected} onChange={onSelect} className="sr-only" />
            <Check size={15} strokeWidth={3} className={isSelected ? 'text-white' : 'text-gray-300'} />
          </label>

          {/* Status */}
          <span
            className={`absolute top-2.5 right-2.5 inline-flex items-center gap-1 h-6 px-2 rounded-full text-[11px] font-medium backdrop-blur ${
              prompt.is_locked ? 'bg-amber-500/90 text-white' : 'bg-white/90 text-gray-700'
            }`}
          >
            {prompt.is_locked ? <Lock size={11} strokeWidth={2.5} /> : <Unlock size={11} strokeWidth={2.5} />}
            {prompt.is_locked ? 'Dikunci' : 'Terbuka'}
          </span>

          {/* Quick actions */}
          <div className="absolute bottom-2.5 right-2.5 flex gap-1.5 opacity-100 [@media(hover:hover)]:opacity-0 group-hover:opacity-100 [@media(hover:hover)]:translate-y-1 group-hover:translate-y-0 transition">
            {[
              { icon: Pencil, label: 'Edit', onClick: onEdit, cls: 'hover:bg-white' },
              { icon: Share2, label: 'Kongsi', onClick: () => setShowShareModal(true), cls: 'hover:bg-white' },
              { icon: Trash2, label: 'Padam', onClick: onDelete, cls: 'hover:bg-red-50 hover:text-red-600' },
            ].map((a) => {
              const Icon = a.icon;
              return (
                <button
                  key={a.label}
                  onClick={(e) => {
                    e.stopPropagation();
                    a.onClick();
                  }}
                  className={`w-8 h-8 rounded-lg bg-white/90 backdrop-blur text-gray-700 flex items-center justify-center shadow-sm transition-colors ${a.cls}`}
                  title={a.label}
                  aria-label={a.label}
                >
                  <Icon size={14} strokeWidth={2} />
                </button>
              );
            })}
          </div>
        </div>

        <div className="p-3.5">
          <button onClick={onEdit} className="block w-full text-left">
            <h3 className="text-sm font-semibold text-gray-900 truncate">{prompt.title}</h3>
            <p className="text-xs text-gray-500 line-clamp-2 mt-0.5 min-h-[32px]">{prompt.content}</p>
          </button>

          <div className="flex items-center gap-1.5 mt-3">
            <span className="inline-flex h-6 px-2 items-center rounded-md bg-gray-100 text-[11px] font-medium text-gray-700 truncate max-w-[50%]">
              {prompt.category}
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] text-gray-500 tabular-nums">
              <Copy size={11} /> {(prompt.copy_count || 0).toLocaleString('en-US')}
            </span>
          </div>

          <div className="flex items-center justify-between mt-3 pt-3 border-t border-gray-100">
            <span className="text-[11px] text-gray-400 truncate">{formatDate(prompt.created_at)}</span>
            <button
              onClick={onToggleLock}
              disabled={isToggling}
              className="inline-flex items-center gap-2 text-[11px] text-gray-500 disabled:opacity-50"
              title={prompt.is_locked ? 'Klik untuk buka' : 'Klik untuk kunci'}
            >
              <span className="hidden sm:inline">{prompt.is_locked ? 'Dikunci' : 'Terbuka'}</span>
              <span className={`relative shrink-0 inline-flex h-5 w-9 items-center rounded-full transition-colors ${prompt.is_locked ? 'bg-amber-500' : 'bg-gray-200'}`}>
                <span className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${prompt.is_locked ? 'translate-x-[18px]' : 'translate-x-0.5'}`}>
                  {isToggling && <span className="block w-full h-full rounded-full border-2 border-gray-300 border-t-transparent animate-spin" />}
                </span>
              </span>
            </button>
          </div>
        </div>
      </div>

      <SharePreviewModal prompt={prompt} isOpen={showShareModal} onClose={() => setShowShareModal(false)} />
    </>
  );
}
