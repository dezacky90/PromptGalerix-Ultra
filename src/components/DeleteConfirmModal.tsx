import { useEffect, useState } from 'react';
import { AlertTriangle, X, Loader2 } from 'lucide-react';

type DeleteConfirmModalProps = {
  isOpen: boolean;
  title: string;
  message: string;
  onConfirm: () => void;
  onCancel: () => void;
  loading?: boolean;
  /** Label on the red button (default "Padam") */
  confirmLabel?: string;
  /** If set, the admin must type this word before the red button works (for big deletes) */
  requireText?: string;
  /** Optional progress line shown while loading, e.g. "Memadam 200 / 1014..." */
  progress?: string;
};

export function DeleteConfirmModal({
  isOpen, title, message, onConfirm, onCancel, loading = false,
  confirmLabel = 'Padam', requireText, progress,
}: DeleteConfirmModalProps) {
  const [typed, setTyped] = useState('');

  useEffect(() => { if (!isOpen) setTyped(''); }, [isOpen]);
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !loading) onCancel(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, loading, onCancel]);

  if (!isOpen) return null;
  const ready = !requireText || typed.trim().toUpperCase() === requireText.toUpperCase();

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => !loading && onCancel()} />
      <div className="relative w-full max-w-md rounded-2xl bg-white border border-gray-100 shadow-2xl p-6">
        <div className="flex items-start gap-4">
          <span className="shrink-0 w-11 h-11 rounded-xl bg-red-50 text-red-600 flex items-center justify-center">
            <AlertTriangle size={20} />
          </span>
          <div className="flex-1 min-w-0">
            <h2 className="text-base font-semibold text-gray-900">{title}</h2>
            <p className="mt-1 text-sm text-gray-500 leading-relaxed">{message}</p>
          </div>
          <button onClick={onCancel} disabled={loading} aria-label="Tutup" className="shrink-0 w-8 h-8 -mr-1 -mt-1 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-900 hover:bg-gray-100 disabled:opacity-40">
            <X size={16} />
          </button>
        </div>

        {requireText && (
          <div className="mt-5">
            <label className="block text-[13px] text-gray-600 mb-1.5">
              Taip <b className="text-gray-900">{requireText}</b> untuk sahkan
            </label>
            <input
              autoFocus
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              disabled={loading}
              onKeyDown={(e) => { if (e.key === 'Enter' && ready && !loading) onConfirm(); }}
              className="w-full h-11 px-3.5 rounded-xl border border-gray-200 bg-white text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-400"
              placeholder={requireText}
            />
          </div>
        )}

        {loading && progress && <p className="mt-4 text-[13px] text-gray-500">{progress}</p>}

        <div className="mt-6 flex gap-2.5">
          <button type="button" onClick={onCancel} disabled={loading} className="flex-1 h-11 rounded-xl border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-40">
            Batal
          </button>
          <button type="button" onClick={onConfirm} disabled={loading || !ready} className="flex-1 inline-flex items-center justify-center gap-2 h-11 rounded-xl bg-red-600 text-white text-sm font-semibold hover:bg-red-700 disabled:opacity-40">
            {loading && <Loader2 size={15} className="animate-spin" />}
            {loading ? 'Memadam...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
