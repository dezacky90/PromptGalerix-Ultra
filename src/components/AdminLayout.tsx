import { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Menu,
  RefreshCw,
  LayoutDashboard,
  GraduationCap,
  Plus,
  BarChart3,
  UsersRound,
} from 'lucide-react';
import { verifyAdminSession } from '../lib/adminAuth';
import { AdminSidebar } from './AdminSidebar';

type AdminLayoutProps = {
  children: React.ReactNode;
  title?: string;
  breadcrumb?: string;
  onRefresh?: () => void;
  refreshing?: boolean;
};

export function AdminLayout({ children, title, breadcrumb, onRefresh, refreshing }: AdminLayoutProps) {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    async function loadAdminInfo() {
      const adminUser = await verifyAdminSession();
      if (!adminUser) {
        navigate('/admin/login');
      }
    }
    loadAdminInfo();
  }, [navigate]);

  return (
    <div className="h-screen flex bg-gray-50 overflow-hidden">
      <AdminSidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex-1 flex flex-col lg:ml-60 min-w-0">
        <header className="flex-shrink-0 bg-white/90 backdrop-blur border-b border-gray-100 z-30">
          <div className="flex items-center justify-between h-14 px-4 sm:px-6">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setSidebarOpen(true)}
                className="lg:hidden p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <Menu size={20} />
              </button>
              {title && (
                <div className="flex items-center gap-2 text-sm">
                  {breadcrumb && (
                    <>
                      <span className="text-gray-400">{breadcrumb}</span>
                      <span className="text-gray-300">/</span>
                    </>
                  )}
                  <span className="font-medium text-gray-900">{title}</span>
                </div>
              )}
            </div>
            {onRefresh && (
              <button
                onClick={onRefresh}
                disabled={refreshing}
                className="flex items-center gap-2 px-3 py-1.5 text-sm text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors disabled:opacity-50"
              >
                <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} />
                <span className="hidden sm:inline">Muat semula</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 overflow-auto p-4 sm:p-6 lg:p-8 pb-24 lg:pb-8">
          {/* page */}
          <div>{children}</div>
        </main>
      </div>

      <nav className="fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur border-t border-gray-100 z-40 lg:hidden safe-area-inset-bottom">
        <MobileBottomNav />
      </nav>
    </div>
  );
}

function MobileBottomNav() {
  const navigate = useNavigate();
  const location = useLocation();

  const items = [
    { path: '/admin/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
    { path: '/admin/learning', icon: GraduationCap, label: 'Learning' },
    { path: '/admin/content', icon: Plus, label: 'Prompt' },
    { path: '/admin/analytics', icon: BarChart3, label: 'Analitik' },
    { path: '/admin/users', icon: UsersRound, label: 'Pengguna' },
  ];

  return (
    <div className="max-w-md mx-auto px-4">
      <div className="flex items-center justify-around h-16">
        {items.map((item) => {
          const isActive = location.pathname === item.path;
          const Icon = item.icon;
          return (
            <button
              key={item.path}
              onClick={() => navigate(item.path)}
              className="flex flex-col items-center justify-center gap-1 py-2 px-3 min-w-[56px] transition duration-200"
            >
              <Icon
                size={22}
                className={isActive ? 'text-gray-900' : 'text-gray-400'}
                strokeWidth={isActive ? 2.5 : 2}
              />
              <span
                className={`text-[10px] font-medium ${
                  isActive ? 'text-gray-900' : 'text-gray-400'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
