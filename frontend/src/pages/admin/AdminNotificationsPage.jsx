import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BellRing,
  Building2,
  CalendarClock,
  Eye,
  Lock,
  RefreshCw,
  Search,
  UserCheck,
  X,
} from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { formatDateTime } from '../../utils/formatters';

const CATEGORY_TABS = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'DaoTao', label: 'Đào tạo (DaoTao)' },
  { key: 'HocPhi', label: 'Học phí (HocPhi)' },
  { key: 'CaNhan', label: 'Cá nhân (CaNhan)' },
];

function getCategoryStyle(linhVuc) {
  switch (linhVuc) {
    case 'DaoTao':
      return {
        label: 'Thông báo Đào tạo',
        className: 'bg-[#EFF6FF] text-[#1E3A8A] border-[#BFDBFE]',
      };
    case 'HocPhi':
      return {
        label: 'Thông báo Học phí',
        className: 'bg-amber-50 text-amber-800 border-amber-200',
      };
    case 'CaNhan':
      return {
        label: 'Thông báo Cá nhân',
        className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      };
    default:
      return {
        label: linhVuc || 'Thông báo',
        className: 'bg-slate-100 text-slate-700 border-slate-200',
      };
  }
}

export default function AdminNotificationsPage() {
  const [activeCategory, setActiveCategory] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [selectedNotice, setSelectedNotice] = useState(null);

  const fetchNotifications = useCallback(async (category) => {
    setLoading(true);
    setErrorMsg('');
    try {
      const params = category && category !== 'ALL' ? { linhVuc: category } : undefined;
      const res = await axiosClient.get('/common/notifications', { params });
      setNotifications(
        Array.isArray(res.data?.notifications) ? res.data.notifications : []
      );
    } catch (err) {
      setErrorMsg(
        err.response?.data?.message || 'Không thể tải danh sách thông báo hệ thống.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchNotifications(activeCategory);
  }, [activeCategory, fetchNotifications]);

  useEffect(() => {
    if (!selectedNotice) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setSelectedNotice(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedNotice]);

  const filteredNotifications = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return notifications;
    return notifications.filter((item) => {
      return (
        String(item.maThongBao || '').toLowerCase().includes(q) ||
        String(item.tieuDe || '').toLowerCase().includes(q) ||
        String(item.noiDung || '').toLowerCase().includes(q) ||
        String(item.tenNguoiDang || '').toLowerCase().includes(q) ||
        String(item.donViCongTac || '').toLowerCase().includes(q)
      );
    });
  }, [notifications, searchQuery]);

  const selectedBadge = selectedNotice
    ? getCategoryStyle(selectedNotice.linhVuc)
    : null;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold text-[#0F172A] tracking-tight">
              Xem Thông báo Hệ thống
            </h1>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700">
              <Lock className="w-3.5 h-3.5 text-[#1E3A8A]" />
              <span>Chế độ Chỉ đọc (Read-only)</span>
            </span>
          </div>
          <p className="text-sm text-[#475569] mt-1">
            Theo dõi các thông báo phát hành từ Phòng Đào tạo, Phòng Tài chính và thông báo cá nhân ở chế độ chỉ đọc.
          </p>
        </div>

        <button
          type="button"
          onClick={() => fetchNotifications(activeCategory)}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#E2E8F0] bg-white text-sm font-medium text-[#334155] hover:bg-[#F8FAFC] disabled:opacity-50 self-start md:self-auto cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Làm mới</span>
        </button>
      </div>

      {/* Main Card */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        {/* Category Tabs & Search */}
        <div className="px-5 pt-3 pb-3 border-b border-[#E2E8F0] bg-[#F8FAFC] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0">
            {CATEGORY_TABS.map((tab) => {
              const isActive = activeCategory === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveCategory(tab.key)}
                  className={`px-3.5 py-1.5 rounded-lg text-sm whitespace-nowrap transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#1E3A8A] text-white font-semibold'
                      : 'bg-white border border-[#E2E8F0] text-[#475569] hover:text-[#1E3A8A] font-medium'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Tìm kiếm thông báo"
              placeholder="Tìm tiêu đề, nội dung, người đăng..."
              className="w-full lg:w-72 pl-9 pr-3 py-2 rounded-lg border border-[#E2E8F0] bg-white text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1E3A8A] focus:ring-2 focus:ring-[#1E3A8A]/15"
            />
          </div>
        </div>

        {/* Notifications List */}
        {errorMsg ? (
          <div className="p-6">
            <div
              role="alert"
              className="p-4 rounded-lg bg-red-50 border border-red-200 flex items-start gap-3 text-sm text-red-700"
            >
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-600" />
              <span>{errorMsg}</span>
            </div>
          </div>
        ) : loading ? (
          <div className="py-14 flex flex-col items-center justify-center gap-2 text-[#64748B]">
            <div className="w-7 h-7 border-2 border-[#1E3A8A] border-t-transparent rounded-full animate-spin" />
            <span className="text-sm">Đang tải danh sách thông báo...</span>
          </div>
        ) : filteredNotifications.length === 0 ? (
          <div className="py-14 text-center text-[#64748B]">
            <BellRing className="w-8 h-8 mx-auto mb-2 text-[#94A3B8]" />
            <p className="text-sm font-medium text-[#334155]">Không có thông báo nào</p>
            <p className="text-xs mt-1">
              Chưa có thông báo phù hợp trong danh mục hoặc từ khóa tìm kiếm hiện tại.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#E2E8F0]">
            {filteredNotifications.map((item) => {
              const badge = getCategoryStyle(item.linhVuc);
              return (
                <article
                  key={item.maThongBao}
                  className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#F8FAFC] transition-colors"
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-xs font-semibold ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                      <span className="font-mono text-xs text-[#64748B]">
                        #{item.maThongBao}
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs font-mono text-[#64748B] tabular-nums">
                        <CalendarClock className="w-3.5 h-3.5" />
                        {formatDateTime(item.ngayDang)}
                      </span>
                    </div>

                    <h2 className="text-[16px] font-semibold text-[#0F172A] leading-snug">
                      {item.tieuDe}
                    </h2>

                    <p className="text-sm text-[#475569] line-clamp-2 leading-relaxed">
                      {item.noiDung}
                    </p>

                    <div className="flex flex-wrap items-center gap-4 text-xs text-[#64748B] pt-1">
                      <span className="inline-flex items-center gap-1.5">
                        <UserCheck className="w-3.5 h-3.5 text-[#1E3A8A]" />
                        <span>
                          Người đăng:{' '}
                          <strong className="font-medium text-[#334155]">
                            {item.tenNguoiDang || 'Hệ thống'}
                          </strong>
                        </span>
                      </span>
                      {item.donViCongTac && (
                        <span className="inline-flex items-center gap-1.5">
                          <Building2 className="w-3.5 h-3.5 text-[#64748B]" />
                          <span>{item.donViCongTac}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="shrink-0">
                    <button
                      type="button"
                      onClick={() => setSelectedNotice(item)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E2E8F0] bg-white text-sm font-medium text-[#0F172A] hover:bg-[#EFF6FF] hover:text-[#1E3A8A] hover:border-[#BFDBFE] transition-colors cursor-pointer"
                    >
                      <Eye className="w-4 h-4" />
                      <span>Xem chi tiết</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Read-only Detail Modal */}
      {selectedNotice && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/40"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-notice-modal-title"
        >
          <div className="w-full max-w-lg bg-white border border-[#E2E8F0] rounded-lg shadow-[0_20px_25px_-5px_rgba(15,23,42,0.14),0_8px_10px_-6px_rgba(15,23,42,0.08)] overflow-hidden">
            <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-[#E2E8F0]">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-xs font-semibold ${selectedBadge.className}`}
                  >
                    {selectedBadge.label}
                  </span>
                  <span className="font-mono text-xs text-[#64748B]">
                    #{selectedNotice.maThongBao}
                  </span>
                </div>
                <h3
                  id="admin-notice-modal-title"
                  className="text-[17px] font-semibold text-[#0F172A] leading-snug"
                >
                  {selectedNotice.tieuDe}
                </h3>
                <div className="text-xs text-[#64748B] flex flex-wrap items-center gap-2">
                  <span className="font-mono tabular-nums">
                    {formatDateTime(selectedNotice.ngayDang)}
                  </span>
                  <span>•</span>
                  <span>Người đăng: {selectedNotice.tenNguoiDang || 'Hệ thống'}</span>
                  {selectedNotice.donViCongTac && (
                    <>
                      <span>•</span>
                      <span>{selectedNotice.donViCongTac}</span>
                    </>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedNotice(null)}
                aria-label="Đóng hộp thoại"
                className="p-1.5 rounded-md text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 max-h-[60vh] overflow-y-auto">
              <p className="text-sm text-[#334155] leading-relaxed whitespace-pre-line">
                {selectedNotice.noiDung}
              </p>
            </div>

            <div className="px-5 py-3.5 bg-[#F8FAFC] border-t border-[#E2E8F0] flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 text-xs text-[#64748B]">
                <Lock className="w-3.5 h-3.5" />
                Chế độ Chỉ đọc
              </span>
              <button
                type="button"
                onClick={() => setSelectedNotice(null)}
                className="px-4 py-2 rounded-md bg-[#1E3A8A] hover:bg-[#00236F] text-white text-sm font-medium cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
