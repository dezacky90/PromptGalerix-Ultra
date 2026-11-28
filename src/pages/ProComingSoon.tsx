import { Zap, Sparkles, Clock } from 'lucide-react';

export function ProComingSoon() {
  return (
    <div className="min-h-full flex items-center justify-center px-6 py-12">
      <div className="max-w-md w-full text-center">
        <div className="relative inline-flex items-center justify-center mb-8">
          <div className="absolute inset-0 bg-blue-500/20 rounded-full blur-2xl animate-pulse" />
          <div className="relative w-24 h-24 rounded-3xl bg-gradient-to-br from-blue-600 to-cyan-500 flex items-center justify-center shadow-xl shadow-blue-500/30">
            <Zap size={44} className="text-white" strokeWidth={2.5} />
          </div>
          <div className="absolute -top-2 -right-2 w-10 h-10 rounded-2xl bg-white shadow-lg flex items-center justify-center">
            <Sparkles size={20} className="text-amber-500" strokeWidth={2.5} />
          </div>
        </div>

        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-blue-50 border border-blue-100 mb-4">
          <Clock size={13} className="text-blue-600" />
          <span className="text-xs font-semibold text-blue-700 tracking-wide">COMING SOON</span>
        </div>

        <h1 className="text-3xl font-bold text-gray-900 mb-3 leading-tight">
          Pro Tools
        </h1>
        <p className="text-base text-gray-600 leading-relaxed mb-8">
          Kami sedang menyediakan koleksi alat AI profesional untuk membantu anda mencipta kandungan yang lebih berkualiti. Nantikan kehadirannya!
        </p>

        <div className="grid grid-cols-3 gap-2 max-w-xs mx-auto">
          {[
            { label: 'AI Image' },
            { label: 'AI Video' },
            { label: 'AI Editor' },
          ].map((f) => (
            <div
              key={f.label}
              className="rounded-xl bg-white border border-gray-100 px-2 py-3 text-center shadow-sm"
            >
              <div className="text-[11px] font-semibold text-gray-700">{f.label}</div>
              <div className="text-[10px] text-gray-400 mt-0.5">Locked</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
