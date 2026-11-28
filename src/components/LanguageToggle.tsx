import { useState } from 'react';
import { getLang, setLang, Lang } from '../lib/i18n';

/* BM / EN switch with a sliding knob. The knob moves first, then the page
   fades out, reloads in the new language and fades back in. */
export default function LanguageToggle({ variant = 'light', className = '' }: { variant?: 'light' | 'dark'; className?: string }) {
  const [cur, setCur] = useState<Lang>(getLang());
  const opts: Lang[] = ['ms', 'en'];
  const dark = variant === 'dark';
  const pick = (v: Lang) => {
    if (v === cur) return;
    setCur(v);
    window.setTimeout(() => setLang(v), 70);
  };
  return (
    <div
      role="group"
      aria-label="Language"
      className={`relative inline-grid grid-cols-2 items-center rounded-full p-0.5 text-[11px] font-semibold select-none ${dark ? 'bg-white/10' : 'bg-gray-100'} ${className}`}
    >
      <span
        aria-hidden
        className={`absolute top-0.5 bottom-0.5 left-0.5 w-[calc(50%-2px)] rounded-full transition-transform duration-150 ease-out ${dark ? 'bg-white' : 'bg-white shadow-sm'}`}
        style={{ transform: cur === 'en' ? 'translateX(100%)' : 'translateX(0)' }}
      />
      {opts.map((v) => {
        const on = cur === v;
        return (
          <button
            key={v}
            type="button"
            aria-pressed={on}
            onClick={() => pick(v)}
            className={`relative z-10 h-6 min-w-[32px] px-2 rounded-full transition-colors duration-200 ${
              on ? 'text-gray-900' : dark ? 'text-white/60 hover:text-white' : 'text-gray-500 hover:text-gray-900'
            }`}
          >
            {v === 'ms' ? 'BM' : 'EN'}
          </button>
        );
      })}
    </div>
  );
}
