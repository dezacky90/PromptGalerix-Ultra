import { ReactNode, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

type RoleProtectedRouteProps = {
  children: ReactNode;
  requiredRole: 'contributor' | 'affiliate' | 'admin';
};

export function RoleProtectedRoute({ children, requiredRole }: RoleProtectedRouteProps) {
  const { user, profile } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!user) {
      navigate('/login');
      return;
    }

    if (profile && profile.user_role !== requiredRole) {
      navigate('/');
    }
  }, [user, profile, requiredRole, navigate]);

  if (!user || !profile || profile.user_role !== requiredRole) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 to-slate-100">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-4 border-blue-600 border-t-transparent mb-4"></div>
          <p className="text-slate-600">Verifying access...</p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
