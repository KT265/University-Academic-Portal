import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarCheck2,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import ConfirmModal from '../../components/common/ConfirmModal';
import { formatDate } from '../../utils/formatters';

const PROCTOR_ROLES = [
  'Cán bộ coi thi 1',
  'Cán bộ coi thi 2',
  'Cán bộ giám sát',
];

const EXAM_FORMATS = ['Tự luận', 'Trắc nghiệm', 'Vấn đáp', 'Thực hành', 'Kết hợp'];

export default function AcademicExamsPage() {
  const [exams, setExams] = useState([]);
  const [semesters, setSemesters] = useState([]);
  const [offerings, setOfferings] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [lecturers, setLecturers] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Filters
  const [semesterFilter, setSemesterFilter] = useState('');
  const [publishFilter, setPublishFilter] = useState('ALL'); // 'ALL' | '1' | '0'
  const [searchQuery, setSearchQuery] = useState('');

  // Publish toggling ID
  const [publishingId, setPublishingId] = useState('');

  // Create / Edit Exam modal
  const [examModalOpen, setExamModalOpen] = useState(false);
  const [examModalMode, setExamModalMode] = useState('create');
  const [examForm, setExamForm] = useState({
    maLichThi: '',
    maHocPhan: '',
    maPhongHoc: '',
    ngayThi: '',
    gioBatDau: '07:30',
    thoiLuong: '90',
    hinhThucThi: 'Tự luận',
    daCongBo: '0',
  });
  const [examFormErr, setExamFormErr] = useState('');
  const [examConflict, setExamConflict] = useState(null);
  const [savingExam, setSavingExam] = useState(false);

  // Proctor assignment modal
  const [proctorExam, setProctorExam] = useState(null);
  const [proctorForm, setProctorForm] = useState({
    maGiangVien: '',
    nhiemVu: PROCTOR_ROLES[0],
  });
  const [proctorErr, setProctorErr] = useState('');
  const [savingProctor, setSavingProctor] = useState(false);

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [exRes, semRes, offRes, roomRes, lecRes] = await Promise.all([
        axiosClient.get('/academic/exams'),
        axiosClient.get('/academic/semesters'),
        axiosClient.get('/academic/offerings'),
        axiosClient.get('/academic/rooms'),
        axiosClient.get('/academic/lecturers'),
      ]);
      const loadedExams = Array.isArray(exRes.data?.exams) ? exRes.data.exams : [];
      setExams(loadedExams);
      setSemesters(Array.isArray(semRes.data?.semesters) ? semRes.data.semesters : []);
      setOfferings(Array.isArray(offRes.data?.offerings) ? offRes.data.offerings : []);
      setRooms(Array.isArray(roomRes.data?.rooms) ? roomRes.data.rooms : []);
      setLecturers(Array.isArray(lecRes.data?.lecturers) ? lecRes.data.lecturers : []);
      setProctorExam((prev) =>
        prev ? loadedExams.find((ex) => ex.maLichThi === prev.maLichThi) || null : null
      );
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể tải danh sách lịch thi.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const filteredExams = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return exams.filter((ex) => {
      const matchSem = !semesterFilter || ex.maHocKy === semesterFilter;
      const matchPub =
        publishFilter === 'ALL' || String(Number(ex.daCongBo)) === publishFilter;
      const matchQuery =
        !q ||
        String(ex.maLichThi || '').toLowerCase().includes(q) ||
        String(ex.maHocPhan || '').toLowerCase().includes(q) ||
        String(ex.maMonHoc || '').toLowerCase().includes(q) ||
        String(ex.tenMonHoc || '').toLowerCase().includes(q) ||
        String(ex.maPhongHoc || '').toLowerCase().includes(q) ||
        String(ex.tenPhong || '').toLowerCase().includes(q);
      return matchSem && matchPub && matchQuery;
    });
  }, [exams, semesterFilter, publishFilter, searchQuery]);

  const kpis = useMemo(() => {
    const total = exams.length;
    const published = exams.filter((e) => Number(e.daCongBo) === 1).length;
    const proctored = exams.filter(
      (e) => Array.isArray(e.giamThi) && e.giamThi.length > 0
    ).length;
    return { total, published, proctored };
  }, [exams]);

  useEffect(() => {
    if (!examModalOpen && !proctorExam) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      if (examModalOpen && !savingExam) setExamModalOpen(false);
      if (proctorExam && !savingProctor) setProctorExam(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [examModalOpen, savingExam, proctorExam, savingProctor]);

  const openCreateExam = () => {
    setExamModalMode('create');
    setExamForm({
      maLichThi: '',
      maHocPhan: offerings[0]?.maHocPhan || '',
      maPhongHoc: rooms[0]?.maPhongHoc || '',
      ngayThi: '2026-10-15',
      gioBatDau: '07:30',
      thoiLuong: '90',
      hinhThucThi: 'Tự luận',
      daCongBo: '0',
    });
    setExamFormErr('');
    setExamConflict(null);
    setExamModalOpen(true);
  };

  const openEditExam = (ex) => {
    setExamModalMode('edit');
    setExamForm({
      maLichThi: ex.maLichThi || '',
      maHocPhan: ex.maHocPhan || '',
      maPhongHoc: ex.maPhongHoc || '',
      ngayThi: ex.ngayThi || '',
      gioBatDau: ex.gioBatDau || '07:30',
      thoiLuong: String(ex.thoiLuong ?? 90),
      hinhThucThi: ex.hinhThucThi || 'Tự luận',
      daCongBo: String(Number(ex.daCongBo) === 1 ? 1 : 0),
    });
    setExamFormErr('');
    setExamConflict(null);
    setExamModalOpen(true);
  };

  const handleSaveExam = async (e) => {
    e.preventDefault();
    setExamFormErr('');
    setExamConflict(null);
    setSuccessMsg('');

    const thoiLuongNum = Number(examForm.thoiLuong);
    if (!examForm.maHocPhan || !examForm.maPhongHoc) {
      setExamFormErr('Vui lòng chọn Học phần và Phòng thi.');
      return;
    }
    if (!examForm.ngayThi || !examForm.gioBatDau) {
      setExamFormErr('Vui lòng nhập Ngày thi và Giờ bắt đầu.');
      return;
    }
    if (!Number.isInteger(thoiLuongNum) || thoiLuongNum <= 0) {
      setExamFormErr('Thời lượng thi phải là số nguyên dương (phút).');
      return;
    }

    setSavingExam(true);
    try {
      const payload = {
        maHocPhan: examForm.maHocPhan,
        maPhongHoc: examForm.maPhongHoc,
        ngayThi: examForm.ngayThi,
        gioBatDau: examForm.gioBatDau,
        thoiLuong: thoiLuongNum,
        hinhThucThi: examForm.hinhThucThi.trim() || 'Tự luận',
        daCongBo: Number(examForm.daCongBo),
      };
      if (examModalMode === 'create') {
        if (examForm.maLichThi.trim()) {
          payload.maLichThi = examForm.maLichThi.trim();
        }
        const res = await axiosClient.post('/academic/exams', payload);
        setSuccessMsg(res.data?.message || 'Tạo ca thi mới thành công.');
      } else {
        const res = await axiosClient.put(
          `/academic/exams/${encodeURIComponent(examForm.maLichThi)}`,
          payload
        );
        setSuccessMsg(res.data?.message || `Cập nhật ca thi ${examForm.maLichThi} thành công.`);
      }
      setExamModalOpen(false);
      await loadAll();
    } catch (err) {
      setExamFormErr(err.response?.data?.message || 'Không thể lưu ca thi.');
      if (err.response?.data?.conflict) {
        setExamConflict(err.response.data.conflict);
      }
    } finally {
      setSavingExam(false);
    }
  };

  const handleTogglePublish = async (ex) => {
    const nextVal = Number(ex.daCongBo) === 1 ? 0 : 1;
    setPublishingId(ex.maLichThi);
    setError('');
    setSuccessMsg('');
    try {
      const res = await axiosClient.patch(
        `/academic/exams/${encodeURIComponent(ex.maLichThi)}/publish`,
        { daCongBo: nextVal }
      );
      setSuccessMsg(
        res.data?.message ||
          `${nextVal === 1 ? 'Đã công bố' : 'Đã ẩn công bố'} lịch thi ${ex.maLichThi}.`
      );
      await loadAll();
    } catch (err) {
      setError(
        err.response?.data?.message || 'Không thể cập nhật trạng thái công bố lịch thi.'
      );
    } finally {
      setPublishingId('');
    }
  };

  const openProctorModal = (ex) => {
    setProctorExam(ex);
    setProctorForm({
      maGiangVien: lecturers[0]?.maGiangVien || '',
      nhiemVu: PROCTOR_ROLES[0],
    });
    setProctorErr('');
  };

  const handleAssignProctor = async (e) => {
    e.preventDefault();
    if (!proctorExam) return;
    if (!proctorForm.maGiangVien || !proctorForm.nhiemVu.trim()) {
      setProctorErr('Vui lòng chọn Giảng viên và Nhiệm vụ coi thi.');
      return;
    }
    setProctorErr('');
    setSuccessMsg('');
    setSavingProctor(true);
    try {
      const res = await axiosClient.post('/academic/exam-proctors', {
        maLichThi: proctorExam.maLichThi,
        maGiangVien: proctorForm.maGiangVien,
        nhiemVu: proctorForm.nhiemVu.trim(),
      });
      setSuccessMsg(res.data?.message || 'Phân công coi thi thành công.');
      await loadAll();
    } catch (err) {
      setProctorErr(
        err.response?.data?.message || 'Không thể phân công giảng viên coi thi.'
      );
    } finally {
      setSavingProctor(false);
    }
  };

  const handleRemoveProctor = async (maPhanCong) => {
    setProctorErr('');
    setSuccessMsg('');
    setSavingProctor(true);
    try {
      const res = await axiosClient.delete(
        `/academic/exam-proctors/${encodeURIComponent(maPhanCong)}`
      );
      setSuccessMsg(res.data?.message || 'Hủy phân công coi thi thành công.');
      await loadAll();
    } catch (err) {
      setProctorErr(err.response?.data?.message || 'Không thể hủy phân công coi thi.');
    } finally {
      setSavingProctor(false);
    }
  };

  const handleConfirmDeleteExam = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError('');
    setSuccessMsg('');
    try {
      const res = await axiosClient.delete(
        `/academic/exams/${encodeURIComponent(deleteTarget.maLichThi)}`
      );
      setSuccessMsg(res.data?.message || `Đã xóa lịch thi ${deleteTarget.maLichThi}.`);
      setDeleteTarget(null);
      await loadAll();
    } catch (err) {
      setError(
        err.response?.data?.message || `Không thể xóa lịch thi ${deleteTarget.maLichThi}.`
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
            Lịch thi &amp; Phân công coi thi
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Tạo, cập nhật, công bố lịch thi theo học kỳ và phân công giảng viên coi thi (kiểm tra trùng lịch coi thi).
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 shrink-0">
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 min-w-[175px] flex items-center justify-between gap-3">
            <div>
              <span className="text-xs font-medium text-[#475569]">Tổng số ca thi</span>
              <div className="text-2xl font-semibold text-[#0F172A] font-mono tabular-nums mt-1">
                {kpis.total}
              </div>
              <span className="text-[11px] text-[#64748B]">Ca thi đã lập</span>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[#EFF6FF] text-[#1E3A8A] flex items-center justify-center shrink-0">
              <CalendarCheck2 className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 min-w-[175px] flex items-center justify-between gap-3">
            <div>
              <span className="text-xs font-medium text-[#475569]">Đã công bố</span>
              <div className="text-2xl font-semibold text-emerald-700 font-mono tabular-nums mt-1">
                {kpis.published}
              </div>
              <span className="text-[11px] text-[#64748B] font-mono tabular-nums">
                {kpis.total > 0 ? Math.round((kpis.published / kpis.total) * 100) : 0}% tổng ca thi
              </span>
            </div>
            <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 min-w-[175px] flex items-center justify-between gap-3">
            <div>
              <span className="text-xs font-medium text-[#475569]">Đã phân công coi thi</span>
              <div className="text-2xl font-semibold text-[#1E3A8A] font-mono tabular-nums mt-1">
                {kpis.proctored} / {kpis.total}
              </div>
              <span className="text-[11px] text-[#64748B]">Ca thi có giám thị</span>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[#F1F5F9] text-[#334155] flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
          </div>
        </div>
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

      {/* Main Card */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="p-4 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
            <select
              aria-label="Lọc lịch thi theo học kỳ"
              value={semesterFilter}
              onChange={(e) => setSemesterFilter(e.target.value)}
              className="sm:w-52 bg-white border border-[#E2E8F0] text-[#0F172A] text-sm font-medium rounded-lg px-3 py-2 focus:outline-none focus:border-[#1E3A8A] cursor-pointer"
            >
              <option value="">Tất cả học kỳ</option>
              {semesters.map((hk) => (
                <option key={hk.maHocKy} value={hk.maHocKy}>
                  {hk.tenHocKy} ({hk.namHoc})
                </option>
              ))}
            </select>

            <select
              aria-label="Lọc theo trạng thái công bố"
              value={publishFilter}
              onChange={(e) => setPublishFilter(e.target.value)}
              className="sm:w-44 bg-white border border-[#E2E8F0] text-[#0F172A] text-sm font-medium rounded-lg px-3 py-2 focus:outline-none focus:border-[#1E3A8A] cursor-pointer"
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value="1">Đã công bố</option>
              <option value="0">Chưa công bố (Nháp)</option>
            </select>

            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm mã ca thi, mã môn, tên môn, phòng thi..."
                className="w-full bg-white border border-[#E2E8F0] text-[#0F172A] placeholder:text-[#64748B] text-sm rounded-lg pl-9 pr-3 py-2 focus:outline-none focus:border-[#1E3A8A]"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={openCreateExam}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#1E3A8A] hover:bg-[#00236F] text-white text-sm font-medium transition-colors cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Tạo ca thi mới</span>
          </button>
        </div>

        {loading ? (
          <div className="py-16 flex items-center justify-center gap-3 text-[#475569]">
            <div className="w-6 h-6 border-2 border-[#1E3A8A] border-t-transparent rounded-full animate-spin" />
            <span className="text-sm font-medium">Đang tải danh sách lịch thi...</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                    Mã ca thi
                  </th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider min-w-[190px]">
                    Học phần
                  </th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                    Ngày &amp; Giờ thi
                  </th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-center whitespace-nowrap">
                    Thời lượng
                  </th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                    Phòng thi
                  </th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                    Hình thức
                  </th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider min-w-[200px]">
                    Giảng viên coi thi
                  </th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                    Công bố
                  </th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-right whitespace-nowrap">
                    Thao tác
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] bg-white">
                {filteredExams.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-sm text-[#64748B]">
                      Chưa có ca thi nào phù hợp.
                    </td>
                  </tr>
                ) : (
                  filteredExams.map((ex) => {
                    const isPublished = Number(ex.daCongBo) === 1;
                    const proctors = Array.isArray(ex.giamThi) ? ex.giamThi : [];

                    return (
                      <tr key={ex.maLichThi} className="hover:bg-[#F8FAFC] transition-colors">
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span className="font-mono text-xs font-semibold text-[#1E3A8A] bg-[#EFF6FF] px-2 py-1 rounded">
                            {ex.maLichThi}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="text-sm font-semibold text-[#0F172A]">
                            {ex.tenMonHoc}
                          </div>
                          <div className="font-mono text-xs text-[#64748B]">
                            {ex.maHocPhan} ({ex.maMonHoc}) • {ex.tenHocKy}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap font-mono tabular-nums">
                          <div className="text-sm font-medium text-[#0F172A]">
                            {formatDate(ex.ngayThi)}
                          </div>
                          <div className="text-xs font-semibold text-[#1E3A8A]">
                            {ex.gioBatDau}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-center font-mono text-xs text-[#475569] whitespace-nowrap tabular-nums">
                          {ex.thoiLuong} phút
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span className="font-mono text-xs font-semibold text-[#0F172A] bg-slate-100 px-2 py-0.5 rounded">
                            {ex.maPhongHoc}
                          </span>
                          <div className="text-xs text-[#64748B] mt-0.5">{ex.tenPhong}</div>
                        </td>
                        <td className="px-4 py-3.5 text-sm text-[#334155] whitespace-nowrap">
                          {ex.hinhThucThi}
                        </td>
                        <td className="px-4 py-3.5 text-xs">
                          <div className="space-y-1">
                            {proctors.length === 0 ? (
                              <span className="text-amber-700 font-medium">
                                Chưa phân công giám thị
                              </span>
                            ) : (
                              proctors.map((gt) => (
                                <div key={gt.maPhanCong} className="text-[#0F172A]">
                                  <span className="font-medium">{gt.nhiemVu}:</span>{' '}
                                  {gt.tenGiangVien}
                                </div>
                              ))
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <div className="flex flex-col items-start gap-1.5">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-xs font-semibold ${
                                isPublished
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-slate-100 text-slate-700 border-slate-200'
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  isPublished ? 'bg-emerald-600' : 'bg-slate-500'
                                }`}
                              />
                              {isPublished ? 'Đã công bố' : 'Bản nháp'}
                            </span>
                            <button
                              type="button"
                              disabled={publishingId === ex.maLichThi}
                              onClick={() => handleTogglePublish(ex)}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E3A8A] hover:underline cursor-pointer disabled:opacity-50"
                            >
                              {isPublished ? (
                                <>
                                  <EyeOff className="w-3 h-3" />
                                  <span>Ẩn công bố</span>
                                </>
                              ) : (
                                <>
                                  <Eye className="w-3 h-3" />
                                  <span>Công bố</span>
                                </>
                              )}
                            </button>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openProctorModal(ex)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#EFF6FF] text-[#1E3A8A] hover:bg-[#DBEAFE] text-xs font-semibold transition-colors cursor-pointer"
                            >
                              <UserPlus className="w-3.5 h-3.5" />
                              <span>Phân công coi thi</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditExam(ex)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-white border border-[#E2E8F0] text-[#334155] hover:bg-[#F1F5F9] text-xs font-semibold transition-colors cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Sửa</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(ex)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-red-50 border border-red-200 text-red-700 hover:bg-red-100 text-xs font-semibold transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Xóa</span>
                            </button>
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
      </div>

      {/* Create / Edit Exam Modal */}
      {examModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/40"
          role="dialog"
          aria-modal="true"
          aria-labelledby="exam-modal-title"
        >
          <div className="w-full max-w-lg bg-white border border-[#E2E8F0] rounded-lg shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E8F0]">
              <h3 id="exam-modal-title" className="text-[16px] font-semibold text-[#0F172A]">
                {examModalMode === 'create'
                  ? 'Tạo ca thi mới'
                  : `Cập nhật ca thi (${examForm.maLichThi})`}
              </h3>
              <button
                type="button"
                onClick={() => !savingExam && setExamModalOpen(false)}
                aria-label="Đóng"
                className="p-1 rounded-md text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveExam} className="p-5 space-y-4">
              {examFormErr && (
                <div
                  role="alert"
                  className="p-3 rounded-md bg-red-50 border border-red-200 text-red-700 text-xs space-y-1"
                >
                  <div className="flex items-center gap-2 font-semibold">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{examFormErr}</span>
                  </div>
                  {examConflict && (
                    <div className="pl-6 font-mono text-[11px]">
                      Trùng ca thi {examConflict.maLichThi} ({examConflict.ngayThi}{' '}
                      {examConflict.gioBatDau}, {examConflict.thoiLuong} phút, phòng{' '}
                      {examConflict.maPhongHoc})
                    </div>
                  )}
                </div>
              )}

              {examModalMode === 'create' && (
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Mã lịch thi (tùy chọn — tự sinh nếu để trống)
                  </label>
                  <input
                    type="text"
                    value={examForm.maLichThi}
                    onChange={(e) =>
                      setExamForm((p) => ({ ...p, maLichThi: e.target.value }))
                    }
                    placeholder="VD: LT_2026_01"
                    className="w-full px-3 py-2 text-sm font-mono border border-[#E2E8F0] rounded-md"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Học phần <span className="text-red-600">*</span>
                </label>
                <select
                  value={examForm.maHocPhan}
                  onChange={(e) =>
                    setExamForm((p) => ({ ...p, maHocPhan: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white"
                  required
                >
                  <option value="">-- Chọn học phần --</option>
                  {offerings.map((hp) => (
                    <option key={hp.maHocPhan} value={hp.maHocPhan}>
                      {hp.maHocPhan} — {hp.tenMonHoc} ({hp.tenHocKy} {hp.namHoc})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Phòng thi <span className="text-red-600">*</span>
                </label>
                <select
                  value={examForm.maPhongHoc}
                  onChange={(e) =>
                    setExamForm((p) => ({ ...p, maPhongHoc: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white"
                  required
                >
                  <option value="">-- Chọn phòng thi --</option>
                  {rooms.map((r) => (
                    <option key={r.maPhongHoc} value={r.maPhongHoc}>
                      {r.maPhongHoc} — {r.tenPhong} ({r.sucChua} chỗ)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Ngày thi *
                  </label>
                  <input
                    type="date"
                    value={examForm.ngayThi}
                    onChange={(e) =>
                      setExamForm((p) => ({ ...p, ngayThi: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-[#E2E8F0] rounded-md"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Giờ bắt đầu *
                  </label>
                  <input
                    type="time"
                    value={examForm.gioBatDau}
                    onChange={(e) =>
                      setExamForm((p) => ({ ...p, gioBatDau: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-[#E2E8F0] rounded-md"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Thời lượng (phút) *
                  </label>
                  <input
                    type="number"
                    min={15}
                    value={examForm.thoiLuong}
                    onChange={(e) =>
                      setExamForm((p) => ({ ...p, thoiLuong: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-[#E2E8F0] rounded-md"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Hình thức thi *
                  </label>
                  <select
                    value={examForm.hinhThucThi}
                    onChange={(e) =>
                      setExamForm((p) => ({ ...p, hinhThucThi: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white"
                  >
                    {EXAM_FORMATS.map((fmt) => (
                      <option key={fmt} value={fmt}>
                        {fmt}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Trạng thái công bố
                  </label>
                  <select
                    value={examForm.daCongBo}
                    onChange={(e) =>
                      setExamForm((p) => ({ ...p, daCongBo: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white"
                  >
                    <option value="0">Bản nháp (0)</option>
                    <option value="1">Công bố (1)</option>
                  </select>
                </div>
              </div>

              <div className="pt-3 border-t border-[#E2E8F0] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => !savingExam && setExamModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-[#334155] bg-white border border-[#E2E8F0] rounded-md hover:bg-[#F1F5F9] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingExam}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#1E3A8A] hover:bg-[#00236F] rounded-md disabled:opacity-60 cursor-pointer"
                >
                  {savingExam ? 'Đang lưu...' : 'Lưu ca thi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Proctor Assignment Modal */}
      {proctorExam && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/40"
          role="dialog"
          aria-modal="true"
          aria-labelledby="proctor-modal-title"
        >
          <div className="w-full max-w-lg bg-white border border-[#E2E8F0] rounded-lg shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E8F0]">
              <div>
                <h3 id="proctor-modal-title" className="text-[16px] font-semibold text-[#0F172A]">
                  Phân công coi thi — {proctorExam.maLichThi}
                </h3>
                <p className="text-xs text-[#64748B] mt-0.5">
                  {proctorExam.tenMonHoc} • {formatDate(proctorExam.ngayThi)}{' '}
                  {proctorExam.gioBatDau} ({proctorExam.thoiLuong} phút) • Phòng{' '}
                  {proctorExam.maPhongHoc}
                </p>
              </div>
              <button
                type="button"
                onClick={() => !savingProctor && setProctorExam(null)}
                aria-label="Đóng"
                className="p-1 rounded-md text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {proctorErr && (
                <div
                  role="alert"
                  className="flex items-center gap-2 px-3.5 py-2.5 rounded-md bg-red-50 border border-red-200 text-red-700 text-xs font-medium"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{proctorErr}</span>
                </div>
              )}

              <form onSubmit={handleAssignProctor} className="space-y-3 bg-[#F8FAFC] p-3.5 rounded-lg border border-[#E2E8F0]">
                <div className="text-xs font-semibold text-[#334155]">
                  Thêm giảng viên coi thi
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <select
                    aria-label="Chọn giảng viên coi thi"
                    value={proctorForm.maGiangVien}
                    onChange={(e) =>
                      setProctorForm((p) => ({ ...p, maGiangVien: e.target.value }))
                    }
                    className="px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white"
                  >
                    <option value="">-- Chọn giảng viên --</option>
                    {lecturers.map((gv) => (
                      <option key={gv.maGiangVien} value={gv.maGiangVien}>
                        {gv.maGiangVien} — {gv.hoTen}
                      </option>
                    ))}
                  </select>

                  <input
                    type="text"
                    list="proctor-role-options"
                    aria-label="Nhiệm vụ coi thi"
                    value={proctorForm.nhiemVu}
                    onChange={(e) =>
                      setProctorForm((p) => ({ ...p, nhiemVu: e.target.value }))
                    }
                    placeholder="VD: Cán bộ coi thi 1"
                    className="px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white"
                    required
                  />
                  <datalist id="proctor-role-options">
                    {PROCTOR_ROLES.map((r) => (
                      <option key={r} value={r} />
                    ))}
                  </datalist>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingProctor}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#1E3A8A] hover:bg-[#00236F] text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>{savingProctor ? 'Đang lưu...' : 'Phân công'}</span>
                  </button>
                </div>
              </form>

              <div>
                <div className="text-xs font-semibold text-[#334155] mb-2">
                  Danh sách giám thị hiện tại ({proctorExam.giamThi?.length || 0})
                </div>
                <div className="border border-[#E2E8F0] rounded-md divide-y divide-[#E2E8F0]">
                  {!proctorExam.giamThi || proctorExam.giamThi.length === 0 ? (
                    <div className="py-6 text-center text-xs text-[#64748B]">
                      Chưa có giảng viên nào được phân công coi ca thi này.
                    </div>
                  ) : (
                    proctorExam.giamThi.map((gt) => (
                      <div
                        key={gt.maPhanCong}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                      >
                        <div>
                          <div className="text-sm font-semibold text-[#0F172A]">
                            {gt.tenGiangVien}{' '}
                            <span className="font-mono text-xs text-[#64748B]">
                              ({gt.maGiangVien})
                            </span>
                          </div>
                          <div className="text-xs text-[#1E3A8A] font-medium">
                            {gt.nhiemVu}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={savingProctor}
                          onClick={() => handleRemoveProctor(gt.maPhanCong)}
                          className="px-2.5 py-1 rounded bg-red-50 border border-red-200 text-red-700 hover:bg-red-100 text-xs font-semibold cursor-pointer"
                        >
                          Gỡ phân công
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Exam Confirm */}
      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        variant="danger"
        title="Xác nhận xóa lịch thi"
        message={
          deleteTarget
            ? `Bạn có chắc chắn muốn xóa lịch thi ${deleteTarget.maLichThi} (${deleteTarget.tenMonHoc})? Thao tác sẽ bị từ chối nếu đã có giảng viên được phân công coi thi.`
            : ''
        }
        confirmText="Xóa lịch thi"
        loading={deleting}
        onConfirm={handleConfirmDeleteExam}
        onCancel={() => !deleting && setDeleteTarget(null)}
      />
    </div>
  );
}
