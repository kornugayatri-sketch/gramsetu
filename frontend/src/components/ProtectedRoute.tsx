import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { Button, Card } from './ui';

interface ProtectedRouteProps {
  children: React.ReactNode;
  roles?: Array<'citizen' | 'officer' | 'admin'>;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children, roles }) => {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="text-sm font-medium text-slate-500 animate-pulse">Verifying session...</div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (roles && !roles.includes(user.role)) {
    const fallbackPath = user.role === 'admin' ? '/admin' : user.role === 'officer' ? '/officer' : '/citizen';
    return (
      <Card className="p-8 max-w-lg mx-auto mt-10 text-center space-y-4">
        <div className="mx-auto w-12 h-12 rounded-full bg-rose-100 text-rose-700 flex items-center justify-center">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h2 className="text-xl font-bold text-navy-900">Access Restricted</h2>
        <p className="text-sm text-slate-600">
          Your account role (<strong>{user.role_display_en}</strong>) does not have permission to access this page.
          Required role: <strong>{roles.join(' or ')}</strong>.
        </p>
        <Button variant="primary" onClick={() => (window.location.href = fallbackPath)}>
          Return to My Dashboard
        </Button>
      </Card>
    );
  }

  return <>{children}</>;
};
