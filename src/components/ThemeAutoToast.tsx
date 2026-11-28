import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { onAutoThemeSwitch } from '../lib/theme';

import { tr } from '../lib/i18n';
/* Small note shown when Auto mode switches between day and night */
export function ThemeAutoToast() {
  const [state, setState] = useState<null | boolean>(null);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const off = onAutoThemeSwitch((dark) => {
      setState(dark);
      clearTimeout(t);
      t = setTimeout(() => setState(null), 3200);
    });
    return () => { off(); clearTimeout(t); };
  }, []);
  if (state === null) return null;
  return (
    <div className="theme-toast fixed left-1/2 top-4 z-[120] -translate-x-1/2" role="status">
      <div className="inline-flex items-center gap-2.5 h-10 pl-3 pr-4 rounded-full bg-gray-900 text-white text-sm shadow-lg">
        <span className="theme-toast-icon inline-flex">
          {state ? <Moon size={15} className="text-amber-300" fill="currentColor" /> : <Sun size={15} className="text-amber-500" />}
        </span>
        {state ? tr('Mod malam diaktifkan') : tr('Selamat pagi, mod cerah diaktifkan')}
      </div>
    </div>
  );
}
