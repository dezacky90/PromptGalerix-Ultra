import { Clock, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

export function ContributorComingSoon() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center px-6 py-12">
      <div className="max-w-md w-full text-center">
        <button
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 h-9 pl-2 pr-3 -ml-2 mb-6 rounded-full text-sm text-gray-600 hover:bg-gray-100 hover:text-gray-900"
        >
          <ArrowLeft size={17} /> Kembali
        </button>

        <div className="relative inline-flex items-center justify-center mb-8">
          <div className="absolute inset-0 bg-emerald-500/20 rounded-full blur-2xl animate-pulse" />
          <div className="relative w-24 h-24 rounded-3xl bg-gradient-to-br from-emerald-600 to-teal-500 flex items-center justify-center shadow-xl shadow-emerald-500/30">
            <Sparkles size={44} className="text-white" strokeWidth={2.5} />
          </div>
          <div className="absolute -top-2 -right-2 w-10 h-10 rounded-2xl bg-white shadow-lg flex items-center justify-center">
            <Sparkles size={20} className="text-amber-500" strokeWidth={2.5} />
          </div>
        </div>

        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-100 mb-4">
          <Clock size={13} className="text-emerald-600" />
          <span className="text-xs font-semibold text-emerald-700 tracking-wide">COMING SOON</span>
        </div>

        <h1 className="text-3xl font-bold text-gray-900 mb-3 leading-tight">
          Contributor
        </h1>
        <p className="text-base text-gray-600 leading-relaxed mb-8">
          Program Contributor sedang disediakan. Nantikan — anda akan dapat kongsi prompt anda dan mendapat ganjaran tidak lama lagi!
        </p>

        <div className="grid grid-cols-3 gap-2 max-w-xs mx-auto">
          {[
            { label: 'Hantar Prompt' },
            { label: 'Ganjaran' },
            { label: 'Portfolio' },
          ].map((f) => (
            <div
              key={f.label}
              className="rounded-xl bg-white border border-gray-100 px-2 py-3 text-center shadow-sm"
            >
              <div className="text-[11px] font-semibold text-gray-700">{f.label}</div>
              <div className="text-[10px] text-gray-400 mt-0.5">Segera</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default ContributorComingSoon;
