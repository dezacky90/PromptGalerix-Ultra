import { useState, useEffect } from 'react';
import { Download, X, Monitor, Smartphone, Zap, Wifi, LayoutGrid } from 'lucide-react';
import { tr } from '../lib/i18n';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const INSTALLED_KEY = 'pwa_installed';
const DISMISSED_KEY = 'pwa_install_dismissed_v2';

const BENEFITS = [
  { icon: LayoutGrid, label: 'Buka terus dari desktop / home screen' },
  { icon: Zap,        label: 'Load lebih pantas' },
  { icon: Wifi,       label: 'Boleh guna tanpa internet (offline)' },
];

export function InstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [visible, setVisible]       = useState(false);
  const [installing, setInstalling] = useState(false);
  const [isMobile, setIsMobile]     = useState(false);

  useEffect(() => {
    if (window.matchMedia('(display-mode: standalone)').matches) return;
    if (localStorage.getItem(INSTALLED_KEY))  return;
    if (localStorage.getItem(DISMISSED_KEY)) return;

    setIsMobile(/Mobi|Android/i.test(navigator.userAgent));

    const handler = (e: Event) => {
      e.preventDefault();
      const prompt = e as BeforeInstallPromptEvent;
      setDeferredPrompt(prompt);

      setTimeout(async () => {
        setVisible(true);
        setTimeout(async () => {
          try {
            await prompt.prompt();
            const { outcome } = await prompt.userChoice;
            if (outcome === 'accepted') {
              localStorage.setItem(INSTALLED_KEY, '1');
            } else {
              localStorage.setItem(DISMISSED_KEY, '1');
            }
            setVisible(false);
            setDeferredPrompt(null);
          } catch {
            // keep banner for manual install
          }
        }, 800);
      }, 1500);
    };

    window.addEventListener('beforeinstallprompt', handler);
    window.addEventListener('appinstalled', () => {
      localStorage.setItem(INSTALLED_KEY, '1');
      setVisible(false);
      setDeferredPrompt(null);
    });

    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') localStorage.setItem(INSTALLED_KEY, '1');
      setVisible(false);
      setDeferredPrompt(null);
    } catch { /* ignore */ }
    setInstalling(false);
  };

  const handleDismiss = () => {
    setVisible(false);
    localStorage.setItem(DISMISSED_KEY, '1');
  };

  if (!visible || !deferredPrompt) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center sm:p-4 bg-black/60 backdrop-blur-sm">
      <div className="relative w-full sm:max-w-sm bg-gray-950 sm:rounded-3xl overflow-hidden shadow-2xl shadow-black/60 border border-white/10">

        {/* Hero panel */}
        <div className="relative h-40 overflow-hidden bg-gradient-to-br from-blue-700 via-cyan-600 to-blue-900">
          {/* Decorative orbs */}
          <div className="absolute -top-8 -left-8 w-40 h-40 rounded-full bg-cyan-400/20 blur-2xl" />
          <div className="absolute -bottom-6 -right-6 w-32 h-32 rounded-full bg-blue-500/30 blur-2xl" />

          {/* Grid texture overlay */}
          <div
            className="absolute inset-0 opacity-10"
            style={{
              backgroundImage:
                'linear-gradient(rgba(255,255,255,.15) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.15) 1px,transparent 1px)',
              backgroundSize: '24px 24px',
            }}
          />

          {/* App icon */}
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="relative">
              <div className="w-20 h-20 rounded-2xl bg-white/15 backdrop-blur-sm border border-white/25 flex items-center justify-center shadow-xl">
                {/* PG monogram */}
                <svg viewBox="0 0 48 48" className="w-11 h-11" fill="none">
                  <defs>
                    <linearGradient id="pgGrad" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#e0f2fe" />
                      <stop offset="100%" stopColor="#bfdbfe" />
                    </linearGradient>
                  </defs>
                  {/* Star / sparkle */}
                  <path
                    d="M24 6 L25.8 19.2 L38 14 L28.8 24 L38 34 L25.8 28.8 L24 42 L22.2 28.8 L10 34 L19.2 24 L10 14 L22.2 19.2 Z"
                    fill="url(#pgGrad)"
                    opacity="0.9"
                  />
                </svg>
              </div>
              {/* Badge */}
              <div className="absolute -bottom-1.5 -right-1.5 w-7 h-7 bg-green-500 rounded-full flex items-center justify-center shadow-lg border-2 border-gray-950">
                <Download size={12} className="text-white" strokeWidth={2.5} />
              </div>
            </div>
          </div>

          {/* Close */}
          <button
            onClick={handleDismiss}
            className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/30 hover:bg-black/50 flex items-center justify-center transition-colors"
            aria-label={tr('Tutup')}
          >
            <X size={14} className="text-white/80" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6">
          <div className="text-center mb-5">
            <h2 className="text-lg font-bold text-white mb-1 tracking-tight">
              Pasang PromptGalerix
            </h2>
            <p className="text-sm text-gray-400 leading-relaxed">
              {isMobile
                ? 'Tambah ke skrin utama untuk akses pantas tanpa buka browser.'
                : 'Pasang di komputer anda untuk akses pantas tanpa buka browser.'}
            </p>
          </div>

          {/* Benefits */}
          <div className="space-y-2.5 mb-6">
            {BENEFITS.map(({ icon: Icon, label }) => (
              <div key={label} className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-blue-500/15 border border-blue-500/20 flex items-center justify-center flex-shrink-0">
                  <Icon size={15} className="text-cyan-400" />
                </div>
                <span className="text-sm text-gray-300">{label}</span>
              </div>
            ))}
          </div>

          {/* Buttons */}
          <div className="flex flex-col gap-2.5">
            <button
              onClick={handleInstall}
              disabled={installing}
              className="w-full py-3.5 bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 text-white font-semibold rounded-xl shadow-lg shadow-blue-500/25 transition flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {isMobile ? <Smartphone size={16} /> : <Monitor size={16} />}
              {installing ? 'Memasang...' : 'Pasang Sekarang — Percuma'}
            </button>
            <button
              onClick={handleDismiss}
              className="w-full py-2.5 text-sm text-gray-500 hover:text-gray-300 font-medium transition-colors"
            >
              Tidak, teruskan di browser
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
