import { useState, useEffect } from 'react';
import { Download, X, Monitor, Smartphone } from 'lucide-react';

import { tr } from '../lib/i18n';
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const INSTALLED_KEY = 'pwa_installed';
const DISMISSED_KEY = 'pwa_install_dismissed_v2';

export function InstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [visible, setVisible] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    // Already installed as PWA
    if (window.matchMedia('(display-mode: standalone)').matches) return;
    // Already marked as installed
    if (localStorage.getItem(INSTALLED_KEY)) return;
    // Dismissed permanently
    if (localStorage.getItem(DISMISSED_KEY)) return;

    setIsMobile(/Mobi|Android/i.test(navigator.userAgent));

    const handler = (e: Event) => {
      e.preventDefault();
      const prompt = e as BeforeInstallPromptEvent;
      setDeferredPrompt(prompt);

      // Auto-trigger the native browser install dialog immediately
      // This fires as soon as browser deems the page installable
      setTimeout(async () => {
        setVisible(true);
        // Auto-show the native prompt after a very short delay
        // so the page has settled and the user sees the UI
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
            // Browser blocked auto-prompt, keep banner visible for manual install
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
      if (outcome === 'accepted') {
        localStorage.setItem(INSTALLED_KEY, '1');
      }
      setVisible(false);
      setDeferredPrompt(null);
    } catch {
      // ignore
    }
    setInstalling(false);
  };

  const handleDismiss = () => {
    setVisible(false);
    localStorage.setItem(DISMISSED_KEY, '1');
  };

  if (!visible || !deferredPrompt) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-fadeIn">
      <div className="relative bg-white rounded-3xl shadow-2xl shadow-black/30 max-w-sm w-full overflow-hidden animate-slideUp">
        {/* Top gradient bar */}
        <div className="h-1.5 bg-gradient-to-r from-blue-600 via-cyan-500 to-blue-600" />

        <div className="p-6">
          {/* Icon */}
          <div className="flex justify-center mb-5">
            <div className="relative">
              <div className="w-20 h-20 bg-gradient-to-br from-blue-600 to-cyan-500 rounded-2xl flex items-center justify-center shadow-xl shadow-blue-500/40">
                {isMobile ? (
                  <Smartphone size={36} className="text-white" />
                ) : (
                  <Monitor size={36} className="text-white" />
                )}
              </div>
              <div className="absolute -bottom-1 -right-1 w-7 h-7 bg-green-500 rounded-full flex items-center justify-center shadow-lg border-2 border-white">
                <Download size={13} className="text-white" />
              </div>
            </div>
          </div>

          {/* Text */}
          <div className="text-center mb-6">
            <h2 className="text-xl font-bold text-gray-900 mb-2">
              {tr('Install PromptGalerix')}
            </h2>
            <p className="text-sm text-gray-500 leading-relaxed">
              {isMobile ? tr('Pasang terus pada telefon anda untuk akses lebih pantas, tanpa perlu buka browser setiap kali.') : tr('Pasang terus pada komputer anda untuk akses lebih pantas, tanpa perlu buka browser setiap kali.')}
            </p>
          </div>

          {/* Benefits */}
          <div className="space-y-2 mb-6">
            {[
              'Buka terus dari desktop/home screen',
              tr('Load lebih pantas'),
              tr('Boleh guna tanpa internet (offline)'),
            ].map((item) => (
              <div key={item} className="flex items-center gap-2.5">
                <div className="w-5 h-5 bg-blue-100 rounded-full flex items-center justify-center flex-shrink-0">
                  <svg className="w-3 h-3 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                </div>
                <span className="text-sm text-gray-600">{item}</span>
              </div>
            ))}
          </div>

          {/* Buttons */}
          <div className="flex flex-col gap-2.5">
            <button
              onClick={handleInstall}
              disabled={installing}
              className="w-full py-3.5 bg-gradient-to-r from-blue-600 to-cyan-600 text-white font-bold rounded-xl shadow-lg shadow-blue-500/30 hover:shadow-xl hover:shadow-blue-500/40 hover:scale-[1.01] active:scale-[0.99] transition flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <Download size={16} />
              {installing ? 'Memasang...' : tr('Install Sekarang — Percuma')}
            </button>
            <button
              onClick={handleDismiss}
              className="w-full py-2.5 text-sm text-gray-400 hover:text-gray-600 font-medium transition-colors"
            >
              {tr('Tidak, teruskan di browser')}
            </button>
          </div>
        </div>

        {/* Close button */}
        <button
          onClick={handleDismiss}
          className="absolute top-4 right-4 w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center transition-colors"
          aria-label={tr('Tutup')}
        >
          <X size={15} className="text-gray-500" />
        </button>
      </div>
    </div>
  );
}
