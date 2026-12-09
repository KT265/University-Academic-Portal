import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BarChart3,
  Building2,
  CheckCircle2,
  Filter,
  Layers,
  PieChart,
  RefreshCw,
  Search,
  Users,
  Wallet,
} from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { formatCurrency, formatDate } from '../../utils/formatters';

function getStatusLabel(trangThai) {
  switch (trangThai) {
    case 'DaDong':
      return {
        label: 'Đã đóng',
        classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        dot: 'bg-emerald-600',
      };
    case 'ConNo':
      return {
        label: 'Còn nợ (Quá hạn)',
        classes: 'bg-red-50 text-red-700 border-red-200',
        dot: 'bg-red-600',
      };
    case 'ChuaDong':
    default:
      return {
        label: 'Chưa đóng',
        classes: 'bg-amber-50 text-amber-800 border-amber-200',
        dot: 'bg-amber-600',
      };
  }
}

function getKhoaFromLop(lopSinhHoat) {
  const lop =
    lopSinhHoat && String(lopSinhHoat).trim() !== ''
      ? String(lopSinhHoat).trim()
      : 'Chưa phân lớp';
  return lop !== 'Chưa phân lớp' && lop.includes('-') ? lop.split('-')[0] : lop;
}

export default function FinanceStatsPage() {
  const [stats, setStats] = useState({
    todayYMD: '',
    phaiThu: 0,
    daThu: 0,
    conNo: 0,
    tongKhoanThu: 0,
    soKhoanQuaHan: 0,
    byTrangThai: [],
    byLopSinhHoat: [],
    byKhoa: [],
  });
  const [invoices, setInvoices] = useState([]);
  const [tuitionRates, setTuitionRates] = useState([]);
  const [debtsData, setDebtsData] = useState({
    todayYMD: '',
    tongNo: 0,
    soKhoanNo: 0,
    soKhoanQuaHan: 0,
    debts: [],
  });

  const [loading, setLoading] = useState(true);
  const [debtsLoading, setDebtsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Breakdown view tab: byKhoa vs byLopSinhHoat
  const [orgTab, setOrgTab] = useState('khoa'); // 'khoa' | 'lop'

  // Filters
  const [selectedMaHocPhi, setSelectedMaHocPhi] = useState('');
  const [filterKhoa, setFilterKhoa] = useState('');
  const [filterLop, setFilterLop] = useState('');
  const [filterMaSV, setFilterMaSV] = useState('');
  const [filterQuaHan, setFilterQuaHan] = useState('ALL'); // 'ALL' | 'true' | 'false'

  const debtSectionRef = useRef(null);

  const fetchAllStats = useCallback(async () => {
    const [statsRes, debtsRes, invoicesRes, ratesRes] = await Promise.all([
      axiosClient.get('/finance/stats'),
      axiosClient.get('/finance/debts'),
      axiosClient.get('/finance/invoices'),
      axiosClient.get('/finance/tuition-rates'),
    ]);
    return { statsRes, debtsRes, invoicesRes, ratesRes };
  }, []);

  const applyAllStats = useCallback(({ statsRes, debtsRes, invoicesRes, ratesRes }) => {
    setStats({
      todayYMD: statsRes.data?.todayYMD || '',
      phaiThu: Number(statsRes.data?.phaiThu ?? 0),
      daThu: Number(statsRes.data?.daThu ?? 0),
      conNo: Number(statsRes.data?.conNo ?? 0),
      tongKhoanThu: Number(statsRes.data?.tongKhoanThu ?? 0),
      soKhoanQuaHan: Number(statsRes.data?.soKhoanQuaHan ?? 0),
      byTrangThai: Array.isArray(statsRes.data?.byTrangThai) ? statsRes.data.byTrangThai : [],
      byLopSinhHoat: Array.isArray(statsRes.data?.byLopSinhHoat)
        ? statsRes.data.byLopSinhHoat
        : [],
      byKhoa: Array.isArray(statsRes.data?.byKhoa) ? statsRes.data.byKhoa : [],
    });

    setDebtsData({
      todayYMD: debtsRes.data?.todayYMD || '',
      tongNo: Number(debtsRes.data?.tongNo ?? 0),
      soKhoanNo: Number(debtsRes.data?.soKhoanNo ?? 0),
      soKhoanQuaHan: Number(debtsRes.data?.soKhoanQuaHan ?? 0),
      debts: Array.isArray(debtsRes.data?.debts) ? debtsRes.data.debts : [],
    });

    setInvoices(Array.isArray(invoicesRes.data?.invoices) ? invoicesRes.data.invoices : []);
    setTuitionRates(Array.isArray(ratesRes.data?.tuitionRates) ? ratesRes.data.tuitionRates : []);
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const result = await fetchAllStats();
      applyAllStats(result);
    } catch (err) {
      setErrorMsg(
        err.response?.data?.message || 'Không thể tải dữ liệu thống kê và công nợ tài chính.'
      );
    } finally {
      setLoading(false);
    }
  }, [fetchAllStats, applyAllStats]);

  const fetchFilteredDebts = useCallback(async (lop, maSV, quaHan) => {
    setDebtsLoading(true);
    try {
      const params = {};
      if (lop && lop.trim()) params.lopSinhHoat = lop.trim();
      if (maSV && maSV.trim()) params.maSinhVien = maSV.trim();
      if (quaHan === 'true' || quaHan === 'false') params.quaHan = quaHan;

      const res = await axiosClient.get('/finance/debts', { params });
      setDebtsData({
        todayYMD: res.data?.todayYMD || '',
        tongNo: Number(res.data?.tongNo ?? 0),
        soKhoanNo: Number(res.data?.soKhoanNo ?? 0),
        soKhoanQuaHan: Number(res.data?.soKhoanQuaHan ?? 0),
        debts: Array.isArray(res.data?.debts) ? res.data.debts : [],
      });
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Không thể lọc danh sách công nợ.');
    } finally {
      setDebtsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchAllStats()
      .then((result) => {
        if (!active) return;
        applyAllStats(result);
        setErrorMsg('');
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(
          err.response?.data?.message || 'Không thể tải dữ liệu thống kê và công nợ tài chính.'
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchAllStats, applyAllStats]);

  // Client-side breakdown by HOCPHI (Học kỳ / Đợt thu)
  const byHocPhiSummary = useMemo(() => {
    const rateMap = new Map();
    for (const rate of tuitionRates) {
      rateMap.set(rate.maHocPhi, rate);
    }

    const buckets = new Map();
    for (const rate of tuitionRates) {
      buckets.set(rate.maHocPhi, {
        key: rate.maHocPhi,
        maHocPhi: rate.maHocPhi,
        tenHocPhi: rate.tenHocPhi,
        hanNop: rate.hanNop,
        soKhoan: 0,
        phaiThu: 0,
        daThu: 0,
        conNo: 0,
      });
    }

    for (const inv of invoices) {
      const key = inv.maHocPhi || '__OTHER__';
      if (!buckets.has(key)) {
        const rateInfo = inv.maHocPhi ? rateMap.get(inv.maHocPhi) : null;
        buckets.set(key, {
          key,
          maHocPhi: inv.maHocPhi || null,
          tenHocPhi:
            inv.tenHocPhi || rateInfo?.tenHocPhi || (inv.maHocPhi ? inv.maHocPhi : 'Khoản thu khác'),
          hanNop: rateInfo?.hanNop || null,
          soKhoan: 0,
          phaiThu: 0,
          daThu: 0,
          conNo: 0,
        });
      }
      const b = buckets.get(key);
      const due = Number(inv.soTienPhaiThu || 0);
      const paid = Number(inv.soTienNop || 0);
      b.soKhoan += 1;
      b.phaiThu += due;
      b.daThu += paid;
      b.conNo += Math.max(0, due - paid);
    }

    return Array.from(buckets.values()).filter((b) => b.soKhoan > 0 || b.maHocPhi !== null);
  }, [invoices, tuitionRates]);

  const filteredDebts = useMemo(() => {
    return debtsData.debts.filter((item) => {
      if (selectedMaHocPhi === '__OTHER__' && item.maHocPhi !== null) return false;
      if (selectedMaHocPhi && selectedMaHocPhi !== '__OTHER__' && item.maHocPhi !== selectedMaHocPhi) {
        return false;
      }
      if (filterKhoa && getKhoaFromLop(item.lopSinhHoat) !== filterKhoa) {
        return false;
      }
      return true;
    });
  }, [debtsData.debts, selectedMaHocPhi, filterKhoa]);

  const filteredDebtsStats = useMemo(() => {
    const tongNo = filteredDebts.reduce((sum, d) => sum + Number(d.soTienPhaiThu || 0), 0);
    const soKhoanQuaHan = filteredDebts.filter((d) => d.quaHan).length;
    return {
      tongNo,
      soKhoanNo: filteredDebts.length,
      soKhoanQuaHan,
    };
  }, [filteredDebts]);

  const collectionPct = useMemo(() => {
    if (stats.phaiThu <= 0) return 0;
    return Math.round((stats.daThu / stats.phaiThu) * 1000) / 10;
  }, [stats.phaiThu, stats.daThu]);

  const globalUnpaidCount = useMemo(() => {
    return stats.byTrangThai
      .filter((st) => st.trangThai === 'ChuaDong' || st.trangThai === 'ConNo')
      .reduce((sum, st) => sum + Number(st.soKhoan || 0), 0);
  }, [stats.byTrangThai]);

  const handleFilterDebtsSubmit = (e) => {
    e.preventDefault();
    fetchFilteredDebts(filterLop, filterMaSV, filterQuaHan);
  };

  const handleResetDebtFilters = () => {
    setSelectedMaHocPhi('');
    setFilterKhoa('');
    setFilterLop('');
    setFilterMaSV('');
    setFilterQuaHan('ALL');
    fetchFilteredDebts('', '', 'ALL');
  };

  const handleJumpToClassDebts = (lop) => {
    setFilterKhoa('');
    setFilterLop(lop);
    fetchFilteredDebts(lop, filterMaSV, filterQuaHan);
    debtSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleJumpToKhoaDebts = (khoa) => {
    setFilterLop('');
    setFilterKhoa(khoa);
    fetchFilteredDebts('', filterMaSV, filterQuaHan);
    debtSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleJumpToHocPhiDebts = (maHocPhiKey) => {
    setSelectedMaHocPhi((prev) => (prev === maHocPhiKey ? '' : maHocPhiKey));
    debtSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#0F172A] tracking-tight">
            Thống kê &amp; Báo cáo Tài chính Học phí
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Tổng hợp số liệu phải thu, thực thu, dư nợ theo đợt thu học phí, trạng thái, khoa và lớp
            sinh hoạt.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {stats.todayYMD && (
            <span className="inline-flex items-center px-3 py-1.5 rounded-lg bg-white border border-[#E2E8F0] text-xs font-mono text-[#475569]">
              Ngày đối soát: {formatDate(stats.todayYMD)}
            </span>
          )}
          <button
            type="button"
            onClick={loadAll}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white border border-[#E2E8F0] text-sm font-medium text-[#334155] hover:bg-[#F8FAFC] transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-[#1E3A8A]' : ''}`} />
            <span>Làm mới số liệu</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-center gap-2.5 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm font-medium"
        >
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Top 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-3">
            <span className="text-xs font-semibold text-[#475569] uppercase tracking-wider">
              Tổng phải thu
            </span>
            <div className="w-9 h-9 rounded-lg bg-[#EFF6FF] text-[#1E3A8A] flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div>
            <p className="text-2xl font-semibold text-[#0F172A] font-mono tabular-nums">
              {formatCurrency(stats.phaiThu)}
            </p>
            <p className="text-xs text-[#64748B] mt-1">
              Trên tổng số {stats.tongKhoanThu} khoản thu
            </p>
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-3">
            <span className="text-xs font-semibold text-[#475569] uppercase tracking-wider">
              Tổng đã thu
            </span>
            <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div>
            <p className="text-2xl font-semibold text-emerald-700 font-mono tabular-nums">
              {formatCurrency(stats.daThu)}
            </p>
            <span className="inline-flex items-center mt-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-semibold font-mono">
              Đạt {collectionPct}% tổng phải thu
            </span>
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-3">
            <span className="text-xs font-semibold text-[#475569] uppercase tracking-wider">
              Tổng dư nợ
            </span>
            <div className="w-9 h-9 rounded-lg bg-red-50 text-red-600 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div>
            <p
              className={`text-2xl font-semibold font-mono tabular-nums ${
                stats.conNo > 0 ? 'text-red-600' : 'text-emerald-700'
              }`}
            >
              {formatCurrency(stats.conNo)}
            </p>
            <p className="text-xs text-[#64748B] mt-1">
              {globalUnpaidCount} khoản chưa hoàn tất thanh toán
            </p>
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-3">
            <span className="text-xs font-semibold text-[#475569] uppercase tracking-wider">
              Khoản thu / Quá hạn
            </span>
            <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
              <PieChart className="w-4 h-4" />
            </div>
          </div>
          <div>
            <p className="text-2xl font-semibold font-mono tabular-nums text-[#0F172A]">
              <span>{stats.tongKhoanThu}</span>
              <span className="text-[#94A3B8] mx-1.5">/</span>
              <span className={stats.soKhoanQuaHan > 0 ? 'text-red-600' : 'text-emerald-700'}>
                {stats.soKhoanQuaHan}
              </span>
            </p>
            <p className="text-xs text-[#64748B] mt-1">
              {stats.soKhoanQuaHan} khoản đã quá hạn nộp
            </p>
          </div>
        </div>
      </div>

      {/* Breakdown 1: Theo Học kỳ / Đợt thu (HOCPHI) */}
      <section className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#EFF6FF] text-[#1E3A8A] flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                1. Tổng hợp theo Học kỳ / Đợt thu (HOCPHI)
              </h2>
              <p className="text-xs text-[#64748B]">
                Tổng hợp từ biểu mức học phí và các khoản thu thực tế phát sinh
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="stats-hocphi-filter" className="text-xs font-medium text-[#475569]">
              Lọc đợt thu:
            </label>
            <select
              id="stats-hocphi-filter"
              value={selectedMaHocPhi}
              onChange={(e) => setSelectedMaHocPhi(e.target.value)}
              className="px-3 py-1.5 text-xs bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-[#0F172A] focus:outline-none focus:border-[#1E3A8A]"
            >
              <option value="">Tất cả đợt thu</option>
              {byHocPhiSummary.map((row) => (
                <option key={row.key} value={row.key}>
                  {row.maHocPhi ? `${row.maHocPhi} — ${row.tenHocPhi}` : row.tenHocPhi}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                  Mã / Đợt thu
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-right whitespace-nowrap">
                  Số khoản thu
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-right whitespace-nowrap">
                  Tổng phải thu
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-right whitespace-nowrap">
                  Đã thu
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-right whitespace-nowrap">
                  Còn nợ
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider min-w-[150px]">
                  Tỷ lệ hoàn thành
                </th>
                <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wider text-right whitespace-nowrap">
                  Thao tác
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {byHocPhiSummary.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-sm text-[#64748B]">
                    Chưa có dữ liệu đợt thu học phí.
                  </td>
                </tr>
              ) : (
                byHocPhiSummary.map((row) => {
                  const pct =
                    row.phaiThu > 0 ? Math.round((row.daThu / row.phaiThu) * 1000) / 10 : 0;
                  const isActive = selectedMaHocPhi === row.key;
                  return (
                    <tr
                      key={row.key}
                      className={`transition-colors ${
                        isActive ? 'bg-[#EFF6FF]/60' : 'hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2">
                          {row.maHocPhi && (
                            <span className="font-mono text-xs font-medium px-2 py-0.5 rounded bg-[#EFF6FF] text-[#1E3A8A]">
                              {row.maHocPhi}
                            </span>
                          )}
                          <span className="text-sm font-medium text-[#0F172A]">
                            {row.tenHocPhi}
                          </span>
                        </div>
                        {row.hanNop && (
                          <div className="text-xs text-[#64748B] font-mono mt-0.5">
                            Hạn nộp: {formatDate(row.hanNop)}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-sm text-[#0F172A] tabular-nums">
                        {row.soKhoan}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-sm text-[#0F172A] tabular-nums">
                        {formatCurrency(row.phaiThu)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-sm font-medium text-emerald-700 tabular-nums">
                        {formatCurrency(row.daThu)}
                      </td>
                      <td
                        className={`px-4 py-3.5 text-right font-mono text-sm font-semibold tabular-nums ${
                          row.conNo > 0 ? 'text-red-600' : 'text-[#64748B]'
                        }`}
                      >
                        {formatCurrency(row.conNo)}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <div className="w-full h-2 bg-[#E2E8F0] rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#1E3A8A] rounded-full"
                              style={{ width: `${Math.min(100, pct)}%` }}
                            />
                          </div>
                          <span className="font-mono text-xs text-[#0F172A] tabular-nums shrink-0">
                            {pct}%
                          </span>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleJumpToHocPhiDebts(row.key)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-[#1E3A8A] text-white'
                              : 'bg-[#EFF6FF] text-[#1E3A8A] hover:bg-[#1E3A8A] hover:text-white'
                          }`}
                        >
                          {isActive ? 'Đang lọc nợ' : 'Xem nợ đợt này'}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Breakdown 2: Theo Trạng thái (byTrangThai) */}
      <section className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#EFF6FF] text-[#1E3A8A] flex items-center justify-center shrink-0">
            <BarChart3 className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">
              2. Tổng hợp theo Trạng thái thanh toán
            </h2>
            <p className="text-xs text-[#64748B]">
              Phân bổ số lượng khoản thu và giá trị theo ChuaDong, ConNo, DaDong
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[640px]">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wider">
                  Trạng thái
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-right">
                  Số khoản
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-right">
                  Tổng phải thu
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-right">
                  Đã thu
                </th>
                <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wider text-right">
                  Còn nợ
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {stats.byTrangThai.map((st) => {
                const badge = getStatusLabel(st.trangThai);
                return (
                  <tr key={st.trangThai} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="px-5 py-3.5">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-xs font-semibold ${badge.classes}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
                        {badge.label} ({st.trangThai})
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-sm font-medium text-[#0F172A] tabular-nums">
                      {st.soKhoan}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-sm text-[#0F172A] tabular-nums">
                      {formatCurrency(st.phaiThu)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-sm text-emerald-700 tabular-nums">
                      {formatCurrency(st.daThu)}
                    </td>
                    <td
                      className={`px-5 py-3.5 text-right font-mono text-sm font-semibold tabular-nums ${
                        st.conNo > 0 ? 'text-red-600' : 'text-[#64748B]'
                      }`}
                    >
                      {formatCurrency(st.conNo)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Breakdown 3: Theo Khoa & Theo Lớp sinh hoạt */}
      <section className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#EFF6FF] text-[#1E3A8A] flex items-center justify-center shrink-0">
              {orgTab === 'khoa' ? (
                <Building2 className="w-4 h-4" />
              ) : (
                <Users className="w-4 h-4" />
              )}
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                3. Báo cáo tình hình thu học phí theo Khoa &amp; Lớp sinh hoạt
              </h2>
              <p className="text-xs text-[#64748B]">
                Theo dõi tỷ lệ hoàn thành học phí và chuyển nhanh xuống danh sách nợ phí
              </p>
            </div>
          </div>

          <div className="inline-flex items-center p-1 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => setOrgTab('khoa')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                orgTab === 'khoa'
                  ? 'bg-[#1E3A8A] text-white'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              Theo Khoa / Khối ({stats.byKhoa.length})
            </button>
            <button
              type="button"
              onClick={() => setOrgTab('lop')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                orgTab === 'lop'
                  ? 'bg-[#1E3A8A] text-white'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              Theo Lớp sinh hoạt ({stats.byLopSinhHoat.length})
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wider">
                  {orgTab === 'khoa' ? 'Đơn vị / Khoa' : 'Lớp sinh hoạt'}
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-right">
                  Số SV
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-right">
                  Số khoản
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-right">
                  Tổng phải thu
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-right">
                  Đã thu
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-right">
                  Còn nợ
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider min-w-[140px]">
                  Tỷ lệ hoàn thành
                </th>
                <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wider text-right">
                  Thao tác
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {(orgTab === 'khoa' ? stats.byKhoa : stats.byLopSinhHoat).length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-sm text-[#64748B]">
                    Chưa có dữ liệu thống kê.
                  </td>
                </tr>
              ) : (
                (orgTab === 'khoa' ? stats.byKhoa : stats.byLopSinhHoat).map((row) => {
                  const name = orgTab === 'khoa' ? row.khoa : row.lopSinhHoat;
                  const pct =
                    row.phaiThu > 0 ? Math.round((row.daThu / row.phaiThu) * 1000) / 10 : 0;

                  return (
                    <tr key={name} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="px-5 py-3.5 text-sm font-semibold text-[#0F172A]">
                        <span className="font-mono">{name}</span>
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-sm text-[#0F172A] tabular-nums">
                        {row.soSinhVien}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-sm text-[#475569] tabular-nums">
                        {row.soKhoan}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-sm text-[#0F172A] tabular-nums">
                        {formatCurrency(row.phaiThu)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-sm text-emerald-700 tabular-nums">
                        {formatCurrency(row.daThu)}
                      </td>
                      <td
                        className={`px-4 py-3.5 text-right font-mono text-sm font-semibold tabular-nums ${
                          row.conNo > 0 ? 'text-red-600' : 'text-[#64748B]'
                        }`}
                      >
                        {formatCurrency(row.conNo)}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <div className="w-full h-2 bg-[#E2E8F0] rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#1E3A8A] rounded-full"
                              style={{ width: `${Math.min(100, pct)}%` }}
                            />
                          </div>
                          <span className="font-mono text-xs text-[#0F172A] tabular-nums shrink-0">
                            {pct}%
                          </span>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() =>
                            orgTab === 'khoa'
                              ? handleJumpToKhoaDebts(name)
                              : handleJumpToClassDebts(name)
                          }
                          className="px-3 py-1.5 rounded-lg bg-[#EFF6FF] text-[#1E3A8A] hover:bg-[#1E3A8A] hover:text-white text-xs font-medium transition-colors cursor-pointer"
                        >
                          Xem nợ phí
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 4: Danh sách công nợ & quá hạn (GET /finance/debts) */}
      <section
        ref={debtSectionRef}
        className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-red-50 text-red-600 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                4. Danh sách Công nợ &amp; Khoản thu quá hạn
              </h2>
              <p className="text-xs text-[#64748B]">
                Hiển thị {filteredDebtsStats.soKhoanNo} khoản nợ (
                <strong className="text-red-600">{filteredDebtsStats.soKhoanQuaHan} quá hạn</strong>)
                • Tổng nợ: <strong className="font-mono">{formatCurrency(filteredDebtsStats.tongNo)}</strong>
              </p>
            </div>
          </div>
        </div>

        {/* Debt Filter Bar */}
        <form
          onSubmit={handleFilterDebtsSubmit}
          className="px-6 py-4 bg-[#F8FAFC] border-b border-[#E2E8F0] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3"
        >
          <div className="lg:col-span-3">
            <label htmlFor="debt-filter-lop" className="block text-xs font-medium text-[#475569] mb-1">
              Lớp sinh hoạt
            </label>
            <select
              id="debt-filter-lop"
              value={filterLop}
              onChange={(e) => {
                const nextLop = e.target.value;
                setFilterLop(nextLop);
                fetchFilteredDebts(nextLop, filterMaSV, filterQuaHan);
              }}
              className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg text-[#0F172A] focus:outline-none focus:border-[#1E3A8A]"
            >
              <option value="">Tất cả lớp sinh hoạt</option>
              {stats.byLopSinhHoat.map((item) => (
                <option key={item.lopSinhHoat} value={item.lopSinhHoat}>
                  {item.lopSinhHoat}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-3">
            <label htmlFor="debt-filter-masv" className="block text-xs font-medium text-[#475569] mb-1">
              Mã sinh viên
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="debt-filter-masv"
                type="text"
                value={filterMaSV}
                onChange={(e) => setFilterMaSV(e.target.value)}
                placeholder="VD: SV20230145"
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg font-mono text-[#0F172A] focus:outline-none focus:border-[#1E3A8A]"
              />
            </div>
          </div>

          <div className="lg:col-span-3">
            <label htmlFor="debt-filter-quahan" className="block text-xs font-medium text-[#475569] mb-1">
              Tình trạng quá hạn
            </label>
            <select
              id="debt-filter-quahan"
              value={filterQuaHan}
              onChange={(e) => {
                const nextVal = e.target.value;
                setFilterQuaHan(nextVal);
                fetchFilteredDebts(filterLop, filterMaSV, nextVal);
              }}
              className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg text-[#0F172A] focus:outline-none focus:border-[#1E3A8A]"
            >
              <option value="ALL">Tất cả khoản nợ</option>
              <option value="true">Chỉ quá hạn</option>
              <option value="false">Chưa quá hạn</option>
            </select>
          </div>

          <div className="lg:col-span-3 flex items-end gap-2">
            <button
              type="submit"
              disabled={debtsLoading}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#1E3A8A] text-white hover:bg-[#00236F] text-sm font-medium transition-colors cursor-pointer"
            >
              <Filter className="w-4 h-4" />
              <span>{debtsLoading ? 'Đang lọc...' : 'Lọc công nợ'}</span>
            </button>
            <button
              type="button"
              onClick={handleResetDebtFilters}
              className="px-3 py-2 rounded-lg bg-white border border-[#E2E8F0] text-sm font-medium text-[#475569] hover:bg-[#F1F5F9] cursor-pointer"
            >
              Đặt lại
            </button>
          </div>
        </form>

        {(filterKhoa || selectedMaHocPhi) && (
          <div className="px-6 py-2.5 bg-[#EFF6FF] border-b border-[#BFDBFE] flex flex-wrap items-center gap-2 text-xs text-[#1E3A8A]">
            <span className="font-medium">Bộ lọc bổ sung đang bật:</span>
            {filterKhoa && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white border border-[#BFDBFE] font-mono">
                Khoa: {filterKhoa}
                <button
                  type="button"
                  onClick={() => setFilterKhoa('')}
                  className="text-[#1E3A8A] hover:text-red-600 font-bold cursor-pointer"
                >
                  ×
                </button>
              </span>
            )}
            {selectedMaHocPhi && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white border border-[#BFDBFE] font-mono">
                Đợt thu: {selectedMaHocPhi === '__OTHER__' ? 'Khoản thu khác' : selectedMaHocPhi}
                <button
                  type="button"
                  onClick={() => setSelectedMaHocPhi('')}
                  className="text-[#1E3A8A] hover:text-red-600 font-bold cursor-pointer"
                >
                  ×
                </button>
              </span>
            )}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[840px]">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                  Mã khoản thu
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                  Sinh viên
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                  Lớp
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider min-w-[200px]">
                  Nội dung / Biểu phí
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                  Hạn nộp
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-right whitespace-nowrap">
                  Số tiền nợ
                </th>
                <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wider text-center whitespace-nowrap">
                  Trạng thái
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {filteredDebts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-[#64748B]">
                    Không có khoản công nợ nào phù hợp với điều kiện lọc.
                  </td>
                </tr>
              ) : (
                filteredDebts.map((debt) => {
                  const badge = getStatusLabel(debt.trangThai);
                  return (
                    <tr key={debt.maKhoanThu} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <span className="font-mono text-xs font-medium px-2 py-1 rounded bg-[#EFF6FF] text-[#1E3A8A]">
                          {debt.maKhoanThu}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="text-sm font-semibold text-[#0F172A]">
                          {debt.tenSinhVien}
                        </div>
                        <div className="text-xs font-mono text-[#64748B]">{debt.maSinhVien}</div>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap font-mono text-xs text-[#475569]">
                        {debt.lopSinhHoat || '—'}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="text-sm text-[#0F172A]">{debt.noiDung}</div>
                        {debt.tenHocPhi && (
                          <div className="text-xs text-[#64748B] mt-0.5">{debt.tenHocPhi}</div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <span className="font-mono text-xs text-[#0F172A] tabular-nums">
                            {formatDate(debt.hanNop)}
                          </span>
                          {debt.quaHan && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded bg-red-100 text-red-700 text-[11px] font-semibold">
                              Quá hạn
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap font-mono text-sm font-semibold text-red-600 tabular-nums">
                        {formatCurrency(debt.soTienPhaiThu)}
                      </td>
                      <td className="px-5 py-3.5 text-center whitespace-nowrap">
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
      </section>
    </div>
  );
}
