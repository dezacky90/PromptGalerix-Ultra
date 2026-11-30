import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { X, Copy, Crown } from 'lucide-react';
import { tr, trf } from '../lib/i18n';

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

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center sm:p-4" onClick={onClose}>
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
      <div
        className="relative w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          aria-label={tr('Tutup')}
          className="absolute top-4 right-4 w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-900 hover:bg-gray-100"
        >
          <X size={16} />
        </button>

        <span className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-500 flex items-center justify-center mb-4">
          <Copy size={22} />
        </span>

        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full mb-2">
          <Crown size={11} /> {isFree ? 'Basic' : 'Premium'}
        </span>

        <h3 className="text-lg font-semibold text-gray-900">{tr('Had copy prompt telah mencapai')}</h3>
        <p className="mt-1.5 text-sm text-gray-500 leading-relaxed">
          {limit !== null
            ? trf('Anda telah guna {used} daripada {limit} copy prompt untuk bulan ini. Naik taraf untuk terus menyalin prompt tanpa had.', { used, limit })
            : tr('Anda telah guna semua copy prompt untuk bulan ini. Naik taraf untuk terus menyalin prompt tanpa had.')}
        </p>

        <div className="mt-5 flex flex-col gap-2">
          <button
            onClick={() => { onClose(); navigate('/membership'); }}
            className="h-11 rounded-xl bg-gray-900 text-white text-sm font-semibold hover:bg-gray-800"
          >
            {tr('Naik taraf sekarang')}
          </button>
          <button
            onClick={onClose}
            className="h-11 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-100"
          >
            {tr('Lihat semua pakej')}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
