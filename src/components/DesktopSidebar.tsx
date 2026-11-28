import { createPortal } from 'react-dom';
import { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  GraduationCap, Home, Hash, ChevronDown, Search, Settings, History, Heart,
  LogOut, LogIn, ChevronsLeft, ChevronsRight, Sparkles, Sun, Moon, SunMoon,
} from 'lucide-react';
import { useThemeMode, ThemeMode, originFrom } from '../lib/theme';
import { useAuth } from '../contexts/AuthContext';
import { fetchCategories, PROMPT_CATEGORIES_FALLBACK } from '../config/categories';
import { requestCategory, getCurrentCategory, onCategoryChanged } from '../lib/categoryBus';
import { openSearch } from '../lib/searchBus';

import { tr } from '../lib/i18n';
import LanguageToggle from './LanguageToggle';
import { Wordmark } from './Wordmark';
type TabType = 'learning' | 'search' | 'home' | 'events' | 'pro' | 'profile';

interface DesktopSidebarProps {
  activeTab: TabType;
  onTabChange: (tab: TabType) => void;
  collapsed: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
}



/* Tooltip for the collapsed sidebar. Rendered in a portal with fixed position so it is
   never clipped by the scrolling nav and never sits on top of the icon itself. */
function SideTip({ label, enabled }: { label: string; enabled: boolean }) {
  const anchorRef = useRef<HTMLSpanElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  useEffect(() => {
    const host = anchorRef.current?.parentElement;
    if (!host || !enabled) return;
    const show = () => {
      const r = host.getBoundingClientRect();
      setPos({ top: r.top + r.height / 2, left: r.right + 12 });
    };
    const hide = () => setPos(null);
    host.addEventListener('mouseenter', show);
    host.addEventListener('mouseleave', hide);
    host.addEventListener('focus', show);
    host.addEventListener('blur', hide);
    host.addEventListener('click', hide);
    return () => {
      host.removeEventListener('mouseenter', show);
      host.removeEventListener('mouseleave', hide);
      host.removeEventListener('focus', show);
      host.removeEventListener('blur', hide);
      host.removeEventListener('click', hide);
    };
  }, [enabled]);

  if (!enabled) return null;
  return (
    <>
      <span ref={anchorRef} className="hidden" aria-hidden />
      {pos && createPortal(
        <span
          role="tooltip"
          style={{ top: pos.top, left: pos.left }}
          className="pointer-events-none fixed z-[100] -translate-y-1/2 whitespace-nowrap rounded-lg bg-gray-900 px-2.5 py-1.5 text-xs font-medium text-white shadow-lg animate-fade-in"
        >
          {label}
        </span>,
        document.body,
      )}
    </>
  );
}

