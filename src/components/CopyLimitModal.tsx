import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { X, Zap } from 'lucide-react';
import { tr, trf } from '../lib/i18n';
import posterImage from '../assets/auth/billboard.webp';

interface CopyLimitModalProps {
  open: boolean;
  onClose: () => void;
  used: number;
  limit: number | null;
  tierSlug: string;
}

export function CopyLimitModal({ open, onClose, used, limit, tierSlug }: CopyLimitModalProps) {
  const navigate = useNavigate();
  if (!open) return null;

  const isFree = tierSlug === 'free';
  const targetPlan = isFree ? 'Basic' : 'Premium';
  const usedPercent = limit ? Math.min(100, Math.round((used / limit) * 100)) : 100;

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center sm:p-4" onClick={onClose}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      <div
        className="relative w-full sm:max-w-sm bg-white dark:bg-gray-900 rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Poster banner */}
        <div className="relative h-44 overflow-hidden">
          <img
            src={posterImage}
            alt=""
            className="w-full h-full object-cover"
            draggable={false}
          />
          {/* gradient overlay so text sits above image */}
          <div className="absolute inset-0 bg-gradient-to-t from-gray-950 via-gray-950/30 to-gray-950/10" />
          <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-gray-950/70 to-transparent" />

          {/* Close button */}
          <button
            onClick={onClose}
            aria-label={tr('Tutup')}
            className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/40 backdrop-blur-sm flex items-center justify-center text-white/80 hover:text-white hover:bg-black/60 transition-colors"
          >
            <X size={15} />
          </button>

          {/* Badge over image */}
          <div className="absolute bottom-3 left-4">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-300 bg-black/50 backdrop-blur-sm px-2.5 py-1 rounded-full border border-amber-400/30">
              <span className="text-amber-400">★</span> Naik taraf ke {targetPlan}
            </span>
          </div>
        </div>

        {/* Content */}
        <div className="p-5">
          <h3 className="text-base font-bold text-gray-900 dark:text-white leading-snug">
            {tr('Had copy prompt telah mencapai')}
          </h3>
          <p className="mt-1.5 text-sm text-gray-500 dark:text-gray-400 leading-relaxed">
            {limit !== null
              ? trf('Anda telah guna {used} daripada {limit} copy prompt untuk bulan ini. Naik taraf untuk terus menyalin prompt tanpa had.', { used, limit })
              : tr('Anda telah guna semua copy prompt untuk bulan ini. Naik taraf untuk terus menyalin prompt tanpa had.')}
          </p>

          {/* Progress bar */}
          {limit !== null && (
            <div className="mt-3">
              <div className="flex justify-between text-[11px] text-gray-400 mb-1">
                <span>{used} digunakan</span>
                <span>{limit} had bulanan</span>
              </div>
              <div className="h-1.5 w-full bg-gray-100 dark:bg-gray-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-rose-500 rounded-full transition-all"
                  style={{ width: `${usedPercent}%` }}
                />
              </div>
            </div>
          )}

          {/* Buttons */}
          <div className="mt-4 flex flex-col gap-2">
            <button
              onClick={() => { onClose(); navigate('/membership'); }}
              className="h-11 rounded-xl bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm font-semibold hover:bg-gray-800 dark:hover:bg-gray-100 transition-colors flex items-center justify-center gap-2"
            >
              <Zap size={15} />
              {tr('Naik taraf sekarang')}
            </button>
            <button
              onClick={() => { onClose(); navigate('/membership'); }}
              className="h-10 rounded-xl text-sm font-medium text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
            >
              {tr('Lihat semua pakej')}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
