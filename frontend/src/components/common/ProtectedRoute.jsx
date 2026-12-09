import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../../context/authContext';
import { getRoleHomePath } from '../../utils/formatters';

export default function ProtectedRoute({ allowedRoles, children }) {
  const { token, user, maVaiTro, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-[#1E3A8A] border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-medium text-[#475569]">Đang xác thực phiên làm việc...</p>
        </div>
      </div>
    );
  }

  if (!token || !user) {
    return <Navigate to="/login" replace />;
  }

  if (Array.isArray(allowedRoles) && allowedRoles.length > 0 && !allowedRoles.includes(maVaiTro)) {
    return <Navigate to={getRoleHomePath(maVaiTro)} replace />;
  }

  return children ?? <Outlet />;
}
