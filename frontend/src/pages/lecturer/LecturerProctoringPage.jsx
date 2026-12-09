import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  ClipboardCheck,
  MapPin,
  RotateCcw,
  Search,
  SearchX,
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

export default function LecturerProctoringPage() {
  const [supervisions, setSupervisions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [semesterFilter, setSemesterFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const fetchSupervisions = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await axiosClient.get('/lecturer/exam-supervision');
      setSupervisions(Array.isArray(res.data?.supervisions) ? res.data.supervisions : []);
    } catch (err) {
      setErrorMsg(
        err.response?.data?.message || 'Không thể tải danh sách lịch coi thi.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSupervisions();
  }, [fetchSupervisions]);

  const todayYMD = useMemo(() => getTodayYMD(), []);

  const enrichedList = useMemo(
    () =>
      supervisions.map((item) => {
        const isUpcoming = item.ngayThi ? item.ngayThi >= todayYMD : false;
        return {
          ...item,
          trangThaiLabel: isUpcoming ? 'Sắp diễn ra' : 'Đã hoàn thành',
          isUpcoming,
        };
      }),
    [supervisions, todayYMD]
  );

  const semesterOptions = useMemo(() => {
    const map = new Map();
    for (const item of enrichedList) {
      if (item.maHocKy && !map.has(item.maHocKy)) {
        map.set(item.maHocKy, {
          maHocKy: item.maHocKy,
          tenHocKy: item.tenHocKy,
          namHoc: item.namHoc,
        });
      }
    }
    return Array.from(map.values());
  }, [enrichedList]);

  const nextUpcomingShift = useMemo(() => {
    const upcoming = enrichedList.filter((item) => item.isUpcoming);
    if (upcoming.length === 0) return null;
    return upcoming[0];
  }, [enrichedList]);

  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedList.filter((item) => {
      if (semesterFilter !== 'all' && item.maHocKy !== semesterFilter) {
        return false;
      }
      if (statusFilter !== 'all' && item.trangThaiLabel !== statusFilter) {
        return false;
      }
      if (q) {
        const haystack = [
          item.maPhanCong,
          item.maLichThi,
          item.maMonHoc,
          item.tenMonHoc,
          item.tenPhong,
          item.nhiemVu,
          item.hinhThucThi,
          item.tenHocKy,
          item.namHoc,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [enrichedList, semesterFilter, statusFilter, searchQuery]);

  const hasActiveFilter =
    semesterFilter !== 'all' || statusFilter !== 'all' || searchQuery.trim() !== '';

  const resetFilters = () => {
    setSemesterFilter('all');
    setStatusFilter('all');
    setSearchQuery('');
  };

  if (loading) {
    return (
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-8 flex items-center justify-center gap-3 text-sm text-[#475569]">
        <span className="w-5 h-5 border-2 border-[#1E3A8A] border-t-transparent rounded-full animate-spin" />
        <span>Đang tải lịch coi thi được phân công...</span>
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div className="bg-white border border-red-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 text-red-700">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span className="text-sm font-medium">{errorMsg}</span>
        </div>
        <button
          type="button"
          onClick={fetchSupervisions}
          className="px-4 py-2 rounded-lg bg-[#1E3A8A] hover:bg-[#00236F] text-white text-sm font-medium transition-colors cursor-pointer"
        >
          Thử lại
        </button>
      </div>
    );
  }

  const upcomingCount = enrichedList.filter((item) => item.isUpcoming).length;

  return (
    <div className="flex flex-col gap-6">
      {/* Page Header & KPI Cards */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold text-[#0F172A] tracking-tight">
            Lịch coi thi được phân công
          </h1>
          <p className="text-sm text-[#475569]">
            Tra cứu thời gian, phòng thi, hình thức thi và nhiệm vụ coi thi được Phòng Đào tạo phân công.
          </p>
        </div>

        <div className="flex flex-wrap items-stretch gap-3 shrink-0">
          <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-white border border-[#E2E8F0] shadow-xs">
            <div className="w-9 h-9 rounded-lg bg-[#EFF6FF] text-[#1E3A8A] flex items-center justify-center shrink-0">
              <ClipboardCheck className="w-5 h-5" />
            </div>
            <div className="flex flex-col">
              <span className="text-xs font-medium text-[#475569]">
                Tổng số ca được giao
              </span>
              <span className="text-base font-semibold text-[#0F172A] tabular-nums">
                {enrichedList.length} ca ({upcomingCount} sắp diễn ra)
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-white border border-[#E2E8F0] shadow-xs">
            <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
              <CalendarClock className="w-5 h-5" />
            </div>
            <div className="flex flex-col">
              <span className="text-xs font-medium text-[#475569]">
                Ca thi sắp tới
              </span>
              {nextUpcomingShift ? (
                <span className="text-base font-semibold text-[#0F172A] tabular-nums">
                  {formatDate(nextUpcomingShift.ngayThi)} ({nextUpcomingShift.gioBatDau})
                </span>
              ) : (
                <span className="text-sm font-medium text-[#475569]">
                  Không có ca sắp tới
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-xs p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-4 items-end">
          <div className="lg:col-span-3 flex flex-col gap-1.5">
            <label
              htmlFor="proctor-semester"
              className="text-xs font-medium text-[#475569]"
            >
              Học kỳ
            </label>
            <select
              id="proctor-semester"
              value={semesterFilter}
              onChange={(e) => setSemesterFilter(e.target.value)}
              className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-sm text-[#0F172A] focus:outline-none focus:border-[#1E3A8A] focus:bg-white transition-colors"
            >
              <option value="all">Tất cả học kỳ</option>
              {semesterOptions.map((sem) => (
                <option key={sem.maHocKy} value={sem.maHocKy}>
                  {sem.tenHocKy} ({sem.namHoc})
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-3 flex flex-col gap-1.5">
            <label
              htmlFor="proctor-status"
              className="text-xs font-medium text-[#475569]"
            >
              Trạng thái
            </label>
            <select
              id="proctor-status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-sm text-[#0F172A] focus:outline-none focus:border-[#1E3A8A] focus:bg-white transition-colors"
            >
              <option value="all">Tất cả trạng thái</option>
              <option value="Sắp diễn ra">Sắp diễn ra</option>
              <option value="Đã hoàn thành">Đã hoàn thành</option>
            </select>
          </div>

          <div className="lg:col-span-4 flex flex-col gap-1.5">
            <label
              htmlFor="proctor-search"
              className="text-xs font-medium text-[#475569]"
            >
              Tìm kiếm
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="proctor-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm mã HP, tên môn, phòng thi, nhiệm vụ..."
                className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] pl-9 pr-3 py-2 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:border-[#1E3A8A] focus:bg-white transition-colors"
              />
            </div>
          </div>

          <div className="lg:col-span-2 flex justify-end">
            <button
              type="button"
              onClick={resetFilters}
              disabled={!hasActiveFilter}
              className="w-full lg:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E2E8F0] bg-white text-sm font-medium text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Đặt lại</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Proctoring Table */}
      <section className="bg-white border border-[#E2E8F0] rounded-xl shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <ClipboardCheck className="w-5 h-5 text-[#1E3A8A]" />
            <h2 className="text-base font-semibold text-[#0F172A]">
              Danh sách ca coi thi được phân công
            </h2>
          </div>
          <span className="px-3 py-1 rounded-full bg-[#EFF6FF] text-[#1E3A8A] text-xs font-semibold tabular-nums">
            {filteredList.length} ca thi
          </span>
        </div>

        {filteredList.length === 0 ? (
          <div className="py-12 px-4 text-center flex flex-col items-center gap-2">
            <SearchX className="w-9 h-9 text-[#94A3B8]" />
            <p className="text-sm text-[#475569]">
              {enrichedList.length === 0
                ? 'Hiện chưa có ca coi thi nào được phân công cho bạn.'
                : 'Không tìm thấy ca coi thi phù hợp với bộ lọc hiện tại.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1040px] text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-semibold uppercase tracking-wide text-[#475569]">
                  <th className="px-4 py-3 text-center w-14">STT</th>
                  <th className="px-4 py-3 whitespace-nowrap">Mã phân công</th>
                  <th className="px-4 py-3 whitespace-nowrap">Mã &amp; Tên học phần</th>
                  <th className="px-4 py-3 whitespace-nowrap">Học kỳ</th>
                  <th className="px-4 py-3 whitespace-nowrap">Hình thức thi</th>
                  <th className="px-4 py-3 whitespace-nowrap">Ngày thi &amp; Giờ thi</th>
                  <th className="px-4 py-3 whitespace-nowrap">Phòng thi</th>
                  <th className="px-4 py-3 whitespace-nowrap">Nhiệm vụ phân công</th>
                  <th className="px-4 py-3 whitespace-nowrap">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-sm">
                {filteredList.map((item, idx) => {
                  const isMainProctor =
                    typeof item.nhiemVu === 'string' &&
                    (item.nhiemVu.includes('1') ||
                      item.nhiemVu.toLowerCase().includes('chính'));
                  return (
                    <tr
                      key={item.maPhanCong}
                      className="hover:bg-[#F8FAFC] transition-colors"
                    >
                      <td className="px-4 py-3.5 text-center text-[#475569] tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="flex flex-col gap-0.5">
                          <span className="inline-block w-fit px-2 py-0.5 rounded bg-[#F1F5F9] font-mono text-xs font-medium text-[#0F172A]">
                            {item.maPhanCong}
                          </span>
                          <span className="font-mono text-[11px] text-[#64748B]">
                            {item.maLichThi}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-col">
                          <span className="font-medium text-[#0F172A]">
                            <span className="font-mono text-xs font-semibold text-[#1E3A8A] mr-1.5">
                              {item.maMonHoc}
                            </span>
                            {item.tenMonHoc}
                          </span>
                          <span className="text-xs text-[#64748B]">
                            {item.soTinChi} tín chỉ
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-[#475569]">
                        <div className="flex flex-col">
                          <span className="font-medium text-[#0F172A]">
                            {item.tenHocKy}
                          </span>
                          <span className="text-xs text-[#64748B]">{item.namHoc}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#F1F5F9] text-[#334155] text-xs font-medium">
                          {item.hinhThucThi}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap tabular-nums">
                        <div className="flex flex-col">
                          <span className="font-semibold text-[#0F172A]">
                            {formatDate(item.ngayThi)} • {item.gioBatDau}
                          </span>
                          <span className="text-xs text-[#475569]">
                            Thời lượng: {item.thoiLuong} phút
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="flex items-start gap-1.5">
                          <MapPin className="w-4 h-4 text-[#1E3A8A] mt-0.5 shrink-0" />
                          <div className="flex flex-col">
                            <span className="font-medium text-[#0F172A]">
                              {item.tenPhong}
                            </span>
                            <span className="text-xs text-[#64748B] tabular-nums">
                              Sức chứa: {item.sucChua} chỗ
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold ${
                            isMainProctor
                              ? 'bg-[#EFF6FF] text-[#1E3A8A] border border-[#BFDBFE]'
                              : 'bg-slate-100 text-slate-700 border border-slate-200'
                          }`}
                        >
                          {item.nhiemVu}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        {item.isUpcoming ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-xs font-semibold">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                            Sắp diễn ra
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            Đã hoàn thành
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
