import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  ListPlus,
  Search,
  X,
} from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import ConfirmModal from '../../components/common/ConfirmModal';
import { formatDate, formatDateTime } from '../../utils/formatters';

function formatThu(thu) {
  const num = Number(thu);
  if (num === 8 || num === 1) return 'Chủ nhật';
  return `Thứ ${num}`;
}

function formatHinhThuc(hinhThuc) {
  switch (hinhThuc) {
    case 'TuDangKy':
      return 'Tự đăng ký';
    case 'DangKyBoSung':
      return 'Đăng ký bổ sung';
    case 'EpCung':
      return 'Ép cứng';
    default:
      return hinhThuc || '—';
  }
}

function formatRegistrationStatus(trangThai) {
  switch (trangThai) {
    case 'ConHieuLuc':
      return 'Còn hiệu lực';
    case 'DaHuy':
      return 'Đã hủy';
    default:
      return trangThai || '—';
  }
}

function renderScheduleItems(lichHoc) {
  if (!Array.isArray(lichHoc) || lichHoc.length === 0) {
    return <span className="text-xs text-[#64748B]">Chưa xếp lịch</span>;
  }
  return (
    <div className="space-y-1">
      {lichHoc.map((item) => (
        <div
          key={item.maLichHoc || `${item.thu}-${item.tietBatDau}-${item.maPhongHoc}`}
          className="text-xs text-[#0F172A] whitespace-nowrap"
        >
          <span className="font-medium">{formatThu(item.thu)}</span>{' '}
          <span className="text-[#475569]">
            (Tiết {item.tietBatDau}–{item.tietKetThuc})
          </span>{' '}
          •{' '}
          <span className="font-mono text-[#1E3A8A]">
            {item.tenPhong || item.maPhongHoc}
          </span>
        </div>
      ))}
    </div>
  );
}