export function DesktopSidebar({ activeTab, onTabChange, collapsed, onCollapsedChange }: DesktopSidebarProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, profile, signOut } = useAuth();
  const isRoot = location.pathname === '/';
  const [themeMode, setThemeMode] = useThemeMode();
  const THEME_NEXT: Record<ThemeMode, ThemeMode> = { auto: 'light', light: 'dark', dark: 'auto' };
  const THEME_LABEL: Record<ThemeMode, string> = { auto: tr('Tema: Auto'), light: tr('Tema: Cerah'), dark: tr('Tema: Gelap') };
  const ThemeIcon = themeMode === 'auto' ? SunMoon : themeMode === 'dark' ? Moon : Sun;

  const [categories, setCategories] = useState<string[]>([...PROMPT_CATEGORIES_FALLBACK]);
  const [activeCategory, setActiveCategory] = useState(getCurrentCategory());
  const [catsOpen, setCatsOpen] = useState<boolean>(() => {
    try { return localStorage.getItem('sidebar_cats_open') === '1'; } catch { return false; }
  });
  useEffect(() => {
    try { localStorage.setItem('sidebar_cats_open', catsOpen ? '1' : '0'); } catch { /* ignore */ }
  }, [catsOpen]);
  useEffect(() => {
    fetchCategories().then((c) => { if (c && c.length) setCategories(c); }).catch(() => {});
  }, []);
  useEffect(() => onCategoryChanged(setActiveCategory), []);

  const pickCategory = (cat: string) => {
    if (!isRoot || activeTab !== 'home') onTabChange('home');
    requestCategory(cat);
    setActiveCategory(cat);
  };

  const name = profile?.full_name || user?.email?.split('@')[0] || tr('Tetamu');

  const itemBase =
    'group relative flex items-center rounded-lg text-[14px] transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-300';
  const pad = collapsed ? 'w-full justify-center h-10' : 'w-full gap-3 px-3 h-9';
  const tone = (active: boolean) =>
    active ? 'bg-gray-100 text-gray-900 font-medium' : 'text-gray-700 hover:bg-gray-50 hover:text-gray-900';

  const Tip = ({ label }: { label: string }) => <SideTip label={label} enabled={collapsed} />;

  type Item = { key: string; label: string; icon: typeof Home; onClick: () => void; active?: boolean; kbd?: string };
  const items: Item[] = [
    { key: 'home', label: tr('Home'), icon: Home, onClick: () => onTabChange('home'), active: isRoot && activeTab === 'home' },
    { key: 'search', label: tr('Cari'), icon: Search, onClick: () => openSearch(), kbd: '⌘K' },
    { key: 'history', label: tr('Baru dilihat'), icon: History, onClick: () => openSearch() },
    { key: 'learning', label: tr('Learning'), icon: GraduationCap, onClick: () => onTabChange('learning'), active: isRoot && activeTab === 'learning' },
    ...(user ? [{ key: 'fav', label: tr('Kegemaran'), icon: Heart, onClick: () => navigate('/my-favorites'), active: location.pathname === '/my-favorites' }] : []),
  ];

  return (
    <aside
      className={`hidden lg:flex flex-col h-screen sticky top-0 shrink-0 bg-white border-r border-gray-100 transition-[width] duration-200 ${
        collapsed ? 'w-[68px]' : 'w-60'
      }`}
    >
      {/* Brand */}
      <div className={`flex items-center h-14 ${collapsed ? 'justify-center' : 'px-4 gap-2.5'}`}>
        <button
          onClick={() => onTabChange('home')}
          className="w-7 h-7 rounded-lg bg-gray-900 flex items-center justify-center shrink-0"
          aria-label="PromptGalerix home"
        >
          <Sparkles size={14} className="text-white" strokeWidth={2.5} />
        </button>
        {!collapsed && (
          <span className="font-semibold text-gray-900 text-[15px] tracking-tight">
            <Wordmark />
          </span>
        )}
      </div>

      <div className="flex-1 overflow-y-auto overflow-x-hidden px-2.5 pt-1 pb-4">
        {/* Main */}
        <nav className="space-y-0.5">
          {items.map((it) => {
            const Icon = it.icon;
            return (
              <button
                key={it.key}
                onClick={it.onClick}
                className={`${itemBase} ${pad} ${tone(!!it.active)}`}
                aria-current={it.active ? 'page' : undefined}
              >
                <Icon size={16} strokeWidth={it.active ? 2.25 : 1.75} className="shrink-0" />
                {!collapsed && <span className="flex-1 text-left">{it.label}</span>}
                {!collapsed && it.kbd && (
                  <span className="text-[10px] text-gray-400 border border-gray-200 rounded px-1 h-[18px] inline-flex items-center">{it.kbd}</span>
                )}
                <Tip label={it.label} />
              </button>
            );
          })}
        </nav>

        {/* Categories */}
        {!collapsed ? (
          <nav className="mt-6">
            <p className="px-3 mb-1.5 text-[13px] text-gray-500">{tr('Kategori')}</p>
            <button
              onClick={() => setCatsOpen((v) => !v)}
              className={`${itemBase} w-full gap-3 px-3 h-9 text-gray-700 hover:bg-gray-50 hover:text-gray-900`}
              aria-expanded={catsOpen}
            >
              <Hash size={16} strokeWidth={1.75} className="shrink-0" />
              <span className="flex-1 text-left">{tr('Tag prompt')}</span>
              {!catsOpen && activeCategory !== 'All' && (
                <span className="max-w-[80px] truncate rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-700">{activeCategory}</span>
              )}
              <ChevronDown size={15} className={`text-gray-400 transition-transform duration-200 ${catsOpen ? 'rotate-180' : ''}`} />
            </button>
            {catsOpen && (
              <div className="ml-[19px] mt-0.5 pl-3 border-l border-gray-200 space-y-0.5">
                {['All', ...categories].map((cat) => {
                  const active = isRoot && activeTab === 'home' && activeCategory === cat;
                  return (
                    <button
                      key={cat}
                      onClick={() => pickCategory(cat)}
                      className={`${itemBase} w-full px-3 h-8 text-left ${tone(active)}`}
                    >
                      <span className="truncate">{cat === 'All' ? tr('Semua') : cat}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </nav>
        ) : (
          <nav className="mt-4">
            <button
              onClick={() => onCollapsedChange(false)}
              className={`${itemBase} ${pad} text-gray-700 hover:bg-gray-50 hover:text-gray-900`}
              aria-label={tr('Kategori')}
            >
              <Hash size={16} strokeWidth={1.75} />
              <Tip label={tr('Kategori')} />
            </button>
          </nav>
        )}
      </div>

      {/* Footer: user + collapse */}
      <div className="border-t border-gray-100 p-2.5 space-y-0.5">
        {user ? (
          <div className={collapsed ? 'space-y-1' : 'flex items-center gap-1'}>
            <button
              onClick={() => onTabChange('profile')}
              className={`${itemBase} ${collapsed ? 'w-full justify-center h-11' : 'flex-1 min-w-0 gap-2.5 px-2 h-11'} ${isRoot && activeTab === 'profile' ? 'bg-gray-100' : 'hover:bg-gray-50'}`}
              aria-label={tr('Profile')}
            >
              {profile?.avatar_url ? (
                <img src={profile.avatar_url} alt="" className="w-7 h-7 rounded-full object-cover shrink-0" />
              ) : (
                <span className="w-7 h-7 rounded-full bg-gray-900 flex items-center justify-center text-white text-xs font-semibold shrink-0">
                  {name.charAt(0).toUpperCase()}
                </span>
              )}
              {!collapsed && (
                <span className="min-w-0 text-left">
                  <span className="block text-[13px] font-medium text-gray-900 truncate">{name}</span>
                  <span className="block text-[11px] text-gray-400 truncate">{user.email}</span>
                </span>
              )}
              <Tip label={tr('Profile')} />
            </button>
            <button onClick={() => navigate('/settings')} className={`${itemBase} ${collapsed ? 'w-full justify-center h-11' : 'w-8 h-8 shrink-0 justify-center'} text-gray-400 hover:bg-gray-50 hover:text-gray-900`} aria-label={tr('Tetapan')}>
              <Settings size={15} />
              <Tip label={tr('Tetapan')} />
            </button>
            <button onClick={() => signOut()} className={`${itemBase} ${collapsed ? 'w-full justify-center h-11' : 'w-8 h-8 shrink-0 justify-center'} text-gray-400 hover:bg-red-50 hover:text-red-500`} aria-label={tr('Log keluar')}>
              <LogOut size={15} />
              <Tip label={tr('Log keluar')} />
            </button>
          </div>
        ) : (
          <button
            onClick={() => navigate('/login')}
            className={`${itemBase} ${pad} bg-gray-900 text-white hover:bg-gray-800`}
          >
            <LogIn size={16} className="shrink-0" />
            {!collapsed && <span>{tr('Login')}</span>}
            <Tip label={tr('Login')} />
          </button>
        )}
        <button
          onClick={(e) => setThemeMode(THEME_NEXT[themeMode], originFrom(e))}
          className={`${itemBase} ${pad} text-gray-500 hover:bg-gray-50 hover:text-gray-900`}
          aria-label={THEME_LABEL[themeMode]}
          title={tr('Auto: gelap dari 7 malam hingga 7 pagi')}
        >
          <ThemeIcon size={16} className="shrink-0" />
          {!collapsed && <span className="flex-1 text-left">{THEME_LABEL[themeMode]}</span>}
          <Tip label={THEME_LABEL[themeMode]} />
        </button>
        {!collapsed && (
          <div className="flex items-center justify-between px-3 py-1.5">
            <span className="text-[12px] text-gray-400">{tr('Bahasa')}</span>
            <LanguageToggle />
          </div>
        )}
        <button
          onClick={() => onCollapsedChange(!collapsed)}
          className={`${itemBase} ${pad} text-gray-500 hover:bg-gray-50 hover:text-gray-900`}
          aria-label={collapsed ? tr('Kembangkan sidebar') : tr('Kecilkan sidebar')}
        >
          {collapsed ? <ChevronsRight size={16} /> : <ChevronsLeft size={16} />}
          {!collapsed && <span>{tr('Kecilkan')}</span>}
        </button>
      </div>
    </aside>
  );
}

export function useSidebarCollapsed(): [boolean, (v: boolean) => void] {
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try { return localStorage.getItem('sidebar_collapsed') === '1'; } catch { return false; }
  });
  useEffect(() => {
    try { localStorage.setItem('sidebar_collapsed', collapsed ? '1' : '0'); } catch { /* ignore */ }
  }, [collapsed]);
  return [collapsed, setCollapsed];
}
