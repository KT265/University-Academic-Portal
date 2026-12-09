import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Award,
  BarChart3,
  Bell,
  BellRing,
  BookOpen,
  Building2,
  CalendarCheck2,
  CalendarDays,
  CalendarPlus,
  ChevronDown,
  ClipboardCheck,
  ClipboardList,
  CreditCard,
  DatabaseBackup,
  FileSpreadsheet,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  PieChart,
  Receipt,
  ScrollText,
  Settings,
  ShieldCheck,
  User,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/authContext';
import { getInitials } from '../../utils/formatters';
import ChangePasswordModal from '../common/ChangePasswordModal';
import NotificationsModal from '../common/NotificationsModal';

const STUDENT_NAV = [
  { label: 'Tổng quan', to: '/student/profile', icon: LayoutDashboard },
  { label: 'Đăng ký học phần', to: '/student/register', icon: CalendarPlus },
  { label: 'Thời khóa biểu', to: '/student/schedule', icon: CalendarDays },
  { label: 'Kết quả học tập', to: '/student/grades', icon: Award },
  { label: 'Học phí & Công nợ', to: '/student/tuition', icon: Wallet },
];

const LECTURER_NAV = [
  { label: 'Tổng quan', to: '/lecturer/profile', icon: LayoutDashboard },
  { label: 'Thời khóa biểu', to: '/lecturer/schedule', icon: CalendarDays },
  { label: 'Lịch coi thi', to: '/lecturer/proctoring', icon: ClipboardCheck },
  { label: 'Nhập điểm', to: '/lecturer/grades', icon: FileSpreadsheet },
];

const ACADEMIC_NAV = [
  { label: 'Sinh viên & Kết quả HT', to: '/academic/students', icon: Users },
  { label: 'Quản lý Giảng viên', to: '/academic/lecturers', icon: UserCheck },
  { label: 'Môn học & Lớp học phần', to: '/academic/courses', icon: BookOpen },
  { label: 'Phòng học & Lịch học', to: '/academic/rooms-schedules', icon: Building2 },
  { label: 'Xử lý ĐKHP phát sinh', to: '/academic/special-registrations', icon: ClipboardList },
  { label: 'Lịch thi & Coi thi', to: '/academic/exams', icon: CalendarCheck2 },
  { label: 'Thông báo & Thống kê', to: '/academic/notifications-stats', icon: BarChart3 },
];

const FINANCE_NAV = [
  { label: 'Học phí & Khoản thu', to: '/finance/fees', icon: Receipt },
  { label: 'Cập nhật thanh toán', to: '/finance/payments', icon: CreditCard },
  { label: 'Thống kê tài chính', to: '/finance/stats', icon: PieChart },
  { label: 'Thông báo học phí', to: '/finance/notifications', icon: Megaphone },
];

const ADMIN_NAV = [
  { label: 'Tài khoản & Phân quyền', to: '/admin/accounts', icon: ShieldCheck },
  { label: 'Cấu hình hệ thống', to: '/admin/configs', icon: Settings },
  { label: 'Nhật ký hệ thống', to: '/admin/logs', icon: ScrollText },
  { label: 'Sao lưu dữ liệu', to: '/admin/backup', icon: DatabaseBackup },
  { label: 'Xem thông báo', to: '/admin/notifications', icon: BellRing },
];

const ROLE_CONFIG = {
  SINH_VIEN: {
    navItems: STUDENT_NAV,
    portalLabel: 'Cổng Sinh viên',
    profilePath: '/student/profile',
  },
  GIANG_VIEN: {
    navItems: LECTURER_NAV,
    portalLabel: 'Cổng Giảng viên',
    profilePath: '/lecturer/profile',
  },
  PHONG_DAO_TAO: {
    navItems: ACADEMIC_NAV,
    portalLabel: 'Phòng Đào tạo',
    profilePath: '/academic/students',
  },
  PHONG_TAI_CHINH: {
    navItems: FINANCE_NAV,
    portalLabel: 'Phòng Tài chính',
    profilePath: '/finance/fees',
  },
  QUAN_TRI_VIEN: {
    navItems: ADMIN_NAV,
    portalLabel: 'Quản trị viên',
    profilePath: '/admin/accounts',
  },
};

