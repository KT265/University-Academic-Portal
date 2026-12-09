import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  FileText,
  History,
  Printer,
  Receipt,
  ShieldCheck,
  Wallet,
  X,
} from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { useAuth } from '../../context/authContext';
import { formatCurrency, formatDate, formatDateTime } from '../../utils/formatters';

function getTuitionStatusPill(trangThai) {
  switch (trangThai) {
    case 'DaDong':
      return {
        classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        dot: 'bg-emerald-600',
        label: 'Đã đóng',
      };
    case 'ConNo':
      return {
        classes: 'bg-red-50 text-red-700 border-red-200',
        dot: 'bg-red-600',
        label: 'Còn nợ (Quá hạn)',
      };
    case 'ChuaDong':
    default:
      return {
        classes: 'bg-amber-50 text-amber-800 border-amber-200',
        dot: 'bg-amber-600',
        label: 'Chưa đóng',
      };
  }
}

export default function StudentTuitionPage() {
  const { user } = useAuth();
  const [tuition, setTuition] = useState({
    maSinhVien: '',
    phaiDong: 0,
    daDong: 0,
    conNo: 0,
    khoanThu: [],
    thanhToan: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedReceipt, setSelectedReceipt] = useState(null);

  const loadTuition = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await axiosClient.get('/student/tuition');
      setTuition({
        maSinhVien: res.data?.maSinhVien || '',
        phaiDong: Number(res.data?.phaiDong ?? 0),
        daDong: Number(res.data?.daDong ?? 0),
        conNo: Number(res.data?.conNo ?? 0),
        khoanThu: Array.isArray(res.data?.khoanThu) ? res.data.khoanThu : [],
        thanhToan: Array.isArray(res.data?.thanhToan) ? res.data.thanhToan : [],
      });
    } catch (err) {
      setError(
        err.response?.data?.message || 'Không thể tải thông tin học phí và công nợ.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTuition();
  }, [loadTuition]);

  useEffect(() => {
    if (!selectedReceipt) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setSelectedReceipt(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedReceipt]);

  const studentName = user?.hoSo?.hoTen || user?.tenDangNhap || 'Sinh viên';
  const studentCode = tuition.maSinhVien || user?.maHoSo || '—';

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="flex items-center gap-3 text-[#475569]">
          <div className="w-6 h-6 border-2 border-[#1E3A8A] border-t-transparent rounded-full animate-spin" />
          <span className="text-sm font-medium">Đang tải thông tin học phí...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div>
        <h1 className="text-2xl font-semibold text-[#0F172A] tracking-tight">
          Học phí &amp; Công nợ
        </h1>
        <p className="text-sm text-[#475569] mt-1">
          Theo dõi chi tiết các khoản phải thu, tình trạng quá hạn và lịch sử chứng từ thanh toán.
        </p>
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

      {/* Top 3 KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Tổng phải thu */}
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-5 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#475569] uppercase tracking-wider">
              Tổng phải thu
            </p>
            <p className="text-2xl font-semibold text-[#0F172A] font-mono tabular-nums mt-1.5">
              {formatCurrency(tuition.phaiDong)}
            </p>
            <p className="text-xs text-[#64748B] mt-1">
              {tuition.khoanThu.length} khoản thu đã phát sinh
            </p>
          </div>
          <div className="w-11 h-11 rounded-lg bg-[#EFF6FF] text-[#1E3A8A] flex items-center justify-center shrink-0">
            <Wallet className="w-5 h-5" />
          </div>
        </div>

        {/* Đã đóng */}
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-5 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#475569] uppercase tracking-wider">
              Đã đóng
            </p>
            <p className="text-2xl font-semibold text-emerald-700 font-mono tabular-nums mt-1.5">
              {formatCurrency(tuition.daDong)}
            </p>
            <p className="text-xs text-[#64748B] mt-1">
              {tuition.thanhToan.length} giao dịch đã xác nhận
            </p>
          </div>
          <div className="w-11 h-11 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        {/* Còn nợ */}
        <div
          className={`bg-white border rounded-lg p-5 flex items-center justify-between gap-4 ${
            tuition.conNo > 0 ? 'border-red-200' : 'border-emerald-200'
          }`}
        >
          <div>
            <p className="text-xs font-semibold text-[#475569] uppercase tracking-wider">
              Còn nợ
            </p>
            <p
              className={`text-2xl font-semibold font-mono tabular-nums mt-1.5 ${
                tuition.conNo > 0 ? 'text-red-600' : 'text-emerald-700'
              }`}
            >
              {formatCurrency(tuition.conNo)}
            </p>
            <p className="text-xs text-[#64748B] mt-1">
              {tuition.conNo > 0
                ? 'Vui lòng hoàn tất thanh toán đúng hạn'
                : 'Đã hoàn thành nghĩa vụ học phí'}
            </p>
          </div>
          <div
            className={`w-11 h-11 rounded-lg flex items-center justify-center shrink-0 ${
              tuition.conNo > 0
                ? 'bg-red-50 text-red-600'
                : 'bg-emerald-50 text-emerald-700'
            }`}
          >
            <CreditCard className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Card 1: Danh sách các khoản phải thu */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] text-[#1E3A8A] flex items-center justify-center shrink-0">
              <Receipt className="w-4 h-4" />
            </div>
            <h2 className="text-base font-semibold text-[#0F172A]">
              1. Danh sách các khoản phải thu
            </h2>
          </div>
          <span className="text-xs font-medium text-[#475569]">
            {tuition.khoanThu.length} khoản thu
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                  Mã khoản thu
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider min-w-[240px]">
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
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-right whitespace-nowrap">
                  Còn nợ
                </th>
                <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wider text-center whitespace-nowrap">
                  Trạng thái
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {tuition.khoanThu.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-[#64748B]">
                    Chưa có khoản thu nào được ghi nhận.
                  </td>
                </tr>
              ) : (
                tuition.khoanThu.map((item) => {
                  const pill = getTuitionStatusPill(item.trangThai);
                  const paidAmount = Number(item.soTienNop ?? 0);
                  const remainingAmount =
                    item.trangThai === 'DaDong'
                      ? 0
                      : Math.max(0, Number(item.soTienPhaiThu || 0) - paidAmount);

                  return (
                    <tr
                      key={item.maKhoanThu}
                      className="hover:bg-[#F8FAFC] transition-colors"
                    >
                      <td className="px-5 py-4 whitespace-nowrap align-top">
                        <span className="font-mono text-xs font-medium px-2 py-1 rounded bg-[#EFF6FF] text-[#1E3A8A]">
                          {item.maKhoanThu}
                        </span>
                      </td>
                      <td className="px-4 py-4 align-top">
                        <div className="text-sm font-semibold text-[#0F172A]">
                          {item.noiDung}
                        </div>
                        {(item.tenHocPhi || item.donGiaTinChi !== null) && (
                          <div className="text-xs text-[#64748B] mt-0.5">
                            {item.tenHocPhi || 'Biểu phí tín chỉ'}
                            {item.donGiaTinChi !== null &&
                              ` • Đơn giá ${formatCurrency(item.donGiaTinChi)}/tín chỉ`}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap align-top">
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
                      <td className="px-4 py-4 text-right whitespace-nowrap font-mono text-sm text-[#0F172A] tabular-nums align-top">
                        {formatCurrency(item.soTienPhaiThu)}
                      </td>
                      <td className="px-4 py-4 text-right whitespace-nowrap font-mono text-sm text-emerald-700 tabular-nums align-top">
                        {formatCurrency(paidAmount)}
                      </td>
                      <td
                        className={`px-4 py-4 text-right whitespace-nowrap font-mono text-sm font-semibold tabular-nums align-top ${
                          remainingAmount > 0 ? 'text-red-600' : 'text-[#64748B]'
                        }`}
                      >
                        {formatCurrency(remainingAmount)}
                      </td>
                      <td className="px-5 py-4 text-center whitespace-nowrap align-top">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-xs font-semibold ${pill.classes}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${pill.dot}`} />
                          {pill.label}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            <tfoot>
              <tr className="bg-[#F8FAFC] border-t border-[#E2E8F0]">
                <td colSpan={3} className="px-5 py-3.5 text-sm font-semibold text-[#0F172A]">
                  Tổng cộng tất cả khoản thu
                </td>
                <td className="px-4 py-3.5 text-right whitespace-nowrap font-mono text-sm font-semibold text-[#0F172A] tabular-nums">
                  {formatCurrency(tuition.phaiDong)}
                </td>
                <td className="px-4 py-3.5 text-right whitespace-nowrap font-mono text-sm font-semibold text-emerald-700 tabular-nums">
                  {formatCurrency(tuition.daDong)}
                </td>
                <td
                  className={`px-4 py-3.5 text-right whitespace-nowrap font-mono text-sm font-semibold tabular-nums ${
                    tuition.conNo > 0 ? 'text-red-600' : 'text-[#475569]'
                  }`}
                >
                  {formatCurrency(tuition.conNo)}
                </td>
                <td className="px-5 py-3.5 text-center whitespace-nowrap">
                  <span
                    className={`text-xs font-semibold ${
                      tuition.conNo > 0 ? 'text-red-600' : 'text-emerald-700'
                    }`}
                  >
                    {tuition.conNo > 0 ? 'Còn công nợ' : 'Hoàn tất 100%'}
                  </span>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* Card 2: Lịch sử giao dịch & Mã chứng từ */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] text-[#1E3A8A] flex items-center justify-center shrink-0">
              <History className="w-4 h-4" />
            </div>
            <h2 className="text-base font-semibold text-[#0F172A]">
              2. Lịch sử giao dịch &amp; Mã chứng từ
            </h2>
          </div>
          <span className="text-xs font-medium text-[#475569]">
            {tuition.thanhToan.length} giao dịch được ghi nhận
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                  Mã chứng từ
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                  Mã khoản thu
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider min-w-[200px]">
                  Nội dung
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                  Thời điểm giao dịch
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                  Người xác nhận
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-right whitespace-nowrap">
                  Số tiền nộp
                </th>
                <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wider text-right whitespace-nowrap">
                  Thao tác
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {tuition.thanhToan.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-[#64748B]">
                    Chưa có giao dịch thanh toán nào được ghi nhận.
                  </td>
                </tr>
              ) : (
                tuition.thanhToan.map((tx) => (
                  <tr
                    key={tx.maThanhToan || tx.maChungTu}
                    className="hover:bg-[#F8FAFC] transition-colors"
                  >
                    <td className="px-5 py-4 whitespace-nowrap">
                      <span className="font-mono text-xs font-medium px-2 py-1 rounded bg-[#F1F5F9] text-[#0F172A]">
                        {tx.maChungTu}
                      </span>
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap font-mono text-xs text-[#1E3A8A]">
                      {tx.maKhoanThu}
                    </td>
                    <td className="px-4 py-4 text-sm font-medium text-[#0F172A]">
                      {tx.noiDung}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap font-mono text-xs text-[#475569] tabular-nums">
                      {formatDateTime(tx.thoiDiem)}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-sm text-[#475569]">
                      {tx.tenNhanVienCapNhat || tx.maNhanVienCapNhat || 'Phòng Tài chính'}
                    </td>
                    <td className="px-4 py-4 text-right whitespace-nowrap font-mono text-sm font-semibold text-emerald-700 tabular-nums">
                      {formatCurrency(tx.soTienNop)}
                    </td>
                    <td className="px-5 py-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSelectedReceipt(tx)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EFF6FF] text-[#1E3A8A] hover:bg-[#1E3A8A] hover:text-white transition-colors text-xs font-semibold cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Xem biên lai</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Electronic Receipt Modal */}
      {selectedReceipt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="receipt-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setSelectedReceipt(null);
            }
          }}
        >
          <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_20px_25px_-5px_rgba(15,23,42,0.16)] w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 bg-[#1E3A8A] text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5" />
                <span id="receipt-modal-title" className="text-base font-semibold">
                  Biên lai điện tử
                </span>
              </div>
              <button
                type="button"
                aria-label="Đóng biên lai"
                onClick={() => setSelectedReceipt(null)}
                className="p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="flex items-center justify-between bg-[#F8FAFC] border border-[#E2E8F0] px-4 py-3 rounded-lg">
                <span className="text-xs font-medium text-[#475569]">Mã chứng từ</span>
                <span className="font-mono text-sm font-semibold text-[#0F172A]">
                  {selectedReceipt.maChungTu}
                </span>
              </div>

              <div className="space-y-2.5 text-sm">
                <div className="flex justify-between gap-4">
                  <span className="text-xs text-[#64748B]">Sinh viên</span>
                  <span className="text-xs font-semibold text-[#0F172A] text-right">
                    {studentName} ({studentCode})
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-xs text-[#64748B]">Mã khoản thu</span>
                  <span className="font-mono text-xs font-medium text-[#1E3A8A] text-right">
                    {selectedReceipt.maKhoanThu}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-xs text-[#64748B]">Thời điểm giao dịch</span>
                  <span className="font-mono text-xs text-[#0F172A] text-right tabular-nums">
                    {formatDateTime(selectedReceipt.thoiDiem)}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-xs text-[#64748B]">Người xác nhận</span>
                  <span className="text-xs font-medium text-[#0F172A] text-right">
                    {selectedReceipt.tenNhanVienCapNhat ||
                      selectedReceipt.maNhanVienCapNhat ||
                      'Phòng Tài chính'}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-xs text-[#64748B]">Nội dung</span>
                  <span className="text-xs text-[#0F172A] text-right max-w-[230px]">
                    {selectedReceipt.noiDung}
                  </span>
                </div>
              </div>

              <div className="bg-[#EFF6FF] border border-blue-200 px-4 py-3 rounded-lg flex items-center justify-between">
                <span className="text-sm font-semibold text-[#1E3A8A]">
                  Số tiền đã thanh toán
                </span>
                <span className="font-mono text-lg font-bold text-[#1E3A8A] tabular-nums">
                  {formatCurrency(selectedReceipt.soTienNop)}
                </span>
              </div>

              <div className="flex justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setSelectedReceipt(null)}
                  className="px-4 py-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-[#334155] hover:bg-[#F1F5F9] transition-colors text-sm font-medium cursor-pointer"
                >
                  Đóng
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1E3A8A] text-white hover:bg-[#00236F] transition-colors text-sm font-medium cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>In biên lai</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
