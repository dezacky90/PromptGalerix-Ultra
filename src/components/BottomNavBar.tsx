import { GraduationCap, Home, User, Search, Heart } from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import { openSearch } from '../lib/searchBus';
import { useState, useEffect, useRef } from 'react';

import { tr } from '../lib/i18n';
type TabType = 'learning' | 'search' | 'home' | 'events' | 'pro' | 'profile';

interface BottomNavBarProps {
  activeTab: TabType;
  onTabChange: (tab: TabType) => void;
  scrollContainerRef?: React.RefObject<HTMLElement>;
}

type NavId = 'home' | 'search' | 'learning' | 'favorites' | 'profile';
const NAV_ITEMS: { id: NavId; icon: typeof Home; label: string }[] = [
  { id: 'home', icon: Home, label: tr('Home') },
  { id: 'search', icon: Search, label: tr('Cari') },
  { id: 'learning', icon: GraduationCap, label: tr('Learning') },
  { id: 'favorites', icon: Heart, label: tr('Kegemaran') },
  { id: 'profile', icon: User, label: tr('Profile') },
];

/* Compact, minimal floating tab bar. Hides while scrolling down, returns on scroll up. */
export function BottomNavBar({ activeTab, onTabChange, scrollContainerRef }: BottomNavBarProps) {
  const [hidden, setHidden] = useState(false);
  const lastY = useRef(0);
  const navigate = useNavigate();
  const location = useLocation();
  const onFavorites = location.pathname.startsWith('/my-favorites');

  const go = (id: NavId) => {
    if (id === 'search') { openSearch(); return; }
    if (id === 'favorites') { navigate('/my-favorites'); return; }
    onTabChange(id);
  };

  useEffect(() => {
    const el = scrollContainerRef?.current;
    if (!el) return;
    // One check per animation frame instead of on every scroll event
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const y = el.scrollTop;
        const d = y - lastY.current;
        if (y < 40) setHidden(false);
        else if (d > 8) setHidden(true);
        else if (d < -8) setHidden(false);
        lastY.current = y;
        ticking = false;
      });
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, [scrollContainerRef]);

  return (
    <div
      className={`fixed inset-x-0 bottom-0 z-50 flex justify-center px-4 pb-[max(12px,env(safe-area-inset-bottom))] pointer-events-none transition-transform duration-200 ease-out will-change-transform ${
        hidden ? 'translate-y-[130%]' : 'translate-y-0'
      }`}
    >
      <nav
        className="pointer-events-auto flex items-center gap-0.5 p-1.5 rounded-full bg-white/95 backdrop-blur-md border border-gray-200/80 shadow-[0_8px_30px_rgba(0,0,0,0.08)]"
        aria-label={tr('Navigasi utama')}
      >
        {NAV_ITEMS.map((item) => {
          const active = item.id === 'favorites' ? onFavorites : !onFavorites && item.id !== 'search' && activeTab === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => go(item.id)}
              aria-label={item.label}
              aria-current={active ? 'page' : undefined}
              className={`flex items-center justify-center gap-1.5 h-10 rounded-full transition duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-300 ${
                active ? 'bg-gray-900 text-white px-3.5' : 'text-gray-400 hover:text-gray-900 w-10'
              }`}
            >
              <Icon size={18} strokeWidth={active ? 2.25 : 1.9} />
              {active && <span className="text-xs font-semibold">{item.label}</span>}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