export default function AppLayout({ children }) {
  const { user, maVaiTro, logout } = useAuth();
  const navigate = useNavigate();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [changePwOpen, setChangePwOpen] = useState(false);

  const dropdownRef = useRef(null);

  const isLecturer = maVaiTro === 'GIANG_VIEN';
  const roleConfig = ROLE_CONFIG[maVaiTro];

  const navItems = roleConfig?.navItems || [];
  const portalLabel = roleConfig?.portalLabel || user?.tenVaiTro || 'Cổng thông tin';
  const profilePath = roleConfig?.profilePath || '/login';

  const displayName = user?.hoSo?.hoTen || user?.tenDangNhap || 'Người dùng';
  const displayId = user?.maHoSo || user?.tenDangNhap || '';
  const initials = getInitials(displayName);
  const lecturerSub =
    isLecturer && user?.hoSo?.boMon ? `${displayId} • ${user.hoSo.boMon}` : displayId;

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setDropdownOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setDropdownOpen(false);
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const handleGoToProfile = () => {
    setDropdownOpen(false);
    navigate(profilePath);
  };

  const handleOpenChangePw = () => {
    setDropdownOpen(false);
    setChangePwOpen(true);
  };

  const handleLogout = () => {
    setDropdownOpen(false);
    logout();
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#0F172A]/40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar (240px) */}
      <aside
        className={`fixed left-0 top-0 h-full w-[240px] bg-white border-r border-[#E2E8F0] flex flex-col z-50 transition-transform duration-200 lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="h-16 px-4 flex items-center justify-between gap-3 border-b border-[#E2E8F0] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#1E3A8A] text-white flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-[16px] font-semibold text-[#0F172A] leading-tight truncate">
                UniPortal
              </div>
              <div className="text-[11px] font-semibold text-[#64748B] truncate mt-0.5">
                {portalLabel}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Đóng menu"
            className="p-1.5 rounded-md text-[#64748B] hover:bg-[#F1F5F9] lg:hidden"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Menu */}
        <nav className="flex-1 px-2 py-4 space-y-1 overflow-y-auto" aria-label="Điều hướng chính">
          {navItems.map((item) => {
            const IconComponent = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 text-sm rounded-lg transition-colors ${
                    isActive
                      ? 'bg-[#EFF6FF] text-[#1E3A8A] font-semibold'
                      : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#1E3A8A] font-medium'
                  }`
                }
              >
                <IconComponent className="w-[18px] h-[18px] shrink-0" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        {/* Bottom User Box */}
        <div className="p-4 border-t border-[#E2E8F0] bg-white shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-[#1E3A8A] text-white text-xs font-semibold flex items-center justify-center shrink-0">
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium text-[#0F172A] truncate">{displayName}</div>
              <div
                className="text-xs font-mono text-[#64748B] truncate"
                title={isLecturer ? lecturerSub : displayId}
              >
                {isLecturer ? lecturerSub : displayId}
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="lg:pl-[240px]">
        {/* Top Header */}
        <header className="fixed top-0 left-0 lg:left-[240px] right-0 h-16 bg-white border-b border-[#E2E8F0] z-30 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Mở menu"
              className="p-2 rounded-lg text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] lg:hidden"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="text-[15px] sm:text-[16px] font-semibold text-[#0F172A] truncate">
                Hệ thống Quản lý Đào tạo &amp; Sinh viên
              </span>
              <span className="hidden sm:inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#EFF6FF] text-[#1E3A8A] border border-[#BFDBFE] whitespace-nowrap">
                {portalLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            {/* Notifications Trigger */}
            <button
              type="button"
              onClick={() => setNotificationsOpen(true)}
              aria-label="Thông báo"
              className="relative p-2 rounded-lg text-[#475569] hover:bg-[#F1F5F9] hover:text-[#1E3A8A] transition-colors cursor-pointer"
            >
              <Bell className="w-5 h-5" />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-red-600" />
            </button>

            {/* Account Dropdown */}
            <div className="relative flex items-center gap-2" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setDropdownOpen((v) => !v)}
                aria-expanded={dropdownOpen}
                aria-haspopup="menu"
                className="flex items-center gap-2 pl-2.5 pr-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] transition-colors cursor-pointer"
              >
                <span className="font-mono text-xs font-medium text-[#0F172A]">
                  {initials} | {displayId}
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-[#64748B] transition-transform ${
                    dropdownOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              <div className="hidden sm:flex w-8 h-8 rounded-full bg-[#1E3A8A] text-white items-center justify-center shrink-0">
                <User className="w-4 h-4" />
              </div>

              {dropdownOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-full mt-2 w-56 bg-white border border-[#E2E8F0] rounded-lg shadow-[0_4px_6px_-1px_rgba(15,23,42,0.08),0_2px_4px_-2px_rgba(15,23,42,0.04)] py-1 z-50"
                >
                  <div className="px-3.5 py-2 border-b border-[#F1F5F9]">
                    <p className="text-xs font-semibold text-[#0F172A] truncate">{displayName}</p>
                    <p className="text-[11px] font-mono text-[#64748B] truncate">
                      {user?.tenVaiTro}
                    </p>
                  </div>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleGoToProfile}
                    className="w-full px-3.5 py-2 text-left text-sm text-[#334155] hover:bg-[#EFF6FF] hover:text-[#1E3A8A] flex items-center gap-2.5 transition-colors cursor-pointer"
                  >
                    <User className="w-4 h-4" />
                    <span>Xem thông tin cá nhân</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleOpenChangePw}
                    className="w-full px-3.5 py-2 text-left text-sm text-[#334155] hover:bg-[#EFF6FF] hover:text-[#1E3A8A] flex items-center gap-2.5 transition-colors cursor-pointer"
                  >
                    <KeyRound className="w-4 h-4" />
                    <span>Đổi mật khẩu</span>
                  </button>

                  <div className="my-1 border-t border-[#E2E8F0]" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleLogout}
                    className="w-full px-3.5 py-2 text-left text-sm text-red-600 hover:bg-red-50 flex items-center gap-2.5 font-medium transition-colors cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Đăng xuất</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Content Area */}
        <div className="pt-16 min-h-screen bg-[#F8FAFC]">
          <main className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
            {children ?? <Outlet />}
          </main>
        </div>
      </div>

      {/* Shared Modals */}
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
