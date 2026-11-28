import { ReactNode, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Sparkles } from 'lucide-react';
import { AUTH_SLIDES } from './authSlides';

import { tr } from '../lib/i18n';
import LanguageToggle from './LanguageToggle';
import { Wordmark } from './Wordmark';
interface AuthLayoutProps {
  /** Optional custom image (e.g. from site settings), shown as the first slide */
  image?: string | null;
  /** Which built-in slide to start from, so login and register feel different */
  startAt?: number;
  title: string;
  subtitle: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}

/* Clean two-column auth screen: form on the left, brand image on the right (desktop). */
const SLIDE_MS = 5000;

/* Rotating, lightweight image panel. Only loads on desktop (the panel is hidden on mobile),
   loads the first slide immediately and the rest only when they are about to show. */
function AuthSlides({ image, startAt = 0 }: { image?: string | null; startAt?: number }) {
  const slides = (() => {
    const rotated = [...AUTH_SLIDES.slice(startAt % AUTH_SLIDES.length), ...AUTH_SLIDES.slice(0, startAt % AUTH_SLIDES.length)];
    return image ? [image, ...rotated.filter((s) => s !== image)] : rotated;
  })();
  const [active, setActive] = useState(0);
  const [loaded, setLoaded] = useState<Set<number>>(() => new Set([0]));
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || slides.length < 2) return;
    const t = window.setTimeout(() => {
      const next = (active + 1) % slides.length;
      const img = new Image();
      img.onload = img.onerror = () => {
        setLoaded((prev) => new Set(prev).add(next));
        setActive(next);
      };
      img.src = slides[next];
    }, SLIDE_MS);
    return () => window.clearTimeout(t);
  }, [active, paused, slides.length]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="absolute inset-0" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      {slides.map((src, i) =>
        loaded.has(i) ? (
          <img
            key={src}
            src={src}
            alt=""
            decoding="async"
            fetchPriority={i === 0 ? 'high' : 'low'}
            className={`auth-slide absolute inset-0 w-full h-full object-cover ${i === active ? 'is-active' : ''}`}
          />
        ) : null
      )}
      <div className="absolute top-5 right-5 flex gap-1.5 z-10">
        {slides.map((_, i) => (
          <span
            key={i}
            className={`h-1.5 rounded-full transition duration-300 ${i === active ? 'w-5 bg-white' : 'w-1.5 bg-white/45'}`}
          />
        ))}
      </div>
    </div>
  );
}

function useIsDesktop() {
  const [desktop, setDesktop] = useState(() => typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const on = () => setDesktop(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return desktop;
}

export function AuthLayout({ image, startAt, title, subtitle, children, footer }: AuthLayoutProps) {
  const navigate = useNavigate();
  const isDesktop = useIsDesktop();

  return (
    <div className="min-h-screen bg-white flex">
      {/* Form column */}
      <div className="flex-1 min-w-0 flex flex-col px-6 sm:px-10 py-6">
        <div className="flex items-center justify-between">
          <button
            onClick={() => navigate('/')}
            className="flex items-center gap-2.5 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-300"
            aria-label={tr('Kembali ke laman utama')}
          >
            <span className="w-8 h-8 rounded-lg bg-gray-900 flex items-center justify-center">
              <Sparkles size={16} className="text-white" strokeWidth={2.5} />
            </span>
            <span className="font-semibold text-gray-900 text-[15px] tracking-tight">
              <Wordmark />
            </span>
          </button>
          <div className="flex items-center gap-2">
          <LanguageToggle />
          <button
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full text-sm text-gray-500 hover:bg-gray-100 hover:text-gray-900 transition-colors"
          >
            <ArrowLeft size={15} /> <span className="hidden sm:inline">{tr('Laman utama')}</span>
          </button>
          </div>
        </div>

        <div className="flex-1 flex items-center justify-center py-10">
          <div className="w-full max-w-sm">
            <h1 className="text-2xl sm:text-[28px] font-semibold text-gray-900 tracking-tight mb-1.5">{title}</h1>
            <div className="text-sm text-gray-500 mb-7">{subtitle}</div>
            {children}
          </div>
        </div>

        {footer && <div className="text-center text-xs text-gray-400">{footer}</div>}
      </div>

      {/* Image column */}
      <div className="hidden lg:block lg:w-[46%] xl:w-1/2 p-3">
        <div className="relative h-full rounded-3xl overflow-hidden bg-gray-100">
          {isDesktop && <AuthSlides image={image} startAt={startAt} />}
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent pointer-events-none" />
          <div className="absolute left-6 right-6 bottom-6">
            <div className="max-w-md rounded-2xl bg-black/45 backdrop-blur-md ring-1 ring-white/10 p-5 text-white">
              <p className="text-lg font-semibold leading-snug mb-4">
                {tr('“Satu prompt yang betul boleh tukar gambar biasa jadi iklan yang menjual.”')}
              </p>
              <div className="flex items-center gap-3">
                <span className="w-9 h-9 rounded-full bg-white/15 flex items-center justify-center text-sm font-semibold">NZ</span>
                <div>
                  <p className="text-sm font-semibold">Naz Zakrie</p>
                  <p className="text-xs text-white/70">{tr('Founder, PromptGalerix')}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export const authInputClass =
  'w-full h-11 px-3.5 bg-white border border-gray-200 rounded-xl text-[15px] text-gray-900 placeholder-gray-400 outline-none transition-shadow focus:border-gray-400 focus:ring-4 focus:ring-gray-100';

export const authLabelClass = 'block text-[13px] font-medium text-gray-700 mb-1.5';
