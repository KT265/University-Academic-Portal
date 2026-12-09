import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  BookOpen,
  Building2,
  CheckCircle2,
  Edit3,
  Eye,
  GraduationCap,
  Lock,
  Megaphone,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import ConfirmModal from '../../components/common/ConfirmModal';
import { formatDateTime } from '../../utils/formatters';

function getNotificationBadge(linhVuc) {
  switch (linhVuc) {
    case 'DaoTao':
      return {
        label: 'Thông báo Đào tạo',
        classes: 'bg-[#EFF6FF] text-[#1E3A8A] border-[#BFDBFE]',
      };
    case 'HocPhi':
      return {
        label: 'Thông báo Học phí',
        classes: 'bg-amber-50 text-amber-800 border-amber-200',
      };
    default:
      return {
        label: linhVuc || 'Cá nhân',
        classes: 'bg-slate-100 text-slate-700 border-slate-200',
      };
  }
}

export default function AcademicReportsNotificationsPage() {
  const [semesters, setSemesters] = useState([]);
  const [selectedSemester, setSelectedSemester] = useState('');
  const [reports, setReports] = useState(null);
  const [reportsLoading, setReportsLoading] = useState(true);

  const [notifications, setNotifications] = useState([]);
  const [notifLoading, setNotifLoading] = useState(true);
  const [notifFilter, setNotifFilter] = useState('ALL'); // 'ALL' | 'DaoTao' | 'HocPhi'
  const [notifSearch, setNotifSearch] = useState('');

  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Create / Edit / View Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState('create'); // 'create' | 'edit' | 'view'
  const [activeNotif, setActiveNotif] = useState(null);
  const [notifForm, setNotifForm] = useState({ tieuDe: '', noiDung: '' });
  const [modalErr, setModalErr] = useState('');
  const [savingNotif, setSavingNotif] = useState(false);

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadReports = useCallback(async (maHocKy = '') => {
    setReportsLoading(true);
    try {
      const params = maHocKy ? { maHocKy } : undefined;
      const res = await axiosClient.get('/academic/reports', { params });
      setReports(res.data || null);
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể tải báo cáo thống kê đào tạo.');
    } finally {
      setReportsLoading(false);
    }
  }, []);

  const loadNotifications = useCallback(async () => {
    setNotifLoading(true);
    try {
      const res = await axiosClient.get('/common/notifications');
      setNotifications(
        Array.isArray(res.data?.notifications) ? res.data.notifications : []
      );
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể tải danh sách thông báo.');
    } finally {
      setNotifLoading(false);
    }
  }, []);

  useEffect(() => {
    axiosClient
      .get('/academic/semesters')
      .then((res) => {
        const sems = Array.isArray(res.data?.semesters) ? res.data.semesters : [];
        setSemesters(sems);
      })
      .catch(() => {});

    loadReports('');
    loadNotifications();
  }, [loadReports, loadNotifications]);

  const handleSemesterChange = (val) => {
    setSelectedSemester(val);
    loadReports(val);
  };

  const reportKpis = useMemo(() => {
    const offerings = Array.isArray(reports?.enrollmentByOffering)
      ? reports.enrollmentByOffering
      : [];
    const sections = Array.isArray(reports?.enrollmentBySection)
      ? reports.enrollmentBySection
      : [];
    const gs = reports?.gradeSummary || {
      totalEnrollments: 0,
      dat: 0,
      thiLai: 0,
      hocLai: 0,
      chuaTongKet: 0,
    };

    const totalCurrentSlots = sections.reduce(
      (sum, s) => sum + Number(s.siSoHienTai || 0),
      0
    );
    const totalMaxSlots = sections.reduce(
      (sum, s) => sum + Number(s.siSoToiDa || 0),
      0
    );
    const passRate =
      gs.totalEnrollments > 0
        ? Math.round((gs.dat / gs.totalEnrollments) * 100)
        : 0;

    return {
      offeringsCount: offerings.length,
      sectionsCount: sections.length,
      totalCurrentSlots,
      totalMaxSlots,
      gradeSummary: gs,
      passRate,
    };
  }, [reports]);

  const filteredNotifications = useMemo(() => {
    const q = notifSearch.trim().toLowerCase();
    return notifications.filter((tb) => {
      const matchTab = notifFilter === 'ALL' || tb.linhVuc === notifFilter;
      const matchQuery =
        !q ||
        String(tb.maThongBao || '').toLowerCase().includes(q) ||
        String(tb.tieuDe || '').toLowerCase().includes(q) ||
        String(tb.noiDung || '').toLowerCase().includes(q);
      return matchTab && matchQuery;
    });
  }, [notifications, notifFilter, notifSearch]);

  useEffect(() => {
    if (!modalOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !savingNotif) setModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modalOpen, savingNotif]);

  const openCreateModal = () => {
    setModalMode('create');
    setActiveNotif(null);
    setNotifForm({ tieuDe: '', noiDung: '' });
    setModalErr('');
    setModalOpen(true);
  };

  const openEditModal = (tb) => {
    setModalMode('edit');
    setActiveNotif(tb);
    setNotifForm({ tieuDe: tb.tieuDe || '', noiDung: tb.noiDung || '' });
    setModalErr('');
    setModalOpen(true);
  };

  const openViewModal = (tb) => {
    setModalMode('view');
    setActiveNotif(tb);
    setNotifForm({ tieuDe: tb.tieuDe || '', noiDung: tb.noiDung || '' });
    setModalErr('');
    setModalOpen(true);
  };

  const handleSaveNotif = async (e) => {
    e.preventDefault();
    if (modalMode === 'view') {
      setModalOpen(false);
      return;
    }
    setModalErr('');
    setSuccessMsg('');
    const tieuDe = notifForm.tieuDe.trim();
    const noiDung = notifForm.noiDung.trim();
    if (!tieuDe || !noiDung) {
      setModalErr('Vui lòng nhập đầy đủ Tiêu đề và Nội dung thông báo.');
      return;
    }

    setSavingNotif(true);
    try {
      if (modalMode === 'create') {
        const res = await axiosClient.post('/academic/notifications', {
          tieuDe,
          noiDung,
          linhVuc: 'DaoTao',
        });
        setSuccessMsg(res.data?.message || 'Đăng thông báo đào tạo thành công.');
      } else if (activeNotif) {
        const res = await axiosClient.put(
          `/academic/notifications/${encodeURIComponent(activeNotif.maThongBao)}`,
          { tieuDe, noiDung, linhVuc: 'DaoTao' }
        );
        setSuccessMsg(res.data?.message || 'Cập nhật thông báo thành công.');
      }
      setModalOpen(false);
      await loadNotifications();
    } catch (err) {
      setModalErr(err.response?.data?.message || 'Không thể lưu thông báo.');
    } finally {
      setSavingNotif(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError('');
    setSuccessMsg('');
    try {
      const res = await axiosClient.delete(
        `/academic/notifications/${encodeURIComponent(deleteTarget.maThongBao)}`
      );
      setSuccessMsg(res.data?.message || `Đã xóa thông báo ${deleteTarget.maThongBao}.`);
      setDeleteTarget(null);
      await loadNotifications();
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể xóa thông báo.');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div>
        <h1 className="text-2xl font-semibold text-[#0F172A] tracking-tight">
          Thông báo &amp; Thống kê đào tạo
        </h1>
        <p className="text-sm text-[#475569] mt-1">
          Theo dõi số liệu tổng hợp đào tạo theo học kỳ và quản lý thông báo thuộc lĩnh vực Đào tạo.
        </p>
      </div>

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
            aria-label="Đóng"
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
            aria-label="Đóng"
            className="text-emerald-600 hover:text-emerald-800 p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Section 1: Thống kê đào tạo */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] text-[#1E3A8A] flex items-center justify-center">
              <BarChart3 className="w-4 h-4" />
            </div>
            <h2 className="text-lg font-semibold text-[#0F172A]">
              Thống kê, Báo cáo tổng hợp Đào tạo
            </h2>
          </div>

          <select
            aria-label="Chọn học kỳ thống kê"
            value={selectedSemester}
            onChange={(e) => handleSemesterChange(e.target.value)}
            className="sm:w-64 bg-white border border-[#E2E8F0] text-[#0F172A] text-sm font-medium rounded-lg px-3 py-2 focus:outline-none focus:border-[#1E3A8A] cursor-pointer"
          >
            <option value="">Tất cả học kỳ</option>
            {semesters.map((hk) => (
              <option key={hk.maHocKy} value={hk.maHocKy}>
                {hk.tenHocKy} ({hk.namHoc})
              </option>
            ))}
          </select>
        </div>

        {/* 4 KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 flex items-center justify-between gap-3">
            <div>
              <span className="text-xs font-medium text-[#475569]">Tổng học phần mở</span>
              <div className="text-2xl font-semibold text-[#0F172A] font-mono tabular-nums mt-1">
                {reportKpis.offeringsCount}
              </div>
              <span className="text-[11px] text-[#64748B]">Học phần trong kỳ</span>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[#EFF6FF] text-[#1E3A8A] flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 flex items-center justify-between gap-3">
            <div>
              <span className="text-xs font-medium text-[#475569]">Tổng lớp học phần</span>
              <div className="text-2xl font-semibold text-[#1E3A8A] font-mono tabular-nums mt-1">
                {reportKpis.sectionsCount}
              </div>
              <span className="text-[11px] text-[#64748B]">Lớp tổ chức giảng dạy</span>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[#F1F5F9] text-[#334155] flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 flex items-center justify-between gap-3">
            <div>
              <span className="text-xs font-medium text-[#475569]">
                Tổng lượt đăng ký / Sĩ số
              </span>
              <div className="text-2xl font-semibold text-[#0F172A] font-mono tabular-nums mt-1">
                {reportKpis.totalCurrentSlots} / {reportKpis.totalMaxSlots}
              </div>
              <span className="text-[11px] text-[#64748B] font-mono tabular-nums">
                {reportKpis.gradeSummary.totalEnrollments} ĐK hiệu lực
              </span>
            </div>
            <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 flex items-center justify-between gap-3">
            <div>
              <span className="text-xs font-medium text-[#475569]">
                Tỷ lệ Đạt / Chưa tổng kết
              </span>
              <div className="text-2xl font-semibold text-emerald-700 font-mono tabular-nums mt-1">
                {reportKpis.passRate}% Đạt
              </div>
              <span className="text-[11px] text-[#64748B] font-mono tabular-nums">
                {reportKpis.gradeSummary.dat} Đạt • {reportKpis.gradeSummary.chuaTongKet} Chưa TK
              </span>
            </div>
            <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
              <BarChart3 className="w-5 h-5" />
            </div>
          </div>
        </div>

        {/* Summary Tables */}
        {reportsLoading ? (
          <div className="bg-white border border-[#E2E8F0] rounded-lg py-10 flex items-center justify-center gap-3 text-[#475569]">
            <div className="w-5 h-5 border-2 border-[#1E3A8A] border-t-transparent rounded-full animate-spin" />
            <span className="text-sm">Đang tải số liệu thống kê...</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            {/* Enrollment by Offering */}
            <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
              <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#0F172A]">
                  Tổng hợp sĩ số theo Học phần
                </h3>
                <span className="font-mono text-xs text-[#64748B]">
                  {reports?.enrollmentByOffering?.length || 0} học phần
                </span>
              </div>
              <div className="overflow-x-auto max-h-72">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                      <th className="px-4 py-2.5 text-xs font-semibold uppercase">Mã HP</th>
                      <th className="px-4 py-2.5 text-xs font-semibold uppercase">Môn học</th>
                      <th className="px-4 py-2.5 text-xs font-semibold uppercase text-center">
                        Số lớp
                      </th>
                      <th className="px-4 py-2.5 text-xs font-semibold uppercase text-right">
                        Sĩ số ĐK
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] text-sm">
                    {!reports?.enrollmentByOffering ||
                    reports.enrollmentByOffering.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-8 text-center text-xs text-[#64748B]">
                          Không có dữ liệu học phần.
                        </td>
                      </tr>
                    ) : (
                      reports.enrollmentByOffering.map((row) => (
                        <tr key={row.maHocPhan} className="hover:bg-[#F8FAFC]">
                          <td className="px-4 py-2.5 font-mono text-xs font-semibold text-[#1E3A8A]">
                            {row.maHocPhan}
                          </td>
                          <td className="px-4 py-2.5 text-xs font-medium text-[#0F172A]">
                            {row.tenMonHoc}{' '}
                            <span className="text-[#64748B]">({row.tenHocKy})</span>
                          </td>
                          <td className="px-4 py-2.5 text-center font-mono text-xs tabular-nums">
                            {row.soLop}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono text-xs font-semibold tabular-nums">
                            {row.tongSiSoHienTai} / {row.tongSiSoToiDa}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Room Utilization */}
            <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
              <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[#1E3A8A]" />
                  <span>Tần suất sử dụng Phòng học</span>
                </h3>
                <span className="font-mono text-xs text-[#64748B]">
                  {reports?.roomUtilization?.length || 0} phòng
                </span>
              </div>
              <div className="overflow-x-auto max-h-72">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                      <th className="px-4 py-2.5 text-xs font-semibold uppercase">Mã phòng</th>
                      <th className="px-4 py-2.5 text-xs font-semibold uppercase">Tên phòng</th>
                      <th className="px-4 py-2.5 text-xs font-semibold uppercase text-center">
                        Sức chứa
                      </th>
                      <th className="px-4 py-2.5 text-xs font-semibold uppercase text-center">
                        Lịch học
                      </th>
                      <th className="px-4 py-2.5 text-xs font-semibold uppercase text-center">
                        Lịch thi
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] text-sm">
                    {!reports?.roomUtilization || reports.roomUtilization.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-xs text-[#64748B]">
                          Không có dữ liệu phòng học.
                        </td>
                      </tr>
                    ) : (
                      reports.roomUtilization.map((rm) => (
                        <tr key={rm.maPhongHoc} className="hover:bg-[#F8FAFC]">
                          <td className="px-4 py-2.5 font-mono text-xs font-semibold text-[#1E3A8A]">
                            {rm.maPhongHoc}
                          </td>
                          <td className="px-4 py-2.5 text-xs font-medium text-[#0F172A]">
                            {rm.tenPhong}
                          </td>
                          <td className="px-4 py-2.5 text-center font-mono text-xs tabular-nums">
                            {rm.sucChua}
                          </td>
                          <td className="px-4 py-2.5 text-center font-mono text-xs font-semibold text-[#1E3A8A] tabular-nums">
                            {rm.soLichHoc}
                          </td>
                          <td className="px-4 py-2.5 text-center font-mono text-xs font-semibold text-emerald-700 tabular-nums">
                            {rm.soLichThi}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Section 2: Quản lý Thông báo Đào tạo & Xem thông báo hệ thống */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Megaphone className="w-5 h-5 text-[#1E3A8A]" />
              <h2 className="text-base font-semibold text-[#0F172A]">
                Quản lý Thông báo Đào tạo &amp; Xem thông báo hệ thống
              </h2>
            </div>
            <p className="text-xs text-[#64748B] mt-1">
              Phòng Đào tạo chỉ được tạo, sửa, xóa Thông báo Đào tạo (DaoTao); Thông báo Học phí (HocPhi) của Phòng Tài chính chỉ có quyền Xem chi tiết.
            </p>
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#1E3A8A] hover:bg-[#00236F] text-white text-sm font-medium transition-colors cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Tạo thông báo đào tạo</span>
          </button>
        </div>

        {/* Filter Tabs & Search */}
        <div className="p-4 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { key: 'ALL', label: 'Tất cả' },
              { key: 'DaoTao', label: 'Thông báo Đào tạo (DaoTao)' },
              { key: 'HocPhi', label: 'Thông báo Học phí (HocPhi)' },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setNotifFilter(tab.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  notifFilter === tab.key
                    ? 'bg-[#1E3A8A] text-white'
                    : 'bg-white border border-[#E2E8F0] text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={notifSearch}
              onChange={(e) => setNotifSearch(e.target.value)}
              placeholder="Tìm theo mã TB, tiêu đề, nội dung..."
              className="w-full bg-white border border-[#E2E8F0] text-[#0F172A] placeholder:text-[#64748B] text-sm rounded-lg pl-9 pr-3 py-1.5 focus:outline-none focus:border-[#1E3A8A]"
            />
          </div>
        </div>

        {notifLoading ? (
          <div className="py-12 flex items-center justify-center gap-3 text-[#475569]">
            <div className="w-5 h-5 border-2 border-[#1E3A8A] border-t-transparent rounded-full animate-spin" />
            <span className="text-sm">Đang tải danh sách thông báo...</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                    Mã TB
                  </th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider min-w-[240px]">
                    Tiêu đề thông báo
                  </th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                    Lĩnh vực
                  </th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                    Người đăng / Đơn vị
                  </th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                    Ngày đăng
                  </th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-right whitespace-nowrap">
                    Thao tác
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] bg-white">
                {filteredNotifications.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-sm text-[#64748B]">
                      Không có thông báo nào phù hợp.
                    </td>
                  </tr>
                ) : (
                  filteredNotifications.map((tb) => {
                    const badge = getNotificationBadge(tb.linhVuc);
                    const isAcademicScope = tb.linhVuc === 'DaoTao';
                    return (
                      <tr key={tb.maThongBao} className="hover:bg-[#F8FAFC] transition-colors">
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span className="font-mono text-xs font-semibold text-[#1E3A8A] bg-[#EFF6FF] px-2 py-1 rounded">
                            {tb.maThongBao}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="text-sm font-semibold text-[#0F172A]">
                            {tb.tieuDe}
                          </div>
                          <div className="text-xs text-[#64748B] line-clamp-1 mt-0.5">
                            {tb.noiDung}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-xs font-semibold ${badge.classes}`}
                            >
                              {badge.label}
                            </span>
                            {!isAcademicScope && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[11px] font-medium">
                                <Lock className="w-3 h-3" />
                                Chỉ xem
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[#475569] whitespace-nowrap">
                          <div className="font-medium text-[#0F172A]">{tb.tenNguoiDang}</div>
                          <div className="text-[#64748B]">{tb.donViCongTac || '—'}</div>
                        </td>
                        <td className="px-4 py-3.5 font-mono text-xs text-[#475569] whitespace-nowrap tabular-nums">
                          {formatDateTime(tb.ngayDang)}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openViewModal(tb)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#EFF6FF] text-[#1E3A8A] hover:bg-[#DBEAFE] text-xs font-semibold transition-colors cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Xem chi tiết</span>
                            </button>
                            {isAcademicScope && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(tb)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-white border border-[#E2E8F0] text-[#334155] hover:bg-[#F1F5F9] text-xs font-semibold transition-colors cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                  <span>Sửa</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(tb)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-red-50 border border-red-200 text-red-700 hover:bg-red-100 text-xs font-semibold transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Xóa</span>
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Notification Create / Edit / View Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/40"
          role="dialog"
          aria-modal="true"
          aria-labelledby="notif-modal-title"
        >
          <div className="w-full max-w-lg bg-white border border-[#E2E8F0] rounded-lg shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E8F0]">
              <h3 id="notif-modal-title" className="text-[16px] font-semibold text-[#0F172A]">
                {modalMode === 'create'
                  ? 'Tạo thông báo đào tạo mới'
                  : modalMode === 'edit'
                    ? `Chỉnh sửa thông báo (${activeNotif?.maThongBao})`
                    : `Chi tiết thông báo (${activeNotif?.maThongBao})`}
              </h3>
              <button
                type="button"
                onClick={() => !savingNotif && setModalOpen(false)}
                aria-label="Đóng"
                className="p-1 rounded-md text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveNotif} className="p-5 space-y-4">
              {modalErr && (
                <div
                  role="alert"
                  className="flex items-center gap-2 px-3 py-2.5 rounded-md bg-red-50 border border-red-200 text-red-700 text-xs font-medium"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{modalErr}</span>
                </div>
              )}

              {modalMode === 'view' && activeNotif && (
                <div className="p-3 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] text-xs text-[#475569] flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Đăng bởi: <strong className="text-[#0F172A]">{activeNotif.tenNguoiDang}</strong>{' '}
                    ({activeNotif.donViCongTac || activeNotif.linhVuc})
                  </span>
                  <span className="font-mono">{formatDateTime(activeNotif.ngayDang)}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Tiêu đề thông báo {modalMode !== 'view' && <span className="text-red-600">*</span>}
                </label>
                <input
                  type="text"
                  value={notifForm.tieuDe}
                  onChange={(e) =>
                    setNotifForm((p) => ({ ...p, tieuDe: e.target.value }))
                  }
                  readOnly={modalMode === 'view'}
                  placeholder="Nhập tiêu đề thông báo đào tạo..."
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md read-only:bg-[#F8FAFC]"
                  required={modalMode !== 'view'}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Nội dung chi tiết {modalMode !== 'view' && <span className="text-red-600">*</span>}
                </label>
                <textarea
                  rows={5}
                  value={notifForm.noiDung}
                  onChange={(e) =>
                    setNotifForm((p) => ({ ...p, noiDung: e.target.value }))
                  }
                  readOnly={modalMode === 'view'}
                  placeholder="Nhập nội dung thông báo..."
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md read-only:bg-[#F8FAFC]"
                  required={modalMode !== 'view'}
                />
              </div>

              <div className="pt-3 border-t border-[#E2E8F0] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => !savingNotif && setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-[#334155] bg-white border border-[#E2E8F0] rounded-md hover:bg-[#F1F5F9] cursor-pointer"
                >
                  Đóng
                </button>
                {modalMode !== 'view' && (
                  <button
                    type="submit"
                    disabled={savingNotif}
                    className="px-4 py-2 text-sm font-medium text-white bg-[#1E3A8A] hover:bg-[#00236F] rounded-md disabled:opacity-60 cursor-pointer"
                  >
                    {savingNotif ? 'Đang lưu...' : 'Lưu thông báo'}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Notification Confirm */}
      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        variant="danger"
        title="Xác nhận xóa thông báo đào tạo"
        message={
          deleteTarget
            ? `Bạn có chắc chắn muốn xóa thông báo "${deleteTarget.tieuDe}" (${deleteTarget.maThongBao})?`
            : ''
        }
        confirmText="Xóa thông báo"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => !deleting && setDeleteTarget(null)}
      />
    </div>
  );
}