export default function CourseRegistrationPage() {
  const [hocKy, setHocKy] = useState(null);
  const [thoiHanDangKy, setThoiHanDangKy] = useState(null);
  const [courses, setCourses] = useState([]);
  const [registrations, setRegistrations] = useState([]);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [submittingId, setSubmittingId] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [coursesRes, regRes] = await Promise.all([
        axiosClient.get('/student/courses'),
        axiosClient.get('/student/registrations'),
      ]);

      const currentHocKy = coursesRes.data?.hocKy || null;
      const allRegistrations = Array.isArray(regRes.data?.registrations)
        ? regRes.data.registrations
        : [];
      const currentRegistrations = currentHocKy?.maHocKy
        ? allRegistrations.filter((reg) => reg.maHocKy === currentHocKy.maHocKy)
        : allRegistrations;

      setHocKy(currentHocKy);
      setThoiHanDangKy(coursesRes.data?.thoiHanDangKy || null);
      setCourses(Array.isArray(coursesRes.data?.courses) ? coursesRes.data.courses : []);
      setRegistrations(currentRegistrations);
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err.response?.data?.message || 'Không thể tải dữ liệu đăng ký học phần.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const totalCredits = useMemo(
    () => registrations.reduce((sum, item) => sum + Number(item.soTinChi || 0), 0),
    [registrations]
  );

  const filteredCourses = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return courses.filter((course) => {
      const matchesQuery =
        !query ||
        String(course.maLopHocPhan || '').toLowerCase().includes(query) ||
        String(course.maMonHoc || '').toLowerCase().includes(query) ||
        String(course.tenMonHoc || '').toLowerCase().includes(query) ||
        String(course.tenGiangVien || '').toLowerCase().includes(query);

      if (!matchesQuery) return false;

      if (statusFilter === 'valid') return Boolean(course.coTheDangKy);
      if (statusFilter === 'invalid') return !course.daDangKy && !course.coTheDangKy;
      if (statusFilter === 'registered') return Boolean(course.daDangKy);
      return true;
    });
  }, [courses, searchQuery, statusFilter]);

  const handleRegister = async (course) => {
    setFeedback(null);
    setSubmittingId(course.maLopHocPhan);
    try {
      const res = await axiosClient.post('/student/registrations', {
        maLopHocPhan: course.maLopHocPhan,
      });
      setFeedback({
        type: 'success',
        message:
          res.data?.message ||
          `Đăng ký học phần ${course.maLopHocPhan} (${course.tenMonHoc}) thành công.`,
      });
      await loadData();
    } catch (err) {
      const data = err.response?.data;
      let detail = data?.message || 'Không thể đăng ký lớp học phần.';
      if (Array.isArray(data?.conflicts) && data.conflicts.length > 0) {
        const conflictCodes = data.conflicts
          .map((c) => `${c.maLopHocPhan} (${formatThu(c.thu)} Tiết ${c.tietBatDau}–${c.tietKetThuc})`)
          .join(', ');
        detail = `${detail}: ${conflictCodes}`;
      }
      setFeedback({
        type: 'error',
        message: detail,
      });
    } finally {
      setSubmittingId(null);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    setFeedback(null);
    try {
      const res = await axiosClient.delete(
        `/student/registrations/${encodeURIComponent(cancelTarget.maLopHocPhan)}`
      );
      setFeedback({
        type: 'success',
        message:
          res.data?.message ||
          `Hủy đăng ký lớp học phần ${cancelTarget.maLopHocPhan} thành công.`,
      });
      setCancelTarget(null);
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err.response?.data?.message ||
          'Không thể hủy đăng ký lớp học phần.',
      });
      setCancelTarget(null);
    } finally {
      setCancelling(false);
    }
  };

  const renderDeadlineBanner = () => {
    if (!thoiHanDangKy) return null;

    const { configured, isOpen, isBeforeStart, isExpired, deadline } = thoiHanDangKy;
    const windowText =
      deadline?.batDau && deadline?.ketThuc
        ? `${formatDateTime(deadline.batDau)} – ${formatDateTime(deadline.ketThuc)}`
        : 'Chưa thiết lập mốc thời gian';

    if (configured && isOpen) {
      return (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900">
          <div className="flex items-center gap-2.5">
            <CalendarClock className="w-5 h-5 text-emerald-600 shrink-0" />
            <div>
              <span className="text-sm font-semibold">
                THOIHANHOCKY: Đang mở đăng ký học phần
              </span>
              <span className="text-xs text-emerald-700 block sm:inline sm:ml-2">
                ({windowText})
              </span>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-semibold w-fit">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
            Trong thời hạn
          </span>
        </div>
      );
    }

    let statusTitle = 'Chưa cấu hình thời hạn đăng ký học phần';
    if (configured && isBeforeStart) {
      statusTitle = 'Chưa đến thời hạn đăng ký học phần';
    } else if (configured && isExpired) {
      statusTitle = 'Đã hết thời hạn đăng ký học phần';
    }

    return (
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
        <div className="flex items-center gap-2.5">
          <Clock className="w-5 h-5 text-amber-600 shrink-0" />
          <div>
            <span className="text-sm font-semibold">
              THOIHANHOCKY: {statusTitle}
            </span>
            <span className="text-xs text-amber-800 block sm:inline sm:ml-2">
              ({windowText})
            </span>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-semibold w-fit">
          Ngoài thời hạn
        </span>
      </div>
    );
  };

  if (loading && courses.length === 0 && registrations.length === 0) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="flex items-center gap-3 text-[#475569]">
          <div className="w-6 h-6 border-2 border-[#1E3A8A] border-t-transparent rounded-full animate-spin" />
          <span className="text-sm font-medium">Đang tải danh sách lớp học phần...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header & Semester Badges */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#0F172A] tracking-tight">
            Đăng ký &amp; Hủy học phần
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Kiểm tra điều kiện tiên quyết, sĩ số và trùng lịch học trước khi xác nhận đăng ký.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {hocKy && (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white border border-[#E2E8F0]">
              <CalendarClock className="w-4 h-4 text-[#1E3A8A]" />
              <span className="text-xs font-medium text-[#475569]">Học kỳ:</span>
              <span className="text-xs font-semibold text-[#0F172A]">
                {hocKy.tenHocKy} • {hocKy.namHoc}
              </span>
            </div>
          )}

          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white border border-[#E2E8F0]">
            <BookOpen className="w-4 h-4 text-[#1E3A8A]" />
            <span className="text-xs font-medium text-[#475569]">
              Tín chỉ đã đăng ký:
            </span>
            <span className="font-mono text-sm font-semibold text-[#1E3A8A] tabular-nums">
              {totalCredits} / 24 TC
            </span>
          </div>
        </div>
      </div>

      {/* THOIHANHOCKY Status Banner */}
      {renderDeadlineBanner()}

      {/* Action Feedback Banner */}
      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-lg border text-sm font-medium ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Đóng thông báo"
            className="p-1 rounded-md hover:bg-black/5 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Card 1: Danh sách lớp học phần đang mở */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] text-[#1E3A8A] flex items-center justify-center shrink-0">
              <ListPlus className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-[#0F172A]">
                1. Danh sách lớp học phần đang mở
              </h2>
              <p className="text-xs text-[#64748B]">
                Hiển thị {filteredCourses.length} / {courses.length} lớp học phần
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative sm:w-72">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm mã LHP, mã môn, tên môn, GV..."
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-sm text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:border-[#1E3A8A] focus:bg-white transition-colors"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Lọc trạng thái điều kiện"
              className="sm:w-52 px-3 py-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-sm font-medium text-[#0F172A] focus:outline-none focus:border-[#1E3A8A] cursor-pointer"
            >
              <option value="all">Tất cả trạng thái</option>
              <option value="valid">Đủ điều kiện đăng ký</option>
              <option value="invalid">Không đủ điều kiện</option>
              <option value="registered">Đã đăng ký</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto border border-[#E2E8F0] rounded-lg">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                <th className="py-3 px-4 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                  Mã LHP
                </th>
                <th className="py-3 px-4 text-xs font-semibold uppercase tracking-wider min-w-[200px]">
                  Tên môn học
                </th>
                <th className="py-3 px-4 text-xs font-semibold uppercase tracking-wider text-center whitespace-nowrap">
                  TC
                </th>
                <th className="py-3 px-4 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                  Giảng viên
                </th>
                <th className="py-3 px-4 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                  Lịch học &amp; Phòng
                </th>
                <th className="py-3 px-4 text-xs font-semibold uppercase tracking-wider text-center whitespace-nowrap">
                  Sĩ số
                </th>
                <th className="py-3 px-4 text-xs font-semibold uppercase tracking-wider min-w-[210px]">
                  Điều kiện &amp; Trạng thái
                </th>
                <th className="py-3 px-4 text-xs font-semibold uppercase tracking-wider text-right whitespace-nowrap">
                  Thao tác
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] bg-white">
              {filteredCourses.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm text-[#64748B]">
                    Không tìm thấy lớp học phần phù hợp với bộ lọc hiện tại.
                  </td>
                </tr>
              ) : (
                filteredCourses.map((course) => {
                  const isSubmitting = submittingId === course.maLopHocPhan;
                  const canClickRegister =
                    course.coTheDangKy && thoiHanDangKy?.isOpen && !isSubmitting;

                  return (
                    <tr
                      key={course.maLopHocPhan}
                      className="hover:bg-[#F8FAFC] transition-colors"
                    >
                      <td className="py-3.5 px-4 whitespace-nowrap align-top">
                        <span className="inline-block px-2 py-1 rounded bg-[#EFF6FF] font-mono text-xs font-medium text-[#1E3A8A]">
                          {course.maLopHocPhan}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 align-top">
                        <div className="text-sm font-semibold text-[#0F172A]">
                          {course.tenMonHoc}
                        </div>
                        <div className="font-mono text-xs text-[#64748B] mt-0.5">
                          {course.maMonHoc}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-center font-mono text-sm text-[#0F172A] tabular-nums align-top">
                        {course.soTinChi}
                      </td>
                      <td className="py-3.5 px-4 text-sm text-[#475569] whitespace-nowrap align-top">
                        {course.hocViGiangVien
                          ? `${course.hocViGiangVien} ${course.tenGiangVien || ''}`.trim()
                          : course.tenGiangVien || '—'}
                      </td>
                      <td className="py-3.5 px-4 align-top">
                        {renderScheduleItems(course.lichHoc)}
                      </td>
                      <td className="py-3.5 px-4 text-center whitespace-nowrap align-top">
                        <span
                          className={`font-mono text-sm font-semibold tabular-nums ${
                            course.conCho ? 'text-[#0F172A]' : 'text-red-600'
                          }`}
                        >
                          {course.siSoHienTai}/{course.siSoToiDa}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 align-top">
                        <div className="flex flex-wrap gap-1.5">
                          {course.daDangKy && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#EFF6FF] border border-blue-200 text-[#1E3A8A] text-xs font-semibold">
                              Đã đăng ký
                            </span>
                          )}

                          {!course.daDangKy && course.coTheDangKy && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
                              Đủ điều kiện
                            </span>
                          )}

                          {!course.datTienQuyet && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                              Thiếu tiên quyết:{' '}
                              {Array.isArray(course.monTienQuyetConThieu) &&
                              course.monTienQuyetConThieu.length > 0
                                ? course.monTienQuyetConThieu
                                    .map((m) => m.maMonTienQuyet)
                                    .join(', ')
                                : 'Chưa đạt'}
                            </span>
                          )}

                          {!course.conCho && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                              Đủ sĩ số
                            </span>
                          )}

                          {course.trungLich && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
                              Trùng lịch:{' '}
                              {Array.isArray(course.lichTrung) &&
                              course.lichTrung.length > 0
                                ? course.lichTrung
                                    .map((c) => c.maLopHocPhan)
                                    .join(', ')
                                : 'Lịch đã ĐK'}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap align-top">
                        {course.daDangKy ? (
                          <span className="inline-flex items-center px-3 py-1.5 rounded-lg bg-[#F1F5F9] text-[#64748B] text-xs font-semibold">
                            Đã đăng ký
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={!canClickRegister}
                            onClick={() => handleRegister(course)}
                            className={`px-3.5 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                              canClickRegister
                                ? 'bg-[#1E3A8A] text-white hover:bg-[#00236F] cursor-pointer'
                                : 'bg-[#F1F5F9] text-[#94A3B8] cursor-not-allowed'
                            }`}
                          >
                            {isSubmitting ? 'Đang đăng ký...' : 'Đăng ký'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Card 2: Danh sách lớp học phần đã đăng ký */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] text-[#1E3A8A] flex items-center justify-center shrink-0">
              <ClipboardCheck className="w-4 h-4" />
            </div>
            <h2 className="text-lg font-semibold text-[#0F172A]">
              2. Danh sách lớp học phần đã đăng ký
            </h2>
          </div>
          <span className="text-xs font-medium text-[#475569]">
            {registrations.length} lớp học phần ({totalCredits} TC)
          </span>
        </div>

        <div className="overflow-x-auto border border-[#E2E8F0] rounded-lg">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                <th className="py-3 px-4 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                  Mã ĐK
                </th>
                <th className="py-3 px-4 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                  Mã LHP
                </th>
                <th className="py-3 px-4 text-xs font-semibold uppercase tracking-wider min-w-[180px]">
                  Tên môn học
                </th>
                <th className="py-3 px-4 text-xs font-semibold uppercase tracking-wider text-center whitespace-nowrap">
                  TC
                </th>
                <th className="py-3 px-4 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                  Lịch học &amp; Phòng
                </th>
                <th className="py-3 px-4 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                  Ngày đăng ký
                </th>
                <th className="py-3 px-4 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                  Hình thức
                </th>
                <th className="py-3 px-4 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                  Trạng thái
                </th>
                <th className="py-3 px-4 text-xs font-semibold uppercase tracking-wider text-right whitespace-nowrap">
                  Thao tác
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] bg-white">
              {registrations.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-sm text-[#64748B]">
                    Bạn chưa đăng ký lớp học phần nào trong học kỳ này.
                  </td>
                </tr>
              ) : (
                registrations.map((reg) => (
                  <tr
                    key={reg.maDangKy || reg.maLopHocPhan}
                    className="hover:bg-[#F8FAFC] transition-colors"
                  >
                    <td className="py-3.5 px-4 font-mono text-xs text-[#475569] whitespace-nowrap align-top">
                      {reg.maDangKy}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap align-top">
                      <span className="inline-block px-2 py-1 rounded bg-[#EFF6FF] font-mono text-xs font-medium text-[#1E3A8A]">
                        {reg.maLopHocPhan}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 align-top">
                      <div className="text-sm font-semibold text-[#0F172A]">
                        {reg.tenMonHoc}
                      </div>
                      <div className="font-mono text-xs text-[#64748B] mt-0.5">
                        {reg.maMonHoc}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-center font-mono text-sm text-[#0F172A] tabular-nums align-top">
                      {reg.soTinChi}
                    </td>
                    <td className="py-3.5 px-4 align-top">
                      {renderScheduleItems(reg.lichHoc)}
                    </td>
                    <td className="py-3.5 px-4 text-sm text-[#475569] whitespace-nowrap align-top tabular-nums">
                      {formatDate(reg.ngayDangKy)}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap align-top">
                      <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#F1F5F9] text-[#334155] text-xs font-medium">
                        {formatHinhThuc(reg.hinhThuc)}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap align-top">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                        {formatRegistrationStatus(reg.trangThai)}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap align-top">
                      <button
                        type="button"
                        onClick={() => setCancelTarget(reg)}
                        className="px-3.5 py-1.5 rounded-lg bg-red-600 text-white text-sm font-medium hover:bg-red-700 transition-colors cursor-pointer"
                      >
                        Hủy đăng ký
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Sequence 01B Confirmation Modal */}
      <ConfirmModal
        isOpen={Boolean(cancelTarget)}
        title="Xác nhận hủy đăng ký học phần"
        message={
          cancelTarget ? (
            <span>
              Bạn có chắc chắn muốn hủy đăng ký lớp học phần{' '}
              <strong className="font-mono text-[#0F172A]">
                {cancelTarget.maLopHocPhan}
              </strong>{' '}
              — <strong className="text-[#0F172A]">{cancelTarget.tenMonHoc}</strong> (
              {cancelTarget.soTinChi} TC)?
            </span>
          ) : (
            ''
          )
        }
        confirmText="Xác nhận hủy"
        cancelText="Giữ lại"
        variant="danger"
        loading={cancelling}
        onConfirm={handleConfirmCancel}
        onCancel={() => {
          if (!cancelling) setCancelTarget(null);
        }}
      />
    </div>
  );
}
