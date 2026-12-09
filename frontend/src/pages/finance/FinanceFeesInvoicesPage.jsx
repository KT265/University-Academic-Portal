import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Lock,
  Pencil,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Trash2,
  UserCheck,
  Wallet,
  X,
} from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import ConfirmModal from '../../components/common/ConfirmModal';
import { formatCurrency, formatDate, formatDateTime } from '../../utils/formatters';

function getStatusBadge(trangThai) {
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

const INITIAL_RATE_FORM = {
  maHocPhi: '',
  tenHocPhi: '',
  donGiaTinChi: '',
  ngayApDung: '',
  hanNop: '',
};

const INITIAL_INVOICE_FORM = {
  maKhoanThu: '',
  maSinhVien: '',
  maHocPhi: '',
  maHocKy: '',
  noiDung: '',
  soTienPhaiThu: '',
  hanNop: '',
};

export default function FinanceFeesInvoicesPage() {
  const [tuitionRates, setTuitionRates] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Filters for KHOANTHU
  const [filterMaSinhVien, setFilterMaSinhVien] = useState('');
  const [filterTrangThai, setFilterTrangThai] = useState('ALL');
  const [filterMaHocPhi, setFilterMaHocPhi] = useState('');
  const [quickSearch, setQuickSearch] = useState('');

  // Modal state for HOCPHI
  const [rateModalOpen, setRateModalOpen] = useState(false);
  const [editingRate, setEditingRate] = useState(null);
  const [rateForm, setRateForm] = useState(INITIAL_RATE_FORM);
  const [rateFormError, setRateFormError] = useState('');
  const [rateSaving, setRateSaving] = useState(false);

  // Modal state for KHOANTHU
  const [invoiceModalOpen, setInvoiceModalOpen] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState(null);
  const [invoiceForm, setInvoiceForm] = useState(INITIAL_INVOICE_FORM);
  const [invoiceFormError, setInvoiceFormError] = useState('');
  const [invoiceSaving, setInvoiceSaving] = useState(false);

  // Student check inside invoice modal
  const [checkingStudent, setCheckingStudent] = useState(false);
  const [studentLookupInfo, setStudentLookupInfo] = useState(null);
  const [studentLookupError, setStudentLookupError] = useState('');

  // Detail modal
  const [detailInvoice, setDetailInvoice] = useState(null);

  // Confirm delete modal
  const [deleteTarget, setDeleteTarget] = useState(null); // { type: 'rate'|'invoice', item }
  const [deleting, setDeleting] = useState(false);

  const fetchFinanceData = useCallback(async () => {
    const invoiceParams = {};
    if (filterMaSinhVien.trim()) invoiceParams.maSinhVien = filterMaSinhVien.trim();
    if (filterTrangThai !== 'ALL') invoiceParams.trangThai = filterTrangThai;
    if (filterMaHocPhi) invoiceParams.maHocPhi = filterMaHocPhi;

    const [ratesRes, invoicesRes] = await Promise.all([
      axiosClient.get('/finance/tuition-rates'),
      axiosClient.get('/finance/invoices', { params: invoiceParams }),
    ]);
    return {
      rates: Array.isArray(ratesRes.data?.tuitionRates) ? ratesRes.data.tuitionRates : [],
      invoices: Array.isArray(invoicesRes.data?.invoices) ? invoicesRes.data.invoices : [],
    };
  }, [filterMaSinhVien, filterTrangThai, filterMaHocPhi]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const data = await fetchFinanceData();
      setTuitionRates(data.rates);
      setInvoices(data.invoices);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Không thể tải dữ liệu học phí và khoản thu.');
    } finally {
      setLoading(false);
    }
  }, [fetchFinanceData]);

  useEffect(() => {
    let active = true;
    fetchFinanceData()
      .then((data) => {
        if (!active) return;
        setTuitionRates(data.rates);
        setInvoices(data.invoices);
        setErrorMsg('');
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(err.response?.data?.message || 'Không thể tải dữ liệu học phí và khoản thu.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchFinanceData]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      if (rateModalOpen && !rateSaving) setRateModalOpen(false);
      if (invoiceModalOpen && !invoiceSaving) setInvoiceModalOpen(false);
      if (detailInvoice) setDetailInvoice(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [rateModalOpen, rateSaving, invoiceModalOpen, invoiceSaving, detailInvoice]);

  const studentSuggestions = useMemo(() => {
    const map = new Map();
    for (const inv of invoices) {
      if (inv.maSinhVien && !map.has(inv.maSinhVien)) {
        map.set(inv.maSinhVien, {
          maSinhVien: inv.maSinhVien,
          tenSinhVien: inv.tenSinhVien || '',
          lopSinhHoat: inv.lopSinhHoat || '',
        });
      }
    }
    return Array.from(map.values());
  }, [invoices]);

  const filteredInvoices = useMemo(() => {
    const q = quickSearch.trim().toLowerCase();
    if (!q) return invoices;
    return invoices.filter((item) => {
      const haystack = [
        item.maKhoanThu,
        item.maSinhVien,
        item.tenSinhVien,
        item.lopSinhHoat,
        item.noiDung,
        item.maHocPhi,
        item.tenHocPhi,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [invoices, quickSearch]);

  const summaryCounts = useMemo(() => {
    let totalAmount = 0;
    let paidCount = 0;
    let overdueCount = 0;
    for (const inv of invoices) {
      totalAmount += Number(inv.soTienPhaiThu || 0);
      if (inv.trangThai === 'DaDong') paidCount += 1;
      if (inv.quaHan) overdueCount += 1;
    }
    return { totalAmount, paidCount, overdueCount };
  }, [invoices]);

  // Tuition Rate Modal Handlers
  const openCreateRateModal = () => {
    setEditingRate(null);
    setRateForm(INITIAL_RATE_FORM);
    setRateFormError('');
    setRateModalOpen(true);
  };

  const openEditRateModal = (rate) => {
    setEditingRate(rate);
    setRateForm({
      maHocPhi: rate.maHocPhi || '',
      tenHocPhi: rate.tenHocPhi || '',
      donGiaTinChi: String(rate.donGiaTinChi ?? ''),
      ngayApDung: rate.ngayApDung || '',
      hanNop: rate.hanNop || '',
    });
    setRateFormError('');
    setRateModalOpen(true);
  };

  const handleSaveRate = async (e) => {
    e.preventDefault();
    setRateFormError('');
    const tenHocPhi = rateForm.tenHocPhi.trim();
    const donGia = Number(rateForm.donGiaTinChi);
    const ngayApDung = rateForm.ngayApDung.trim();
    const hanNop = rateForm.hanNop.trim();

    if (!tenHocPhi) {
      setRateFormError('Vui lòng nhập tên biểu mức học phí.');
      return;
    }
    if (!Number.isFinite(donGia) || donGia <= 0) {
      setRateFormError('Đơn giá tín chỉ phải là số lớn hơn 0.');
      return;
    }
    if (!ngayApDung || !hanNop) {
      setRateFormError('Vui lòng chọn đầy đủ ngày áp dụng và hạn nộp.');
      return;
    }
    if (ngayApDung > hanNop) {
      setRateFormError('Ngày áp dụng phải nhỏ hơn hoặc bằng hạn nộp.');
      return;
    }

    setRateSaving(true);
    try {
      if (editingRate) {
        await axiosClient.put(`/finance/tuition-rates/${encodeURIComponent(editingRate.maHocPhi)}`, {
          tenHocPhi,
          donGiaTinChi: donGia,
          ngayApDung,
          hanNop,
        });
        setSuccessMsg(`Đã cập nhật biểu mức học phí ${editingRate.maHocPhi}.`);
      } else {
        const payload = {
          tenHocPhi,
          donGiaTinChi: donGia,
          ngayApDung,
          hanNop,
        };
        if (rateForm.maHocPhi.trim()) {
          payload.maHocPhi = rateForm.maHocPhi.trim();
        }
        const res = await axiosClient.post('/finance/tuition-rates', payload);
        setSuccessMsg(
          res.data?.message || `Đã thiết lập biểu mức học phí ${res.data?.tuitionRate?.maHocPhi || ''}.`
        );
      }
      setRateModalOpen(false);
      await loadData();
    } catch (err) {
      setRateFormError(err.response?.data?.message || 'Không thể lưu biểu mức học phí.');
    } finally {
      setRateSaving(false);
    }
  };

  // Invoice Modal Handlers
  const openCreateInvoiceModal = () => {
    setEditingInvoice(null);
    setInvoiceForm(INITIAL_INVOICE_FORM);
    setInvoiceFormError('');
    setStudentLookupInfo(null);
    setStudentLookupError('');
    setInvoiceModalOpen(true);
  };

  const openEditInvoiceModal = (inv) => {
    if (inv.trangThai === 'DaDong' || inv.maThanhToan) return;
    setEditingInvoice(inv);
    setInvoiceForm({
      maKhoanThu: inv.maKhoanThu || '',
      maSinhVien: inv.maSinhVien || '',
      maHocPhi: inv.maHocPhi || '',
      maHocKy: '',
      noiDung: inv.noiDung || '',
      soTienPhaiThu: String(inv.soTienPhaiThu ?? ''),
      hanNop: inv.hanNop || '',
    });
    setInvoiceFormError('');
    setStudentLookupInfo(null);
    setStudentLookupError('');
    setInvoiceModalOpen(true);
  };

  const handleCheckStudent = async () => {
    const code = invoiceForm.maSinhVien.trim();
    setStudentLookupInfo(null);
    setStudentLookupError('');
    if (!code) {
      setStudentLookupError('Vui lòng nhập Mã sinh viên trước khi kiểm tra.');
      return;
    }

    setCheckingStudent(true);
    try {
      const res = await axiosClient.get(`/finance/payments/student/${encodeURIComponent(code)}`);
      setStudentLookupInfo({
        sinhVien: res.data?.sinhVien,
        phaiDong: Number(res.data?.phaiDong ?? 0),
        daDong: Number(res.data?.daDong ?? 0),
        conNo: Number(res.data?.conNo ?? 0),
      });
    } catch (err) {
      setStudentLookupError(
        err.response?.data?.message || 'Không tìm thấy thông tin sinh viên trong hệ thống.'
      );
    } finally {
      setCheckingStudent(false);
    }
  };

  const handleSaveInvoice = async (e) => {
    e.preventDefault();
    setInvoiceFormError('');
    const maSinhVien = invoiceForm.maSinhVien.trim();
    const maHocPhi = invoiceForm.maHocPhi.trim();
    const maHocKy = invoiceForm.maHocKy.trim();
    const noiDung = invoiceForm.noiDung.trim();
    const hanNop = invoiceForm.hanNop.trim();
    const rawAmount = String(invoiceForm.soTienPhaiThu).trim();

    if (!maSinhVien) {
      setInvoiceFormError('Vui lòng nhập Mã sinh viên.');
      return;
    }

    if (editingInvoice) {
      const amount = Number(rawAmount);
      if (!noiDung) {
        setInvoiceFormError('Vui lòng nhập nội dung khoản thu.');
        return;
      }
      if (!Number.isFinite(amount) || amount <= 0) {
        setInvoiceFormError('Số tiền phải thu phải là số lớn hơn 0.');
        return;
      }
      if (!hanNop) {
        setInvoiceFormError('Vui lòng chọn hạn nộp.');
        return;
      }

      setInvoiceSaving(true);
      try {
        await axiosClient.put(
          `/finance/invoices/${encodeURIComponent(editingInvoice.maKhoanThu)}`,
          {
            maSinhVien,
            maHocPhi: maHocPhi || null,
            noiDung,
            soTienPhaiThu: amount,
            hanNop,
          }
        );
        setSuccessMsg(`Đã cập nhật khoản thu ${editingInvoice.maKhoanThu}.`);
        setInvoiceModalOpen(false);
        await loadData();
      } catch (err) {
        setInvoiceFormError(err.response?.data?.message || 'Không thể cập nhật khoản thu.');
      } finally {
        setInvoiceSaving(false);
      }
      return;
    }

    // Create mode
    if (!maHocPhi) {
      if (!noiDung) {
        setInvoiceFormError('Vui lòng nhập nội dung khoản thu khi không chọn biểu học phí.');
        return;
      }
      const amount = Number(rawAmount);
      if (!rawAmount || !Number.isFinite(amount) || amount <= 0) {
        setInvoiceFormError('Số tiền phải thu phải lớn hơn 0.');
        return;
      }
      if (!hanNop) {
        setInvoiceFormError('Vui lòng chọn hạn nộp.');
        return;
      }
    } else if (rawAmount !== '') {
      const amount = Number(rawAmount);
      if (!Number.isFinite(amount) || amount <= 0) {
        setInvoiceFormError('Số tiền phải thu phải là số lớn hơn 0.');
        return;
      }
    }

    const payload = { maSinhVien };
    if (invoiceForm.maKhoanThu.trim()) payload.maKhoanThu = invoiceForm.maKhoanThu.trim();
    if (maHocPhi) payload.maHocPhi = maHocPhi;
    if (maHocKy) payload.maHocKy = maHocKy;
    if (noiDung) payload.noiDung = noiDung;
    if (rawAmount !== '') payload.soTienPhaiThu = Number(rawAmount);
    if (hanNop) payload.hanNop = hanNop;

    setInvoiceSaving(true);
    try {
      const res = await axiosClient.post('/finance/invoices', payload);
      setSuccessMsg(
        res.data?.message || `Đã tạo khoản thu ${res.data?.invoice?.maKhoanThu || ''} thành công.`
      );
      setInvoiceModalOpen(false);
      await loadData();
    } catch (err) {
      setInvoiceFormError(err.response?.data?.message || 'Không thể tạo khoản thu.');
    } finally {
      setInvoiceSaving(false);
    }
  };

  // Delete Handler
  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      if (deleteTarget.type === 'rate') {
        await axiosClient.delete(
          `/finance/tuition-rates/${encodeURIComponent(deleteTarget.item.maHocPhi)}`
        );
        setSuccessMsg(`Đã xóa biểu mức học phí ${deleteTarget.item.maHocPhi}.`);
      } else {
        await axiosClient.delete(
          `/finance/invoices/${encodeURIComponent(deleteTarget.item.maKhoanThu)}`
        );
        setSuccessMsg(`Đã xóa khoản thu ${deleteTarget.item.maKhoanThu}.`);
      }
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Không thể thực hiện thao tác xóa.');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const resetInvoiceFilters = () => {
    setFilterMaSinhVien('');
    setFilterTrangThai('ALL');
    setFilterMaHocPhi('');
    setQuickSearch('');
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#0F172A] tracking-tight">
            Quản lý Định mức Học phí &amp; Khoản thu Sinh viên
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Thiết lập đơn giá học phí tín chỉ theo đợt thu (HOCPHI) và quản lý các khoản phải thu
            của sinh viên (KHOANTHU).
          </p>
        </div>

        <button
          type="button"
          onClick={loadData}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white border border-[#E2E8F0] text-sm font-medium text-[#334155] hover:bg-[#F8FAFC] transition-colors cursor-pointer self-start lg:self-auto"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-[#1E3A8A]' : ''}`} />
          <span>Làm mới dữ liệu</span>
        </button>
      </div>

      {/* Feedback Alerts */}
      {errorMsg && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm font-medium"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg('')}
            aria-label="Đóng thông báo lỗi"
            className="text-red-500 hover:text-red-700 p-0.5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="flex items-start justify-between gap-3 px-4 py-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium"
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMsg('')}
            aria-label="Đóng thông báo thành công"
            className="text-emerald-600 hover:text-emerald-800 p-0.5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Quick KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-[#475569] uppercase tracking-wider">
              Biểu mức học phí
            </p>
            <p className="text-xl font-semibold text-[#0F172A] font-mono tabular-nums mt-1">
              {tuitionRates.length}
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-[#EFF6FF] text-[#1E3A8A] flex items-center justify-center shrink-0">
            <SlidersHorizontal className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-[#475569] uppercase tracking-wider">
              Tổng khoản thu hiển thị
            </p>
            <p className="text-xl font-semibold text-[#0F172A] font-mono tabular-nums mt-1">
              {invoices.length}
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-[#EFF6FF] text-[#1E3A8A] flex items-center justify-center shrink-0">
            <Receipt className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-[#475569] uppercase tracking-wider">
              Tổng giá trị khoản thu
            </p>
            <p className="text-xl font-semibold text-[#1E3A8A] font-mono tabular-nums mt-1">
              {formatCurrency(summaryCounts.totalAmount)}
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <Wallet className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-[#475569] uppercase tracking-wider">
              Đã đóng / Quá hạn
            </p>
            <p className="text-xl font-semibold font-mono tabular-nums mt-1">
              <span className="text-emerald-700">{summaryCounts.paidCount}</span>
              <span className="text-[#94A3B8] mx-1.5">/</span>
              <span className={summaryCounts.overdueCount > 0 ? 'text-red-600' : 'text-[#475569]'}>
                {summaryCounts.overdueCount}
              </span>
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
            <AlertCircle className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Section 1: Định mức Học phí (HOCPHI) */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#EFF6FF] text-[#1E3A8A] flex items-center justify-center shrink-0">
              <SlidersHorizontal className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                1. Định mức Học phí (HOCPHI)
              </h2>
              <p className="text-xs text-[#64748B]">
                Đơn giá tín chỉ và thời hạn áp dụng cho các đợt thu học phí
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={openCreateRateModal}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#1E3A8A] text-white hover:bg-[#00236F] text-sm font-medium transition-colors cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Thiết lập mức học phí mới</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                  Mã học phí
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider min-w-[220px]">
                  Tên biểu mức
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-right whitespace-nowrap">
                  Đơn giá / Tín chỉ
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                  Ngày áp dụng
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                  Hạn nộp
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-center whitespace-nowrap">
                  Số khoản thu
                </th>
                <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wider text-right whitespace-nowrap">
                  Thao tác
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {loading && tuitionRates.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-[#64748B]">
                    Đang tải biểu mức học phí...
                  </td>
                </tr>
              ) : tuitionRates.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-[#64748B]">
                    Chưa có biểu mức học phí nào.
                  </td>
                </tr>
              ) : (
                tuitionRates.map((rate) => (
                  <tr key={rate.maHocPhi} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <span className="font-mono text-xs font-medium px-2.5 py-1 rounded bg-[#EFF6FF] text-[#1E3A8A]">
                        {rate.maHocPhi}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-sm font-medium text-[#0F172A]">
                      {rate.tenHocPhi}
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap font-mono text-sm font-semibold text-[#0F172A] tabular-nums">
                      {formatCurrency(rate.donGiaTinChi)}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap font-mono text-xs text-[#475569] tabular-nums">
                      {formatDate(rate.ngayApDung)}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap font-mono text-xs text-[#0F172A] tabular-nums">
                      {formatDate(rate.hanNop)}
                    </td>
                    <td className="px-4 py-3.5 text-center whitespace-nowrap">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 font-mono text-xs font-medium tabular-nums">
                        {rate.soKhoanThu}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditRateModal(rate)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#EFF6FF] text-[#1E3A8A] hover:bg-[#1E3A8A] hover:text-white text-xs font-medium transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Sửa</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget({ type: 'rate', item: rate })}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-red-50 text-red-700 hover:bg-red-600 hover:text-white text-xs font-medium transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Xóa</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 2: Quản lý Khoản thu Sinh viên (KHOANTHU) */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#EFF6FF] text-[#1E3A8A] flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                2. Quản lý Khoản thu Sinh viên (KHOANTHU)
              </h2>
              <p className="text-xs text-[#64748B]">
                Theo dõi khoản phải thu theo sinh viên. Khoản thu đã thanh toán (Đã đóng) được
                khóa chỉnh sửa/xóa để đảm bảo toàn vẹn chứng từ.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={openCreateInvoiceModal}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#1E3A8A] text-white hover:bg-[#00236F] text-sm font-medium transition-colors cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Tạo khoản thu mới</span>
          </button>
        </div>

        {/* Filter Toolbar */}
        <div className="px-6 py-4 bg-[#F8FAFC] border-b border-[#E2E8F0] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-3">
            <label
              htmlFor="filter-ma-sv"
              className="block text-xs font-medium text-[#475569] mb-1"
            >
              Lọc theo Mã SV (API)
            </label>
            <input
              id="filter-ma-sv"
              type="text"
              value={filterMaSinhVien}
              onChange={(e) => setFilterMaSinhVien(e.target.value)}
              placeholder="VD: SV20230145"
              className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg font-mono text-[#0F172A] focus:outline-none focus:border-[#1E3A8A]"
            />
          </div>

          <div className="lg:col-span-2">
            <label
              htmlFor="filter-trang-thai"
              className="block text-xs font-medium text-[#475569] mb-1"
            >
              Trạng thái
            </label>
            <select
              id="filter-trang-thai"
              value={filterTrangThai}
              onChange={(e) => setFilterTrangThai(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg text-[#0F172A] focus:outline-none focus:border-[#1E3A8A]"
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value="ChuaDong">Chưa đóng</option>
              <option value="ConNo">Còn nợ (Quá hạn)</option>
              <option value="DaDong">Đã đóng</option>
            </select>
          </div>

          <div className="lg:col-span-3">
            <label
              htmlFor="filter-ma-hoc-phi"
              className="block text-xs font-medium text-[#475569] mb-1"
            >
              Biểu học phí
            </label>
            <select
              id="filter-ma-hoc-phi"
              value={filterMaHocPhi}
              onChange={(e) => setFilterMaHocPhi(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg text-[#0F172A] focus:outline-none focus:border-[#1E3A8A]"
            >
              <option value="">Tất cả biểu học phí</option>
              {tuitionRates.map((rate) => (
                <option key={rate.maHocPhi} value={rate.maHocPhi}>
                  {rate.maHocPhi} — {rate.tenHocPhi}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2 lg:col-span-4 flex items-end gap-2">
            <div className="flex-1">
              <label
                htmlFor="quick-search-invoice"
                className="block text-xs font-medium text-[#475569] mb-1"
              >
                Tìm nhanh trên bảng
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="quick-search-invoice"
                  type="text"
                  value={quickSearch}
                  onChange={(e) => setQuickSearch(e.target.value)}
                  placeholder="Mã khoản thu, tên SV, nội dung..."
                  className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg text-[#0F172A] focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={resetInvoiceFilters}
              className="px-3 py-2 text-sm font-medium text-[#475569] bg-white border border-[#E2E8F0] rounded-lg hover:bg-[#F1F5F9] transition-colors cursor-pointer shrink-0"
            >
              Đặt lại
            </button>
          </div>
        </div>

        {/* Invoices Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[980px]">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                  Mã khoản thu
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                  Sinh viên
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider min-w-[220px]">
                  Nội dung
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                  Biểu học phí
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-right whitespace-nowrap">
                  Số tiền phải thu
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                  Hạn nộp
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
              {loading && filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm text-[#64748B]">
                    Đang tải danh sách khoản thu...
                  </td>
                </tr>
              ) : filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm text-[#64748B]">
                    Không có khoản thu nào phù hợp với bộ lọc hiện tại.
                  </td>
                </tr>
              ) : (
                filteredInvoices.map((inv) => {
                  const badge = getStatusBadge(inv.trangThai);
                  const isLocked = inv.trangThai === 'DaDong' || Boolean(inv.maThanhToan);
                  return (
                    <tr key={inv.maKhoanThu} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="px-5 py-3.5 whitespace-nowrap align-top">
                        <span className="font-mono text-xs font-medium px-2 py-1 rounded bg-[#EFF6FF] text-[#1E3A8A]">
                          {inv.maKhoanThu}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap align-top">
                        <div className="text-sm font-semibold text-[#0F172A]">
                          {inv.tenSinhVien || '—'}
                        </div>
                        <div className="text-xs font-mono text-[#64748B] mt-0.5">
                          {inv.maSinhVien}
                          {inv.lopSinhHoat ? ` • ${inv.lopSinhHoat}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <div className="text-sm text-[#0F172A]">{inv.noiDung}</div>
                        {inv.maChungTu && (
                          <div className="text-xs text-emerald-700 font-mono mt-0.5">
                            Chứng từ: {inv.maChungTu}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap align-top">
                        {inv.maHocPhi ? (
                          <div>
                            <span className="font-mono text-xs font-medium text-[#1E3A8A]">
                              {inv.maHocPhi}
                            </span>
                            <div className="text-xs text-[#64748B] max-w-[180px] truncate">
                              {inv.tenHocPhi}
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-[#64748B]">Khoản thu ngoài biểu</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap font-mono text-sm font-semibold text-[#0F172A] tabular-nums align-top">
                        {formatCurrency(inv.soTienPhaiThu)}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap align-top">
                        <div className="flex flex-col items-start gap-1">
                          <span className="font-mono text-xs text-[#0F172A] tabular-nums">
                            {formatDate(inv.hanNop)}
                          </span>
                          {inv.quaHan && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded bg-red-100 text-red-700 text-[11px] font-semibold">
                              Quá hạn
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-center whitespace-nowrap align-top">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-xs font-semibold ${badge.classes}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
                          {badge.label}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap align-top">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDetailInvoice(inv)}
                            title="Xem chi tiết"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-slate-100 text-slate-700 hover:bg-slate-200 text-xs font-medium transition-colors cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Chi tiết</span>
                          </button>

                          <button
                            type="button"
                            disabled={isLocked}
                            onClick={() => openEditInvoiceModal(inv)}
                            title={
                              isLocked
                                ? 'Không thể sửa khoản thu đã đóng'
                                : 'Chỉnh sửa khoản thu'
                            }
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                              isLocked
                                ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                : 'bg-[#EFF6FF] text-[#1E3A8A] hover:bg-[#1E3A8A] hover:text-white cursor-pointer'
                            }`}
                          >
                            {isLocked ? <Lock className="w-3.5 h-3.5" /> : <Pencil className="w-3.5 h-3.5" />}
                            <span>Sửa</span>
                          </button>

                          <button
                            type="button"
                            disabled={isLocked}
                            onClick={() => setDeleteTarget({ type: 'invoice', item: inv })}
                            title={
                              isLocked
                                ? 'Không thể xóa khoản thu đã đóng'
                                : 'Xóa khoản thu'
                            }
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                              isLocked
                                ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                : 'bg-red-50 text-red-700 hover:bg-red-600 hover:text-white cursor-pointer'
                            }`}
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
      </section>

      {/* Modal: Create/Edit HOCPHI */}
      {rateModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/40"
          role="dialog"
          aria-modal="true"
          aria-labelledby="rate-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !rateSaving) setRateModalOpen(false);
          }}
        >
          <div className="w-full max-w-lg bg-white border border-[#E2E8F0] rounded-xl shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <h3 id="rate-modal-title" className="text-base font-semibold text-[#0F172A]">
                {editingRate
                  ? `Cập nhật biểu mức học phí (${editingRate.maHocPhi})`
                  : 'Thiết lập mức học phí mới'}
              </h3>
              <button
                type="button"
                disabled={rateSaving}
                onClick={() => setRateModalOpen(false)}
                aria-label="Đóng hộp thoại"
                className="p-1 rounded-md text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveRate} className="p-5 space-y-4">
              {rateFormError && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-medium"
                >
                  {rateFormError}
                </div>
              )}

              <div>
                <label
                  htmlFor="rate-maHocPhi"
                  className="block text-xs font-medium text-[#475569] mb-1"
                >
                  Mã biểu mức học phí {editingRate ? '(Cố định)' : '(Tùy chọn — tự sinh nếu để trống)'}
                </label>
                <input
                  id="rate-maHocPhi"
                  type="text"
                  disabled={Boolean(editingRate)}
                  value={rateForm.maHocPhi}
                  onChange={(e) => setRateForm((prev) => ({ ...prev, maHocPhi: e.target.value }))}
                  placeholder="VD: HP_FEE_262"
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg font-mono disabled:bg-[#F8FAFC] disabled:text-[#64748B] focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>

              <div>
                <label
                  htmlFor="rate-tenHocPhi"
                  className="block text-xs font-medium text-[#475569] mb-1"
                >
                  Tên biểu mức học phí <span className="text-red-600">*</span>
                </label>
                <input
                  id="rate-tenHocPhi"
                  type="text"
                  required
                  value={rateForm.tenHocPhi}
                  onChange={(e) => setRateForm((prev) => ({ ...prev, tenHocPhi: e.target.value }))}
                  placeholder="VD: Học phí chính quy HK1 2026-2027"
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>

              <div>
                <label
                  htmlFor="rate-donGia"
                  className="block text-xs font-medium text-[#475569] mb-1"
                >
                  Đơn giá / 1 Tín chỉ (VNĐ) <span className="text-red-600">*</span>
                </label>
                <input
                  id="rate-donGia"
                  type="number"
                  min="1"
                  step="1"
                  required
                  value={rateForm.donGiaTinChi}
                  onChange={(e) =>
                    setRateForm((prev) => ({ ...prev, donGiaTinChi: e.target.value }))
                  }
                  placeholder="VD: 550000"
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg font-mono tabular-nums focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="rate-ngayApDung"
                    className="block text-xs font-medium text-[#475569] mb-1"
                  >
                    Ngày áp dụng <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="rate-ngayApDung"
                    type="date"
                    required
                    value={rateForm.ngayApDung}
                    onChange={(e) =>
                      setRateForm((prev) => ({ ...prev, ngayApDung: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg font-mono focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="rate-hanNop"
                    className="block text-xs font-medium text-[#475569] mb-1"
                  >
                    Hạn nộp mặc định <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="rate-hanNop"
                    type="date"
                    required
                    value={rateForm.hanNop}
                    onChange={(e) => setRateForm((prev) => ({ ...prev, hanNop: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg font-mono focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={rateSaving}
                  onClick={() => setRateModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-[#334155] bg-white border border-[#E2E8F0] rounded-lg hover:bg-[#F1F5F9] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={rateSaving}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#1E3A8A] hover:bg-[#00236F] rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {rateSaving ? 'Đang lưu...' : editingRate ? 'Lưu cập nhật' : 'Tạo biểu mức'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Create/Edit KHOANTHU */}
      {invoiceModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/40"
          role="dialog"
          aria-modal="true"
          aria-labelledby="invoice-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !invoiceSaving) setInvoiceModalOpen(false);
          }}
        >
          <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto bg-white border border-[#E2E8F0] rounded-xl shadow-xl">
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between sticky top-0 bg-white z-10">
              <h3 id="invoice-modal-title" className="text-base font-semibold text-[#0F172A]">
                {editingInvoice
                  ? `Chỉnh sửa khoản thu (${editingInvoice.maKhoanThu})`
                  : 'Tạo khoản thu sinh viên mới'}
              </h3>
              <button
                type="button"
                disabled={invoiceSaving}
                onClick={() => setInvoiceModalOpen(false)}
                aria-label="Đóng hộp thoại"
                className="p-1 rounded-md text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveInvoice} className="p-5 space-y-4">
              {invoiceFormError && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-medium"
                >
                  {invoiceFormError}
                </div>
              )}

              {/* maSinhVien text input + optional Kiểm tra SV lookup */}
              <div>
                <label
                  htmlFor="invoice-maSinhVien"
                  className="block text-xs font-medium text-[#475569] mb-1"
                >
                  Mã sinh viên <span className="text-red-600">*</span>
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="invoice-maSinhVien"
                    type="text"
                    required
                    list="finance-student-datalist"
                    value={invoiceForm.maSinhVien}
                    onChange={(e) => {
                      setInvoiceForm((prev) => ({ ...prev, maSinhVien: e.target.value }));
                      setStudentLookupInfo(null);
                      setStudentLookupError('');
                    }}
                    placeholder="Nhập Mã SV (VD: SV20230145, SV20230201)"
                    className="flex-1 px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg font-mono text-[#0F172A] focus:outline-none focus:border-[#1E3A8A]"
                  />
                  <button
                    type="button"
                    onClick={handleCheckStudent}
                    disabled={checkingStudent}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] text-[#1E3A8A] hover:bg-[#1E3A8A] hover:text-white text-xs font-semibold transition-colors cursor-pointer shrink-0"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>{checkingStudent ? 'Đang kiểm...' : 'Kiểm tra SV'}</span>
                  </button>
                </div>
                <datalist id="finance-student-datalist">
                  {studentSuggestions.map((s) => (
                    <option key={s.maSinhVien} value={s.maSinhVien}>
                      {s.tenSinhVien} {s.lopSinhHoat ? `(${s.lopSinhHoat})` : ''}
                    </option>
                  ))}
                </datalist>

                {studentLookupInfo?.sinhVien && (
                  <div className="mt-2 px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex flex-wrap items-center justify-between gap-2">
                    <span>
                      <strong>{studentLookupInfo.sinhVien.hoTen}</strong> (
                      <span className="font-mono">{studentLookupInfo.sinhVien.maSinhVien}</span>
                      {studentLookupInfo.sinhVien.lopSinhHoat
                        ? ` • ${studentLookupInfo.sinhVien.lopSinhHoat}`
                        : ''}
                      )
                    </span>
                    <span className="font-mono font-semibold">
                      Còn nợ: {formatCurrency(studentLookupInfo.conNo)}
                    </span>
                  </div>
                )}

                {studentLookupError && (
                  <div className="mt-2 px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                    {studentLookupError}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="invoice-maKhoanThu"
                    className="block text-xs font-medium text-[#475569] mb-1"
                  >
                    Mã khoản thu {editingInvoice ? '(Cố định)' : '(Tùy chọn)'}
                  </label>
                  <input
                    id="invoice-maKhoanThu"
                    type="text"
                    disabled={Boolean(editingInvoice)}
                    value={invoiceForm.maKhoanThu}
                    onChange={(e) =>
                      setInvoiceForm((prev) => ({ ...prev, maKhoanThu: e.target.value }))
                    }
                    placeholder="Tự sinh nếu để trống"
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg font-mono disabled:bg-[#F8FAFC] disabled:text-[#64748B] focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="invoice-maHocKy"
                    className="block text-xs font-medium text-[#475569] mb-1"
                  >
                    Mã học kỳ (Tùy chọn khi tự tính)
                  </label>
                  <input
                    id="invoice-maHocKy"
                    type="text"
                    disabled={Boolean(editingInvoice)}
                    value={invoiceForm.maHocKy}
                    onChange={(e) =>
                      setInvoiceForm((prev) => ({ ...prev, maHocKy: e.target.value }))
                    }
                    placeholder="VD: HK2_2526 (trống = kỳ hiện tại)"
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg font-mono disabled:bg-[#F8FAFC] disabled:text-[#64748B] focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="invoice-maHocPhi"
                  className="block text-xs font-medium text-[#475569] mb-1"
                >
                  Biểu mức học phí áp dụng (Tùy chọn)
                </label>
                <select
                  id="invoice-maHocPhi"
                  value={invoiceForm.maHocPhi}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    const matched = tuitionRates.find((r) => r.maHocPhi === nextId);
                    setInvoiceForm((prev) => ({
                      ...prev,
                      maHocPhi: nextId,
                      hanNop: prev.hanNop || (matched ? matched.hanNop : ''),
                    }));
                  }}
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white text-[#0F172A] focus:outline-none focus:border-[#1E3A8A]"
                >
                  <option value="">-- Không gắn biểu học phí (nhập thủ công) --</option>
                  {tuitionRates.map((rate) => (
                    <option key={rate.maHocPhi} value={rate.maHocPhi}>
                      {rate.maHocPhi} — {rate.tenHocPhi} ({formatCurrency(rate.donGiaTinChi)}/TC)
                    </option>
                  ))}
                </select>
                {!editingInvoice && invoiceForm.maHocPhi && (
                  <p className="text-[11px] text-[#1E3A8A] mt-1">
                    Nếu để trống &ldquo;Số tiền phải thu&rdquo;, hệ thống sẽ tự động tính theo tổng
                    tín chỉ ĐK hợp lệ trong học kỳ × đơn giá tín chỉ.
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="invoice-noiDung"
                  className="block text-xs font-medium text-[#475569] mb-1"
                >
                  Nội dung khoản thu{' '}
                  {editingInvoice || !invoiceForm.maHocPhi ? (
                    <span className="text-red-600">*</span>
                  ) : (
                    '(Tùy chọn — tự tạo nếu chọn biểu học phí)'
                  )}
                </label>
                <input
                  id="invoice-noiDung"
                  type="text"
                  required={Boolean(editingInvoice || !invoiceForm.maHocPhi)}
                  value={invoiceForm.noiDung}
                  onChange={(e) => setInvoiceForm((prev) => ({ ...prev, noiDung: e.target.value }))}
                  placeholder="VD: Học phí HK2 2025-2026 hoặc Phí bảo hiểm y tế"
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="invoice-soTien"
                    className="block text-xs font-medium text-[#475569] mb-1"
                  >
                    Số tiền phải thu (VNĐ){' '}
                    {editingInvoice || !invoiceForm.maHocPhi ? (
                      <span className="text-red-600">*</span>
                    ) : (
                      '(Tùy chọn)'
                    )}
                  </label>
                  <input
                    id="invoice-soTien"
                    type="number"
                    min="1"
                    step="1"
                    required={Boolean(editingInvoice || !invoiceForm.maHocPhi)}
                    value={invoiceForm.soTienPhaiThu}
                    onChange={(e) =>
                      setInvoiceForm((prev) => ({ ...prev, soTienPhaiThu: e.target.value }))
                    }
                    placeholder={
                      !editingInvoice && invoiceForm.maHocPhi
                        ? 'Để trống để tự tính theo tín chỉ'
                        : 'VD: 4500000'
                    }
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg font-mono tabular-nums focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="invoice-hanNop"
                    className="block text-xs font-medium text-[#475569] mb-1"
                  >
                    Hạn nộp{' '}
                    {editingInvoice || !invoiceForm.maHocPhi ? (
                      <span className="text-red-600">*</span>
                    ) : (
                      '(Mặc định theo biểu phí)'
                    )}
                  </label>
                  <input
                    id="invoice-hanNop"
                    type="date"
                    required={Boolean(editingInvoice || !invoiceForm.maHocPhi)}
                    value={invoiceForm.hanNop}
                    onChange={(e) =>
                      setInvoiceForm((prev) => ({ ...prev, hanNop: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg font-mono focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>
              </div>

              <div className="px-3.5 py-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs text-[#475569]">
                Trạng thái ban đầu được hệ thống tự xác định là{' '}
                <strong className="text-[#0F172A]">Chưa đóng</strong> hoặc{' '}
                <strong className="text-[#0F172A]">Còn nợ</strong> theo hạn nộp. Trạng thái{' '}
                <strong className="text-[#0F172A]">Đã đóng</strong> chỉ được cập nhật tự động khi
                ghi nhận chứng từ thanh toán tại mục <em>Cập nhật thanh toán</em>.
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={invoiceSaving}
                  onClick={() => setInvoiceModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-[#334155] bg-white border border-[#E2E8F0] rounded-lg hover:bg-[#F1F5F9] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={invoiceSaving}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#1E3A8A] hover:bg-[#00236F] rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {invoiceSaving
                    ? 'Đang xử lý...'
                    : editingInvoice
                      ? 'Lưu thay đổi'
                      : 'Tạo khoản thu'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Invoice Detail */}
      {detailInvoice && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/40"
          role="dialog"
          aria-modal="true"
          aria-labelledby="detail-invoice-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDetailInvoice(null);
          }}
        >
          <div className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-xl shadow-xl overflow-hidden">
            <div className="px-5 py-4 bg-[#1E3A8A] text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Receipt className="w-5 h-5" />
                <h3 id="detail-invoice-title" className="text-base font-semibold">
                  Chi tiết khoản thu {detailInvoice.maKhoanThu}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Đóng chi tiết"
                onClick={() => setDetailInvoice(null)}
                className="p-1 rounded-md hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-sm">
              <div className="flex justify-between gap-4">
                <span className="text-[#64748B]">Sinh viên</span>
                <span className="font-semibold text-[#0F172A] text-right">
                  {detailInvoice.tenSinhVien} ({detailInvoice.maSinhVien})
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[#64748B]">Lớp sinh hoạt</span>
                <span className="font-mono text-xs text-[#0F172A]">
                  {detailInvoice.lopSinhHoat || '—'}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[#64748B]">Biểu học phí</span>
                <span className="text-right text-[#0F172A]">
                  {detailInvoice.tenHocPhi
                    ? `${detailInvoice.tenHocPhi} (${detailInvoice.maHocPhi})`
                    : 'Khoản thu ngoài biểu'}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[#64748B]">Nội dung</span>
                <span className="text-right text-[#0F172A] max-w-[230px]">
                  {detailInvoice.noiDung}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[#64748B]">Hạn nộp</span>
                <span className="font-mono text-[#0F172A]">
                  {formatDate(detailInvoice.hanNop)}
                </span>
              </div>
              <div className="flex justify-between gap-4 pt-2 border-t border-[#E2E8F0]">
                <span className="font-medium text-[#475569]">Số tiền phải thu</span>
                <span className="font-mono font-bold text-[#1E3A8A]">
                  {formatCurrency(detailInvoice.soTienPhaiThu)}
                </span>
              </div>
              {detailInvoice.maChungTu && (
                <div className="mt-2 p-3 rounded-lg bg-emerald-50 border border-emerald-200 space-y-1.5 text-xs">
                  <div className="font-semibold text-emerald-800">Thông tin thanh toán</div>
                  <div className="flex justify-between">
                    <span className="text-emerald-700">Mã chứng từ:</span>
                    <span className="font-mono font-semibold text-emerald-900">
                      {detailInvoice.maChungTu}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-emerald-700">Số tiền nộp:</span>
                    <span className="font-mono font-semibold text-emerald-900">
                      {formatCurrency(detailInvoice.soTienNop)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-emerald-700">Thời điểm:</span>
                    <span className="font-mono text-emerald-900">
                      {formatDateTime(detailInvoice.thoiDiemThanhToan)}
                    </span>
                  </div>
                </div>
              )}
              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => setDetailInvoice(null)}
                  className="px-4 py-2 rounded-lg bg-[#1E3A8A] text-white text-sm font-medium hover:bg-[#00236F] cursor-pointer"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete Modal */}
      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title={
          deleteTarget?.type === 'rate' ? 'Xóa biểu mức học phí' : 'Xóa khoản thu sinh viên'
        }
        message={
          deleteTarget?.type === 'rate'
            ? `Bạn có chắc chắn muốn xóa biểu mức học phí "${deleteTarget?.item?.maHocPhi} — ${deleteTarget?.item?.tenHocPhi}"? Thao tác sẽ bị từ chối nếu đang được tham chiếu bởi khoản thu.`
            : `Bạn có chắc chắn muốn xóa khoản thu "${deleteTarget?.item?.maKhoanThu}" của sinh viên ${deleteTarget?.item?.maSinhVien}?`
        }
        confirmText="Xác nhận xóa"
        variant="danger"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
      />
    </div>
  );
}
