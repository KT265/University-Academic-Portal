import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpenCheck,
  Building2,
  CheckCircle2,
  Edit3,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import ConfirmModal from '../../components/common/ConfirmModal';
import { formatDate } from '../../utils/formatters';

const INITIAL_FORM = {
  maGiangVien: '',
  hoTen: '',
  ngaySinh: '',
  gioiTinh: 'Nam',
  hocVi: 'Thạc sĩ',
  boMon: '',
  email: '',
  soDienThoai: '',
};

export default function AcademicLecturersPage() {
  const [lecturers, setLecturers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');

  // Create / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState('create');
  const [formData, setFormData] = useState(INITIAL_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Delete Confirm
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadLecturers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await axiosClient.get('/academic/lecturers');
      setLecturers(Array.isArray(res.data?.lecturers) ? res.data.lecturers : []);
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể tải danh sách giảng viên.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLecturers();
  }, [loadLecturers]);

  const departmentOptions = useMemo(() => {
    const set = new Set();
    for (const gv of lecturers) {
      if (gv.boMon) set.add(gv.boMon);
    }
    return Array.from(set).sort();
  }, [lecturers]);

  const filteredLecturers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return lecturers.filter((gv) => {
      const matchDept = !departmentFilter || gv.boMon === departmentFilter;
      const matchSearch =
        !q ||
        String(gv.maGiangVien || '').toLowerCase().includes(q) ||
        String(gv.hoTen || '').toLowerCase().includes(q) ||
        String(gv.email || '').toLowerCase().includes(q) ||
        String(gv.boMon || '').toLowerCase().includes(q);
      return matchDept && matchSearch;
    });
  }, [lecturers, searchQuery, departmentFilter]);

  const kpis = useMemo(() => {
    const total = lecturers.length;
    const linked = lecturers.filter(
      (gv) => gv.maTaiKhoan !== null && gv.maTaiKhoan !== undefined
    ).length;
    return {
      total,
      linked,
      departments: departmentOptions.length,
    };
  }, [lecturers, departmentOptions]);

  const openCreateModal = () => {
    setModalMode('create');
    setFormData(INITIAL_FORM);
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (gv) => {
    setModalMode('edit');
    setFormData({
      maGiangVien: gv.maGiangVien || '',
      hoTen: gv.hoTen || '',
      ngaySinh: gv.ngaySinh || '',
      gioiTinh: gv.gioiTinh || 'Nam',
      hocVi: gv.hocVi || '',
      boMon: gv.boMon || '',
      email: gv.email || '',
      soDienThoai: gv.soDienThoai || '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const closeModal = useCallback(() => {
    if (!saving) {
      setModalOpen(false);
      setFormError('');
    }
  }, [saving]);

  useEffect(() => {
    if (!modalOpen) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape') closeModal();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [modalOpen, closeModal]);

  const handleSubmitForm = async (e) => {
    e.preventDefault();
    setFormError('');
    setSuccessMsg('');

    const maGiangVien = formData.maGiangVien.trim();
    const hoTen = formData.hoTen.trim();

    if (modalMode === 'create' && !maGiangVien) {
      setFormError('Vui lòng nhập Mã giảng viên.');
      return;
    }
    if (!hoTen) {
      setFormError('Vui lòng nhập Họ và tên giảng viên.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        hoTen,
        ngaySinh: formData.ngaySinh.trim() || null,
        gioiTinh: formData.gioiTinh.trim() || null,
        hocVi: formData.hocVi.trim() || null,
        boMon: formData.boMon.trim() || null,
        email: formData.email.trim() || null,
        soDienThoai: formData.soDienThoai.trim() || null,
      };

      if (modalMode === 'create') {
        const res = await axiosClient.post('/academic/lecturers', {
          maGiangVien,
          ...payload,
        });
        setSuccessMsg(res.data?.message || `Đã thêm giảng viên ${maGiangVien}.`);
      } else {
        const res = await axiosClient.put(
          `/academic/lecturers/${encodeURIComponent(maGiangVien)}`,
          payload
        );
        setSuccessMsg(res.data?.message || `Đã cập nhật hồ sơ giảng viên ${maGiangVien}.`);
      }

      setModalOpen(false);
      await loadLecturers();
    } catch (err) {
      setFormError(err.response?.data?.message || 'Không thể lưu hồ sơ giảng viên.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError('');
    setSuccessMsg('');
    try {
      const res = await axiosClient.delete(
        `/academic/lecturers/${encodeURIComponent(deleteTarget.maGiangVien)}`
      );
      setSuccessMsg(
        res.data?.message || `Đã xóa hồ sơ giảng viên ${deleteTarget.maGiangVien}.`
      );
      setDeleteTarget(null);
      await loadLecturers();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          `Không thể xóa giảng viên ${deleteTarget.maGiangVien}.`
      );
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & KPI Row */}
      <div className="flex flex-col xl:flex-row xl:items-start xl:justify-between gap-5">
        <div>
          <h1 className="text-2xl font-semibold text-[#0F172A] tracking-tight">
            Quản lý Giảng viên
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Quản lý hồ sơ đội ngũ giảng viên, học vị, bộ môn công tác và trạng thái liên kết tài khoản.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 shrink-0">
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 min-w-[185px] flex items-center justify-between gap-3">
            <div>
              <span className="text-xs font-medium text-[#475569]">Tổng số giảng viên</span>
              <div className="text-2xl font-semibold text-[#0F172A] font-mono tabular-nums mt-1">
                {kpis.total}
              </div>
              <span className="text-[11px] text-[#64748B]">Hồ sơ giảng viên</span>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[#EFF6FF] text-[#1E3A8A] flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 min-w-[185px] flex items-center justify-between gap-3">
            <div>
              <span className="text-xs font-medium text-[#475569]">Đã cấp tài khoản</span>
              <div className="text-2xl font-semibold text-[#1E3A8A] font-mono tabular-nums mt-1">
                {kpis.linked}
              </div>
              <span className="text-[11px] text-[#64748B] font-mono tabular-nums">
                {kpis.total - kpis.linked} chưa liên kết
              </span>
            </div>
            <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <BookOpenCheck className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 min-w-[185px] flex items-center justify-between gap-3">
            <div>
              <span className="text-xs font-medium text-[#475569]">Bộ môn chuyên môn</span>
              <div className="text-2xl font-semibold text-[#0F172A] font-mono tabular-nums mt-1">
                {kpis.departments}
              </div>
              <span className="text-[11px] text-[#64748B]">Đơn vị chuyên môn</span>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[#F1F5F9] text-[#334155] flex items-center justify-center shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
          </div>
        </div>
      </div>

      {/* Feedback Alerts */}
      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm font-medium"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError('')}
            aria-label="Đóng thông báo lỗi"
            className="text-red-500 hover:text-red-700 p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 px-4 py-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium"
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMsg('')}
            aria-label="Đóng thông báo"
            className="text-emerald-600 hover:text-emerald-800 p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Table Card */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="p-4 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm theo Mã GV, họ tên, email, bộ môn..."
                className="w-full bg-white border border-[#E2E8F0] text-[#0F172A] placeholder:text-[#64748B] text-sm rounded-lg pl-9 pr-3 py-2 focus:outline-none focus:border-[#1E3A8A]"
              />
            </div>

            <select
              aria-label="Lọc theo bộ môn"
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              className="sm:w-60 bg-white border border-[#E2E8F0] text-[#0F172A] text-sm font-medium rounded-lg px-3 py-2 focus:outline-none focus:border-[#1E3A8A] cursor-pointer"
            >
              <option value="">Tất cả bộ môn</option>
              {departmentOptions.map((bm) => (
                <option key={bm} value={bm}>
                  {bm}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setDepartmentFilter('');
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-[#E2E8F0] text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] text-xs font-semibold transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Đặt lại</span>
            </button>
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#1E3A8A] hover:bg-[#00236F] text-white text-sm font-medium transition-colors cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm giảng viên mới</span>
          </button>
        </div>

        {loading ? (
          <div className="py-16 flex items-center justify-center gap-3 text-[#475569]">
            <div className="w-6 h-6 border-2 border-[#1E3A8A] border-t-transparent rounded-full animate-spin" />
            <span className="text-sm font-medium">Đang tải danh sách giảng viên...</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                    Mã GV
                  </th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider min-w-[180px]">
                    Họ và tên
                  </th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                    Học vị
                  </th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                    Bộ môn
                  </th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider min-w-[190px]">
                    Email &amp; SĐT
                  </th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                    Tài khoản
                  </th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-right whitespace-nowrap">
                    Thao tác
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] bg-white">
                {filteredLecturers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-sm text-[#64748B]">
                      Không tìm thấy giảng viên phù hợp.
                    </td>
                  </tr>
                ) : (
                  filteredLecturers.map((gv) => (
                    <tr key={gv.maGiangVien} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className="font-mono text-xs font-semibold text-[#1E3A8A] bg-[#EFF6FF] px-2 py-1 rounded">
                          {gv.maGiangVien}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="text-sm font-semibold text-[#0F172A]">{gv.hoTen}</div>
                        <div className="text-xs text-[#64748B] mt-0.5">
                          {gv.gioiTinh || '—'}
                          {gv.ngaySinh ? ` • ${formatDate(gv.ngaySinh)}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        {gv.hocVi ? (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#EFF6FF] text-[#1E3A8A] border border-[#BFDBFE] text-xs font-semibold">
                            {gv.hocVi}
                          </span>
                        ) : (
                          <span className="text-xs text-[#94A3B8]">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-sm text-[#334155] whitespace-nowrap">
                        {gv.boMon || '—'}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[#475569]">
                        <div>{gv.email || '—'}</div>
                        <div className="font-mono text-[#64748B] mt-0.5">
                          {gv.soDienThoai || '—'}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        {gv.maTaiKhoan ? (
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-xs font-semibold ${
                              gv.trangThaiTaiKhoan === 'BiKhoa'
                                ? 'bg-red-50 text-red-700 border-red-200'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                gv.trangThaiTaiKhoan === 'BiKhoa'
                                  ? 'bg-red-600'
                                  : 'bg-emerald-600'
                              }`}
                            />
                            {gv.tenDangNhap || gv.maTaiKhoan}
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full border bg-slate-100 text-slate-600 border-slate-200 text-xs font-medium">
                            Chưa cấp TK
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(gv)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-white border border-[#E2E8F0] text-[#334155] hover:bg-[#F1F5F9] text-xs font-semibold transition-colors cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Sửa</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(gv)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-red-50 border border-red-200 text-red-700 hover:bg-red-100 text-xs font-semibold transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Xóa</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Lecturer Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/40"
          role="dialog"
          aria-modal="true"
          aria-labelledby="lecturer-modal-title"
        >
          <div className="w-full max-w-xl bg-white border border-[#E2E8F0] rounded-lg shadow-[0_20px_25px_-5px_rgba(15,23,42,0.14)] overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E8F0]">
              <h3 id="lecturer-modal-title" className="text-[16px] font-semibold text-[#0F172A]">
                {modalMode === 'create'
                  ? 'Thêm hồ sơ giảng viên mới'
                  : `Cập nhật hồ sơ giảng viên (${formData.maGiangVien})`}
              </h3>
              <button
                type="button"
                onClick={closeModal}
                disabled={saving}
                aria-label="Đóng"
                className="p-1 rounded-md text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="p-5 space-y-4">
              {formError && (
                <div
                  role="alert"
                  className="flex items-center gap-2 px-3.5 py-2.5 rounded-md bg-red-50 border border-red-200 text-red-700 text-xs font-medium"
                >
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Mã giảng viên <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.maGiangVien}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, maGiangVien: e.target.value }))
                    }
                    disabled={modalMode === 'edit'}
                    placeholder="VD: GV010"
                    className="w-full px-3 py-2 text-sm font-mono border border-[#E2E8F0] rounded-md bg-white disabled:bg-[#F1F5F9] disabled:text-[#64748B] focus:outline-none focus:border-[#1E3A8A]"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Họ và tên <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.hoTen}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, hoTen: e.target.value }))
                    }
                    placeholder="TS. Nguyễn Văn B"
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white focus:outline-none focus:border-[#1E3A8A]"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Học vị
                  </label>
                  <input
                    type="text"
                    value={formData.hocVi}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, hocVi: e.target.value }))
                    }
                    placeholder="Tiến sĩ, Thạc sĩ, PGS.TS..."
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Bộ môn
                  </label>
                  <input
                    type="text"
                    value={formData.boMon}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, boMon: e.target.value }))
                    }
                    placeholder="VD: Khoa học máy tính"
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Ngày sinh
                  </label>
                  <input
                    type="date"
                    value={formData.ngaySinh}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, ngaySinh: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-[#E2E8F0] rounded-md bg-white focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Giới tính
                  </label>
                  <select
                    value={formData.gioiTinh}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, gioiTinh: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white focus:outline-none focus:border-[#1E3A8A]"
                  >
                    <option value="Nam">Nam</option>
                    <option value="Nữ">Nữ</option>
                    <option value="Khác">Khác</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, email: e.target.value }))
                    }
                    placeholder="gv@uniportal.edu.vn"
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Số điện thoại
                  </label>
                  <input
                    type="text"
                    value={formData.soDienThoai}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, soDienThoai: e.target.value }))
                    }
                    placeholder="0912345678"
                    className="w-full px-3 py-2 text-sm font-mono border border-[#E2E8F0] rounded-md bg-white focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={saving}
                  className="px-4 py-2 text-sm font-medium text-[#334155] bg-white border border-[#E2E8F0] rounded-md hover:bg-[#F1F5F9] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#1E3A8A] hover:bg-[#00236F] rounded-md disabled:opacity-60 cursor-pointer"
                >
                  {saving
                    ? 'Đang lưu...'
                    : modalMode === 'create'
                      ? 'Thêm giảng viên'
                      : 'Lưu thay đổi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        variant="danger"
        title="Xác nhận xóa hồ sơ giảng viên"
        message={
          deleteTarget
            ? `Bạn có chắc chắn muốn xóa hồ sơ giảng viên ${deleteTarget.hoTen} (${deleteTarget.maGiangVien})? Thao tác này sẽ bị từ chối nếu giảng viên đã liên kết tài khoản hoặc đang phụ trách lớp học phần / coi thi.`
            : ''
        }
        confirmText="Xóa hồ sơ"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => !deleting && setDeleteTarget(null)}
      />
    </div>
  );
}
