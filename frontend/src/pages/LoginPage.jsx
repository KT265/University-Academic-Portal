import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Eye,
  EyeOff,
  GraduationCap,
  Lock,
  LogIn,
  User,
} from 'lucide-react';
import { useAuth } from '../context/authContext';
import { getRoleHomePath } from '../utils/formatters';

export default function LoginPage() {
  const { token, user, maVaiTro, loading: authLoading, login } = useAuth();
  const navigate = useNavigate();

  const [tenDangNhap, setTenDangNhap] = useState('');
  const [matKhau, setMatKhau] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorVisible, setErrorVisible] = useState(false);
  const [errorDetail, setErrorDetail] = useState('');

  if (!authLoading && token && user) {
    return <Navigate to={getRoleHomePath(maVaiTro)} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorVisible(false);
    setErrorDetail('');

    const trimmedUser = tenDangNhap.trim();
    if (!trimmedUser || !matKhau) {
      setErrorVisible(true);
      setErrorDetail('Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.');
      return;
    }

    setSubmitting(true);
    try {
      const { user: loggedUser } = await login(trimmedUser, matKhau);
      navigate(getRoleHomePath(loggedUser?.maVaiTro), { replace: true });
    } catch (err) {
      setErrorVisible(true);
      const serverMsg = err.response?.data?.message;
      if (serverMsg && serverMsg !== 'Đăng nhập không thành công') {
        setErrorDetail(serverMsg);
      } else {
        setErrorDetail('Tên đăng nhập, mật khẩu không chính xác hoặc tài khoản đang bị khóa.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-between text-[#0F172A]">
      <main className="flex-1 w-full flex items-center justify-center px-4 py-8">
        <div className="w-full flex flex-col items-center">
          <div className="w-full max-w-[440px] bg-white rounded-xl border border-[#E2E8F0] shadow-[0_4px_6px_-1px_rgba(15,23,42,0.08),0_2px_4px_-2px_rgba(15,23,42,0.04)] p-8">
            {/* Brand Header */}
            <div className="flex flex-col items-center text-center">
              <div className="w-12 h-12 rounded-lg bg-[#1E3A8A] text-white flex items-center justify-center mb-4">
                <GraduationCap className="w-6 h-6" />
              </div>
              <h1 className="text-2xl font-semibold text-[#0F172A] tracking-tight">UniPortal</h1>
              <p className="text-xs text-[#475569] mt-1">
                Hệ thống Quản lý Đào tạo &amp; Sinh viên Đại học
              </p>
            </div>

            {/* Error Alert Box */}
            {errorVisible && (
              <div
                role="alert"
                className="mt-6 bg-red-50 border border-red-200 text-red-800 rounded-lg p-3.5 flex items-start gap-2.5"
              >
                <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                <div className="flex flex-col">
                  <span className="text-sm font-semibold text-red-900">
                    Đăng nhập không thành công
                  </span>
                  {errorDetail && (
                    <span className="text-xs text-red-700 mt-0.5">{errorDetail}</span>
                  )}
                </div>
              </div>
            )}

            {/* Login Form */}
            <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
              <div>
                <label
                  htmlFor="tenDangNhap"
                  className="block text-xs font-medium text-[#0F172A] mb-1.5"
                >
                  Tên đăng nhập
                </label>
                <div className="relative flex items-center">
                  <User className="w-4 h-4 text-[#64748B] absolute left-3 pointer-events-none" />
                  <input
                    id="tenDangNhap"
                    name="tenDangNhap"
                    type="text"
                    autoComplete="username"
                    value={tenDangNhap}
                    onChange={(e) => setTenDangNhap(e.target.value)}
                    placeholder="Nhập mã sinh viên hoặc mã cán bộ"
                    className="w-full h-10 bg-[#EFF6FF]/60 border border-[#E2E8F0] text-[#0F172A] placeholder:text-[#64748B] text-sm rounded-lg pl-9 pr-4 focus:outline-none focus:bg-white focus:border-[#1E3A8A] focus:ring-1 focus:ring-[#1E3A8A] transition-colors"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="matKhau"
                  className="block text-xs font-medium text-[#0F172A] mb-1.5"
                >
                  Mật khẩu
                </label>
                <div className="relative flex items-center">
                  <Lock className="w-4 h-4 text-[#64748B] absolute left-3 pointer-events-none" />
                  <input
                    id="matKhau"
                    name="matKhau"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={matKhau}
                    onChange={(e) => setMatKhau(e.target.value)}
                    placeholder="Nhập mật khẩu"
                    className="w-full h-10 bg-[#EFF6FF]/60 border border-[#E2E8F0] text-[#0F172A] placeholder:text-[#64748B] text-sm rounded-lg pl-9 pr-10 focus:outline-none focus:bg-white focus:border-[#1E3A8A] focus:ring-1 focus:ring-[#1E3A8A] transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    className="absolute right-3 text-[#64748B] hover:text-[#0F172A] transition-colors flex items-center justify-center cursor-pointer"
                  >
                    {showPassword ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-10 bg-[#1E3A8A] hover:bg-[#00236F] text-white text-sm font-medium rounded-lg mt-1 transition-colors flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Đang đăng nhập...</span>
                  </>
                ) : (
                  <>
                    <LogIn className="w-4 h-4" />
                    <span>Đăng nhập</span>
                  </>
                )}
              </button>
            </form>
          </div>

          <p className="text-xs text-[#64748B] text-center mt-6">
            © 2026 UniPortal • Cổng thông tin Đào tạo Đại học
          </p>
        </div>
      </main>
    </div>
  );
}
