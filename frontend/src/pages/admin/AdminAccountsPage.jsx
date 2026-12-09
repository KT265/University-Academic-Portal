import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Unlock,
  UserCog,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import ConfirmModal from '../../components/common/ConfirmModal';

const FIXED_ROLES = [
  { maVaiTro: 'SINH_VIEN', tenVaiTro: 'Sinh viên' },
  { maVaiTro: 'GIANG_VIEN', tenVaiTro: 'Giảng viên' },
  { maVaiTro: 'PHONG_DAO_TAO', tenVaiTro: 'Phòng Đào tạo' },
  { maVaiTro: 'PHONG_TAI_CHINH', tenVaiTro: 'Phòng Tài chính' },
  { maVaiTro: 'QUAN_TRI_VIEN', tenVaiTro: 'Quản trị viên' },
];

const ROLE_PROFILE_MAP = {
  SINHVIEN: ['SINH_VIEN'],
  GIANGVIEN: ['GIANG_VIEN'],
  NHANVIEN: ['PHONG_DAO_TAO', 'PHONG_TAI_CHINH', 'QUAN_TRI_VIEN'],
};

const PROFILE_TYPE_LABELS = {
  SINHVIEN: 'Sinh viên',
  GIANGVIEN: 'Giảng viên',
  NHANVIEN: 'Nhân viên / Cán bộ',
};

