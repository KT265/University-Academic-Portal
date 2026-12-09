import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CalendarCheck,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardEdit,
  Search,
  SearchX,
  Users,
} from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { formatDate } from '../../utils/formatters';

function getTodayYMD() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseLocalYMD(ymd) {
  if (!ymd || typeof ymd !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!match) return null;
  const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatLocalYMD(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatShortDM(date) {
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${d}/${m}`;
}

function addDays(date, days) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

function getMondayOfWeek(date) {
  const day = date.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  return addDays(date, diff);
}

function buildSemesterWeeks(startYMD, endYMD) {
  const startDate = parseLocalYMD(startYMD);
  const endDate = parseLocalYMD(endYMD);
  if (!startDate || !endDate || startDate > endDate) {
    const monday = getMondayOfWeek(new Date());
    const dates = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
    return [
      {
        weekNumber: 1,
        startYMD: formatLocalYMD(dates[0]),
        endYMD: formatLocalYMD(dates[6]),
        dates,
        label: `Tuần 01 (${formatDate(formatLocalYMD(dates[0]))} – ${formatDate(
          formatLocalYMD(dates[6])
        )})`,
      },
    ];
  }

  const weeks = [];
  let cursor = getMondayOfWeek(startDate);
  let idx = 1;
  while (cursor <= endDate && idx <= 40) {
    const dates = Array.from({ length: 7 }, (_, i) => addDays(cursor, i));
    const wStart = formatLocalYMD(dates[0]);
    const wEnd = formatLocalYMD(dates[6]);
    weeks.push({
      weekNumber: idx,
      startYMD: wStart,
      endYMD: wEnd,
      dates,
      label: `Tuần ${String(idx).padStart(2, '0')} (${formatDate(wStart)} – ${formatDate(
        wEnd
      )})`,
    });
    cursor = addDays(cursor, 7);
    idx += 1;
  }
  return weeks;
}

const DAY_COLUMNS = [
  { thu: 2, label: 'Thứ 2' },
  { thu: 3, label: 'Thứ 3' },
  { thu: 4, label: 'Thứ 4' },
  { thu: 5, label: 'Thứ 5' },
  { thu: 6, label: 'Thứ 6' },
  { thu: 7, label: 'Thứ 7' },
  { thu: 8, altThu: 1, label: 'Chủ nhật' },
];

const SHIFT_ROWS = [
  { key: 'morning_1', title: 'Ca Sáng', sub: 'Tiết 1–3', time: '07:00–09:30', min: 1, max: 3 },
  { key: 'morning_2', title: 'Ca Sáng', sub: 'Tiết 4–6', time: '09:40–12:10', min: 4, max: 6 },
  { key: 'afternoon_1', title: 'Ca Chiều', sub: 'Tiết 7–9', time: '13:00–15:30', min: 7, max: 9 },
  { key: 'afternoon_2', title: 'Ca Chiều', sub: 'Tiết 10–12', time: '15:40–18:10', min: 10, max: 12 },
];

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

export default function LecturerSchedulePage() {
  const navigate = useNavigate();

  const [schedule, setSchedule] = useState([]);
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [selectedSemester, setSelectedSemester] = useState('');
  const [selectedWeekIndex, setSelectedWeekIndex] = useState(0);

  const [selectedClassId, setSelectedClassId] = useState('');
  const [rosterData, setRosterData] = useState(null);
  const [rosterLoading, setRosterLoading] = useState(false);
  const [rosterError, setRosterError] = useState('');
  const [studentSearch, setStudentSearch] = useState('');

  const scheduleReqSeqRef = useRef(0);
  const rosterReqSeqRef = useRef(0);

  const todayYMD = useMemo(() => getTodayYMD(), []);

  const fetchInitialData = useCallback(async () => {
    const reqSeq = ++scheduleReqSeqRef.current;
    setLoading(true);
    setLoadError('');
    try {
      const [schedRes, classRes] = await Promise.all([
        axiosClient.get('/lecturer/schedule'),
        axiosClient.get('/lecturer/classes'),
      ]);
      if (reqSeq !== scheduleReqSeqRef.current) return;
      const schedList = Array.isArray(schedRes.data?.schedule) ? schedRes.data.schedule : [];
      const classList = Array.isArray(classRes.data?.classes) ? classRes.data.classes : [];
      setSchedule(schedList);
      setClasses(classList);
    } catch (err) {
      if (reqSeq !== scheduleReqSeqRef.current) return;
      setLoadError(
        err.response?.data?.message || 'Không thể tải thời khóa biểu giảng dạy.'
      );
    } finally {
      if (reqSeq === scheduleReqSeqRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    fetchInitialData();
  }, [fetchInitialData]);

  // Derive unique semesters from classes (with start/end dates)
  const semesters = useMemo(() => {
    const map = new Map();
    for (const cls of classes) {
      if (cls.maHocKy && !map.has(cls.maHocKy)) {
        map.set(cls.maHocKy, {
          maHocKy: cls.maHocKy,
          tenHocKy: cls.tenHocKy,
          namHoc: cls.namHoc,
          ngayBatDau: cls.hocKyNgayBatDau || '',
          ngayKetThuc: cls.hocKyNgayKetThuc || '',
        });
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      String(b.ngayBatDau).localeCompare(String(a.ngayBatDau))
    );
  }, [classes]);

  // Initialize default semester (current semester where today is between start & end, else latest)
  useEffect(() => {
    if (semesters.length === 0) return;
    setSelectedSemester((prev) => {
      if (prev && semesters.some((s) => s.maHocKy === prev)) {
        return prev;
      }
      const current = semesters.find(
        (s) =>
          s.ngayBatDau &&
          s.ngayKetThuc &&
          s.ngayBatDau <= todayYMD &&
          todayYMD <= s.ngayKetThuc
      );
      return (current || semesters[0]).maHocKy;
    });
  }, [semesters, todayYMD]);

  const activeSemesterObj = useMemo(
    () => semesters.find((s) => s.maHocKy === selectedSemester) || null,
    [semesters, selectedSemester]
  );

  const weeks = useMemo(() => {
    if (!activeSemesterObj) return [];
    return buildSemesterWeeks(
      activeSemesterObj.ngayBatDau,
      activeSemesterObj.ngayKetThuc
    );
  }, [activeSemesterObj]);

  const currentWeekIdxInSemester = useMemo(
    () =>
      weeks.findIndex(
        (w) => w.startYMD <= todayYMD && todayYMD <= w.endYMD
      ),
    [weeks, todayYMD]
  );

  // Set default week when semester changes
  useEffect(() => {
    if (weeks.length === 0) {
      setSelectedWeekIndex(0);
      return;
    }
    setSelectedWeekIndex(currentWeekIdxInSemester >= 0 ? currentWeekIdxInSemester : 0);
  }, [selectedSemester, weeks.length, currentWeekIdxInSemester]);

  const activeWeek = weeks[selectedWeekIndex] || null;

  const semesterClasses = useMemo(
    () => classes.filter((c) => !selectedSemester || c.maHocKy === selectedSemester),
    [classes, selectedSemester]
  );

  // Map classes by maLopHocPhan for quick lookup of siSoHienTai/siSoToiDa
  const classLookup = useMemo(() => {
    const map = new Map();
    for (const cls of classes) {
      map.set(cls.maLopHocPhan, cls);
    }
    return map;
  }, [classes]);

  // Auto-select first class in active semester if none selected or not in current semester
  useEffect(() => {
    if (semesterClasses.length === 0) {
      setSelectedClassId('');
      return;
    }
    const stillValid = semesterClasses.some(
      (c) => c.maLopHocPhan === selectedClassId
    );
    if (!stillValid) {
      setSelectedClassId(semesterClasses[0].maLopHocPhan);
    }
  }, [semesterClasses, selectedClassId]);

  const fetchClassStudents = useCallback(async (maLopHocPhan) => {
    const reqSeq = ++rosterReqSeqRef.current;
    if (!maLopHocPhan) {
      setRosterData(null);
      setRosterError('');
      setRosterLoading(false);
      return;
    }
    setRosterLoading(true);
    setRosterError('');
    try {
      const res = await axiosClient.get(
        `/lecturer/classes/${encodeURIComponent(maLopHocPhan)}/students`
      );
      if (reqSeq !== rosterReqSeqRef.current) return;
      setRosterData({
        lopHocPhan: res.data?.lopHocPhan || null,
        students: Array.isArray(res.data?.students) ? res.data.students : [],
      });
    } catch (err) {
      if (reqSeq !== rosterReqSeqRef.current) return;
      setRosterError(
        err.response?.data?.message || 'Không thể tải danh sách sinh viên của lớp.'
      );
      setRosterData(null);
    } finally {
      if (reqSeq === rosterReqSeqRef.current) {
        setRosterLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    fetchClassStudents(selectedClassId);
  }, [selectedClassId, fetchClassStudents]);

  const visibleScheduleItems = useMemo(() => {
    return schedule.filter((item) => {
      if (selectedSemester && item.maHocKy !== selectedSemester) return false;
      if (activeWeek && item.ngayBatDau && item.ngayKetThuc) {
        return (
          item.ngayBatDau <= activeWeek.endYMD &&
          item.ngayKetThuc >= activeWeek.startYMD
        );
      }
      return true;
    });
  }, [schedule, selectedSemester, activeWeek]);

  const rosterStudents = useMemo(
    () => (Array.isArray(rosterData?.students) ? rosterData.students : []),
    [rosterData]
  );

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return rosterStudents;
    return rosterStudents.filter((st) => {
      const haystack = [
        st.maDangKy,
        st.maSinhVien,
        st.hoTen,
        st.lopSinhHoat,
        st.email,
        st.soDienThoai,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [rosterStudents, studentSearch]);

  const handleJumpToCurrentWeek = () => {
    if (currentWeekIdxInSemester >= 0) {
      setSelectedWeekIndex(currentWeekIdxInSemester);
    } else if (weeks.length > 0) {
      setSelectedWeekIndex(0);
    }
  };

  if (loading) {
    return (
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-8 flex items-center justify-center gap-3 text-sm text-[#475569]">
        <span className="w-5 h-5 border-2 border-[#1E3A8A] border-t-transparent rounded-full animate-spin" />
        <span>Đang tải thời khóa biểu giảng dạy...</span>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="bg-white border border-red-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 text-red-700">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span className="text-sm font-medium">{loadError}</span>
        </div>
        <button
          type="button"
          onClick={fetchInitialData}
          className="px-4 py-2 rounded-lg bg-[#1E3A8A] hover:bg-[#00236F] text-white text-sm font-medium transition-colors cursor-pointer"
        >
          Thử lại
        </button>
      </div>
    );
  }

  const selectedClassMeta =
    rosterData?.lopHocPhan || classLookup.get(selectedClassId) || null;

  return (
    <div className="flex flex-col gap-6">
      {/* Page Header */}
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold text-[#0F172A] tracking-tight">
          Thời khóa biểu giảng dạy &amp; Danh sách sinh viên
        </h1>
        <p className="text-sm text-[#475569]">
          Theo dõi lịch các lớp học phần được phân công giảng dạy theo tuần. Nhấp vào một lớp trên lịch để xem danh sách sinh viên và chuyển nhanh sang nhập điểm.
        </p>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-xs p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 flex-wrap">
          <div className="flex items-center gap-2.5">
            <label
              htmlFor="lecturer-sched-semester"
              className="text-xs font-semibold text-[#475569] whitespace-nowrap"
            >
              Học kỳ:
            </label>
            <select
              id="lecturer-sched-semester"
              value={selectedSemester}
              onChange={(e) => setSelectedSemester(e.target.value)}
              className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-sm font-medium text-[#0F172A] focus:outline-none focus:border-[#1E3A8A] focus:bg-white"
            >
              {semesters.length === 0 ? (
                <option value="">Chưa có học kỳ</option>
              ) : (
                semesters.map((sem) => (
                  <option key={sem.maHocKy} value={sem.maHocKy}>
                    {sem.tenHocKy} ({sem.namHoc})
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="flex items-center gap-2.5">
            <label
              htmlFor="lecturer-sched-week"
              className="text-xs font-semibold text-[#475569] whitespace-nowrap"
            >
              Tuần học:
            </label>
            <select
              id="lecturer-sched-week"
              value={selectedWeekIndex}
              onChange={(e) => setSelectedWeekIndex(Number(e.target.value))}
              disabled={weeks.length === 0}
              className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-sm font-medium text-[#0F172A] focus:outline-none focus:border-[#1E3A8A] focus:bg-white"
            >
              {weeks.map((w, idx) => (
                <option key={w.weekNumber} value={idx}>
                  {w.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setSelectedWeekIndex((prev) => Math.max(0, prev - 1))}
            disabled={selectedWeekIndex <= 0}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-[#E2E8F0] bg-white text-sm font-medium text-[#0F172A] hover:bg-[#F8FAFC] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Tuần trước</span>
          </button>

          <button
            type="button"
            onClick={handleJumpToCurrentWeek}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1E3A8A] hover:bg-[#00236F] text-white text-sm font-medium transition-colors cursor-pointer"
          >
            <CalendarCheck className="w-4 h-4" />
            <span>Tuần hiện tại</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setSelectedWeekIndex((prev) => Math.min(weeks.length - 1, prev + 1))
            }
            disabled={selectedWeekIndex >= weeks.length - 1}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-[#E2E8F0] bg-white text-sm font-medium text-[#0F172A] hover:bg-[#F8FAFC] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <span>Tuần sau</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Card 1: Weekly Teaching Schedule Grid */}
      <section className="bg-white border border-[#E2E8F0] rounded-xl shadow-xs p-6 flex flex-col gap-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <CalendarDays className="w-5 h-5 text-[#1E3A8A]" />
            <h2 className="text-lg font-semibold text-[#0F172A]">
              1. Lịch giảng dạy trong tuần
            </h2>
          </div>

          <div className="flex items-center gap-4 text-xs text-[#475569]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-[#1E3A8A]" />
              <span>Đang chọn xem DSSV</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-[#EFF6FF] border border-[#BFDBFE]" />
              <span>Lớp được phân công</span>
            </span>
          </div>
        </div>

        <div className="overflow-x-auto border border-[#CBD5E1] rounded-lg bg-white">
          <table className="w-full min-w-[980px] border-collapse table-fixed">
            <thead>
              <tr className="bg-[#F8FAFC] text-[#0F172A]">
                <th className="w-36 py-3 px-3 text-left text-xs font-semibold uppercase tracking-wide text-[#475569] border-b border-r border-[#E2E8F0]">
                  CA / TIẾT
                </th>
                {DAY_COLUMNS.map((day, colIdx) => {
                  const colDate = activeWeek?.dates?.[colIdx];
                  const colYMD = colDate ? formatLocalYMD(colDate) : '';
                  const isToday = colYMD === todayYMD;
                  const isLastCol = colIdx === DAY_COLUMNS.length - 1;
                  return (
                    <th
                      key={day.thu}
                      className={`py-3 px-2.5 text-center text-xs font-semibold border-b border-[#E2E8F0] ${
                        !isLastCol ? 'border-r' : ''
                      } ${isToday ? 'bg-[#EFF6FF] text-[#1E3A8A]' : 'text-[#0F172A]'}`}
                    >
                      <div>{day.label}</div>
                      {colDate && (
                        <div className="font-mono text-[11px] font-medium text-[#64748B] mt-0.5 tabular-nums">
                          {formatShortDM(colDate)}
                        </div>
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {SHIFT_ROWS.map((shift, rowIdx) => {
                const isLastRow = rowIdx === SHIFT_ROWS.length - 1;
                return (
                  <tr
                    key={shift.key}
                    className={rowIdx % 2 === 1 ? 'bg-[#F8FAFC]/40' : 'bg-white'}
                  >
                    <td
                      className={`p-3 align-middle bg-[#F8FAFC] border-r border-[#E2E8F0] ${
                        !isLastRow ? 'border-b' : ''
                      }`}
                    >
                      <div className="flex flex-col">
                        <span className="text-sm font-semibold text-[#0F172A]">
                          {shift.title}
                        </span>
                        <span className="font-mono text-xs font-medium text-[#1E3A8A]">
                          {shift.sub}
                        </span>
                        <span className="text-[11px] text-[#64748B] tabular-nums mt-0.5">
                          {shift.time}
                        </span>
                      </div>
                    </td>

                    {DAY_COLUMNS.map((day, colIdx) => {
                      const colDate = activeWeek?.dates?.[colIdx];
                      const colYMD = colDate ? formatLocalYMD(colDate) : '';
                      const isToday = colYMD === todayYMD;
                      const isLastCol = colIdx === DAY_COLUMNS.length - 1;

                      const cellItems = visibleScheduleItems.filter((item) => {
                        const matchDay =
                          Number(item.thu) === day.thu ||
                          (day.altThu !== undefined && Number(item.thu) === day.altThu);
                        const startTiet = Number(item.tietBatDau);
                        const matchShift =
                          shift.key === 'afternoon_2'
                            ? startTiet >= shift.min
                            : startTiet >= shift.min && startTiet <= shift.max;
                        return matchDay && matchShift;
                      });

                      return (
                        <td
                          key={`${shift.key}_${day.thu}`}
                          className={`p-2 align-top h-28 border-[#E2E8F0] ${
                            !isLastRow ? 'border-b' : ''
                          } ${!isLastCol ? 'border-r' : ''} ${
                            isToday ? 'bg-[#EFF6FF]/40' : ''
                          }`}
                        >
                          <div className="flex flex-col gap-2 h-full">
                            {cellItems.map((item) => {
                              const isSelected = selectedClassId === item.maLopHocPhan;
                              const clsInfo = classLookup.get(item.maLopHocPhan);
                              const siSoHienTai =
                                item.siSoHienTai ?? clsInfo?.siSoHienTai ?? 0;
                              const siSoToiDa =
                                item.siSoToiDa ?? clsInfo?.siSoToiDa ?? 0;

                              return (
                                <button
                                  key={item.maLichHoc}
                                  type="button"
                                  onClick={() => setSelectedClassId(item.maLopHocPhan)}
                                  className={`w-full text-left p-2.5 rounded-lg transition-all cursor-pointer flex flex-col justify-between gap-1.5 ${
                                    isSelected
                                      ? 'bg-[#1E3A8A] text-white shadow-sm ring-2 ring-[#1E3A8A]/25'
                                      : 'bg-[#EFF6FF] text-[#0F172A] border border-[#BFDBFE] hover:bg-[#DBEAFE]'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-1 flex-wrap">
                                    <span
                                      className={`font-mono text-[11px] font-semibold px-1.5 py-0.5 rounded ${
                                        isSelected
                                          ? 'bg-white/15 text-white'
                                          : 'bg-white text-[#1E3A8A]'
                                      }`}
                                    >
                                      {item.maLopHocPhan}
                                    </span>
                                    <span
                                      className={`text-[11px] font-medium px-1.5 py-0.5 rounded-full tabular-nums ${
                                        isSelected
                                          ? 'bg-white text-[#1E3A8A] font-semibold'
                                          : 'bg-[#DBEAFE] text-[#1E3A8A]'
                                      }`}
                                    >
                                      {isSelected
                                        ? 'Đang chọn xem DSSV'
                                        : `Tiết ${item.tietBatDau}–${item.tietKetThuc}`}
                                    </span>
                                  </div>

                                  <div className="text-xs font-semibold leading-snug line-clamp-2">
                                    {item.tenMonHoc}
                                  </div>

                                  <div
                                    className={`text-[11px] flex flex-col gap-0.5 ${
                                      isSelected ? 'text-blue-100' : 'text-[#475569]'
                                    }`}
                                  >
                                    <span className="truncate">
                                      {item.tenPhong} • Tiết {item.tietBatDau}–
                                      {item.tietKetThuc}
                                    </span>
                                    <span className="tabular-nums">
                                      Sĩ số: {siSoHienTai}/{siSoToiDa}
                                    </span>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Quick Class Pills for the selected semester (helps when a week has no classes or class has no schedule row) */}
        {semesterClasses.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs font-medium text-[#475569] mr-1">
              Lớp phụ trách trong học kỳ:
            </span>
            {semesterClasses.map((cls) => {
              const isSelected = selectedClassId === cls.maLopHocPhan;
              return (
                <button
                  key={cls.maLopHocPhan}
                  type="button"
                  onClick={() => setSelectedClassId(cls.maLopHocPhan)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#1E3A8A] text-white'
                      : 'bg-[#F1F5F9] text-[#334155] hover:bg-[#E2E8F0]'
                  }`}
                >
                  <span className="font-mono font-semibold mr-1">
                    {cls.maLopHocPhan}
                  </span>
                  <span>— {cls.tenMonHoc}</span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Card 2: Selected Class Student Roster */}
      <section className="bg-white border border-[#E2E8F0] rounded-xl shadow-xs p-6 flex flex-col gap-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#E2E8F0] pb-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#EFF6FF] text-[#1E3A8A] flex items-center justify-center shrink-0 mt-0.5">
              <Users className="w-5 h-5" />
            </div>
            <div className="flex flex-col gap-0.5">
              <h2 className="text-lg font-semibold text-[#0F172A]">
                2. Danh sách sinh viên lớp học phần
                {selectedClassMeta ? `: ${selectedClassMeta.maLopHocPhan}` : ''}
              </h2>
              {selectedClassMeta ? (
                <p className="text-sm text-[#475569]">
                  {selectedClassMeta.tenMonHoc} ({selectedClassMeta.soTinChi} TC) •{' '}
                  <span className="font-semibold text-[#1E3A8A] tabular-nums">
                    {rosterStudents.length} sinh viên
                  </span>
                </p>
              ) : (
                <p className="text-sm text-[#475569]">
                  Nhấp vào một lớp học phần trên lịch để xem danh sách sinh viên.
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            disabled={!selectedClassId}
            onClick={() =>
              navigate(`/lecturer/grades?classId=${encodeURIComponent(selectedClassId)}`)
            }
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1E3A8A] hover:bg-[#00236F] text-white text-sm font-medium shadow-xs disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer shrink-0"
          >
            <ClipboardEdit className="w-4 h-4" />
            <span>Chuyển sang Nhập điểm lớp này</span>
          </button>
        </div>

        {/* Search Toolbar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={studentSearch}
              onChange={(e) => setStudentSearch(e.target.value)}
              placeholder="Tìm mã SV, họ tên, lớp, email..."
              className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] pl-9 pr-3 py-2 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:border-[#1E3A8A] focus:bg-white transition-colors"
            />
          </div>
          <span className="text-xs text-[#475569] tabular-nums">
            Hiển thị {filteredStudents.length} / {rosterStudents.length} sinh viên
          </span>
        </div>

        {/* Roster Content */}
        {rosterLoading ? (
          <div className="py-10 flex items-center justify-center gap-3 text-sm text-[#475569]">
            <span className="w-5 h-5 border-2 border-[#1E3A8A] border-t-transparent rounded-full animate-spin" />
            <span>Đang tải danh sách sinh viên...</span>
          </div>
        ) : rosterError ? (
          <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{rosterError}</span>
          </div>
        ) : filteredStudents.length === 0 ? (
          <div className="py-10 text-center flex flex-col items-center gap-2 text-sm text-[#475569]">
            <SearchX className="w-8 h-8 text-[#94A3B8]" />
            <span>
              {rosterStudents.length === 0
                ? 'Lớp học phần này chưa có sinh viên đăng ký còn hiệu lực.'
                : 'Không tìm thấy sinh viên phù hợp với từ khóa tìm kiếm.'}
            </span>
          </div>
        ) : (
          <div className="overflow-x-auto border border-[#E2E8F0] rounded-lg">
            <table className="w-full min-w-[1060px] text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-semibold uppercase tracking-wide text-[#475569]">
                  <th className="py-3 px-3 text-center w-12">STT</th>
                  <th className="py-3 px-3 whitespace-nowrap">Mã ĐK</th>
                  <th className="py-3 px-3 whitespace-nowrap">Mã sinh viên</th>
                  <th className="py-3 px-3 whitespace-nowrap">Họ và tên</th>
                  <th className="py-3 px-3 whitespace-nowrap">Ngày sinh</th>
                  <th className="py-3 px-3 whitespace-nowrap">Giới tính</th>
                  <th className="py-3 px-3 whitespace-nowrap">Lớp sinh hoạt</th>
                  <th className="py-3 px-3 whitespace-nowrap">Email</th>
                  <th className="py-3 px-3 whitespace-nowrap">SĐT</th>
                  <th className="py-3 px-3 whitespace-nowrap">Hình thức</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-sm">
                {filteredStudents.map((st, idx) => (
                  <tr
                    key={st.maDangKy}
                    className="hover:bg-[#F8FAFC] transition-colors"
                  >
                    <td className="py-3 px-3 text-center text-[#475569] tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded bg-[#F1F5F9] font-mono text-xs text-[#334155]">
                        {st.maDangKy}
                      </span>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap font-mono font-semibold text-[#1E3A8A]">
                      {st.maSinhVien}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap font-medium text-[#0F172A]">
                      {st.hoTen}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap text-[#475569] tabular-nums">
                      {formatDate(st.ngaySinh)}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap text-[#475569]">
                      {st.gioiTinh || '—'}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap text-[#0F172A]">
                      {st.lopSinhHoat || '—'}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap text-[#475569]">
                      {st.email || '—'}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap font-mono text-xs text-[#475569] tabular-nums">
                      {st.soDienThoai || '—'}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#EFF6FF] text-[#1E3A8A] text-xs font-medium">
                        {formatHinhThuc(st.hinhThuc)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
