import { useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  GraduationCap,
  FileText,
  UsersRound,
  UserCog,
  Settings,
  LogOut,
  DollarSign,
  Sparkles as SparklesIcon,
  Wallet,
  BarChart3,
  User,
  X,
  ExternalLink,
} from 'lucide-react';
import { logoutAdmin } from '../lib/adminAuth';

import { Wordmark } from './Wordmark';
type AdminSidebarProps = {
  isOpen: boolean;
  onClose: () => void;
};

type NavItem = { path: string; icon: typeof LayoutDashboard; label: string };

export const ADMIN_NAV: { title: string; items: NavItem[] }[] = [
  {
    title: 'Operasi',
    items: [
      { path: '/admin/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
      { path: '/admin/analytics', icon: BarChart3, label: 'Analitik' },
      { path: '/admin/withdrawals', icon: Wallet, label: 'Pengeluaran wang' },
    ],
  },
  {
    title: 'Kandungan',
    items: [
      { path: '/admin/content', icon: FileText, label: 'Prompt' },
      { path: '/admin/learning', icon: GraduationCap, label: 'Learning' },
    ],
  },
  {
    title: 'Pengguna',
    items: [
      { path: '/admin/users', icon: UsersRound, label: 'Pengguna' },
      { path: '/admin/roles', icon: UserCog, label: 'Peranan' },
      { path: '/admin/affiliate-monitor', icon: DollarSign, label: 'Affiliate' },
      { path: '/admin/contributor-monitor', icon: SparklesIcon, label: 'Contributor' },
    ],
  },
  {
    title: 'Sistem',
    items: [
      { path: '/admin/settings', icon: Settings, label: 'Tetapan' },
      { path: '/admin/profile', icon: User, label: 'Profil' },
    ],
  },
];

/* White minimalist admin sidebar, matching the user-side sidebar (dark mode handled globally). */
export function AdminSidebar({ isOpen, onClose }: AdminSidebarProps) {
  const location = useLocation();
  const navigate = useNavigate();

  async function handleLogout() {
    await logoutAdmin();
    navigate('/admin/login');
  }

  function handleNav(path: string) {
    navigate(path);
    onClose();
  }

  return (
    <>
      {isOpen && <div className="fixed inset-0 bg-black/40 z-40 lg:hidden" onClick={onClose} />}

      <aside
        className={`fixed top-0 left-0 bottom-0 w-60 bg-white border-r border-gray-100 z-50 flex flex-col transition-transform duration-300 ease-in-out lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center gap-2.5 px-4 h-14 border-b border-gray-100">
          <span className="w-8 h-8 rounded-lg bg-gray-900 flex items-center justify-center shrink-0">
            <SparklesIcon size={15} className="text-white" strokeWidth={2.5} />
          </span>
          <div className="flex-1 min-w-0 leading-tight">
            <p className="text-[14px] font-semibold text-gray-900 truncate">
              <Wordmark />
            </p>
            <p className="text-[11px] text-gray-400 truncate">Panel admin</p>
          </div>
          <button
            onClick={onClose}
            className="lg:hidden w-8 h-8 flex items-center justify-center text-gray-400 hover:text-gray-900 rounded-lg hover:bg-gray-100 transition-colors"
            aria-label="Tutup menu"
          >
            <X size={17} />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-3 scrollbar-hide">
          {ADMIN_NAV.map((section) => (
            <div key={section.title} className="mb-4">
              <p className="px-2.5 mb-1 text-[11px] font-medium text-gray-400">{section.title}</p>
              <div className="space-y-0.5">
                {section.items.map((item) => {
                  const isActive = location.pathname === item.path;
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.path}
                      onClick={() => handleNav(item.path)}
                      className={`w-full flex items-center gap-2.5 h-9 px-2.5 text-[13px] rounded-lg transition-colors ${
                        isActive
                          ? 'bg-gray-100 text-gray-900 font-medium'
                          : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                      }`}
                    >
                      <Icon size={16} strokeWidth={isActive ? 2 : 1.75} className={isActive ? 'text-gray-900' : 'text-gray-400'} />
                      <span className="flex-1 text-left truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="px-3 py-3 border-t border-gray-100 space-y-0.5">
          <button
            onClick={() => window.open('/', '_blank')}
            className="w-full flex items-center gap-2.5 h-9 px-2.5 text-[13px] text-gray-600 hover:bg-gray-50 hover:text-gray-900 rounded-lg transition-colors"
          >
            <ExternalLink size={16} strokeWidth={1.75} className="text-gray-400" />
            <span>Lihat laman</span>
          </button>
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 h-9 px-2.5 text-[13px] text-gray-600 hover:bg-red-50 hover:text-red-600 rounded-lg transition-colors"
          >
            <LogOut size={16} strokeWidth={1.75} />
            <span>Log keluar</span>
          </button>
        </div>
      </aside>
    </>
  );
}
