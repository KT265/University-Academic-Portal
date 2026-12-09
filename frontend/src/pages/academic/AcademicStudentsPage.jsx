import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Award,
  BookOpen,
  CheckCircle2,
  Edit3,
  Eye,
  GraduationCap,
  Lock,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import ConfirmModal from '../../components/common/ConfirmModal';
import { formatDate } from '../../utils/formatters';

const INITIAL_FORM = {
  maSinhVien: '',
  hoTen: '',
  ngaySinh: '',
  gioiTinh: 'Nam',
  lopSinhHoat: '',
  email: '',
  soDienThoai: '',
  diaChi: '',
};

function getGradeBadge(trangThai) {
  switch (trangThai) {
    case 'Đạt':
      return {
        classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        dot: 'bg-emerald-600',
        label: 'Đạt',
      };
    case 'Thi lại':
      return {
        classes: 'bg-amber-50 text-amber-800 border-amber-200',
        dot: 'bg-amber-600',
        label: 'Thi lại',
      };
    case 'Học lại':
      return {
        classes: 'bg-red-50 text-red-700 border-red-200',
        dot: 'bg-red-600',
        label: 'Học lại',
      };
    default:
      return {
        classes: 'bg-slate-100 text-slate-700 border-slate-200',
        dot: 'bg-slate-500',
        label: trangThai || 'Chưa tổng kết',
      };
  }
}

function formatScore(val) {
  if (val === null || val === undefined || val === '') return '—';
  const num = Number(val);
  if (Number.isNaN(num)) return '—';
  return num.toFixed(2);
}

