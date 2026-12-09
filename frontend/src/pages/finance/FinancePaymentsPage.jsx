import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  FileCheck2,
  History,
  Info,
  Receipt,
  Save,
  Search,
  User,
} from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { useAuth } from '../../context/authContext';
import { formatCurrency, formatDate, formatDateTime } from '../../utils/formatters';

function getInvoiceStatusBadge(trangThai) {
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

export default function FinancePaymentsPage() {
  const { user } = useAuth();
  const [searchMaSV, setSearchMaSV] = useState('SV20230145');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState('');

  const [studentData, setStudentData] = useState(null);
  const [recentPayments, setRecentPayments] = useState([]);

  // Payment form state
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [maChungTu, setMaChungTu] = useState('');
  const [soTienNop, setSoTienNop] = useState('');
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadRecentPayments = useCallback(async () => {
    try {
      const res = await axiosClient.get('/finance/payments');
      setRecentPayments(Array.isArray(res.data?.payments) ? res.data.payments : []);
    } catch {
      // Non-blocking for recent history
    }
  }, []);

  const lookupStudent = useCallback(async (maSV, preserveMessages = false) => {
    const code = (maSV || '').trim();
    if (!code) {
      setLookupError('Vui lòng nhập Mã sinh viên để tra cứu công nợ.');
      return;
    }

    setLookupLoading(true);
    setLookupError('');
    if (!preserveMessages) {
      setFormError('');
      setFormSuccess('');
    }

    try {
      const res = await axiosClient.get(`/finance/payments/student/${encodeURIComponent(code)}`);
      const payload = {
        sinhVien: res.data?.sinhVien || null,
        phaiDong: Number(res.data?.phaiDong ?? 0),
        daDong: Number(res.data?.daDong ?? 0),
        conNo: Number(res.data?.conNo ?? 0),
        khoanThu: Array.isArray(res.data?.khoanThu) ? res.data.khoanThu : [],
        thanhToan: Array.isArray(res.data?.thanhToan) ? res.data.thanhToan : [],
      };
      setStudentData(payload);

      // Auto-select first unpaid invoice if current selection is no longer unpaid
      const firstUnpaid = payload.khoanThu.find((kt) => kt.trangThai !== 'DaDong') || null;
      setSelectedInvoice(firstUnpaid);
      setSoTienNop(firstUnpaid ? String(firstUnpaid.soTienPhaiThu) : '');
      setMaChungTu('');
    } catch (err) {
      setStudentData(null);
      setSelectedInvoice(null);
      setSoTienNop('');
      setLookupError(
        err.response?.data?.message || `Không tìm thấy sinh viên "${code}" trong hệ thống.`
      );
    } finally {
      setLookupLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    axiosClient
      .get('/finance/payments')
      .then((res) => {
        if (!active) return;
        setRecentPayments(Array.isArray(res.data?.payments) ? res.data.payments : []);
      })
      .catch(() => {
        // Non-blocking for recent history
      });

    axiosClient
      .get('/finance/payments/student/SV20230145')
      .then((res) => {
        if (!active) return;
        const payload = {
          sinhVien: res.data?.sinhVien || null,
          phaiDong: Number(res.data?.phaiDong ?? 0),
          daDong: Number(res.data?.daDong ?? 0),
          conNo: Number(res.data?.conNo ?? 0),
          khoanThu: Array.isArray(res.data?.khoanThu) ? res.data.khoanThu : [],
          thanhToan: Array.isArray(res.data?.thanhToan) ? res.data.thanhToan : [],
        };
        setStudentData(payload);
        const firstUnpaid = payload.khoanThu.find((kt) => kt.trangThai !== 'DaDong') || null;
        setSelectedInvoice(firstUnpaid);
        setSoTienNop(firstUnpaid ? String(firstUnpaid.soTienPhaiThu) : '');
        setMaChungTu('');
        setLookupError('');
      })
      .catch((err) => {
        if (!active) return;
        setStudentData(null);
        setSelectedInvoice(null);
        setSoTienNop('');
        setLookupError(
          err.response?.data?.message || 'Không tìm thấy sinh viên "SV20230145" trong hệ thống.'
        );
      });

    return () => {
      active = false;
    };
  }, []);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    lookupStudent(searchMaSV, false);
  };

  const handleSelectInvoice = (invoice) => {
    if (invoice.trangThai === 'DaDong') return;
    setSelectedInvoice(invoice);
    setSoTienNop(String(invoice.soTienPhaiThu));
    setFormError('');
    setFormSuccess('');
  };

  const completionPct = useMemo(() => {
    if (!studentData || studentData.phaiDong <= 0) return 0;
    return Math.min(100, Math.round((studentData.daDong / studentData.phaiDong) * 100));
  }, [studentData]);

  const handleSubmitPayment = async (e) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess('');

    if (!selectedInvoice) {
      setFormError('Vui lòng chọn một khoản thu chưa đóng từ danh sách bên trên.');
      return;
    }

    const trimmedReceipt = maChungTu.trim();
    if (!trimmedReceipt) {
      setFormError('Vui lòng nhập Mã chứng từ (bắt buộc, không trùng lặp).');
      return;
    }

    const parsedAmount = Number(soTienNop);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFormError('Số tiền nộp phải lớn hơn 0 và bằng đúng số tiền phải thu.');
      return;
    }

    if (parsedAmount !== Number(selectedInvoice.soTienPhaiThu)) {
      setFormError(
        `Số tiền nộp (${formatCurrency(parsedAmount)}) phải bằng đúng Số tiền phải thu (${formatCurrency(
          selectedInvoice.soTienPhaiThu
        )}).`
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await axiosClient.post('/finance/payments', {
        maKhoanThu: selectedInvoice.maKhoanThu,
        maChungTu: trimmedReceipt,
        soTienNop: parsedAmount,
        maSinhVien: studentData?.sinhVien?.maSinhVien,
      });

      setFormSuccess(
        res.data?.message ||
          `Ghi nhận thanh toán thành công cho khoản thu ${selectedInvoice.maKhoanThu} (Chứng từ: ${trimmedReceipt}).`
      );
      setMaChungTu('');
      await Promise.all([
        lookupStudent(studentData?.sinhVien?.maSinhVien || searchMaSV, true),
        loadRecentPayments(),
      ]);
    } catch (err) {
      setFormError(err.response?.data?.message || 'Không thể ghi nhận giao dịch thanh toán.');
    } finally {
      setSubmitting(false);
    }
  };

  const staffDisplay = user?.hoSo?.hoTen || user?.tenDangNhap || 'Phòng Tài chính';
  const staffCode = user?.maHoSo || 'PTC';

  return (
    <div className="space-y-6">
      {/* Page Header & Progress Ring */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold text-[#0F172A] tracking-tight">
            Tra cứu &amp; Cập nhật trạng thái thanh toán học phí
          </h1>
          <p className="text-sm text-[#475569]">
            Tra cứu công nợ học phí theo mã sinh viên, đối soát mã chứng từ và ghi nhận giao dịch
            thanh toán (Sequence 04A).
          </p>

          {studentData?.sinhVien && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#E2E8F0] text-xs font-medium text-[#0F172A]">
                <User className="w-3.5 h-3.5 text-[#1E3A8A]" />
                <span>
                  Sinh viên:{' '}
                  <strong className="font-mono">{studentData.sinhVien.maSinhVien}</strong> —{' '}
                  {studentData.sinhVien.hoTen}
                </span>
              </span>
              {studentData.sinhVien.lopSinhHoat && (
                <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] text-xs font-mono font-medium text-[#1E3A8A]">
                  Lớp: {studentData.sinhVien.lopSinhHoat}
                </span>
              )}
            </div>
          )}
        </div>

        {studentData && (
          <div className="flex items-center gap-4 bg-white border border-[#E2E8F0] rounded-lg px-5 py-3.5 shrink-0">
            <div className="relative w-12 h-12 flex items-center justify-center shrink-0">
              <svg className="w-12 h-12 -rotate-90 text-[#1E3A8A]" viewBox="0 0 36 36">
                <circle
                  className="stroke-[#E2E8F0]"
                  cx="18"
                  cy="18"
                  fill="none"
                  r="15"
                  strokeWidth="3.5"
                />
                <circle
                  cx="18"
                  cy="18"
                  fill="none"
                  r="15"
                  stroke="currentColor"
                  strokeDasharray="94.2"
                  strokeDashoffset={94.2 - (94.2 * completionPct) / 100}
                  strokeLinecap="round"
                  strokeWidth="3.5"
                />
              </svg>
              <span className="absolute text-[11px] font-mono font-semibold text-[#0F172A]">
                {completionPct}%
              </span>
            </div>
            <div>
              <p className="text-xs font-medium text-[#64748B]">Tỷ lệ hoàn tất công nợ</p>
              <p className="text-sm font-semibold text-[#0F172A] font-mono tabular-nums mt-0.5">
                {formatCurrency(studentData.daDong)} / {formatCurrency(studentData.phaiDong)}
              </p>
              <p
                className={`text-xs font-mono font-semibold mt-0.5 ${
                  studentData.conNo > 0 ? 'text-red-600' : 'text-emerald-700'
                }`}
              >
                Còn nợ: {formatCurrency(studentData.conNo)}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Card 1: Danh sách khoản phải thu (KhoanThu) */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#EFF6FF] text-[#1E3A8A] flex items-center justify-center shrink-0">
              <Receipt className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                1. Danh sách khoản phải thu (KhoanThu)
              </h2>
              <p className="text-xs text-[#64748B]">
                Nhập mã sinh viên để tra cứu các khoản thu và chọn khoản cần thanh toán
              </p>
            </div>
          </div>

          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                aria-label="Mã sinh viên tra cứu"
                value={searchMaSV}
                onChange={(e) => setSearchMaSV(e.target.value)}
                placeholder="Nhập Mã SV (VD: SV20230145)"
                className="w-full pl-9 pr-3 py-2 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg font-mono text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#1E3A8A]"
              />
            </div>
            <button
              type="submit"
              disabled={lookupLoading}
              className="px-4 py-2 rounded-lg bg-[#1E3A8A] text-white hover:bg-[#00236F] text-sm font-medium transition-colors disabled:opacity-60 cursor-pointer shrink-0"
            >
              {lookupLoading ? 'Đang tìm...' : 'Tra cứu'}
            </button>
          </form>
        </div>

        {lookupError && (
          <div
            role="alert"
            className="mx-6 mt-4 flex items-center gap-2.5 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm font-medium"
          >
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
            <span>{lookupError}</span>
          </div>
        )}

        {/* KPI summary inside card if student loaded */}
        {studentData && (
          <div className="px-6 pt-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="px-4 py-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
              <span className="text-xs font-medium text-[#64748B]">Tổng phải đóng</span>
              <p className="text-base font-semibold font-mono text-[#0F172A] tabular-nums mt-0.5">
                {formatCurrency(studentData.phaiDong)}
              </p>
            </div>
            <div className="px-4 py-3 rounded-lg bg-emerald-50/60 border border-emerald-200">
              <span className="text-xs font-medium text-emerald-700">Đã đóng</span>
              <p className="text-base font-semibold font-mono text-emerald-700 tabular-nums mt-0.5">
                {formatCurrency(studentData.daDong)}
              </p>
            </div>
            <div
              className={`px-4 py-3 rounded-lg border ${
                studentData.conNo > 0
                  ? 'bg-red-50/60 border-red-200'
                  : 'bg-emerald-50/60 border-emerald-200'
              }`}
            >
              <span
                className={`text-xs font-medium ${
                  studentData.conNo > 0 ? 'text-red-700' : 'text-emerald-700'
                }`}
              >
                Còn nợ
              </span>
              <p
                className={`text-base font-semibold font-mono tabular-nums mt-0.5 ${
                  studentData.conNo > 0 ? 'text-red-600' : 'text-emerald-700'
                }`}
              >
                {formatCurrency(studentData.conNo)}
              </p>
            </div>
          </div>
        )}

        <div className="overflow-x-auto mt-4">
          <table className="w-full text-left border-collapse min-w-[840px]">
            <thead>
              <tr className="bg-[#F8FAFC] border-y border-[#E2E8F0] text-[#475569]">
                <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                  Mã khoản thu
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider min-w-[220px]">
                  Nội dung thu
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                  Hạn nộp
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-right whitespace-nowrap">
                  Số tiền phải thu
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-right whitespace-nowrap">
                  Đã thanh toán
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-center whitespace-nowrap">
                  Trạng thái
                </th>
                <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wider text-right whitespace-nowrap">
                  Thao tác
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {!studentData ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-[#64748B]">
                    {lookupLoading
                      ? 'Đang tra cứu dữ liệu sinh viên...'
                      : 'Nhập Mã sinh viên và bấm Tra cứu để hiển thị công nợ.'}
                  </td>
                </tr>
              ) : studentData.khoanThu.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-[#64748B]">
                    Sinh viên {studentData.sinhVien?.maSinhVien} chưa có khoản thu nào.
                  </td>
                </tr>
              ) : (
                studentData.khoanThu.map((item) => {
                  const badge = getInvoiceStatusBadge(item.trangThai);
                  const isPaid = item.trangThai === 'DaDong';
                  const isSelected = selectedInvoice?.maKhoanThu === item.maKhoanThu;
                  const paidAmount = Number(item.soTienNop ?? 0);

                  return (
                    <tr
                      key={item.maKhoanThu}
                      className={`transition-colors ${
                        isSelected ? 'bg-[#EFF6FF]/60' : 'hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <span className="font-mono text-xs font-medium px-2 py-1 rounded bg-[#EFF6FF] text-[#1E3A8A]">
                          {item.maKhoanThu}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="text-sm font-medium text-[#0F172A]">{item.noiDung}</div>
                        {item.tenHocPhi && (
                          <div className="text-xs text-[#64748B] mt-0.5">{item.tenHocPhi}</div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <span className="font-mono text-xs text-[#0F172A] tabular-nums">
                            {formatDate(item.hanNop)}
                          </span>
                          {item.quaHan && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded bg-red-100 text-red-700 text-[11px] font-semibold">
                              Quá hạn
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap font-mono text-sm font-semibold text-[#0F172A] tabular-nums">
                        {formatCurrency(item.soTienPhaiThu)}
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap font-mono text-sm text-emerald-700 tabular-nums">
                        {formatCurrency(paidAmount)}
                      </td>
                      <td className="px-4 py-3.5 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-xs font-semibold ${badge.classes}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
                          {badge.label}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        {isPaid ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                            <CheckCircle2 className="w-4 h-4" />
                            <span>
                              Hoàn tất{item.maChungTu ? ` (${item.maChungTu})` : ''}
                            </span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleSelectInvoice(item)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-[#00236F] text-white'
                                : 'bg-[#1E3A8A] text-white hover:bg-[#00236F]'
                            }`}
                          >
                            <CreditCard className="w-3.5 h-3.5" />
                            <span>{isSelected ? 'Đang chọn thanh toán' : 'Chọn thanh toán'}</span>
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

      {/* Card 2: Biểu mẫu Ghi nhận giao dịch thanh toán mới */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E2E8F0] pb-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#EFF6FF] text-[#1E3A8A] flex items-center justify-center shrink-0">
              <FileCheck2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                2. Ghi nhận giao dịch thanh toán mới
              </h2>
              <p className="text-xs text-[#64748B]">
                Kế toán thực hiện: {staffDisplay} ({staffCode})
              </p>
            </div>
          </div>
        </div>

        {/* Mandatory Static Auto-Status Caption */}
        <div className="flex items-start gap-2.5 px-4 py-3 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] text-[#1E3A8A] text-sm">
          <Info className="w-4 h-4 mt-0.5 shrink-0" />
          <p className="font-medium">
            Hệ thống tự động chuyển trạng thái sang Đã đóng sau khi lưu giao dịch đủ số tiền
          </p>
        </div>

        {formError && (
          <div
            role="alert"
            className="flex items-center gap-2.5 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm font-medium"
          >
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        {formSuccess && (
          <div
            role="status"
            className="flex items-center gap-2.5 px-4 py-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium"
          >
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{formSuccess}</span>
          </div>
        )}

        <form onSubmit={handleSubmitPayment} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* Selected Invoice Code (Read-only) */}
          <div>
            <label htmlFor="payment-maKhoanThu" className="block text-xs font-medium text-[#475569] mb-1">
              Mã khoản thu được chọn
            </label>
            <input
              id="payment-maKhoanThu"
              type="text"
              readOnly
              value={selectedInvoice?.maKhoanThu || ''}
              placeholder="Chọn khoản thu chưa đóng ở bảng trên"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] font-mono text-sm text-[#475569] cursor-not-allowed focus:outline-none"
            />
          </div>

          {/* Required Amount (Read-only) */}
          <div>
            <label htmlFor="payment-soTienPhaiThu" className="block text-xs font-medium text-[#475569] mb-1">
              Số tiền phải thu
            </label>
            <input
              id="payment-soTienPhaiThu"
              type="text"
              readOnly
              value={selectedInvoice ? formatCurrency(selectedInvoice.soTienPhaiThu) : '0 đ'}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] font-mono text-sm font-semibold text-[#0F172A] tabular-nums cursor-not-allowed focus:outline-none"
            />
          </div>

          {/* Static Auto Status Display (NO dropdown!) */}
          <div>
            <span className="block text-xs font-medium text-[#475569] mb-1">
              Trạng thái sau thanh toán
            </span>
            <div className="w-full px-3.5 py-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-between min-h-[42px]">
              <span className="text-xs text-[#475569]">Tự động chuyển sang</span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                Đã đóng
              </span>
            </div>
          </div>

          {/* Mã chứng từ */}
          <div>
            <label htmlFor="payment-maChungTu" className="block text-xs font-medium text-[#475569] mb-1">
              Mã chứng từ <span className="text-red-600">*</span>
            </label>
            <input
              id="payment-maChungTu"
              type="text"
              required
              disabled={!selectedInvoice || submitting}
              value={maChungTu}
              onChange={(e) => setMaChungTu(e.target.value)}
              placeholder="VD: CT-VCB-20260915-001"
              className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#E2E8F0] font-mono text-sm text-[#0F172A] focus:outline-none focus:border-[#1E3A8A] disabled:bg-[#F8FAFC]"
            />
            <p className="text-[11px] text-[#64748B] mt-1">
              Bắt buộc, duy nhất — hệ thống từ chối nếu mã chứng từ đã tồn tại.
            </p>
          </div>

          {/* Số tiền nộp */}
          <div>
            <label htmlFor="payment-soTienNop" className="block text-xs font-medium text-[#475569] mb-1">
              Số tiền nộp (VNĐ) <span className="text-red-600">*</span>
            </label>
            <input
              id="payment-soTienNop"
              type="number"
              min="1"
              step="1"
              required
              disabled={!selectedInvoice || submitting}
              value={soTienNop}
              onChange={(e) => setSoTienNop(e.target.value)}
              placeholder="Nhập đúng số tiền phải thu"
              className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#E2E8F0] font-mono text-sm text-[#0F172A] tabular-nums focus:outline-none focus:border-[#1E3A8A] disabled:bg-[#F8FAFC]"
            />
            <p className="text-[11px] text-[#64748B] mt-1">
              Phải lớn hơn 0 và bằng đúng Số tiền phải thu.
            </p>
          </div>

          {/* Submit */}
          <div className="flex flex-col justify-start pt-5">
            <button
              type="submit"
              disabled={!selectedInvoice || submitting}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1E3A8A] text-white hover:bg-[#00236F] text-sm font-medium transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{submitting ? 'Đang lưu giao dịch...' : 'Lưu giao dịch thanh toán'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Card 3: Lịch sử chứng từ của sinh viên & Hệ thống */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#EFF6FF] text-[#1E3A8A] flex items-center justify-center shrink-0">
              <History className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                3. Lịch sử giao dịch &amp; Chứng từ thanh toán
              </h2>
              <p className="text-xs text-[#64748B]">
                {studentData?.sinhVien
                  ? `Hiển thị ${studentData.thanhToan.length} giao dịch của ${studentData.sinhVien.maSinhVien} (${recentPayments.length} giao dịch toàn hệ thống)`
                  : `Hiển thị ${recentPayments.length} giao dịch gần nhất`}
              </p>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                  Mã chứng từ
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                  Mã khoản thu
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                  Sinh viên
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider min-w-[180px]">
                  Nội dung
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                  Thời điểm
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                  Nhân viên xác nhận
                </th>
                <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wider text-right whitespace-nowrap">
                  Số tiền nộp
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {(studentData ? studentData.thanhToan : recentPayments).length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-[#64748B]">
                    Chưa có giao dịch thanh toán nào được ghi nhận.
                  </td>
                </tr>
              ) : (
                (studentData ? studentData.thanhToan : recentPayments).map((tx) => (
                  <tr
                    key={tx.maThanhToan || tx.maChungTu}
                    className="hover:bg-[#F8FAFC] transition-colors"
                  >
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <span className="font-mono text-xs font-medium px-2 py-1 rounded bg-[#F1F5F9] text-[#0F172A]">
                        {tx.maChungTu}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap font-mono text-xs text-[#1E3A8A]">
                      {tx.maKhoanThu}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap text-xs text-[#0F172A]">
                      {tx.tenSinhVien
                        ? `${tx.tenSinhVien} (${tx.maSinhVien})`
                        : studentData?.sinhVien
                          ? `${studentData.sinhVien.hoTen} (${studentData.sinhVien.maSinhVien})`
                          : '—'}
                    </td>
                    <td className="px-4 py-3.5 text-sm text-[#0F172A]">{tx.noiDung}</td>
                    <td className="px-4 py-3.5 whitespace-nowrap font-mono text-xs text-[#475569] tabular-nums">
                      {formatDateTime(tx.thoiDiem)}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap text-xs text-[#475569]">
                      {tx.tenNhanVienCapNhat || tx.maNhanVienCapNhat || 'Phòng Tài chính'}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap font-mono text-sm font-semibold text-emerald-700 tabular-nums">
                      {formatCurrency(tx.soTienNop)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
