import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  MapPin,
  User,
} from 'lucide-react';
import axiosClient from '../../api/axiosClient';

const SHIFTS = [
  { id: 's1', ca: 'Ca Sáng', label: 'Tiết 1–3', time: '07:00–09:30', minTiet: 1, maxTiet: 3 },
  { id: 's2', ca: 'Ca Sáng', label: 'Tiết 4–6', time: '09:40–12:10', minTiet: 4, maxTiet: 6 },
  { id: 's3', ca: 'Ca Chiều', label: 'Tiết 7–9', time: '13:00–15:30', minTiet: 7, maxTiet: 9 },
  { id: 's4', ca: 'Ca Chiều', label: 'Tiết 10–12', time: '15:40–18:10', minTiet: 10, maxTiet: 12 },
];

const DAYS = [
  { key: 2, label: 'Thứ 2', offset: 0 },
  { key: 3, label: 'Thứ 3', offset: 1 },
  { key: 4, label: 'Thứ 4', offset: 2 },
  { key: 5, label: 'Thứ 5', offset: 3 },
  { key: 6, label: 'Thứ 6', offset: 4 },
  { key: 7, label: 'Thứ 7', offset: 5 },
  { key: 8, label: 'Chủ nhật', offset: 6 },
];

function parseLocalYMD(ymdStr) {
  if (!ymdStr || typeof ymdStr !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymdStr.trim());
  if (!match) return null;
  const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

function toYMD(date) {
  const yyyy = String(date.getFullYear()).padStart(4, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function toDM(date) {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}`;
}

function toDMY(date) {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${date.getFullYear()}`;
}

function addDays(date, days) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
  return d;
}

function getMondayOfWeek(date) {
  const day = date.getDay(); // 0 = Sun, 1 = Mon, ...
  const diff = day === 0 ? -6 : 1 - day;
  return addDays(date, diff);
}

function normalizeThu(rawThu) {
  const num = Number(rawThu);
  if (num === 1) return 8;
  return num;
}

function buildWeeksForSemester(semester) {
  const today = new Date();
  const todayMidnight = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const startParsed = parseLocalYMD(semester?.ngayBatDau);
  const endParsed = parseLocalYMD(semester?.ngayKetThuc);

  const firstMonday = startParsed
    ? getMondayOfWeek(startParsed)
    : getMondayOfWeek(todayMidnight);
  const lastSunday = endParsed
    ? addDays(getMondayOfWeek(endParsed), 6)
    : addDays(firstMonday, 15 * 7 - 1);

  const weeks = [];
  let cursor = firstMonday;
  let index = 1;
  while (cursor <= lastSunday && index <= 40) {
    const weekStart = cursor;
    const weekEnd = addDays(weekStart, 6);
    weeks.push({
      index,
      startDate: weekStart,
      endDate: weekEnd,
      startYMD: toYMD(weekStart),
      endYMD: toYMD(weekEnd),
      label: `Tuần ${String(index).padStart(2, '0')} (${toDMY(weekStart)} – ${toDMY(weekEnd)})`,
    });
    cursor = addDays(cursor, 7);
    index += 1;
  }
  return weeks;
}

function pickDefaultWeekIndex(weeks) {
  if (!weeks || weeks.length === 0) return 0;
  const todayYMD = toYMD(new Date());
  const currentIdx = weeks.findIndex(
    (w) => todayYMD >= w.startYMD && todayYMD <= w.endYMD
  );
  return currentIdx >= 0 ? currentIdx : 0;
}

export default function StudentSchedulePage() {
  const [semesters, setSemesters] = useState([]);
  const [selectedSemesterId, setSelectedSemesterId] = useState('');
  const [selectedWeekIndex, setSelectedWeekIndex] = useState(0);
  const [schedule, setSchedule] = useState([]);
  const [loadingInit, setLoadingInit] = useState(true);
  const [loadingSchedule, setLoadingSchedule] = useState(false);
  const [error, setError] = useState('');
  const scheduleRequestSeqRef = useRef(0);

  useEffect(() => {
    let active = true;
    async function initSemesters() {
      setLoadingInit(true);
      setError('');
      try {
        const [coursesRes, gradesRes] = await Promise.allSettled([
          axiosClient.get('/student/courses'),
          axiosClient.get('/student/grades'),
        ]);

        const semesterMap = new Map();
        let defaultMaHocKy = '';

        if (coursesRes.status === 'fulfilled' && coursesRes.value.data?.hocKy) {
          const cur = coursesRes.value.data.hocKy;
          defaultMaHocKy = cur.maHocKy;
          semesterMap.set(cur.maHocKy, {
            maHocKy: cur.maHocKy,
            tenHocKy: cur.tenHocKy,
            namHoc: cur.namHoc,
            ngayBatDau: cur.ngayBatDau,
            ngayKetThuc: cur.ngayKetThuc,
          });
        }

        if (gradesRes.status === 'fulfilled' && Array.isArray(gradesRes.value.data?.hocKy)) {
          for (const hk of gradesRes.value.data.hocKy) {
            if (!semesterMap.has(hk.maHocKy)) {
              semesterMap.set(hk.maHocKy, {
                maHocKy: hk.maHocKy,
                tenHocKy: hk.tenHocKy,
                namHoc: hk.namHoc,
                ngayBatDau: hk.ngayBatDau,
                ngayKetThuc: hk.ngayKetThuc,
              });
            }
          }
        }

        const list = Array.from(semesterMap.values()).sort((a, b) =>
          String(b.ngayBatDau || '').localeCompare(String(a.ngayBatDau || ''))
        );

        if (!active) return;
        setSemesters(list);
        const initialId = defaultMaHocKy || list[0]?.maHocKy || 'HK1_2026_2027';
        setSelectedSemesterId(initialId);
      } catch (err) {
        if (!active) return;
        setError(err.response?.data?.message || 'Không thể tải danh sách học kỳ.');
      } finally {
        if (active) setLoadingInit(false);
      }
    }

    initSemesters();
    return () => {
      active = false;
    };
  }, []);

  const currentSemesterObj = useMemo(
    () => semesters.find((s) => s.maHocKy === selectedSemesterId) || null,
    [semesters, selectedSemesterId]
  );

  const weeks = useMemo(
    () => buildWeeksForSemester(currentSemesterObj),
    [currentSemesterObj]
  );

  useEffect(() => {
    setSelectedWeekIndex(pickDefaultWeekIndex(weeks));
  }, [weeks]);

  const fetchSchedule = useCallback(async (maHocKy) => {
    if (!maHocKy) return;
    const requestId = ++scheduleRequestSeqRef.current;
    setLoadingSchedule(true);
    setError('');
    try {
      const res = await axiosClient.get(
        `/student/schedule?maHocKy=${encodeURIComponent(maHocKy)}`
      );
      if (requestId !== scheduleRequestSeqRef.current) return;
      setSchedule(Array.isArray(res.data?.schedule) ? res.data.schedule : []);
    } catch (err) {
      if (requestId !== scheduleRequestSeqRef.current) return;
      setError(err.response?.data?.message || 'Không thể tải thời khóa biểu.');
      setSchedule([]);
    } finally {
      if (requestId === scheduleRequestSeqRef.current) {
        setLoadingSchedule(false);
      }
    }
  }, []);

  useEffect(() => {
    if (selectedSemesterId) {
      fetchSchedule(selectedSemesterId);
    }
  }, [selectedSemesterId, fetchSchedule]);

  const selectedWeek = weeks[selectedWeekIndex] || weeks[0] || null;
  const todayYMD = toYMD(new Date());

  const visibleItems = useMemo(() => {
    if (!selectedWeek) return schedule;
    return schedule.filter((item) => {
      if (!item.ngayBatDau || !item.ngayKetThuc) return true;
      return (
        String(item.ngayBatDau) <= selectedWeek.endYMD &&
        String(item.ngayKetThuc) >= selectedWeek.startYMD
      );
    });
  }, [schedule, selectedWeek]);

  const handlePrevWeek = () => {
    setSelectedWeekIndex((prev) => Math.max(0, prev - 1));
  };

  const handleNextWeek = () => {
    setSelectedWeekIndex((prev) => Math.min(weeks.length - 1, prev + 1));
  };

  const handleCurrentWeek = () => {
    setSelectedWeekIndex(pickDefaultWeekIndex(weeks));
  };

  if (loadingInit) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="flex items-center gap-3 text-[#475569]">
          <div className="w-6 h-6 border-2 border-[#1E3A8A] border-t-transparent rounded-full animate-spin" />
          <span className="text-sm font-medium">Đang tải thời khóa biểu...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#0F172A] tracking-tight">
            Thời khóa biểu tuần
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Lịch học chi tiết theo từng tuần của các lớp học phần đã đăng ký (LICHHOC).
          </p>
        </div>

        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white border border-[#E2E8F0] w-fit">
          <CalendarDays className="w-4 h-4 text-[#1E3A8A]" />
          <span className="text-xs font-medium text-[#475569]">Buổi học tuần này:</span>
          <span className="font-mono text-sm font-semibold text-[#1E3A8A] tabular-nums">
            {visibleItems.length} buổi
          </span>
        </div>
      </div>

      {/* Toolbar */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          {/* Semester Selector */}
          <select
            aria-label="Chọn học kỳ"
            value={selectedSemesterId}
            onChange={(e) => setSelectedSemesterId(e.target.value)}
            className="bg-[#F8FAFC] border border-[#E2E8F0] text-[#0F172A] text-sm font-medium px-3 py-2 rounded-lg focus:outline-none focus:border-[#1E3A8A] cursor-pointer"
          >
            {semesters.length === 0 ? (
              <option value={selectedSemesterId}>Học kỳ hiện tại</option>
            ) : (
              semesters.map((sem) => (
                <option key={sem.maHocKy} value={sem.maHocKy}>
                  {sem.tenHocKy} ({sem.namHoc})
                </option>
              ))
            )}
          </select>

          {/* Week Selector */}
          <select
            aria-label="Chọn tuần"
            value={selectedWeekIndex}
            onChange={(e) => setSelectedWeekIndex(Number(e.target.value))}
            className="bg-[#F8FAFC] border border-[#E2E8F0] text-[#0F172A] text-sm font-medium px-3 py-2 rounded-lg focus:outline-none focus:border-[#1E3A8A] cursor-pointer"
          >
            {weeks.map((w, idx) => (
              <option key={w.startYMD} value={idx}>
                {w.label}
              </option>
            ))}
          </select>
        </div>

        {/* Week Navigation Buttons */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handlePrevWeek}
            disabled={selectedWeekIndex <= 0}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] hover:bg-[#F1F5F9] text-[#0F172A] text-xs font-semibold transition-colors disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Tuần trước</span>
          </button>
          <button
            type="button"
            onClick={handleCurrentWeek}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1E3A8A] hover:bg-[#00236F] text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Tuần hiện tại</span>
          </button>
          <button
            type="button"
            onClick={handleNextWeek}
            disabled={selectedWeekIndex >= weeks.length - 1}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] hover:bg-[#F1F5F9] text-[#0F172A] text-xs font-semibold transition-colors disabled:opacity-40 cursor-pointer"
          >
            <span>Tuần sau</span>
            <ChevronRight className="w-4 h-4" />
          </button>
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

      {/* Weekly Schedule Grid Card */}
      <section className="bg-white border border-[#CBD5E1] rounded-xl p-5 shadow-[0_2px_8px_rgba(15,23,42,0.06)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-[#0F172A]">
            Lịch học trong tuần
            {selectedWeek ? ` — Tuần ${String(selectedWeek.index).padStart(2, '0')}` : ''}
          </h2>
          {loadingSchedule && (
            <span className="text-xs text-[#475569]">Đang cập nhật lịch học...</span>
          )}
        </div>

        <div className="w-full overflow-x-auto pb-1">
          <div className="min-w-[1080px] grid grid-cols-8 border border-[#CBD5E1] rounded-lg overflow-hidden bg-white">
            {/* Header Row */}
            <div className="bg-[#F1F5F9] border-b border-r border-[#CBD5E1] p-3 flex flex-col justify-center items-center text-center">
              <span className="text-xs font-semibold text-[#475569] uppercase tracking-wider">
                Ca / Tiết
              </span>
            </div>

            {DAYS.map((day, dayIdx) => {
              const dayDate = selectedWeek
                ? addDays(selectedWeek.startDate, day.offset)
                : null;
              const dayYMD = dayDate ? toYMD(dayDate) : '';
              const isToday = dayYMD === todayYMD;
              const isLastCol = dayIdx === DAYS.length - 1;

              return (
                <div
                  key={day.key}
                  className={`border-b border-[#CBD5E1] ${
                    isLastCol ? '' : 'border-r'
                  } p-3 flex flex-col items-center justify-center text-center ${
                    isToday ? 'bg-[#DCE1FF]' : 'bg-[#F1F5F9]'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    {isToday && (
                      <span className="w-1.5 h-1.5 rounded-full bg-[#1E3A8A]" />
                    )}
                    <span
                      className={`text-sm font-semibold ${
                        isToday ? 'text-[#1E3A8A]' : 'text-[#0F172A]'
                      }`}
                    >
                      {day.label}
                    </span>
                  </div>
                  {dayDate && (
                    <span
                      className={`font-mono text-xs mt-0.5 ${
                        isToday ? 'text-[#1E3A8A] font-medium' : 'text-[#475569]'
                      }`}
                    >
                      {toDM(dayDate)}
                    </span>
                  )}
                </div>
              );
            })}

            {/* 4 Shift Rows */}
            {SHIFTS.map((shift, shiftIdx) => {
              const isLastRow = shiftIdx === SHIFTS.length - 1;

              return (
                <div key={shift.id} className="contents">
                  {/* Shift Label Cell */}
                  <div
                    className={`bg-[#F8FAFC] border-r border-[#E2E8F0] ${
                      isLastRow ? '' : 'border-b'
                    } p-3 flex flex-col justify-center items-center text-center min-h-[124px]`}
                  >
                    <span className="text-[11px] font-semibold text-[#1E3A8A] uppercase tracking-wider">
                      {shift.ca}
                    </span>
                    <span className="text-sm font-semibold text-[#0F172A] mt-0.5">
                      {shift.label}
                    </span>
                    <span className="font-mono text-xs text-[#64748B] mt-1">
                      {shift.time}
                    </span>
                  </div>

                  {/* 7 Day Cells */}
                  {DAYS.map((day, dayIdx) => {
                    const isLastCol = dayIdx === DAYS.length - 1;
                    const dayDate = selectedWeek
                      ? addDays(selectedWeek.startDate, day.offset)
                      : null;
                    const isToday = dayDate ? toYMD(dayDate) === todayYMD : false;

                    const cellItems = visibleItems.filter((item) => {
                      const itemThu = normalizeThu(item.thu);
                      const startTiet = Number(item.tietBatDau);
                      return (
                        itemThu === day.key &&
                        startTiet >= shift.minTiet &&
                        startTiet <= shift.maxTiet
                      );
                    });

                    return (
                      <div
                        key={`${shift.id}-${day.key}`}
                        className={`${isLastRow ? '' : 'border-b'} ${
                          isLastCol ? '' : 'border-r'
                        } border-[#E2E8F0] p-1.5 min-h-[124px] flex flex-col gap-1.5 ${
                          isToday ? 'bg-[#EFF6FF]/40' : 'bg-white'
                        }`}
                      >
                        {cellItems.map((item) => (
                          <div
                            key={
                              item.maLichHoc ||
                              `${item.maLopHocPhan}-${item.thu}-${item.tietBatDau}`
                            }
                            className="w-full flex-1 bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-blue-200/70 rounded-lg p-2.5 flex flex-col justify-between relative overflow-hidden transition-colors"
                          >
                            <div className="absolute left-0 top-0 bottom-0 w-1 bg-[#1E3A8A]" />
                            <div className="pl-1.5 space-y-1">
                              <div className="flex items-center justify-between gap-1 flex-wrap">
                                <span className="font-mono text-[11px] font-semibold text-[#1E3A8A] bg-white px-1.5 py-0.5 rounded border border-blue-100">
                                  {item.maLopHocPhan}
                                </span>
                                <span className="font-mono text-[10px] font-medium text-[#1E3A8A] bg-blue-100/80 px-1.5 py-0.5 rounded">
                                  Tiết {item.tietBatDau}–{item.tietKetThuc}
                                </span>
                              </div>
                              <div className="text-xs font-semibold text-[#0F172A] leading-snug">
                                {item.tenMonHoc}
                              </div>
                            </div>
                            <div className="pl-1.5 pt-2 space-y-0.5 text-[11px] text-[#475569]">
                              <div className="flex items-center gap-1">
                                <MapPin className="w-3.5 h-3.5 text-[#1E3A8A] shrink-0" />
                                <span className="truncate">
                                  Phòng {item.tenPhong || item.maPhongHoc}
                                </span>
                              </div>
                              <div className="flex items-center gap-1">
                                <User className="w-3.5 h-3.5 text-[#1E3A8A] shrink-0" />
                                <span className="truncate">
                                  {item.tenGiangVien || 'Chưa phân công'}
                                </span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
