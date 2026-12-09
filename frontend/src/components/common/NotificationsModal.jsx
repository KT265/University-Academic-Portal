import { useEffect, useState } from 'react';
import { Bell, Building2, CalendarClock, RefreshCw, UserCheck, X } from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { formatDateTime } from '../../utils/formatters';

const FILTER_TABS = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'DaoTao', label: 'Đào tạo' },
  { key: 'HocPhi', label: 'Học phí' },
  { key: 'CaNhan', label: 'Cá nhân' },
];

function getCategoryStyle(linhVuc) {
  switch (linhVuc) {
    case 'DaoTao':
      return {
        label: 'Đào tạo',
        className: 'bg-[#EFF6FF] text-[#1E3A8A] border-[#BFDBFE]',
      };
    case 'HocPhi':
      return {
        label: 'Học phí',
        className: 'bg-amber-50 text-amber-800 border-amber-200',
      };
    case 'CaNhan':
      return {
        label: 'Cá nhân',
        className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      };
    default:
      return {
        label: linhVuc || 'Thông báo',
        className: 'bg-slate-100 text-slate-700 border-slate-200',
      };
  }
}

function NotificationsDialog({ onClose }) {
  const [activeFilter, setActiveFilter] = useState('ALL');
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    const params = activeFilter && activeFilter !== 'ALL' ? { linhVuc: activeFilter } : undefined;

    axiosClient
      .get('/common/notifications', { params })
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
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [activeFilter, reloadKey]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleSelectFilter = (nextKey) => {
    setLoading(true);
    setErrorMsg('');
    setActiveFilter(nextKey);
  };

  const handleRefresh = () => {
    setLoading(true);
    setErrorMsg('');
    setReloadKey((k) => k + 1);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/40"
      role="dialog"
      aria-modal="true"
      aria-labelledby="notifications-modal-title"
    >
      <div className="w-full max-w-2xl max-h-[85vh] flex flex-col bg-white border border-[#E2E8F0] rounded-lg shadow-[0_20px_25px_-5px_rgba(15,23,42,0.14),0_8px_10px_-6px_rgba(15,23,42,0.08)] overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E8F0]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] text-[#1E3A8A] flex items-center justify-center">
              <Bell className="w-4 h-4" />
            </div>
            <div>
              <h3 id="notifications-modal-title" className="text-[16px] font-semibold text-[#0F172A]">
                Thông báo hệ thống
              </h3>
              <p className="text-xs text-[#64748B]">
                Cập nhật thông báo đào tạo, học phí và thông báo cá nhân
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={loading}
              title="Làm mới"
              aria-label="Làm mới thông báo"
              className="p-1.5 rounded-md text-[#64748B] hover:text-[#1E3A8A] hover:bg-[#F1F5F9] transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng"
              className="p-1.5 rounded-md text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="px-5 pt-2 border-b border-[#E2E8F0] flex items-center gap-6 bg-[#F8FAFC] overflow-x-auto">
          {FILTER_TABS.map((tab) => {
            const isActive = activeFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => handleSelectFilter(tab.key)}
                className={`h-10 text-sm whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                  isActive
                    ? 'border-[#1E3A8A] text-[#1E3A8A] font-semibold'
                    : 'border-transparent text-[#64748B] hover:text-[#0F172A] font-medium'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Content List */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-[#F8FAFC]">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-[#64748B]">
              <div className="w-6 h-6 border-2 border-[#1E3A8A] border-t-transparent rounded-full animate-spin" />
              <span className="text-sm">Đang tải thông báo...</span>
            </div>
          ) : errorMsg ? (
            <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
              {errorMsg}
            </div>
          ) : notifications.length === 0 ? (
            <div className="py-12 text-center bg-white border border-[#E2E8F0] rounded-lg">
              <Bell className="w-8 h-8 text-[#94A3B8] mx-auto mb-2" />
              <p className="text-sm font-medium text-[#334155]">Không có thông báo nào</p>
              <p className="text-xs text-[#64748B] mt-1">
                Chưa có thông báo mới trong mục này.
              </p>
            </div>
          ) : (
            notifications.map((item) => {
              const badge = getCategoryStyle(item.linhVuc);
              return (
                <article
                  key={item.maThongBao}
                  className="bg-white border border-[#E2E8F0] rounded-lg p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 text-xs font-medium rounded border ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                      <span className="font-mono text-[11px] text-[#64748B]">
                        #{item.maThongBao}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-mono text-[#64748B] tabular-nums">
                      <CalendarClock className="w-3.5 h-3.5" />
                      {formatDateTime(item.ngayDang)}
                    </span>
                  </div>

                  <h4 className="text-[15px] font-semibold text-[#0F172A] leading-snug">
                    {item.tieuDe}
                  </h4>

                  <p className="text-sm text-[#475569] leading-relaxed whitespace-pre-line">
                    {item.noiDung}
                  </p>

                  <div className="pt-2 border-t border-[#F1F5F9] flex flex-wrap items-center gap-4 text-xs text-[#64748B]">
                    <span className="inline-flex items-center gap-1.5">
                      <UserCheck className="w-3.5 h-3.5 text-[#1E3A8A]" />
                      <strong className="font-medium text-[#334155]">{item.tenNguoiDang}</strong>
                    </span>
                    {item.donViCongTac && (
                      <span className="inline-flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 text-[#64748B]" />
                        <span>{item.donViCongTac}</span>
                      </span>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </div>

        <div className="px-5 py-3 border-t border-[#E2E8F0] bg-white flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-sm font-medium text-[#334155] bg-white border border-[#E2E8F0] rounded-md hover:bg-[#F1F5F9] transition-colors cursor-pointer"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}

export default function NotificationsModal({ isOpen, onClose }) {
  if (!isOpen) return null;
  return <NotificationsDialog onClose={onClose} />;
}