function getRoleBadgeClass(maVaiTro) {
  switch (maVaiTro) {
    case 'QUAN_TRI_VIEN':
      return 'bg-[#EFF6FF] text-[#1E3A8A] border-[#BFDBFE]';
    case 'PHONG_DAO_TAO':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200';
    case 'PHONG_TAI_CHINH':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'GIANG_VIEN':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

function getProfileLabel(loaiHoSo, profile) {
  if (!profile) return '';
  if (loaiHoSo === 'SINHVIEN') {
    const extra = profile.lopSinhHoat ? ` • ${profile.lopSinhHoat}` : '';
    return `${profile.maSinhVien} - ${profile.hoTen}${extra}`;
  }
  if (loaiHoSo === 'GIANGVIEN') {
    const extra = profile.boMon ? ` • ${profile.boMon}` : '';
    return `${profile.maGiangVien} - ${profile.hoTen}${extra}`;
  }
  const extra = profile.donViCongTac ? ` • ${profile.donViCongTac}` : '';
  return `${profile.maNhanVien} - ${profile.hoTen}${extra}`;
}

function getProfileId(loaiHoSo, profile) {
  if (!profile) return '';
  if (loaiHoSo === 'SINHVIEN') return profile.maSinhVien;
  if (loaiHoSo === 'GIANGVIEN') return profile.maGiangVien;
  return profile.maNhanVien;
}

export default function AdminAccountsPage() {
  const [accounts, setAccounts] = useState([]);
  const [roles, setRoles] = useState(FIXED_ROLES);
  const [unlinkedProfiles, setUnlinkedProfiles] = useState({
    sinhVien: [],
    giangVien: [],
    nhanVien: [],
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [actionSuccess, setActionSuccess] = useState('');
  const [actionError, setActionError] = useState('');

  // Create Account Modal State
  const [createOpen, setCreateOpen] = useState(false);
  const [createLoaiHoSo, setCreateLoaiHoSo] = useState('SINHVIEN');
  const [createMaHoSo, setCreateMaHoSo] = useState('');
  const [createUsername, setCreateUsername] = useState('');
  const [createPassword, setCreatePassword] = useState('');
  const [showCreatePassword, setShowCreatePassword] = useState(false);
  const [createRole, setCreateRole] = useState('SINH_VIEN');
  const [createSubmitting, setCreateSubmitting] = useState(false);
  const [createError, setCreateError] = useState('');

  // Role Change Modal State
  const [roleTarget, setRoleTarget] = useState(null);
  const [newRoleValue, setNewRoleValue] = useState('');
  const [roleSubmitting, setRoleSubmitting] = useState(false);
  const [roleError, setRoleError] = useState('');

  // Lock/Unlock ConfirmModal State
  const [statusTarget, setStatusTarget] = useState(null);
  const [statusSubmitting, setStatusSubmitting] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await axiosClient.get('/admin/accounts-and-profiles');
      setAccounts(Array.isArray(res.data?.accounts) ? res.data.accounts : []);
      if (Array.isArray(res.data?.roles) && res.data.roles.length > 0) {
        setRoles(res.data.roles);
      }
      setUnlinkedProfiles({
        sinhVien: Array.isArray(res.data?.unlinkedProfiles?.sinhVien)
          ? res.data.unlinkedProfiles.sinhVien
          : [],
        giangVien: Array.isArray(res.data?.unlinkedProfiles?.giangVien)
          ? res.data.unlinkedProfiles.giangVien
          : [],
        nhanVien: Array.isArray(res.data?.unlinkedProfiles?.nhanVien)
          ? res.data.unlinkedProfiles.nhanVien
          : [],
      });
    } catch (err) {
      setLoadError(
        err.response?.data?.message || 'Không thể tải danh sách tài khoản và hồ sơ.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Escape handler for custom modals
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      if (createOpen && !createSubmitting) {
        setCreateOpen(false);
      }
      if (roleTarget && !roleSubmitting) {
        setRoleTarget(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [createOpen, createSubmitting, roleTarget, roleSubmitting]);

  const roleNameMap = useMemo(() => {
    const map = {};
    for (const r of FIXED_ROLES) {
      map[r.maVaiTro] = r.tenVaiTro;
    }
    for (const r of roles) {
      map[r.maVaiTro] = r.tenVaiTro;
    }
    return map;
  }, [roles]);

  const kpiStats = useMemo(() => {
    const total = accounts.length;
    const activeCount = accounts.filter((a) => a.trangThai === 'HoatDong').length;
    const lockedCount = accounts.filter((a) => a.trangThai === 'BiKhoa').length;
    const unlinkedCount =
      unlinkedProfiles.sinhVien.length +
      unlinkedProfiles.giangVien.length +
      unlinkedProfiles.nhanVien.length;
    return { total, activeCount, lockedCount, unlinkedCount };
  }, [accounts, unlinkedProfiles]);

  const filteredAccounts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return accounts.filter((acc) => {
      const matchesQuery =
        !q ||
        String(acc.maTaiKhoan || '').toLowerCase().includes(q) ||
        String(acc.tenDangNhap || '').toLowerCase().includes(q) ||
        String(acc.hoTen || '').toLowerCase().includes(q) ||
        String(acc.maHoSo || '').toLowerCase().includes(q);
      const matchesRole = roleFilter === 'ALL' || acc.maVaiTro === roleFilter;
      const matchesStatus = statusFilter === 'ALL' || acc.trangThai === statusFilter;
      return matchesQuery && matchesRole && matchesStatus;
    });
  }, [accounts, searchQuery, roleFilter, statusFilter]);

  const profilesForSelectedType = useMemo(() => {
    if (createLoaiHoSo === 'SINHVIEN') return unlinkedProfiles.sinhVien;
    if (createLoaiHoSo === 'GIANGVIEN') return unlinkedProfiles.giangVien;
    return unlinkedProfiles.nhanVien;
  }, [createLoaiHoSo, unlinkedProfiles]);

  const allowedCreateRoles = useMemo(() => {
    const allowedCodes = ROLE_PROFILE_MAP[createLoaiHoSo] || [];
    return FIXED_ROLES.filter((r) => allowedCodes.includes(r.maVaiTro));
  }, [createLoaiHoSo]);

  const handleOpenCreateModal = () => {
    const defaultType =
      unlinkedProfiles.sinhVien.length > 0
        ? 'SINHVIEN'
        : unlinkedProfiles.giangVien.length > 0
        ? 'GIANGVIEN'
        : unlinkedProfiles.nhanVien.length > 0
        ? 'NHANVIEN'
        : 'SINHVIEN';

    const list =
      defaultType === 'SINHVIEN'
        ? unlinkedProfiles.sinhVien
        : defaultType === 'GIANGVIEN'
        ? unlinkedProfiles.giangVien
        : unlinkedProfiles.nhanVien;

    setCreateLoaiHoSo(defaultType);
    setCreateMaHoSo(list.length > 0 ? getProfileId(defaultType, list[0]) : '');
    setCreateRole((ROLE_PROFILE_MAP[defaultType] || ['SINH_VIEN'])[0]);
    setCreateUsername('');
    setCreatePassword('');
    setShowCreatePassword(false);
    setCreateError('');
    setCreateOpen(true);
  };

  const handleChangeCreateProfileType = (nextType) => {
    setCreateLoaiHoSo(nextType);
    const list =
      nextType === 'SINHVIEN'
        ? unlinkedProfiles.sinhVien
        : nextType === 'GIANGVIEN'
        ? unlinkedProfiles.giangVien
        : unlinkedProfiles.nhanVien;
    setCreateMaHoSo(list.length > 0 ? getProfileId(nextType, list[0]) : '');
    const allowed = ROLE_PROFILE_MAP[nextType] || [];
    setCreateRole(allowed[0] || '');
    setCreateError('');
  };

  const handleSubmitCreate = async (e) => {
    e.preventDefault();
    setCreateError('');
    setActionSuccess('');
    setActionError('');

    const maHoSoTrim = createMaHoSo.trim();
    const usernameTrim = createUsername.trim();
    const allowedRoles = ROLE_PROFILE_MAP[createLoaiHoSo] || [];

    if (!maHoSoTrim) {
      setCreateError('Vui lòng chọn hồ sơ chưa có tài khoản.');
      return;
    }
    if (!usernameTrim) {
      setCreateError('Vui lòng nhập tên đăng nhập.');
      return;
    }
    if (!createPassword || createPassword.length < 6 || createPassword.trim() === '') {
      setCreateError('Mật khẩu phải có ít nhất 6 ký tự.');
      return;
    }
    if (!allowedRoles.includes(createRole)) {
      setCreateError('Vai trò không khớp với loại hồ sơ đã chọn.');
      return;
    }

    setCreateSubmitting(true);
    try {
      const res = await axiosClient.post('/admin/accounts', {
        loaiHoSo: createLoaiHoSo,
        maHoSo: maHoSoTrim,
        tenDangNhap: usernameTrim,
        matKhau: createPassword,
        maVaiTro: createRole,
      });
      setCreateOpen(false);
      setActionSuccess(
        res.data?.message ||
          `Đã tạo tài khoản ${usernameTrim} cho hồ sơ ${maHoSoTrim} thành công.`
      );
      await fetchData();
    } catch (err) {
      setCreateError(err.response?.data?.message || 'Không thể tạo tài khoản mới.');
    } finally {
      setCreateSubmitting(false);
    }
  };

  const handleOpenRoleModal = (acc) => {
    setRoleTarget(acc);
    setNewRoleValue(acc.maVaiTro);
    setRoleError('');
    setActionSuccess('');
    setActionError('');
  };

  const handleSubmitRoleChange = async (e) => {
    e.preventDefault();
    if (!roleTarget) return;
    setRoleError('');
    setActionSuccess('');
    setActionError('');

    if (!newRoleValue) {
      setRoleError('Vui lòng chọn vai trò mới.');
      return;
    }

    setRoleSubmitting(true);
    try {
      const res = await axiosClient.put(`/admin/accounts/${roleTarget.maTaiKhoan}/role`, {
        maVaiTroMoi: newRoleValue,
      });
      setRoleTarget(null);
      setActionSuccess(
        res.data?.message ||
          `Đã cập nhật vai trò tài khoản ${roleTarget.tenDangNhap} thành công.`
      );
      await fetchData();
    } catch (err) {
      setRoleError(
        err.response?.data?.message || 'Không thể cập nhật vai trò tài khoản.'
      );
    } finally {
      setRoleSubmitting(false);
    }
  };

  const handleOpenStatusConfirm = (acc) => {
    setActionSuccess('');
    setActionError('');
    setStatusTarget(acc);
  };

  const handleConfirmStatusChange = async () => {
    if (!statusTarget) return;
    const nextStatus = statusTarget.trangThai === 'HoatDong' ? 'BiKhoa' : 'HoatDong';
    setStatusSubmitting(true);
    setActionError('');
    setActionSuccess('');
    try {
      const res = await axiosClient.put(`/admin/accounts/${statusTarget.maTaiKhoan}/status`, {
        trangThaiMoi: nextStatus,
      });
      setStatusTarget(null);
      setActionSuccess(
        res.data?.message ||
          `Đã ${nextStatus === 'BiKhoa' ? 'khóa' : 'mở khóa'} tài khoản ${statusTarget.tenDangNhap}.`
      );
      await fetchData();
    } catch (err) {
      setStatusTarget(null);
      setActionError(
        err.response?.data?.message || 'Không thể cập nhật trạng thái tài khoản.'
      );
    } finally {
      setStatusSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A] tracking-tight">
            Quản lý Tài khoản &amp; Phân quyền người dùng
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Kiểm soát danh tính, cấp tài khoản gắn hồ sơ, phân quyền theo 5 vai trò cố định (RBAC) và quản lý trạng thái hoạt động.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={fetchData}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg border border-[#E2E8F0] bg-white text-[#334155] text-sm font-medium hover:bg-[#F8FAFC] transition-colors disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>
          <button
            type="button"
            onClick={handleOpenCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#1E3A8A] hover:bg-[#00236F] text-white text-sm font-medium transition-colors shadow-sm cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>Tạo tài khoản mới</span>
          </button>
        </div>
      </div>

      {/* Feedback Alerts */}
      {loadError && (
        <div
          role="alert"
          className="p-4 rounded-lg bg-red-50 border border-red-200 flex items-start gap-3 text-sm text-red-700"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-600" />
          <span>{loadError}</span>
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="p-4 rounded-lg bg-red-50 border border-red-200 flex items-start justify-between gap-3 text-sm text-red-700"
        >
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5 text-red-600" />
            <span>{actionError}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionError('')}
            aria-label="Đóng thông báo lỗi"
            className="p-0.5 text-red-500 hover:text-red-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {actionSuccess && (
        <div
          role="status"
          className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 flex items-start justify-between gap-3 text-sm text-emerald-800"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-emerald-600" />
            <span>{actionSuccess}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionSuccess('')}
            aria-label="Đóng thông báo"
            className="p-0.5 text-emerald-600 hover:text-emerald-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">
              Tổng tài khoản
            </p>
            <p className="text-2xl font-bold text-[#0F172A] font-mono tabular-nums mt-1">
              {kpiStats.total}
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-[#EFF6FF] text-[#1E3A8A] flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">
              Đang hoạt động
            </p>
            <p className="text-2xl font-bold text-emerald-700 font-mono tabular-nums mt-1">
              {kpiStats.activeCount}
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">
              Đang bị khóa
            </p>
            <p className="text-2xl font-bold text-red-600 font-mono tabular-nums mt-1">
              {kpiStats.lockedCount}
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-red-50 text-red-600 flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">
              Hồ sơ chưa cấp TK
            </p>
            <p className="text-2xl font-bold text-[#1E3A8A] font-mono tabular-nums mt-1">
              {kpiStats.unlinkedCount}
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
            <UserPlus className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Main Accounts Card */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        {/* Card Header & Filters */}
        <div className="p-5 border-b border-[#E2E8F0] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] text-[#1E3A8A] flex items-center justify-center shrink-0">
              <Shield className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-[16px] font-semibold text-[#0F172A]">
                Danh sách tài khoản và phân quyền người dùng
              </h2>
              <p className="text-xs text-[#64748B]">
                Hiển thị {filteredAccounts.length} / {accounts.length} tài khoản
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Tìm kiếm tài khoản"
                placeholder="Tìm mã TK, tên đăng nhập, họ tên, mã HS..."
                className="w-full sm:w-72 pl-9 pr-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:bg-white focus:outline-none focus:border-[#1E3A8A] focus:ring-2 focus:ring-[#1E3A8A]/15"
              />
            </div>

            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              aria-label="Lọc theo vai trò"
              className="px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-sm text-[#0F172A] focus:bg-white focus:outline-none focus:border-[#1E3A8A] cursor-pointer"
            >
              <option value="ALL">Tất cả vai trò</option>
              {FIXED_ROLES.map((r) => (
                <option key={r.maVaiTro} value={r.maVaiTro}>
                  {r.tenVaiTro}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Lọc theo trạng thái"
              className="px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-sm text-[#0F172A] focus:bg-white focus:outline-none focus:border-[#1E3A8A] cursor-pointer"
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value="HoatDong">Đang hoạt động</option>
              <option value="BiKhoa">Đang bị khóa</option>
            </select>
          </div>
        </div>

        {/* Table */}
        {loading ? (
          <div className="py-14 flex flex-col items-center justify-center gap-2 text-[#64748B]">
            <div className="w-7 h-7 border-2 border-[#1E3A8A] border-t-transparent rounded-full animate-spin" />
            <span className="text-sm">Đang tải danh sách tài khoản...</span>
          </div>
        ) : filteredAccounts.length === 0 ? (
          <div className="py-14 text-center text-[#64748B]">
            <Users className="w-8 h-8 mx-auto mb-2 text-[#94A3B8]" />
            <p className="text-sm font-medium text-[#334155]">Không tìm thấy tài khoản phù hợp</p>
            <p className="text-xs mt-1">Thử thay đổi từ khóa tìm kiếm hoặc bộ lọc.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  <th className="py-3 px-4 whitespace-nowrap">Mã TK</th>
                  <th className="py-3 px-4 whitespace-nowrap">Tên đăng nhập</th>
                  <th className="py-3 px-4 whitespace-nowrap">Họ tên &amp; Mã hồ sơ</th>
                  <th className="py-3 px-4 whitespace-nowrap">Loại hồ sơ</th>
                  <th className="py-3 px-4 whitespace-nowrap">Vai trò hiện tại</th>
                  <th className="py-3 px-4 whitespace-nowrap">Trạng thái</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-sm">
                {filteredAccounts.map((acc) => {
                  const isActive = acc.trangThai === 'HoatDong';
                  return (
                    <tr
                      key={acc.maTaiKhoan}
                      className="hover:bg-[#F8FAFC] transition-colors"
                    >
                      <td className="py-3.5 px-4 font-mono text-xs font-semibold text-[#1E3A8A] whitespace-nowrap">
                        {acc.maTaiKhoan}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-[#334155] whitespace-nowrap">
                        {acc.tenDangNhap}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-[#0F172A]">
                          {acc.hoTen || 'Chưa gắn họ tên'}
                        </div>
                        <div className="text-xs font-mono text-[#64748B]">
                          {acc.maHoSo || '—'}
                          {acc.email ? ` • ${acc.email}` : ''}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="inline-flex items-center px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-xs">
                          {acc.loaiHoSo || '—'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-xs font-medium ${getRoleBadgeClass(
                            acc.maVaiTro
                          )}`}
                        >
                          {acc.tenVaiTro || roleNameMap[acc.maVaiTro] || acc.maVaiTro}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {isActive ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                            Đang hoạt động
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200 text-xs font-semibold">
                            <span className="w-1.5 h-1.5 rounded-full bg-red-600" />
                            Đang bị khóa
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => handleOpenRoleModal(acc)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#BFDBFE] bg-[#EFF6FF] text-[#1E3A8A] hover:bg-[#1E3A8A] hover:text-white text-xs font-medium transition-colors cursor-pointer"
                          >
                            <UserCog className="w-3.5 h-3.5" />
                            <span>Đổi vai trò</span>
                          </button>

                          {isActive ? (
                            <button
                              type="button"
                              onClick={() => handleOpenStatusConfirm(acc)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-red-200 bg-red-50 text-red-700 hover:bg-red-600 hover:text-white text-xs font-medium transition-colors cursor-pointer"
                            >
                              <Lock className="w-3.5 h-3.5" />
                              <span>Khóa</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleOpenStatusConfirm(acc)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white text-xs font-medium transition-colors cursor-pointer"
                            >
                              <Unlock className="w-3.5 h-3.5" />
                              <span>Mở khóa</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Modal 1: Tạo tài khoản mới gắn với hồ sơ */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/40"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-account-modal-title"
        >
          <div className="w-full max-w-lg bg-white border border-[#E2E8F0] rounded-lg shadow-[0_20px_25px_-5px_rgba(15,23,42,0.14),0_8px_10px_-6px_rgba(15,23,42,0.08)] overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E8F0]">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] text-[#1E3A8A] flex items-center justify-center">
                  <UserPlus className="w-4 h-4" />
                </div>
                <div>
                  <h3
                    id="create-account-modal-title"
                    className="text-[16px] font-semibold text-[#0F172A]"
                  >
                    Tạo tài khoản mới gắn với hồ sơ
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    Liên kết tài khoản đăng nhập với hồ sơ chưa có tài khoản
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !createSubmitting && setCreateOpen(false)}
                aria-label="Đóng hộp thoại"
                className="p-1.5 rounded-md text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitCreate} className="p-5 space-y-4">
              {createError && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2.5 text-sm text-red-700"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                  <span>{createError}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="create-loai-ho-so"
                  className="block text-sm font-medium text-[#334155] mb-1"
                >
                  Loại hồ sơ <span className="text-red-600">*</span>
                </label>
                <select
                  id="create-loai-ho-so"
                  value={createLoaiHoSo}
                  onChange={(e) => handleChangeCreateProfileType(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-white text-sm text-[#0F172A] focus:outline-none focus:border-[#1E3A8A] focus:ring-2 focus:ring-[#1E3A8A]/15"
                >
                  <option value="SINHVIEN">
                    Sinh viên (SINHVIEN — {unlinkedProfiles.sinhVien.length} hồ sơ chờ)
                  </option>
                  <option value="GIANGVIEN">
                    Giảng viên (GIANGVIEN — {unlinkedProfiles.giangVien.length} hồ sơ chờ)
                  </option>
                  <option value="NHANVIEN">
                    Nhân viên (NHANVIEN — {unlinkedProfiles.nhanVien.length} hồ sơ chờ)
                  </option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="create-ma-ho-so"
                  className="block text-sm font-medium text-[#334155] mb-1"
                >
                  Hồ sơ chưa có tài khoản <span className="text-red-600">*</span>
                </label>
                <select
                  id="create-ma-ho-so"
                  value={createMaHoSo}
                  onChange={(e) => setCreateMaHoSo(e.target.value)}
                  disabled={profilesForSelectedType.length === 0}
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-white text-sm text-[#0F172A] focus:outline-none focus:border-[#1E3A8A] focus:ring-2 focus:ring-[#1E3A8A]/15 disabled:bg-[#F8FAFC] disabled:text-[#64748B]"
                >
                  {profilesForSelectedType.length === 0 ? (
                    <option value="">
                      Không còn hồ sơ {PROFILE_TYPE_LABELS[createLoaiHoSo]} chưa cấp tài khoản
                    </option>
                  ) : (
                    profilesForSelectedType.map((p) => {
                      const id = getProfileId(createLoaiHoSo, p);
                      return (
                        <option key={id} value={id}>
                          {getProfileLabel(createLoaiHoSo, p)}
                        </option>
                      );
                    })
                  )}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="create-username"
                    className="block text-sm font-medium text-[#334155] mb-1"
                  >
                    Tên đăng nhập <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="create-username"
                    type="text"
                    value={createUsername}
                    onChange={(e) => setCreateUsername(e.target.value)}
                    placeholder="VD: sv20230201"
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] text-sm font-mono text-[#0F172A] focus:outline-none focus:border-[#1E3A8A] focus:ring-2 focus:ring-[#1E3A8A]/15"
                  />
                </div>

                <div>
                  <label
                    htmlFor="create-password"
                    className="block text-sm font-medium text-[#334155] mb-1"
                  >
                    Mật khẩu khởi tạo <span className="text-red-600">*</span>
                  </label>
                  <div className="relative">
                    <input
                      id="create-password"
                      type={showCreatePassword ? 'text' : 'password'}
                      value={createPassword}
                      onChange={(e) => setCreatePassword(e.target.value)}
                      placeholder="Tối thiểu 6 ký tự"
                      className="w-full pl-3 pr-9 py-2 rounded-lg border border-[#E2E8F0] text-sm text-[#0F172A] focus:outline-none focus:border-[#1E3A8A] focus:ring-2 focus:ring-[#1E3A8A]/15"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCreatePassword((v) => !v)}
                      aria-label={showCreatePassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A]"
                    >
                      {showCreatePassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <label
                  htmlFor="create-ma-vai-tro"
                  className="block text-sm font-medium text-[#334155] mb-1"
                >
                  Vai trò phân quyền (tự động lọc theo loại hồ sơ){' '}
                  <span className="text-red-600">*</span>
                </label>
                <select
                  id="create-ma-vai-tro"
                  value={createRole}
                  onChange={(e) => setCreateRole(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-white text-sm text-[#0F172A] focus:outline-none focus:border-[#1E3A8A] focus:ring-2 focus:ring-[#1E3A8A]/15"
                >
                  {allowedCreateRoles.map((r) => (
                    <option key={r.maVaiTro} value={r.maVaiTro}>
                      {r.tenVaiTro} ({r.maVaiTro})
                    </option>
                  ))}
                </select>
                <p className="text-xs text-[#64748B] mt-1">
                  Quy tắc khớp hồ sơ: SINHVIEN → Sinh viên; GIANGVIEN → Giảng viên; NHANVIEN → Phòng Đào tạo / Phòng Tài chính / Quản trị viên.
                </p>
              </div>

              <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  disabled={createSubmitting}
                  className="px-4 py-2 rounded-md border border-[#E2E8F0] bg-white text-sm font-medium text-[#334155] hover:bg-[#F1F5F9] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={createSubmitting || profilesForSelectedType.length === 0}
                  className="px-4 py-2 rounded-md bg-[#1E3A8A] hover:bg-[#00236F] text-white text-sm font-medium disabled:opacity-60 cursor-pointer"
                >
                  {createSubmitting ? 'Đang tạo...' : 'Tạo tài khoản'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Đổi vai trò (5 vai trò cố định) */}
      {roleTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/40"
          role="dialog"
          aria-modal="true"
          aria-labelledby="role-modal-title"
        >
          <div className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-lg shadow-[0_20px_25px_-5px_rgba(15,23,42,0.14),0_8px_10px_-6px_rgba(15,23,42,0.08)] overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E8F0]">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] text-[#1E3A8A] flex items-center justify-center">
                  <UserCog className="w-4 h-4" />
                </div>
                <div>
                  <h3 id="role-modal-title" className="text-[16px] font-semibold text-[#0F172A]">
                    Đổi vai trò tài khoản
                  </h3>
                  <p className="text-xs font-mono text-[#64748B]">
                    {roleTarget.maTaiKhoan} • {roleTarget.tenDangNhap}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !roleSubmitting && setRoleTarget(null)}
                aria-label="Đóng hộp thoại"
                className="p-1.5 rounded-md text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitRoleChange} className="p-5 space-y-4">
              {roleError && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2.5 text-sm text-red-700"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                  <span>{roleError}</span>
                </div>
              )}

              <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-sm space-y-1">
                <div className="font-medium text-[#0F172A]">
                  {roleTarget.hoTen || roleTarget.tenDangNhap}
                </div>
                <div className="text-xs text-[#64748B]">
                  Loại hồ sơ:{' '}
                  <span className="font-mono font-semibold text-[#334155]">
                    {roleTarget.loaiHoSo || 'Không xác định'}
                  </span>{' '}
                  • Vai trò hiện tại:{' '}
                  <span className="font-semibold text-[#1E3A8A]">
                    {roleNameMap[roleTarget.maVaiTro] || roleTarget.maVaiTro}
                  </span>
                </div>
              </div>

              <div>
                <label
                  htmlFor="change-role-select"
                  className="block text-sm font-medium text-[#334155] mb-1"
                >
                  Vai trò mới (5 vai trò cố định) <span className="text-red-600">*</span>
                </label>
                <select
                  id="change-role-select"
                  value={newRoleValue}
                  onChange={(e) => setNewRoleValue(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-white text-sm text-[#0F172A] focus:outline-none focus:border-[#1E3A8A] focus:ring-2 focus:ring-[#1E3A8A]/15"
                >
                  {FIXED_ROLES.map((r) => (
                    <option key={r.maVaiTro} value={r.maVaiTro}>
                      {r.tenVaiTro} ({r.maVaiTro})
                    </option>
                  ))}
                </select>
                <p className="text-xs text-[#64748B] mt-1.5">
                  Lưu ý: Hệ thống kiểm tra vai trò mới phải tương thích với loại hồ sơ ({roleTarget.loaiHoSo}) và không được gỡ quyền Quản trị viên cuối cùng đang hoạt động.
                </p>
              </div>

              <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setRoleTarget(null)}
                  disabled={roleSubmitting}
                  className="px-4 py-2 rounded-md border border-[#E2E8F0] bg-white text-sm font-medium text-[#334155] hover:bg-[#F1F5F9] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={roleSubmitting}
                  className="px-4 py-2 rounded-md bg-[#1E3A8A] hover:bg-[#00236F] text-white text-sm font-medium disabled:opacity-60 cursor-pointer"
                >
                  {roleSubmitting ? 'Đang lưu...' : 'Lưu vai trò mới'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ConfirmModal for Lock / Unlock */}
      <ConfirmModal
        isOpen={Boolean(statusTarget)}
        variant={statusTarget?.trangThai === 'HoatDong' ? 'danger' : 'primary'}
        title={
          statusTarget?.trangThai === 'HoatDong'
            ? 'Xác nhận khóa tài khoản'
            : 'Xác nhận mở khóa tài khoản'
        }
        message={
          statusTarget ? (
            <span>
              Bạn có chắc chắn muốn{' '}
              <strong>
                {statusTarget.trangThai === 'HoatDong' ? 'khóa' : 'mở khóa'}
              </strong>{' '}
              tài khoản{' '}
              <span className="font-mono font-semibold text-[#0F172A]">
                {statusTarget.tenDangNhap}
              </span>{' '}
              ({statusTarget.hoTen || statusTarget.maTaiKhoan})?
            </span>
          ) : (
            ''
          )
        }
        confirmText={
          statusTarget?.trangThai === 'HoatDong' ? 'Khóa tài khoản' : 'Mở khóa tài khoản'
        }
        loading={statusSubmitting}
        onCancel={() => !statusSubmitting && setStatusTarget(null)}
        onConfirm={handleConfirmStatusChange}
      />
    </div>
  );
}
