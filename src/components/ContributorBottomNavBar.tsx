import { Link, useLocation } from 'react-router-dom';
import { LayoutDashboard, Upload, TrendingUp, User, Settings, ChevronDown, ChevronUp } from 'lucide-react';
import { useState } from 'react';

export function ContributorBottomNavBar() {
  const location = useLocation();
  const [minimized, setMinimized] = useState(false);

  const navItems = [
    { path: '/contributor/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
    { path: '/contributor/submissions', icon: Upload, label: 'Submissions' },
    { path: '/contributor/earnings', icon: TrendingUp, label: 'Earnings' },
    { path: '/contributor/profile', icon: User, label: 'Profile' },
    { path: '/contributor/settings', icon: Settings, label: 'Settings' },
  ];

  const activeItem = navItems.find((n) => location.pathname === n.path) ?? navItems[0];
  const ActiveIcon = activeItem.icon;

  return (
    <div className="fixed bottom-4 left-0 right-0 z-50 flex justify-center px-4 safe-area-inset-bottom">
      {minimized ? (
        <div className="flex items-center gap-2 bg-white/90 backdrop-blur-xl rounded-2xl shadow-2xl shadow-black/20 border border-white/60 px-3 py-2">
          <div className="w-8 h-8 rounded-xl bg-emerald-600 flex items-center justify-center shadow-lg shadow-emerald-500/30">
            <ActiveIcon size={17} className="text-white" strokeWidth={2.5} />
          </div>
          <span className="text-xs font-semibold text-emerald-600 pr-1">{activeItem.label}</span>
          <button
            onClick={() => setMinimized(false)}
            className="w-7 h-7 rounded-xl bg-gray-100 hover:bg-gray-200 flex items-center justify-center transition-colors"
            aria-label="Expand nav"
          >
            <ChevronUp size={14} className="text-gray-500" />
          </button>
        </div>
      ) : (
        <nav className="bg-white/90 backdrop-blur-xl rounded-2xl shadow-2xl shadow-black/20 border border-white/60 px-2 relative">
          <button
            onClick={() => setMinimized(true)}
            className="absolute -top-2.5 right-3 w-5 h-5 rounded-full bg-gray-200 hover:bg-gray-300 flex items-center justify-center transition-colors shadow-sm"
            aria-label="Minimize nav"
          >
            <ChevronDown size={11} className="text-gray-500" />
          </button>

          <div className="flex items-center">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.path;

              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className="flex flex-col items-center justify-center gap-1 py-3 px-4 min-w-[60px] transition duration-200 relative"
                  aria-label={item.label}
                >
                  <div
                    className={`flex items-center justify-center w-9 h-9 rounded-xl transition duration-200 ${
                      isActive
                        ? 'bg-emerald-600 shadow-lg shadow-emerald-500/30 scale-105'
                        : 'bg-transparent'
                    }`}
                  >
                    <Icon
                      size={20}
                      className={`transition-colors duration-200 ${isActive ? 'text-white' : 'text-gray-400'}`}
                      strokeWidth={isActive ? 2.5 : 2}
                    />
                  </div>
                  <span className={`text-[10px] font-medium leading-tight transition-colors duration-200 ${isActive ? 'text-emerald-600' : 'text-gray-400'}`}>
                    {item.label}
                  </span>
                </Link>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