export default function AcademicStudentsPage() {
  const [activeTab, setActiveTab] = useState('list'); // 'list' | 'grades'

  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [classFilter, setClassFilter] = useState('');

  // Create / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState('create'); // 'create' | 'edit'
  const [formData, setFormData] = useState(INITIAL_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Delete Confirm
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // Read-only Grades lookup
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [gradeSearchInput, setGradeSearchInput] = useState('');
  const [gradeLoading, setGradeLoading] = useState(false);
  const [gradeError, setGradeError] = useState('');
  const [gradeReport, setGradeReport] = useState(null);

  const loadStudents = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await axiosClient.get('/academic/students');
      const list = Array.isArray(res.data?.students) ? res.data.students : [];
      setStudents(list);
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể tải danh sách sinh viên.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStudents();
  }, [loadStudents]);

  const classOptions = useMemo(() => {
    const set = new Set();
    for (const s of students) {
      if (s.lopSinhHoat) set.add(s.lopSinhHoat);
    }
    return Array.from(set).sort();
  }, [students]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students.filter((sv) => {
      const matchClass = !classFilter || sv.lopSinhHoat === classFilter;
      const matchSearch =
        !q ||
        String(sv.maSinhVien || '').toLowerCase().includes(q) ||
        String(sv.hoTen || '').toLowerCase().includes(q) ||
        String(sv.email || '').toLowerCase().includes(q) ||
        String(sv.lopSinhHoat || '').toLowerCase().includes(q);
      return matchClass && matchSearch;
    });
  }, [students, searchQuery, classFilter]);

  const kpis = useMemo(() => {
    const total = students.length;
    const linked = students.filter((s) => s.maTaiKhoan !== null && s.maTaiKhoan !== undefined).length;
    const classesCount = classOptions.length;
    return { total, linked, classesCount };
  }, [students, classOptions]);

  const openCreateModal = () => {
    setModalMode('create');
    setFormData(INITIAL_FORM);
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (sv) => {
    setModalMode('edit');
    setFormData({
      maSinhVien: sv.maSinhVien || '',
      hoTen: sv.hoTen || '',
      ngaySinh: sv.ngaySinh || '',
      gioiTinh: sv.gioiTinh || 'Nam',
      lopSinhHoat: sv.lopSinhHoat || '',
      email: sv.email || '',
      soDienThoai: sv.soDienThoai || '',
      diaChi: sv.diaChi || '',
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

    const maSinhVien = formData.maSinhVien.trim();
    const hoTen = formData.hoTen.trim();

    if (modalMode === 'create' && !maSinhVien) {
      setFormError('Vui lòng nhập Mã sinh viên.');
      return;
    }
    if (!hoTen) {
      setFormError('Vui lòng nhập Họ và tên sinh viên.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        hoTen,
        ngaySinh: formData.ngaySinh.trim() || null,
        gioiTinh: formData.gioiTinh.trim() || null,
        lopSinhHoat: formData.lopSinhHoat.trim() || null,
        email: formData.email.trim() || null,
        soDienThoai: formData.soDienThoai.trim() || null,
        diaChi: formData.diaChi.trim() || null,
      };

      if (modalMode === 'create') {
        const res = await axiosClient.post('/academic/students', {
          maSinhVien,
          ...payload,
        });
        setSuccessMsg(res.data?.message || `Đã thêm sinh viên ${maSinhVien}.`);
      } else {
        const res = await axiosClient.put(
          `/academic/students/${encodeURIComponent(maSinhVien)}`,
          payload
        );
        setSuccessMsg(res.data?.message || `Đã cập nhật hồ sơ sinh viên ${maSinhVien}.`);
      }

      setModalOpen(false);
      await loadStudents();
    } catch (err) {
      setFormError(err.response?.data?.message || 'Không thể lưu hồ sơ sinh viên.');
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
        `/academic/students/${encodeURIComponent(deleteTarget.maSinhVien)}`
      );
      setSuccessMsg(
        res.data?.message || `Đã xóa hồ sơ sinh viên ${deleteTarget.maSinhVien}.`
      );
      setDeleteTarget(null);
      if (selectedStudentId === deleteTarget.maSinhVien) {
        setSelectedStudentId('');
        setGradeReport(null);
      }
      await loadStudents();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          `Không thể xóa sinh viên ${deleteTarget.maSinhVien}.`
      );
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const loadStudentGrades = useCallback(async (maSV) => {
    const id = String(maSV || '').trim();
    if (!id) return;
    setSelectedStudentId(id);
    setGradeSearchInput(id);
    setGradeLoading(true);
    setGradeError('');
    try {
      const res = await axiosClient.get(
        `/academic/students/${encodeURIComponent(id)}/grades`
      );
      setGradeReport(res.data || null);
    } catch (err) {
      setGradeReport(null);
      setGradeError(
        err.response?.data?.message || `Không thể tải kết quả học tập của sinh viên ${id}.`
      );
    } finally {
      setGradeLoading(false);
    }
  }, []);

  const handleViewStudentGrades = (maSV) => {
    setActiveTab('grades');
    loadStudentGrades(maSV);
  };

  const handleGradeLookupSubmit = (e) => {
    e.preventDefault();
    if (!gradeSearchInput.trim()) {
      setGradeError('Vui lòng nhập hoặc chọn Mã sinh viên để tra cứu.');
      return;
    }
    loadStudentGrades(gradeSearchInput.trim());
  };

  return (
    <div className="space-y-6">
      {/* Header & KPI Row */}
      <div className="flex flex-col xl:flex-row xl:items-start xl:justify-between gap-5">
        <div>
          <h1 className="text-2xl font-semibold text-[#0F172A] tracking-tight">
            Quản lý Sinh viên &amp; Kết quả học tập
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Quản lý hồ sơ sinh viên và tra cứu tiến độ tích lũy ở chế độ chỉ đọc (không chỉnh sửa điểm).
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 shrink-0">
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 min-w-[185px] flex items-center justify-between gap-3">
            <div>
              <span className="text-xs font-medium text-[#475569]">Tổng số sinh viên</span>
              <div className="text-2xl font-semibold text-[#0F172A] font-mono tabular-nums mt-1">
                {kpis.total}
              </div>
              <span className="text-[11px] text-[#64748B]">Hồ sơ trong hệ thống</span>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[#EFF6FF] text-[#1E3A8A] flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 min-w-[185px] flex items-center justify-between gap-3">
            <div>
              <span className="text-xs font-medium text-[#475569]">Đã liên kết tài khoản</span>
              <div className="text-2xl font-semibold text-[#1E3A8A] font-mono tabular-nums mt-1">
                {kpis.linked}
              </div>
              <span className="text-[11px] text-[#64748B] font-mono tabular-nums">
                {kpis.total > 0 ? Math.round((kpis.linked / kpis.total) * 100) : 0}% đã cấp TK
              </span>
            </div>
            <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 min-w-[185px] flex items-center justify-between gap-3">
            <div>
              <span className="text-xs font-medium text-[#475569]">Lớp sinh hoạt</span>
              <div className="text-2xl font-semibold text-[#0F172A] font-mono tabular-nums mt-1">
                {kpis.classesCount}
              </div>
              <span className="text-[11px] text-[#64748B]">Lớp đang quản lý</span>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[#F1F5F9] text-[#334155] flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5" />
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

      {/* Main Card with 2 Tabs */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="flex flex-wrap items-center justify-between border-b border-[#E2E8F0] px-4 gap-4">
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => setActiveTab('list')}
              className={`relative h-[46px] inline-flex items-center gap-2 text-sm font-semibold transition-colors cursor-pointer ${
                activeTab === 'list'
                  ? 'text-[#1E3A8A]'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Danh sách Sinh viên</span>
              {activeTab === 'list' && (
                <span className="absolute left-0 right-0 bottom-0 h-[2px] bg-[#1E3A8A]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('grades')}
              className={`relative h-[46px] inline-flex items-center gap-2 text-sm font-semibold transition-colors cursor-pointer ${
                activeTab === 'grades'
                  ? 'text-[#1E3A8A]'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <Award className="w-4 h-4" />
              <span>Tra cứu Kết quả học tập &amp; Tín chỉ tích lũy</span>
              {activeTab === 'grades' && (
                <span className="absolute left-0 right-0 bottom-0 h-[2px] bg-[#1E3A8A]" />
              )}
            </button>
          </div>

          {activeTab === 'list' && (
            <button
              type="button"
              onClick={openCreateModal}
              className="my-2 inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#1E3A8A] hover:bg-[#00236F] text-white text-sm font-medium transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Thêm sinh viên mới</span>
            </button>
          )}
        </div>

        {activeTab === 'list' ? (
          <div>
            {/* Filter Bar */}
            <div className="p-4 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Tìm kiếm theo Mã SV, họ tên, email..."
                    className="w-full bg-white border border-[#E2E8F0] text-[#0F172A] placeholder:text-[#64748B] text-sm rounded-lg pl-9 pr-3 py-2 focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>

                <select
                  aria-label="Lọc theo lớp sinh hoạt"
                  value={classFilter}
                  onChange={(e) => setClassFilter(e.target.value)}
                  className="sm:w-56 bg-white border border-[#E2E8F0] text-[#0F172A] text-sm font-medium rounded-lg px-3 py-2 focus:outline-none focus:border-[#1E3A8A] cursor-pointer"
                >
                  <option value="">Tất cả lớp sinh hoạt</option>
                  {classOptions.map((lop) => (
                    <option key={lop} value={lop}>
                      {lop}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setClassFilter('');
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-[#E2E8F0] text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] text-xs font-semibold transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Đặt lại</span>
              </button>
            </div>

            {/* Students Table */}
            {loading ? (
              <div className="py-16 flex items-center justify-center gap-3 text-[#475569]">
                <div className="w-6 h-6 border-2 border-[#1E3A8A] border-t-transparent rounded-full animate-spin" />
                <span className="text-sm font-medium">Đang tải danh sách sinh viên...</span>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                      <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                        Mã SV
                      </th>
                      <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider min-w-[170px]">
                        Họ và tên
                      </th>
                      <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                        Ngày sinh
                      </th>
                      <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                        Giới tính
                      </th>
                      <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                        Lớp sinh hoạt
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
                    {filteredStudents.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-12 text-center text-sm text-[#64748B]">
                          Không tìm thấy sinh viên phù hợp.
                        </td>
                      </tr>
                    ) : (
                      filteredStudents.map((sv) => (
                        <tr key={sv.maSinhVien} className="hover:bg-[#F8FAFC] transition-colors">
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <span className="font-mono text-xs font-semibold text-[#1E3A8A] bg-[#EFF6FF] px-2 py-1 rounded">
                              {sv.maSinhVien}
                            </span>
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="text-sm font-semibold text-[#0F172A]">{sv.hoTen}</div>
                            {sv.diaChi && (
                              <div className="text-xs text-[#64748B] truncate max-w-[220px]">
                                {sv.diaChi}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3.5 font-mono text-xs text-[#475569] whitespace-nowrap tabular-nums">
                            {formatDate(sv.ngaySinh)}
                          </td>
                          <td className="px-4 py-3.5 text-sm text-[#475569] whitespace-nowrap">
                            {sv.gioiTinh || '—'}
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            {sv.lopSinhHoat ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-xs font-medium">
                                {sv.lopSinhHoat}
                              </span>
                            ) : (
                              <span className="text-xs text-[#94A3B8]">—</span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-xs text-[#475569]">
                            <div>{sv.email || '—'}</div>
                            <div className="font-mono text-[#64748B] mt-0.5">
                              {sv.soDienThoai || '—'}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            {sv.maTaiKhoan ? (
                              <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-xs font-semibold ${
                                  sv.trangThaiTaiKhoan === 'BiKhoa'
                                    ? 'bg-red-50 text-red-700 border-red-200'
                                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                }`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    sv.trangThaiTaiKhoan === 'BiKhoa'
                                      ? 'bg-red-600'
                                      : 'bg-emerald-600'
                                  }`}
                                />
                                {sv.tenDangNhap || sv.maTaiKhoan}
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
                                onClick={() => handleViewStudentGrades(sv.maSinhVien)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#EFF6FF] text-[#1E3A8A] hover:bg-[#DBEAFE] text-xs font-semibold transition-colors cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>Xem bảng điểm</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditModal(sv)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-white border border-[#E2E8F0] text-[#334155] hover:bg-[#F1F5F9] text-xs font-semibold transition-colors cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>Sửa</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(sv)}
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
        ) : (
          /* Tab 2: Read-Only Student Grades & Credits */
          <div className="p-5 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-4 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
              <form
                onSubmit={handleGradeLookupSubmit}
                className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1"
              >
                <div className="relative flex-1 max-w-xs">
                  <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={gradeSearchInput}
                    onChange={(e) => setGradeSearchInput(e.target.value)}
                    placeholder="Nhập Mã SV (VD: SV20230145)..."
                    aria-label="Mã sinh viên cần tra cứu điểm"
                    className="w-full bg-white border border-[#E2E8F0] text-[#0F172A] font-mono text-sm rounded-lg pl-9 pr-3 py-2 focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>
                <select
                  aria-label="Chọn nhanh sinh viên"
                  value={selectedStudentId}
                  onChange={(e) => {
                    if (e.target.value) loadStudentGrades(e.target.value);
                  }}
                  className="sm:w-64 bg-white border border-[#E2E8F0] text-[#0F172A] text-sm rounded-lg px-3 py-2 focus:outline-none focus:border-[#1E3A8A] cursor-pointer"
                >
                  <option value="">-- Chọn nhanh sinh viên --</option>
                  {students.map((s) => (
                    <option key={s.maSinhVien} value={s.maSinhVien}>
                      {s.maSinhVien} — {s.hoTen}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#1E3A8A] hover:bg-[#00236F] text-white text-sm font-medium transition-colors cursor-pointer shrink-0"
                >
                  Tra cứu điểm
                </button>
              </form>

              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold shrink-0">
                <Lock className="w-3.5 h-3.5" />
                <span>Chế độ chỉ đọc (Không có quyền nhập hoặc sửa điểm)</span>
              </span>
            </div>

            {gradeError && (
              <div
                role="alert"
                className="flex items-center gap-2.5 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm font-medium"
              >
                <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
                <span>{gradeError}</span>
              </div>
            )}

            {gradeLoading ? (
              <div className="py-12 flex items-center justify-center gap-3 text-[#475569]">
                <div className="w-6 h-6 border-2 border-[#1E3A8A] border-t-transparent rounded-full animate-spin" />
                <span className="text-sm font-medium">Đang tải bảng điểm sinh viên...</span>
              </div>
            ) : !gradeReport ? (
              <div className="py-14 text-center border border-dashed border-[#CBD5E1] rounded-lg bg-[#F8FAFC]">
                <BookOpen className="w-9 h-9 text-[#94A3B8] mx-auto mb-2" />
                <p className="text-sm font-medium text-[#334155]">
                  Chưa chọn sinh viên để tra cứu kết quả học tập
                </p>
                <p className="text-xs text-[#64748B] mt-1">
                  Nhập Mã sinh viên hoặc chọn từ danh sách để xem tín chỉ tích lũy và điểm chi tiết.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                {/* Student Summary + Read-only KPIs */}
                <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
                  <div className="lg:col-span-1 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-4">
                    <div className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                      Sinh viên
                    </div>
                    <div className="text-base font-semibold text-[#0F172A] mt-1">
                      {gradeReport.sinhVien?.hoTen || '—'}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 mt-1.5">
                      <span className="font-mono text-xs font-semibold text-[#1E3A8A] bg-[#EFF6FF] px-2 py-0.5 rounded">
                        {gradeReport.maSinhVien || gradeReport.sinhVien?.maSinhVien}
                      </span>
                      {gradeReport.sinhVien?.lopSinhHoat && (
                        <span className="font-mono text-xs text-[#475569]">
                          {gradeReport.sinhVien.lopSinhHoat}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="bg-white border border-[#E2E8F0] rounded-lg p-4">
                    <div className="text-xs font-medium text-[#475569]">Tín chỉ tích lũy</div>
                    <div className="text-2xl font-semibold text-[#0F172A] font-mono tabular-nums mt-1">
                      {Number(gradeReport.soTinChiTichLuy ?? 0)} TC
                    </div>
                    <div className="text-[11px] text-[#64748B] mt-0.5">
                      Tổng tín chỉ các môn đạt
                    </div>
                  </div>

                  <div className="bg-white border border-[#E2E8F0] rounded-lg p-4">
                    <div className="text-xs font-medium text-[#475569]">GPA tích lũy (Hệ 10)</div>
                    <div className="text-2xl font-semibold text-[#1E3A8A] font-mono tabular-nums mt-1">
                      {Number(gradeReport.gpa ?? 0).toFixed(2)}
                    </div>
                    <div className="text-[11px] text-[#64748B] mt-0.5">Thang điểm 10</div>
                  </div>

                  <div className="bg-white border border-[#E2E8F0] rounded-lg p-4">
                    <div className="text-xs font-medium text-[#475569]">GPA tích lũy (Hệ 4)</div>
                    <div className="text-2xl font-semibold text-emerald-700 font-mono tabular-nums mt-1">
                      {Number(gradeReport.gpaHe4 ?? 0).toFixed(2)}
                    </div>
                    <div className="text-[11px] text-[#64748B] mt-0.5">Thang điểm 4.00</div>
                  </div>
                </div>

                {/* Semester Breakdown */}
                {Array.isArray(gradeReport.hocKy) && gradeReport.hocKy.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {gradeReport.hocKy.map((hk) => (
                      <div
                        key={hk.maHocKy}
                        className="p-3.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between gap-3"
                      >
                        <div>
                          <div className="text-sm font-semibold text-[#0F172A]">
                            {hk.tenHocKy} ({hk.namHoc})
                          </div>
                          <div className="text-xs text-[#64748B] font-mono mt-0.5 tabular-nums">
                            Đạt {hk.soTinChiDat} / {hk.soTinChiDangKy} TC
                          </div>
                        </div>
                        <div className="text-right font-mono tabular-nums">
                          <div className="text-xs font-semibold text-[#1E3A8A]">
                            Hệ 4: {Number(hk.gpaHe4 ?? 0).toFixed(2)}
                          </div>
                          <div className="text-[11px] text-[#475569]">
                            Hệ 10: {Number(hk.gpa ?? 0).toFixed(2)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Read-Only Course Grades Table */}
                <div className="overflow-x-auto border border-[#E2E8F0] rounded-lg">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                        <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                          Học kỳ
                        </th>
                        <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                          Mã môn / LHP
                        </th>
                        <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider min-w-[180px]">
                          Tên học phần
                        </th>
                        <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-center whitespace-nowrap">
                          TC
                        </th>
                        <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-right whitespace-nowrap">
                          Điểm CC
                        </th>
                        <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-right whitespace-nowrap">
                          Điểm GK
                        </th>
                        <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-right whitespace-nowrap">
                          Điểm CK
                        </th>
                        <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-right whitespace-nowrap">
                          Điểm tổng kết
                        </th>
                        <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                          Trạng thái
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] bg-white">
                      {!Array.isArray(gradeReport.danhSachDiem) ||
                      gradeReport.danhSachDiem.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="py-10 text-center text-sm text-[#64748B]">
                            Sinh viên chưa có dữ liệu điểm học phần.
                          </td>
                        </tr>
                      ) : (
                        gradeReport.danhSachDiem.map((item) => {
                          const badge = getGradeBadge(item.trangThai);
                          return (
                            <tr
                              key={item.maDangKy || item.maLopHocPhan}
                              className="hover:bg-[#F8FAFC] transition-colors"
                            >
                              <td className="px-4 py-3 text-xs text-[#475569] whitespace-nowrap">
                                {item.tenHocKy} ({item.namHoc})
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap">
                                <span className="font-mono text-xs font-semibold text-[#1E3A8A] bg-[#EFF6FF] px-2 py-0.5 rounded">
                                  {item.maMonHoc}
                                </span>
                                <div className="font-mono text-[11px] text-[#64748B] mt-0.5">
                                  {item.maLopHocPhan}
                                </div>
                              </td>
                              <td className="px-4 py-3 text-sm font-medium text-[#0F172A]">
                                {item.tenMonHoc}
                              </td>
                              <td className="px-4 py-3 text-center font-mono text-sm text-[#0F172A] tabular-nums">
                                {item.soTinChi}
                              </td>
                              <td className="px-4 py-3 text-right font-mono text-sm text-[#0F172A] tabular-nums">
                                {formatScore(item.thanhPhan?.CC)}
                              </td>
                              <td className="px-4 py-3 text-right font-mono text-sm text-[#0F172A] tabular-nums">
                                {formatScore(item.thanhPhan?.GK)}
                              </td>
                              <td className="px-4 py-3 text-right font-mono text-sm text-[#0F172A] tabular-nums">
                                {formatScore(item.thanhPhan?.CK)}
                              </td>
                              <td className="px-4 py-3 text-right font-mono text-sm font-bold text-[#0F172A] tabular-nums">
                                {formatScore(item.diemTongKet)}
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-xs font-semibold ${badge.classes}`}
                                >
                                  <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
                                  {badge.label}
                                </span>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Create / Edit Student Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/40"
          role="dialog"
          aria-modal="true"
          aria-labelledby="student-modal-title"
        >
          <div className="w-full max-w-xl bg-white border border-[#E2E8F0] rounded-lg shadow-[0_20px_25px_-5px_rgba(15,23,42,0.14)] overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E8F0]">
              <h3 id="student-modal-title" className="text-[16px] font-semibold text-[#0F172A]">
                {modalMode === 'create'
                  ? 'Thêm hồ sơ sinh viên mới'
                  : `Cập nhật hồ sơ sinh viên (${formData.maSinhVien})`}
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
                    Mã sinh viên <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.maSinhVien}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, maSinhVien: e.target.value }))
                    }
                    disabled={modalMode === 'edit'}
                    placeholder="VD: SV20230300"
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
                    placeholder="Nguyễn Văn A"
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white focus:outline-none focus:border-[#1E3A8A]"
                    required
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
                    Lớp sinh hoạt
                  </label>
                  <input
                    type="text"
                    value={formData.lopSinhHoat}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, lopSinhHoat: e.target.value }))
                    }
                    placeholder="VD: K68-CNTT1"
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

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, email: e.target.value }))
                    }
                    placeholder="sv@uniportal.edu.vn"
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Địa chỉ
                  </label>
                  <input
                    type="text"
                    value={formData.diaChi}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, diaChi: e.target.value }))
                    }
                    placeholder="Địa chỉ thường trú / liên hệ"
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white focus:outline-none focus:border-[#1E3A8A]"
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
                      ? 'Thêm sinh viên'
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
        title="Xác nhận xóa hồ sơ sinh viên"
        message={
          deleteTarget
            ? `Bạn có chắc chắn muốn xóa hồ sơ sinh viên ${deleteTarget.hoTen} (${deleteTarget.maSinhVien})? Thao tác này sẽ bị từ chối nếu sinh viên đã liên kết tài khoản, có đăng ký học phần hoặc khoản thu.`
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
