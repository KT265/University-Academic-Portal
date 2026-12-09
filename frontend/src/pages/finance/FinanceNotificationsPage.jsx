import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bell,
  Building2,
  CalendarClock,
  CheckCircle2,
  Eye,
  FileEdit,
  Lock,
  Megaphone,
  Pencil,
  RefreshCw,
  Search,
  Send,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import ConfirmModal from '../../components/common/ConfirmModal';
import { formatDateTime } from '../../utils/formatters';

function getNotificationBadge(linhVuc) {
  switch (linhVuc) {
    case 'HocPhi':
      return {
        label: 'Phòng Tài chính • Học phí',
        classes: 'bg-amber-50 text-amber-800 border-amber-200',
      };
    case 'DaoTao':
      return {
        label: 'Phòng Đào tạo • Đào tạo',
        classes: 'bg-[#EFF6FF] text-[#1E3A8A] border-[#BFDBFE]',
      };
    case 'CaNhan':
      return {
        label: 'Thông báo Cá nhân',
        classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      };
    default:
      return {
        label: linhVuc || 'Thông báo',
        classes: 'bg-slate-100 text-slate-700 border-slate-200',
      };
  }
}

export default function FinanceNotificationsPage() {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Filters
  const [activeFilter, setActiveFilter] = useState('ALL'); // 'ALL' | 'HocPhi' | 'DaoTao'
  const [searchText, setSearchText] = useState('');

  // Create / Edit Form state (strictly HocPhi)
  const [editingNotification, setEditingNotification] = useState(null);
  const [tieuDe, setTieuDe] = useState('');
  const [noiDung, setNoiDung] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Detail View Modal
  const [viewingNotification, setViewingNotification] = useState(null);

  // Delete Confirm Modal
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await axiosClient.get('/common/notifications');
      setNotifications(Array.isArray(res.data?.notifications) ? res.data.notifications : []);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Không thể tải danh sách thông báo.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    axiosClient
      .get('/common/notifications')
      .then((res) => {
        if (!active) return;
        setNotifications(Array.isArray(res.data?.notifications) ? res.data.notifications : []);
        setErrorMsg('');
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(err.response?.data?.message || 'Không thể tải danh sách thông báo.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!viewingNotification) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setViewingNotification(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [viewingNotification]);

  const filteredNotifications = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return notifications.filter((item) => {
      if (activeFilter !== 'ALL' && item.linhVuc !== activeFilter) {
        return false;
      }
      if (!q) return true;
      const haystack = [item.maThongBao, item.tieuDe, item.noiDung, item.tenNguoiDang]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [notifications, activeFilter, searchText]);

  const counts = useMemo(() => {
    let hocPhi = 0;
    let daoTao = 0;
    for (const n of notifications) {
      if (n.linhVuc === 'HocPhi') hocPhi += 1;
      if (n.linhVuc === 'DaoTao') daoTao += 1;
    }
    return { all: notifications.length, hocPhi, daoTao };
  }, [notifications]);

  const resetForm = () => {
    setEditingNotification(null);
    setTieuDe('');
    setNoiDung('');
    setFormError('');
  };

  const handleStartEdit = (item) => {
    if (item.linhVuc !== 'HocPhi') return;
    setEditingNotification(item);
    setTieuDe(item.tieuDe || '');
    setNoiDung(item.noiDung || '');
    setFormError('');
    setSuccessMsg('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmitForm = async (e) => {
    e.preventDefault();
    setFormError('');
    setSuccessMsg('');

    const title = tieuDe.trim();
    const content = noiDung.trim();
    if (!title) {
      setFormError('Vui lòng nhập tiêu đề thông báo.');
      return;
    }
    if (!content) {
      setFormError('Vui lòng nhập nội dung thông báo.');
      return;
    }

    setSaving(true);
    try {
      if (editingNotification) {
        const res = await axiosClient.put(
          `/finance/notifications/${encodeURIComponent(editingNotification.maThongBao)}`,
          {
            tieuDe: title,
            noiDung: content,
            linhVuc: 'HocPhi',
          }
        );
        setSuccessMsg(
          res.data?.message || `Đã cập nhật thông báo ${editingNotification.maThongBao} thành công.`
        );
        resetForm();
      } else {
        const res = await axiosClient.post('/finance/notifications', {
          tieuDe: title,
          noiDung: content,
          linhVuc: 'HocPhi',
        });
        setSuccessMsg(
          res.data?.message ||
            `Đã đăng thông báo học phí ${res.data?.notification?.maThongBao || ''} thành công.`
        );
        resetForm();
      }
      await loadNotifications();
    } catch (err) {
      setFormError(err.response?.data?.message || 'Không thể lưu thông báo học phí.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleteTarget.linhVuc !== 'HocPhi') return;
    setDeleting(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const res = await axiosClient.delete(
        `/finance/notifications/${encodeURIComponent(deleteTarget.maThongBao)}`
      );
      setSuccessMsg(
        res.data?.message || `Đã xóa thông báo học phí ${deleteTarget.maThongBao} thành công.`
      );
      if (editingNotification?.maThongBao === deleteTarget.maThongBao) {
        resetForm();
      }
      setDeleteTarget(null);
      await loadNotifications();
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Không thể xóa thông báo.');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#0F172A] tracking-tight">
            Quản lý Thông báo Học phí &amp; Xem thông báo hệ thống
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Tạo, chỉnh sửa và xóa thông báo thuộc lĩnh vực Học phí. Các thông báo Đào tạo hoặc Cá
            nhân được hiển thị ở chế độ chỉ xem.
          </p>
        </div>

        <button
          type="button"
          onClick={loadNotifications}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white border border-[#E2E8F0] text-sm font-medium text-[#334155] hover:bg-[#F8FAFC] transition-colors cursor-pointer self-start lg:self-auto"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-[#1E3A8A]' : ''}`} />
          <span>Làm mới</span>
        </button>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm font-medium"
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
          className="flex items-center justify-between gap-3 px-4 py-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium"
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

      {/* Card 1: Soạn thảo / Cập nhật Thông báo Học phí */}
      <section className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#1E3A8A] text-white flex items-center justify-center shrink-0">
              <FileEdit className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                {editingNotification
                  ? `Cập nhật Thông báo Học phí (${editingNotification.maThongBao})`
                  : 'Soạn thảo Thông báo Học phí mới'}
              </h2>
              <p className="text-xs text-[#64748B]">
                Thông báo học phí được phát hành công khai tới cổng sinh viên và toàn hệ thống.
              </p>
            </div>
          </div>

          {editingNotification && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs font-medium text-[#475569] hover:bg-[#F1F5F9] cursor-pointer self-start sm:self-auto"
            >
              <X className="w-3.5 h-3.5" />
              <span>Hủy chỉnh sửa</span>
            </button>
          )}
        </div>

        <form onSubmit={handleSubmitForm} className="space-y-4">
          {formError && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-medium"
            >
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="finance-notice-title" className="block text-xs font-medium text-[#475569] mb-1">
                Tiêu đề thông báo <span className="text-red-600">*</span>
              </label>
              <input
                id="finance-notice-title"
                type="text"
                required
                value={tieuDe}
                onChange={(e) => setTieuDe(e.target.value)}
                placeholder="Nhập tiêu đề thông báo học phí..."
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2E8F0] rounded-lg text-[#0F172A] focus:outline-none focus:border-[#1E3A8A]"
              />
            </div>

            <div>
              <label htmlFor="finance-notice-scope" className="block text-xs font-medium text-[#475569] mb-1">
                Lĩnh vực thông báo (Cố định)
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="finance-notice-scope"
                  type="text"
                  readOnly
                  value="Thông báo Học phí (HocPhi) — Phòng Tài chính"
                  className="w-full pl-9 pr-3.5 py-2.5 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-[#475569] cursor-not-allowed focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="finance-notice-content" className="block text-xs font-medium text-[#475569] mb-1">
              Nội dung chi tiết <span className="text-red-600">*</span>
            </label>
            <textarea
              id="finance-notice-content"
              rows={4}
              required
              value={noiDung}
              onChange={(e) => setNoiDung(e.target.value)}
              placeholder="Nhập nội dung chi tiết về mức thu, thời hạn nộp học phí và lưu ý cho sinh viên..."
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2E8F0] rounded-lg text-[#0F172A] focus:outline-none focus:border-[#1E3A8A] resize-y"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-1">
            {editingNotification && (
              <button
                type="button"
                onClick={resetForm}
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-white border border-[#E2E8F0] text-sm font-medium text-[#334155] hover:bg-[#F1F5F9] cursor-pointer"
              >
                Hủy
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1E3A8A] text-white hover:bg-[#00236F] text-sm font-medium transition-colors disabled:opacity-60 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>
                {saving
                  ? 'Đang xử lý...'
                  : editingNotification
                    ? 'Lưu thay đổi'
                    : 'Đăng thông báo học phí'}
              </span>
            </button>
          </div>
        </form>
      </section>

      {/* Card 2: Danh sách Thông báo trên hệ thống */}
      <section className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#EFF6FF] text-[#1E3A8A] flex items-center justify-center shrink-0">
              <Megaphone className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                Danh sách Thông báo trên hệ thống
              </h2>
              <p className="text-xs text-[#64748B]">
                Chỉ cho phép Sửa/Xóa thông báo Học phí; thông báo Đào tạo chỉ được phép Xem chi
                tiết.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => setActiveFilter('ALL')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  activeFilter === 'ALL'
                    ? 'bg-[#1E3A8A] text-white'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                Tất cả ({counts.all})
              </button>
              <button
                type="button"
                onClick={() => setActiveFilter('HocPhi')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  activeFilter === 'HocPhi'
                    ? 'bg-[#1E3A8A] text-white'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                Thông báo Học phí ({counts.hocPhi})
              </button>
              <button
                type="button"
                onClick={() => setActiveFilter('DaoTao')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  activeFilter === 'DaoTao'
                    ? 'bg-[#1E3A8A] text-white'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                Thông báo Đào tạo ({counts.daoTao})
              </button>
            </div>

            <div className="relative sm:w-56">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                aria-label="Tìm kiếm thông báo"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Tìm tiêu đề, mã TB..."
                className="w-full pl-9 pr-3 py-1.5 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#1E3A8A]"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[880px]">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                  Mã TB
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider min-w-[260px]">
                  Tiêu đề thông báo
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                  Phạm vi / Lĩnh vực
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                  Ngày đăng
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                  Người đăng
                </th>
                <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wider text-right whitespace-nowrap">
                  Thao tác
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {loading && filteredNotifications.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-sm text-[#64748B]">
                    Đang tải danh sách thông báo...
                  </td>
                </tr>
              ) : filteredNotifications.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-sm text-[#64748B]">
                    <Bell className="w-7 h-7 text-[#94A3B8] mx-auto mb-2" />
                    Không có thông báo nào phù hợp với bộ lọc hiện tại.
                  </td>
                </tr>
              ) : (
                filteredNotifications.map((item) => {
                  const isFinance = item.linhVuc === 'HocPhi';
                  const badge = getNotificationBadge(item.linhVuc);

                  return (
                    <tr key={item.maThongBao} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="px-5 py-3.5 whitespace-nowrap align-top">
                        <span className="font-mono text-xs font-medium px-2 py-1 rounded bg-[#EFF6FF] text-[#1E3A8A]">
                          {item.maThongBao}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 align-top max-w-md">
                        <div className="text-sm font-semibold text-[#0F172A]">{item.tieuDe}</div>
                        <p className="text-xs text-[#64748B] line-clamp-2 mt-0.5">
                          {item.noiDung}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap align-top">
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-xs font-semibold ${badge.classes}`}
                          >
                            {badge.label}
                          </span>
                          {!isFinance && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#64748B]">
                              <Lock className="w-3 h-3" />
                              Chỉ xem
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap font-mono text-xs text-[#475569] tabular-nums align-top">
                        {formatDateTime(item.ngayDang)}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap align-top">
                        <div className="text-sm font-medium text-[#0F172A]">
                          {item.tenNguoiDang}
                        </div>
                        {item.donViCongTac && (
                          <div className="text-xs text-[#64748B]">{item.donViCongTac}</div>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap align-top">
                        {isFinance ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setViewingNotification(item)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-slate-100 text-slate-700 hover:bg-slate-200 text-xs font-medium transition-colors cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Xem chi tiết</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleStartEdit(item)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#EFF6FF] text-[#1E3A8A] hover:bg-[#1E3A8A] hover:text-white text-xs font-medium transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>Chỉnh sửa</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(item)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-red-50 text-red-700 hover:bg-red-600 hover:text-white text-xs font-medium transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Xóa</span>
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setViewingNotification(item)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-100 text-slate-700 hover:bg-slate-200 text-xs font-medium transition-colors cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Xem chi tiết</span>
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

      {/* Modal: Xem chi tiết thông báo */}
      {viewingNotification && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/40"
          role="dialog"
          aria-modal="true"
          aria-labelledby="view-notice-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setViewingNotification(null);
          }}
        >
          <div className="w-full max-w-xl bg-white border border-[#E2E8F0] rounded-xl shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-start justify-between gap-3">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs px-2 py-0.5 rounded bg-[#F1F5F9] text-[#0F172A]">
                    {viewingNotification.maThongBao}
                  </span>
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-xs font-semibold ${
                      getNotificationBadge(viewingNotification.linhVuc).classes
                    }`}
                  >
                    {getNotificationBadge(viewingNotification.linhVuc).label}
                  </span>
                </div>
                <h3
                  id="view-notice-modal-title"
                  className="text-base font-semibold text-[#0F172A] leading-snug"
                >
                  {viewingNotification.tieuDe}
                </h3>
              </div>

              <button
                type="button"
                aria-label="Đóng hộp thoại"
                onClick={() => setViewingNotification(null)}
                className="p-1 rounded-md text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="flex flex-wrap items-center gap-4 text-xs text-[#475569] bg-[#F8FAFC] border border-[#E2E8F0] px-3.5 py-2.5 rounded-lg">
                <span className="inline-flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-[#1E3A8A]" />
                  <span>
                    Người đăng: <strong className="text-[#0F172A]">{viewingNotification.tenNguoiDang}</strong>
                  </span>
                </span>
                {viewingNotification.donViCongTac && (
                  <span className="inline-flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-[#64748B]" />
                    <span>{viewingNotification.donViCongTac}</span>
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5 font-mono">
                  <CalendarClock className="w-3.5 h-3.5 text-[#64748B]" />
                  {formatDateTime(viewingNotification.ngayDang)}
                </span>
              </div>

              <div className="p-4 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-sm text-[#0F172A] leading-relaxed whitespace-pre-line">
                {viewingNotification.noiDung}
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                {viewingNotification.linhVuc !== 'HocPhi' ? (
                  <span className="inline-flex items-center gap-1.5 text-xs text-[#64748B]">
                    <Lock className="w-3.5 h-3.5" />
                    <span>Chỉ xem (Không thuộc phạm vi Phòng Tài chính)</span>
                  </span>
                ) : (
                  <span className="text-xs text-[#1E3A8A] font-medium">
                    Thông báo thuộc quyền quản lý của Phòng Tài chính
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => setViewingNotification(null)}
                  className="px-4 py-2 rounded-lg bg-[#1E3A8A] text-white hover:bg-[#00236F] text-sm font-medium cursor-pointer"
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
        title="Xóa thông báo học phí"
        message={`Bạn có chắc chắn muốn xóa thông báo "${deleteTarget?.maThongBao} — ${deleteTarget?.tieuDe}"?`}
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
