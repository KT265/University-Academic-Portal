import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Filter,
  History,
  RefreshCw,
  RotateCcw,
  ScrollText,
  Search,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { formatDateTime } from '../../utils/formatters';

const LOG_PAGE_LIMIT = 50;

const ACTION_GROUPS = [
  {
    groupLabel: 'Xác thực & Mật khẩu',
    options: [
      { value: 'DangNhap', label: 'DangNhap — Đăng nhập hệ thống' },
      { value: 'DoiMatKhau', label: 'DoiMatKhau — Đổi mật khẩu' },
    ],
  },
  {
    groupLabel: 'Quản trị tài khoản & Hệ thống',
    options: [
      { value: 'TAO_TAI_KHOAN', label: 'TAO_TAI_KHOAN — Tạo tài khoản mới' },
      { value: 'DOI_VAI_TRO', label: 'DOI_VAI_TRO — Đổi vai trò tài khoản' },
      { value: 'CAP_NHAT_TRANG_THAI', label: 'CAP_NHAT_TRANG_THAI — Khóa/Mở khóa tài khoản' },
      { value: 'CAP_NHAT_THOI_HAN', label: 'CAP_NHAT_THOI_HAN — Cập nhật thời hạn học kỳ' },
      { value: 'CAP_NHAT_CAU_HINH', label: 'CAP_NHAT_CAU_HINH — Cập nhật cấu hình chung' },
      { value: 'SAO_LUU_DU_LIEU', label: 'SAO_LUU_DU_LIEU — Sao lưu cơ sở dữ liệu' },
    ],
  },
  {
    groupLabel: 'Điểm & Đăng ký học phần',
    options: [
      { value: 'NhapDiem', label: 'NhapDiem — Nhập điểm thành phần' },
      { value: 'CapNhatDiem', label: 'CapNhatDiem — Cập nhật điểm' },
      { value: 'DANG_KY_HOC_PHAN', label: 'DANG_KY_HOC_PHAN — SV đăng ký học phần' },
      { value: 'HUY_DANG_KY_HOC_PHAN', label: 'HUY_DANG_KY_HOC_PHAN — SV hủy đăng ký' },
      { value: 'XU_LY_DANG_KY_BO_SUNG', label: 'XU_LY_DANG_KY_BO_SUNG — Đăng ký bổ sung' },
      { value: 'XU_LY_EP_CUNG', label: 'XU_LY_EP_CUNG — Ép cứng đăng ký' },
      { value: 'HUY_DANG_KY_NGOAI_HAN', label: 'HUY_DANG_KY_NGOAI_HAN — Hủy ĐK ngoài hạn' },
      { value: 'TU_CHOI_DANG_KY_DAC_BIET', label: 'TU_CHOI_DANG_KY_DAC_BIET — Từ chối ĐK đặc biệt' },
      { value: 'TU_CHOI_HUY_DANG_KY_NGOAI_HAN', label: 'TU_CHOI_HUY_DANG_KY_NGOAI_HAN — Từ chối hủy ĐK ngoài hạn' },
    ],
  },
  {
    groupLabel: 'Phòng Tài chính',
    options: [
      { value: 'TAO_BIEU_HOC_PHI', label: 'TAO_BIEU_HOC_PHI — Tạo biểu học phí' },
      { value: 'CAP_NHAT_BIEU_HOC_PHI', label: 'CAP_NHAT_BIEU_HOC_PHI — Cập nhật biểu học phí' },
      { value: 'XOA_BIEU_HOC_PHI', label: 'XOA_BIEU_HOC_PHI — Xóa biểu học phí' },
      { value: 'TAO_KHOAN_THU', label: 'TAO_KHOAN_THU — Tạo khoản thu' },
      { value: 'CAP_NHAT_KHOAN_THU', label: 'CAP_NHAT_KHOAN_THU — Cập nhật khoản thu' },
      { value: 'XOA_KHOAN_THU', label: 'XOA_KHOAN_THU — Xóa khoản thu' },
      { value: 'GHI_NHAN_THANH_TOAN', label: 'GHI_NHAN_THANH_TOAN — Ghi nhận thanh toán' },
      { value: 'DANG_THONG_BAO_HOC_PHI', label: 'DANG_THONG_BAO_HOC_PHI — Đăng thông báo học phí' },
      { value: 'CAP_NHAT_THONG_BAO_HOC_PHI', label: 'CAP_NHAT_THONG_BAO_HOC_PHI — Sửa thông báo học phí' },
      { value: 'XOA_THONG_BAO_HOC_PHI', label: 'XOA_THONG_BAO_HOC_PHI — Xóa thông báo học phí' },
    ],
  },
  {
    groupLabel: 'Phòng Đào tạo',
    options: [
      { value: 'TAO_HO_SO_SINH_VIEN', label: 'TAO_HO_SO_SINH_VIEN — Tạo hồ sơ SV' },
      { value: 'CAP_NHAT_HO_SO_SINH_VIEN', label: 'CAP_NHAT_HO_SO_SINH_VIEN — Cập nhật hồ sơ SV' },
      { value: 'XOA_HO_SO_SINH_VIEN', label: 'XOA_HO_SO_SINH_VIEN — Xóa hồ sơ SV' },
      { value: 'TAO_HO_SO_GIANG_VIEN', label: 'TAO_HO_SO_GIANG_VIEN — Tạo hồ sơ GV' },
      { value: 'CAP_NHAT_HO_SO_GIANG_VIEN', label: 'CAP_NHAT_HO_SO_GIANG_VIEN — Cập nhật hồ sơ GV' },
      { value: 'XOA_HO_SO_GIANG_VIEN', label: 'XOA_HO_SO_GIANG_VIEN — Xóa hồ sơ GV' },
      { value: 'TAO_MON_HOC', label: 'TAO_MON_HOC — Tạo môn học' },
      { value: 'CAP_NHAT_MON_HOC', label: 'CAP_NHAT_MON_HOC — Cập nhật môn học' },
      { value: 'XOA_MON_HOC', label: 'XOA_MON_HOC — Xóa môn học' },
      { value: 'THEM_MON_TIEN_QUYET', label: 'THEM_MON_TIEN_QUYET — Thêm môn tiên quyết' },
      { value: 'XOA_MON_TIEN_QUYET', label: 'XOA_MON_TIEN_QUYET — Xóa môn tiên quyết' },
      { value: 'MO_HOC_PHAN', label: 'MO_HOC_PHAN — Mở học phần' },
      { value: 'CAP_NHAT_HOC_PHAN', label: 'CAP_NHAT_HOC_PHAN — Cập nhật học phần' },
      { value: 'XOA_HOC_PHAN', label: 'XOA_HOC_PHAN — Xóa học phần' },
      { value: 'TAO_LOP_HOC_PHAN', label: 'TAO_LOP_HOC_PHAN — Tạo lớp học phần' },
      { value: 'CAP_NHAT_LOP_HOC_PHAN', label: 'CAP_NHAT_LOP_HOC_PHAN — Cập nhật lớp học phần' },
      { value: 'XOA_LOP_HOC_PHAN', label: 'XOA_LOP_HOC_PHAN — Xóa lớp học phần' },
      { value: 'TAO_PHONG_HOC', label: 'TAO_PHONG_HOC — Tạo phòng học' },
      { value: 'CAP_NHAT_PHONG_HOC', label: 'CAP_NHAT_PHONG_HOC — Cập nhật phòng học' },
      { value: 'XOA_PHONG_HOC', label: 'XOA_PHONG_HOC — Xóa phòng học' },
      { value: 'TAO_LICH_HOC', label: 'TAO_LICH_HOC — Tạo lịch học' },
      { value: 'CAP_NHAT_LICH_HOC', label: 'CAP_NHAT_LICH_HOC — Cập nhật lịch học' },
      { value: 'XOA_LICH_HOC', label: 'XOA_LICH_HOC — Xóa lịch học' },
      { value: 'TAO_LICH_THI', label: 'TAO_LICH_THI — Tạo lịch thi' },
      { value: 'CAP_NHAT_LICH_THI', label: 'CAP_NHAT_LICH_THI — Cập nhật lịch thi' },
      { value: 'CONG_BO_LICH_THI', label: 'CONG_BO_LICH_THI — Công bố lịch thi' },
      { value: 'HUY_CONG_BO_LICH_THI', label: 'HUY_CONG_BO_LICH_THI — Hủy công bố lịch thi' },
      { value: 'XOA_LICH_THI', label: 'XOA_LICH_THI — Xóa lịch thi' },
      { value: 'PHAN_CONG_COI_THI', label: 'PHAN_CONG_COI_THI — Phân công coi thi' },
      { value: 'XOA_PHAN_CONG_COI_THI', label: 'XOA_PHAN_CONG_COI_THI — Xóa phân công coi thi' },
      { value: 'DANG_THONG_BAO', label: 'DANG_THONG_BAO — Đăng thông báo đào tạo' },
      { value: 'CAP_NHAT_THONG_BAO', label: 'CAP_NHAT_THONG_BAO — Sửa thông báo đào tạo' },
      { value: 'XOA_THONG_BAO', label: 'XOA_THONG_BAO — Xóa thông báo đào tạo' },
    ],
  },
  {
    groupLabel: 'Hệ thống / Seed',
    options: [
      { value: 'SEED_SYSTEM', label: 'SEED_SYSTEM — Khởi tạo dữ liệu hệ thống' },
      { value: 'OPEN_REGISTRATION', label: 'OPEN_REGISTRATION — Mở thời hạn đăng ký' },
      { value: 'SEND_REMINDER', label: 'SEND_REMINDER — Gửi nhắc nợ học phí' },
    ],
  },
];

