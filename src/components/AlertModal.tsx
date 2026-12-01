import { AlertCircle, X } from 'lucide-react';
import { useEffect } from 'react';

interface AlertModalProps {
  isOpen: boolean;
  title?: string;
  message: string;
  onClose: () => void;
}

export default function AlertModal({ isOpen, title, message, onClose }: AlertModalProps) {
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-md animate-in fade-in duration-200">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="alert-modal-title"
        aria-describedby="alert-modal-message"
        className="relative w-full max-w-md overflow-hidden rounded-3xl border border-slate-700/80 bg-gradient-to-br from-[#172746] via-[#111d35] to-[#0d172b] shadow-[0_24px_80px_-20px_rgba(0,0,0,0.8)] animate-in zoom-in-95 duration-200"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="h-1.5 bg-gradient-to-r from-blue-500 via-cyan-400 to-blue-500" />
        <div className="p-6 sm:p-7">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500 to-cyan-500 shadow-lg shadow-cyan-500/20">
              <AlertCircle className="text-white" size={26} strokeWidth={2.5} />
            </div>
            <div className="min-w-0 flex-1 pt-0.5">
              <h3 id="alert-modal-title" className="pr-2 text-xl font-bold tracking-tight text-white">
                {title || 'Makluman'}
              </h3>
              <p id="alert-modal-message" className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-300">
                {message}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="-mr-1 -mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
              aria-label="Tutup"
            >
              <X size={18} />
            </button>
          </div>

          <div className="mt-7 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="h-11 min-w-24 rounded-xl bg-gradient-to-r from-blue-500 to-cyan-500 px-6 text-sm font-bold text-white shadow-lg shadow-cyan-500/20 transition hover:from-blue-400 hover:to-cyan-400 active:scale-[0.98]"
            >
              OK
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
