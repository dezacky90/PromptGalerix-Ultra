import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Award, LogOut } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { ContributorBottomNavBar } from './ContributorBottomNavBar';

type ContributorLayoutProps = {
  children: React.ReactNode;
};

export function ContributorLayout({ children }: ContributorLayoutProps) {
  const navigate = useNavigate();
  const { user, profile } = useAuth();

  useEffect(() => {
    if (!user) {
      navigate('/login');
      return;
    }

    if (profile && profile.user_role !== 'contributor') {
      navigate('/');
    }
  }, [user, profile, navigate]);

  function handleLogout() {
    navigate('/');
  }

  if (!user || !profile || profile.user_role !== 'contributor') {
    return null;
  }

  return (
    <div className="h-screen flex flex-col bg-gradient-to-br from-purple-600 via-purple-700 to-purple-800 overflow-hidden">
      <header className="flex-shrink-0 z-30 bg-white/10 backdrop-blur-md border-b border-white/20 relative">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-2">
              <Award className="text-white" size={24} />
              <span className="text-lg font-bold text-white">
                Contributor Hub
              </span>
            </div>
            <button
              onClick={handleLogout}
              className="flex items-center gap-2 px-4 py-2 text-white hover:bg-white/20 rounded-lg transition duration-200 font-medium backdrop-blur-sm"
              aria-label="Back to Home"
            >
              <LogOut size={18} />
              <span className="hidden sm:inline">Exit</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto pb-24 px-4 sm:px-6 lg:px-8 py-6 relative z-10">
        <div className="max-w-7xl mx-auto relative z-10">{children}</div>
      </main>

      <ContributorBottomNavBar />
    </div>
  );
}