function getActionBadgeStyle(hanhDong) {
  const code = String(hanhDong || '');
  if (code.startsWith('TU_CHOI_') || code.startsWith('XOA_') || code === 'CAP_NHAT_TRANG_THAI') {
    return 'bg-red-50 text-red-700 border-red-200';
  }
  if (
    code.includes('THANH_TOAN') ||
    code.includes('HOC_PHI') ||
    code.includes('KHOAN_THU') ||
    code === 'SEND_REMINDER'
  ) {
    return 'bg-amber-50 text-amber-800 border-amber-200';
  }
  if (
    code.includes('TAI_KHOAN') ||
    code.includes('VAI_TRO') ||
    code.includes('CAU_HINH') ||
    code.includes('THOI_HAN') ||
    code === 'SAO_LUU_DU_LIEU'
  ) {
    return 'bg-[#EFF6FF] text-[#1E3A8A] border-[#BFDBFE]';
  }
  if (code.includes('Diem') || code.includes('DIEM')) {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  }
  return 'bg-slate-100 text-slate-700 border-slate-200';
}

export default function AdminLogsPage() {
  const [filterInputs, setFilterInputs] = useState({
    hanhDong: '',
    nguoiThucHien: '',
    tuNgay: '',
    denNgay: '',
  });
  const [appliedFilters, setAppliedFilters] = useState({
    hanhDong: '',
    nguoiThucHien: '',
    tuNgay: '',
    denNgay: '',
  });
  const [offset, setOffset] = useState(0);

  const [logs, setLogs] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const fetchLogs = useCallback(async (filters, currentOffset) => {
    setLoading(true);
    setErrorMsg('');
    try {
      const params = {
        limit: String(LOG_PAGE_LIMIT),
        offset: String(currentOffset),
      };
      if (filters.hanhDong) params.hanhDong = filters.hanhDong;
      if (filters.nguoiThucHien.trim()) {
        params.nguoiThucHien = filters.nguoiThucHien.trim();
      }
      if (filters.tuNgay) params.tuNgay = filters.tuNgay;
      if (filters.denNgay) params.denNgay = filters.denNgay;

      const res = await axiosClient.get('/admin/logs', { params });
      setLogs(Array.isArray(res.data?.logs) ? res.data.logs : []);
      setTotal(Number(res.data?.total) || 0);
    } catch (err) {
      setErrorMsg(
        err.response?.data?.message || 'Không thể tải danh sách nhật ký hệ thống.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLogs(appliedFilters, offset);
  }, [appliedFilters, offset, fetchLogs]);

  const handleApplyFilters = (e) => {
    e.preventDefault();
    if (
      filterInputs.tuNgay &&
      filterInputs.denNgay &&
      filterInputs.tuNgay > filterInputs.denNgay
    ) {
      setErrorMsg('Ngày bắt đầu (Từ ngày) không được lớn hơn ngày kết thúc (Đến ngày).');
      return;
    }
    setErrorMsg('');
    setOffset(0);
    setAppliedFilters({ ...filterInputs });
  };

  const handleResetFilters = () => {
    const empty = {
      hanhDong: '',
      nguoiThucHien: '',
      tuNgay: '',
      denNgay: '',
    };
    setErrorMsg('');
    setFilterInputs(empty);
    setOffset(0);
    setAppliedFilters(empty);
  };

  const currentPage = Math.floor(offset / LOG_PAGE_LIMIT) + 1;
  const totalPages = Math.max(1, Math.ceil(total / LOG_PAGE_LIMIT));

  const pageSummary = useMemo(() => {
    const uniqueActors = new Set(
      logs.map((l) => l.tenDangNhap || l.maNguoiThucHien).filter(Boolean)
    ).size;
    const uniqueActions = new Set(logs.map((l) => l.hanhDong).filter(Boolean)).size;
    return { uniqueActors, uniqueActions };
  }, [logs]);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A] tracking-tight">
            Theo dõi Nhật ký Hệ thống (NHATKYHETHONG)
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Giám sát lịch sử đăng nhập, nhập/sửa điểm, xử lý ĐKHP phát sinh, thanh toán học phí, cấu hình và phân quyền toàn hệ thống.
          </p>
        </div>

        <button
          type="button"
          onClick={() => fetchLogs(appliedFilters, offset)}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#E2E8F0] bg-white text-sm font-medium text-[#334155] hover:bg-[#F8FAFC] disabled:opacity-50 self-start md:self-auto cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Làm mới</span>
        </button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">
              Tổng bản ghi khớp bộ lọc
            </p>
            <p className="text-2xl font-bold text-[#0F172A] font-mono tabular-nums mt-1">
              {total}
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-[#EFF6FF] text-[#1E3A8A] flex items-center justify-center shrink-0">
            <ScrollText className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">
              Tài khoản thực hiện (trang này)
            </p>
            <p className="text-2xl font-bold text-[#1E3A8A] font-mono tabular-nums mt-1">
              {pageSummary.uniqueActors}
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <UserCheck className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">
              Loại hành động (trang này)
            </p>
            <p className="text-2xl font-bold text-[#0F172A] font-mono tabular-nums mt-1">
              {pageSummary.uniqueActions}
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <section
        aria-label="Bộ lọc nhật ký hệ thống"
        className="bg-white border border-[#E2E8F0] rounded-lg p-5"
      >
        <form onSubmit={handleApplyFilters} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            <div>
              <label
                htmlFor="log-filter-action"
                className="block text-xs font-semibold text-[#475569] mb-1"
              >
                Hành động (hanhDong)
              </label>
              <select
                id="log-filter-action"
                value={filterInputs.hanhDong}
                onChange={(e) =>
                  setFilterInputs((prev) => ({ ...prev, hanhDong: e.target.value }))
                }
                className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-white text-sm text-[#0F172A] focus:outline-none focus:border-[#1E3A8A] focus:ring-2 focus:ring-[#1E3A8A]/15"
              >
                <option value="">Tất cả hành động</option>
                {ACTION_GROUPS.map((group) => (
                  <optgroup key={group.groupLabel} label={group.groupLabel}>
                    {group.options.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="log-filter-actor"
                className="block text-xs font-semibold text-[#475569] mb-1"
              >
                Người thực hiện (Mã TK / Tên đăng nhập)
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="log-filter-actor"
                  type="text"
                  value={filterInputs.nguoiThucHien}
                  onChange={(e) =>
                    setFilterInputs((prev) => ({
                      ...prev,
                      nguoiThucHien: e.target.value,
                    }))
                  }
                  placeholder="VD: sys.khoipm hoặc TK_QTV01"
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#E2E8F0] bg-white text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1E3A8A] focus:ring-2 focus:ring-[#1E3A8A]/15"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="log-filter-from"
                className="block text-xs font-semibold text-[#475569] mb-1"
              >
                Từ ngày (tuNgay)
              </label>
              <input
                id="log-filter-from"
                type="date"
                value={filterInputs.tuNgay}
                onChange={(e) =>
                  setFilterInputs((prev) => ({ ...prev, tuNgay: e.target.value }))
                }
                className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-white font-mono text-sm text-[#0F172A] focus:outline-none focus:border-[#1E3A8A] focus:ring-2 focus:ring-[#1E3A8A]/15"
              />
            </div>

            <div>
              <label
                htmlFor="log-filter-to"
                className="block text-xs font-semibold text-[#475569] mb-1"
              >
                Đến ngày (denNgay)
              </label>
              <input
                id="log-filter-to"
                type="date"
                value={filterInputs.denNgay}
                onChange={(e) =>
                  setFilterInputs((prev) => ({ ...prev, denNgay: e.target.value }))
                }
                className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-white font-mono text-sm text-[#0F172A] focus:outline-none focus:border-[#1E3A8A] focus:ring-2 focus:ring-[#1E3A8A]/15"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-[#F1F5F9]">
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E2E8F0] bg-white text-sm font-medium text-[#334155] hover:bg-[#F8FAFC] cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Đặt lại</span>
            </button>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1E3A8A] hover:bg-[#00236F] text-white text-sm font-medium disabled:opacity-60 cursor-pointer"
            >
              <Filter className="w-4 h-4" />
              <span>Lọc nhật ký</span>
            </button>
          </div>
        </form>
      </section>

      {errorMsg && (
        <div
          role="alert"
          className="p-4 rounded-lg bg-red-50 border border-red-200 flex items-start gap-3 text-sm text-red-700"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Logs Table Card */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[#1E3A8A]" />
            <h2 className="text-[16px] font-semibold text-[#0F172A]">
              Danh sách bản ghi nhật ký hệ thống
            </h2>
          </div>
          <span className="text-xs font-mono text-[#64748B] tabular-nums">
            Hiển thị {logs.length} / {total} bản ghi (Giới hạn {LOG_PAGE_LIMIT}/trang)
          </span>
        </div>

        {loading ? (
          <div className="py-14 flex flex-col items-center justify-center gap-2 text-[#64748B]">
            <div className="w-7 h-7 border-2 border-[#1E3A8A] border-t-transparent rounded-full animate-spin" />
            <span className="text-sm">Đang tải nhật ký hệ thống...</span>
          </div>
        ) : logs.length === 0 ? (
          <div className="py-14 text-center text-[#64748B]">
            <ScrollText className="w-8 h-8 mx-auto mb-2 text-[#94A3B8]" />
            <p className="text-sm font-medium text-[#334155]">
              Không có bản ghi nhật ký nào phù hợp
            </p>
            <p className="text-xs mt-1">
              Thử thay đổi bộ lọc hành động, người thực hiện hoặc khoảng thời gian.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  <th className="py-3 px-4 whitespace-nowrap">Mã NK</th>
                  <th className="py-3 px-4 whitespace-nowrap">Thời điểm</th>
                  <th className="py-3 px-4 whitespace-nowrap">Người thực hiện</th>
                  <th className="py-3 px-4 whitespace-nowrap">Hành động</th>
                  <th className="py-3 px-4 whitespace-nowrap">Đối tượng</th>
                  <th className="py-3 px-4">Nội dung chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-sm">
                {logs.map((log) => (
                  <tr key={log.maNhatKy} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="py-3.5 px-4 font-mono text-xs font-semibold text-[#0F172A] whitespace-nowrap tabular-nums">
                      #{log.maNhatKy}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-[#475569] whitespace-nowrap tabular-nums">
                      {formatDateTime(log.thoiDiem)}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-mono text-xs font-semibold text-[#1E3A8A]">
                        {log.tenDangNhap || '—'}
                      </div>
                      <div className="font-mono text-[11px] text-[#64748B]">
                        {log.maNguoiThucHien || '—'}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full border font-mono text-[11px] font-semibold ${getActionBadgeStyle(
                          log.hanhDong
                        )}`}
                      >
                        {log.hanhDong}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-[#334155] whitespace-nowrap">
                      {log.doiTuong || '—'}
                    </td>
                    <td className="py-3.5 px-4 text-sm text-[#0F172A] min-w-[280px]">
                      {log.noiDung}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        <div className="px-6 py-3.5 border-t border-[#E2E8F0] bg-[#F8FAFC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-[#475569] tabular-nums">
            Trang <strong className="text-[#0F172A]">{currentPage}</strong> /{' '}
            <strong className="text-[#0F172A]">{totalPages}</strong> (Tổng{' '}
            <strong className="text-[#0F172A]">{total}</strong> bản ghi • Offset{' '}
            <span className="font-mono">{offset}</span>)
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setOffset((prev) => Math.max(0, prev - LOG_PAGE_LIMIT))}
              disabled={loading || offset <= 0}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-[#E2E8F0] bg-white text-xs font-medium text-[#334155] hover:bg-[#F1F5F9] disabled:opacity-50 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Trước</span>
            </button>
            <button
              type="button"
              onClick={() => setOffset((prev) => prev + LOG_PAGE_LIMIT)}
              disabled={loading || offset + LOG_PAGE_LIMIT >= total}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-[#E2E8F0] bg-white text-xs font-medium text-[#334155] hover:bg-[#F1F5F9] disabled:opacity-50 cursor-pointer"
            >
              <span>Sau</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
