import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Award,
  BookOpen,
  CalendarDays,
  FileCheck,
  RotateCcw,
  Search,
  TrendingUp,
} from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { formatDate } from '../../utils/formatters';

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
  return Number(num.toFixed(2)).toString();
}

export default function StudentGradesExamsPage() {
  const [activeTab, setActiveTab] = useState('grades'); // 'grades' | 'exams'
  const [gradeReport, setGradeReport] = useState({
    soTinChiTichLuy: 0,
    gpa: 0,
    gpaHe4: 0,
    hocKy: [],
    danhSachDiem: [],
  });
  const [examSchedule, setExamSchedule] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters
  const [semesterFilter, setSemesterFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [gradesRes, examsRes] = await Promise.all([
        axiosClient.get('/student/grades'),
        axiosClient.get('/student/exam-schedule'),
      ]);

      setGradeReport({
        soTinChiTichLuy: Number(gradesRes.data?.soTinChiTichLuy ?? 0),
        gpa: Number(gradesRes.data?.gpa ?? 0),
        gpaHe4: Number(gradesRes.data?.gpaHe4 ?? 0),
        hocKy: Array.isArray(gradesRes.data?.hocKy) ? gradesRes.data.hocKy : [],
        danhSachDiem: Array.isArray(gradesRes.data?.danhSachDiem)
          ? gradesRes.data.danhSachDiem
          : [],
      });

      const exams = Array.isArray(examsRes.data?.examSchedule)
        ? examsRes.data.examSchedule.filter((item) => Number(item.daCongBo) === 1)
        : [];
      setExamSchedule(exams);
    } catch (err) {
      setError(
        err.response?.data?.message || 'Không thể tải kết quả học tập và lịch thi.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const retakeStats = useMemo(() => {
    const list = gradeReport.danhSachDiem || [];
    const hocLai = list.filter((d) => d.trangThai === 'Học lại').length;
    const thiLai = list.filter((d) => d.trangThai === 'Thi lại').length;
    return {
      total: hocLai + thiLai,
      hocLai,
      thiLai,
    };
  }, [gradeReport.danhSachDiem]);

  const semesterOptions = useMemo(() => {
    const map = new Map();
    for (const hk of gradeReport.hocKy) {
      map.set(hk.maHocKy, {
        maHocKy: hk.maHocKy,
        tenHocKy: hk.tenHocKy,
        namHoc: hk.namHoc,
      });
    }
    for (const ex of examSchedule) {
      if (!map.has(ex.maHocKy)) {
        map.set(ex.maHocKy, {
          maHocKy: ex.maHocKy,
          tenHocKy: ex.tenHocKy,
          namHoc: ex.namHoc,
        });
      }
    }
    return Array.from(map.values());
  }, [gradeReport.hocKy, examSchedule]);

  const filteredGradeSemesters = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return [...gradeReport.hocKy]
      .reverse()
      .filter((sem) => semesterFilter === 'all' || sem.maHocKy === semesterFilter)
      .map((sem) => {
        const monHoc = (sem.monHoc || []).filter(
          (m) =>
            !query ||
            String(m.maMonHoc || '').toLowerCase().includes(query) ||
            String(m.tenMonHoc || '').toLowerCase().includes(query) ||
            String(m.maLopHocPhan || '').toLowerCase().includes(query)
        );
        return { ...sem, monHoc };
      })
      .filter((sem) => sem.monHoc.length > 0);
  }, [gradeReport.hocKy, semesterFilter, searchQuery]);

  const filteredExams = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return examSchedule.filter((ex) => {
      const matchesSemester =
        semesterFilter === 'all' || ex.maHocKy === semesterFilter;
      const matchesQuery =
        !query ||
        String(ex.maLichThi || '').toLowerCase().includes(query) ||
        String(ex.maMonHoc || '').toLowerCase().includes(query) ||
        String(ex.tenMonHoc || '').toLowerCase().includes(query) ||
        String(ex.tenPhong || '').toLowerCase().includes(query);
      return matchesSemester && matchesQuery;
    });
  }, [examSchedule, semesterFilter, searchQuery]);

  const handleResetFilters = () => {
    setSemesterFilter('all');
    setSearchQuery('');
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="flex items-center gap-3 text-[#475569]">
          <div className="w-6 h-6 border-2 border-[#1E3A8A] border-t-transparent rounded-full animate-spin" />
          <span className="text-sm font-medium">
            Đang tải kết quả học tập &amp; lịch thi...
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header & 3 KPI Cards */}
      <div className="flex flex-col xl:flex-row xl:items-start xl:justify-between gap-5">
        <div>
          <h1 className="text-2xl font-semibold text-[#0F172A] tracking-tight">
            Kết quả học tập &amp; Lịch thi
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Theo dõi điểm thành phần, điểm tổng kết từng học kỳ và lịch thi đã công bố.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 shrink-0">
          {/* KPI 1 */}
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 min-w-[195px] flex flex-col justify-between gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#475569]">
                Tổng tín chỉ tích lũy
              </span>
              <BookOpen className="w-4 h-4 text-[#1E3A8A]" />
            </div>
            <div className="flex items-baseline gap-1">
              <span className="text-2xl font-semibold text-[#0F172A] tabular-nums">
                {gradeReport.soTinChiTichLuy}
              </span>
              <span className="text-xs text-[#64748B]">TC</span>
            </div>
            <span className="text-[11px] font-medium text-[#475569]">
              Tín chỉ các môn đạt
            </span>
          </div>

          {/* KPI 2 */}
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 min-w-[195px] flex flex-col justify-between gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#475569]">GPA tích lũy</span>
              <TrendingUp className="w-4 h-4 text-[#1E3A8A]" />
            </div>
            <div className="flex items-baseline gap-1">
              <span className="text-2xl font-semibold text-[#1E3A8A] tabular-nums">
                {gradeReport.gpaHe4.toFixed(2)}
              </span>
              <span className="text-xs text-[#64748B] tabular-nums">/ 4.0</span>
            </div>
            <span className="text-[11px] font-medium text-[#475569] tabular-nums">
              Hệ 10: {gradeReport.gpa.toFixed(2)}
            </span>
          </div>

          {/* KPI 3 */}
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 min-w-[195px] flex flex-col justify-between gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#475569]">
                Cần học lại / thi lại
              </span>
              <AlertTriangle
                className={`w-4 h-4 ${
                  retakeStats.total > 0 ? 'text-red-600' : 'text-emerald-600'
                }`}
              />
            </div>
            <div className="flex items-baseline gap-1">
              <span
                className={`text-2xl font-semibold tabular-nums ${
                  retakeStats.total > 0 ? 'text-red-600' : 'text-emerald-600'
                }`}
              >
                {retakeStats.total}
              </span>
              <span className="text-xs text-[#64748B]">môn</span>
            </div>
            <span className="text-[11px] font-medium text-[#475569] tabular-nums">
              {retakeStats.hocLai} Học lại • {retakeStats.thiLai} Thi lại
            </span>
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2.5 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm font-medium"
        >
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Tabbed Sub-Navigation */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="flex items-center border-b border-[#E2E8F0] px-4 gap-6">
          <button
            type="button"
            onClick={() => setActiveTab('grades')}
            className={`relative h-[44px] inline-flex items-center gap-2 text-sm font-semibold transition-colors cursor-pointer ${
              activeTab === 'grades'
                ? 'text-[#1E3A8A]'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            <Award className="w-4 h-4" />
            <span>Kết quả học tập</span>
            {activeTab === 'grades' && (
              <span className="absolute left-0 right-0 bottom-0 h-[2px] bg-[#1E3A8A]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('exams')}
            className={`relative h-[44px] inline-flex items-center gap-2 text-sm font-semibold transition-colors cursor-pointer ${
              activeTab === 'exams'
                ? 'text-[#1E3A8A]'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            <FileCheck className="w-4 h-4" />
            <span>Lịch thi đã công bố</span>
            <span className="px-2 py-0.5 rounded-full bg-[#EFF6FF] text-[#1E3A8A] font-mono text-xs tabular-nums">
              {examSchedule.length}
            </span>
            {activeTab === 'exams' && (
              <span className="absolute left-0 right-0 bottom-0 h-[2px] bg-[#1E3A8A]" />
            )}
          </button>
        </div>

        {/* Filter Bar */}
        <div className="p-4 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
            <select
              aria-label="Lọc theo học kỳ"
              value={semesterFilter}
              onChange={(e) => setSemesterFilter(e.target.value)}
              className="sm:w-60 bg-white border border-[#E2E8F0] text-[#0F172A] text-sm font-medium rounded-lg px-3 py-2 focus:outline-none focus:border-[#1E3A8A] cursor-pointer"
            >
              <option value="all">Tất cả học kỳ</option>
              {semesterOptions.map((hk) => (
                <option key={hk.maHocKy} value={hk.maHocKy}>
                  {hk.tenHocKy} ({hk.namHoc})
                </option>
              ))}
            </select>

            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  activeTab === 'grades'
                    ? 'Tìm kiếm theo mã HP, tên học phần...'
                    : 'Tìm kiếm theo mã lịch thi, mã HP, tên HP, phòng thi...'
                }
                className="w-full bg-white border border-[#E2E8F0] text-[#0F172A] placeholder:text-[#64748B] text-sm rounded-lg pl-9 pr-3 py-2 focus:outline-none focus:border-[#1E3A8A]"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={handleResetFilters}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-[#E2E8F0] text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] text-xs font-semibold transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Đặt lại</span>
          </button>
        </div>

        {/* Tab Content */}
        <div className="p-5">
          {activeTab === 'grades' ? (
            <div className="space-y-6">
              {filteredGradeSemesters.length === 0 ? (
                <div className="py-12 text-center text-sm text-[#64748B]">
                  Không có dữ liệu điểm học phần phù hợp.
                </div>
              ) : (
                filteredGradeSemesters.map((sem) => (
                  <section
                    key={sem.maHocKy}
                    className="border border-[#E2E8F0] rounded-lg overflow-hidden bg-white"
                  >
                    <div className="px-5 py-3.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <CalendarDays className="w-4 h-4 text-[#1E3A8A]" />
                        <h2 className="text-base font-semibold text-[#0F172A]">
                          {sem.tenHocKy} (Năm học {sem.namHoc})
                        </h2>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-xs">
                        <span className="text-[#475569]">
                          Tín chỉ đạt:{' '}
                          <strong className="font-mono text-[#0F172A] tabular-nums">
                            {sem.soTinChiDat} / {sem.soTinChiDangKy} TC
                          </strong>
                        </span>
                        <span className="px-2.5 py-1 rounded-full bg-[#EFF6FF] text-[#1E3A8A] font-mono font-semibold tabular-nums">
                          GPA HK: {Number(sem.gpaHe4 || 0).toFixed(2)} (Hệ 10:{' '}
                          {Number(sem.gpa || 0).toFixed(2)})
                        </span>
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-[#F8FAFC]/70 border-b border-[#E2E8F0] text-[#475569]">
                            <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                              Mã HP
                            </th>
                            <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wider min-w-[200px]">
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
                            <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                              Trạng thái
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E2E8F0]">
                          {sem.monHoc.map((item) => {
                            const badge = getGradeBadge(item.trangThai);
                            const gkVal = item.thanhPhan?.GK;
                            const showGkWarning =
                              item.trangThai === 'Học lại' &&
                              gkVal !== null &&
                              gkVal !== undefined &&
                              Number(gkVal) < 4.0;

                            return (
                              <tr
                                key={item.maDangKy || item.maLopHocPhan}
                                className="hover:bg-[#F8FAFC] transition-colors"
                              >
                                <td className="px-5 py-3.5 whitespace-nowrap">
                                  <span className="font-mono text-xs font-semibold text-[#1E3A8A] bg-[#EFF6FF] px-2 py-1 rounded">
                                    {item.maMonHoc}
                                  </span>
                                </td>
                                <td className="px-5 py-3.5">
                                  <div className="text-sm font-semibold text-[#0F172A]">
                                    {item.tenMonHoc}
                                  </div>
                                  <div className="font-mono text-xs text-[#64748B]">
                                    LHP: {item.maLopHocPhan}
                                  </div>
                                </td>
                                <td className="px-4 py-3.5 text-center font-mono text-sm text-[#0F172A] tabular-nums">
                                  {item.soTinChi}
                                </td>
                                <td className="px-4 py-3.5 text-right font-mono text-sm text-[#0F172A] tabular-nums">
                                  {formatScore(item.thanhPhan?.CC)}
                                </td>
                                <td
                                  className={`px-4 py-3.5 text-right font-mono text-sm tabular-nums ${
                                    gkVal !== null &&
                                    gkVal !== undefined &&
                                    Number(gkVal) < 4.0
                                      ? 'text-red-600 font-semibold'
                                      : 'text-[#0F172A]'
                                  }`}
                                >
                                  {formatScore(gkVal)}
                                </td>
                                <td className="px-4 py-3.5 text-right font-mono text-sm text-[#0F172A] tabular-nums">
                                  {formatScore(item.thanhPhan?.CK)}
                                </td>
                                <td className="px-4 py-3.5 text-right font-mono text-sm font-bold text-[#0F172A] tabular-nums">
                                  {formatScore(item.diemTongKet)}
                                </td>
                                <td className="px-5 py-3.5 whitespace-nowrap">
                                  <div className="flex flex-col items-start gap-1">
                                    <span
                                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-xs font-semibold ${badge.classes}`}
                                    >
                                      <span
                                        className={`w-1.5 h-1.5 rounded-full ${badge.dot}`}
                                      />
                                      {badge.label}
                                    </span>
                                    {showGkWarning && (
                                      <span className="text-[11px] font-medium text-red-600">
                                        Điểm GK &lt; 4.0
                                      </span>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </section>
                ))
              )}

              {/* Academic rule note */}
              <div className="px-4 py-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs text-[#475569] flex flex-wrap items-center gap-x-6 gap-y-1">
                <span className="font-semibold text-[#0F172A]">Quy tắc xét đạt học phần:</span>
                <span>• Điểm GK &lt; 4.0 → Học lại</span>
                <span>• Điểm GK ≥ 4.0 &amp; Điểm tổng kết ≤ 4.0 → Thi lại</span>
                <span>• Điểm GK ≥ 4.0 &amp; Điểm tổng kết &gt; 4.0 → Đạt</span>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto border border-[#E2E8F0] rounded-lg">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                      Mã lịch thi
                    </th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                      Mã HP
                    </th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider min-w-[180px]">
                      Tên học phần
                    </th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                      Học kỳ
                    </th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                      Ngày thi
                    </th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                      Giờ thi
                    </th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-center whitespace-nowrap">
                      Thời lượng
                    </th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                      Phòng thi
                    </th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                      Hình thức thi
                    </th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                      Trạng thái
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] bg-white">
                  {filteredExams.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-12 text-center text-sm text-[#64748B]">
                        Chưa có lịch thi đã công bố phù hợp với bộ lọc.
                      </td>
                    </tr>
                  ) : (
                    filteredExams.map((exam) => (
                      <tr
                        key={exam.maLichThi}
                        className="hover:bg-[#F8FAFC] transition-colors"
                      >
                        <td className="px-4 py-3.5 font-mono text-xs text-[#475569] whitespace-nowrap">
                          {exam.maLichThi}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span className="font-mono text-xs font-semibold text-[#1E3A8A] bg-[#EFF6FF] px-2 py-1 rounded">
                            {exam.maMonHoc}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-sm font-semibold text-[#0F172A]">
                          {exam.tenMonHoc}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[#475569] whitespace-nowrap">
                          {exam.tenHocKy} ({exam.namHoc})
                        </td>
                        <td className="px-4 py-3.5 font-mono text-sm font-medium text-[#0F172A] whitespace-nowrap tabular-nums">
                          {formatDate(exam.ngayThi)}
                        </td>
                        <td className="px-4 py-3.5 font-mono text-sm font-semibold text-[#1E3A8A] whitespace-nowrap tabular-nums">
                          {exam.gioBatDau}
                        </td>
                        <td className="px-4 py-3.5 text-center font-mono text-xs text-[#475569] whitespace-nowrap tabular-nums">
                          {exam.thoiLuong} phút
                        </td>
                        <td className="px-4 py-3.5 font-mono text-sm font-medium text-[#0F172A] whitespace-nowrap">
                          {exam.tenPhong || exam.maPhongHoc}
                        </td>
                        <td className="px-4 py-3.5 text-sm text-[#475569] whitespace-nowrap">
                          {exam.hinhThucThi}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                            Đã công bố
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
