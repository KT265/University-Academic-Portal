import { useState } from 'react';
import {
  Bell,
  Building2,
  Clock,
  GraduationCap,
  KeyRound,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import ChangePasswordModal from '../components/common/ChangePasswordModal';
import NotificationsModal from '../components/common/NotificationsModal';
import { useAuth } from '../context/authContext';
import { getInitials } from '../utils/formatters';

export default function ComingSoonPage() {
  const { user, logout } = useAuth();
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [changePwOpen, setChangePwOpen] = useState(false);

  const hoTen = user?.hoSo?.hoTen || user?.tenDangNhap || 'Cán bộ';
  const maHoSo = user?.maHoSo || user?.tenDangNhap || '';
  const tenVaiTro = user?.tenVaiTro || user?.maVaiTro || '';
  const donViCongTac = user?.hoSo?.donViCongTac || '';
  const chucVu = user?.hoSo?.chucVu || '';

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col text-[#0F172A]">
      {/* Top Header */}
      <header className="h-16 bg-white border-b border-[#E2E8F0] px-4 sm:px-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-[#1E3A8A] text-white flex items-center justify-center shrink-0">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[15px] font-semibold text-[#0F172A] truncate">UniPortal</div>
            <div className="text-[11px] font-medium text-[#64748B] truncate">{tenVaiTro}</div>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setNotificationsOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#EFF6FF] hover:text-[#1E3A8A] text-sm font-medium text-[#334155] transition-colors cursor-pointer"
          >
            <Bell className="w-4 h-4" />
            <span className="hidden sm:inline">Thông báo</span>
          </button>

          <button
            type="button"
            onClick={() => setChangePwOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#EFF6FF] hover:text-[#1E3A8A] text-sm font-medium text-[#334155] transition-colors cursor-pointer"
          >
            <KeyRound className="w-4 h-4" />
            <span className="hidden sm:inline">Đổi mật khẩu</span>
          </button>

          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-medium transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Đăng xuất</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-xl bg-white border border-[#E2E8F0] rounded-xl p-6 sm:p-8 shadow-sm">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-lg bg-[#EFF6FF] text-[#1E3A8A] flex items-center justify-center shrink-0">
              <Clock className="w-6 h-6" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200 mb-2">
                <ShieldCheck className="w-3.5 h-3.5" />
                Giai đoạn phát triển tiếp theo
              </span>
              <h1 className="text-xl font-semibold text-[#0F172A]">
                Cổng nghiệp vụ {tenVaiTro}
              </h1>
              <p className="text-sm text-[#475569] mt-2 leading-relaxed">
                Chức năng nghiệp vụ cho vai trò này thuộc Giai đoạn 5 và đang được phát triển.
              </p>
            </div>
          </div>

          {/* Authenticated User Summary */}
          <div className="mt-6 p-4 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-center gap-4">
            <div className="w-11 h-11 rounded-full bg-[#1E3A8A] text-white text-sm font-semibold flex items-center justify-center shrink-0">
              {getInitials(hoTen)}
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-[#0F172A]">{hoTen}</span>
                {maHoSo && (
                  <span className="px-2 py-0.5 rounded bg-white border border-[#E2E8F0] font-mono text-xs text-[#475569]">
                    {maHoSo}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#64748B]">
                <span>Vai trò: <strong className="text-[#334155] font-medium">{tenVaiTro}</strong></span>
                {chucVu && (
                  <span>Chức vụ: <strong className="text-[#334155] font-medium">{chucVu}</strong></span>
                )}
                {donViCongTac && (
                  <span className="inline-flex items-center gap-1">
                    <Building2 className="w-3.5 h-3.5" />
                    <span>{donViCongTac}</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Prominent Actions */}
          <div className="mt-6 pt-5 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setNotificationsOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-sm font-medium text-[#334155] transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4 text-[#1E3A8A]" />
                <span>Xem thông báo</span>
              </button>
              <button
                type="button"
                onClick={() => setChangePwOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-sm font-medium text-[#334155] transition-colors cursor-pointer"
              >
                <KeyRound className="w-4 h-4 text-[#1E3A8A]" />
                <span>Đổi mật khẩu</span>
              </button>
            </div>

            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Đăng xuất</span>
            </button>
          </div>
        </div>
      </main>

      <NotificationsModal
        isOpen={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
      />
      <ChangePasswordModal
        isOpen={changePwOpen}
        onClose={() => setChangePwOpen(false)}
      />
    </div>
  );
}
