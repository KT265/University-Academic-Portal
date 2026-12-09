import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  DatabaseBackup,
  Download,
  Info,
  ShieldCheck,
} from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { formatDateTime } from '../../utils/formatters';

function formatBytes(bytes) {
  const num = Number(bytes);
  if (!Number.isFinite(num) || num <= 0) return '—';
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

async function extractBlobErrorMessage(err) {
  const fallback = 'Không thể tải xuống bản sao lưu cơ sở dữ liệu.';
  const data = err?.response?.data;
  if (!data) return err?.message || fallback;
  if (typeof data === 'object' && typeof data.message === 'string') {
    return data.message;
  }
  if (typeof Blob !== 'undefined' && data instanceof Blob && typeof data.text === 'function') {
    try {
      const text = await data.text();
      const parsed = JSON.parse(text);
      if (parsed && typeof parsed.message === 'string') {
        return parsed.message;
      }
    } catch {
      // ignore parse errors
    }
  }
  return fallback;
}

export default function AdminBackupPage() {
  const [downloading, setDownloading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [lastBackup, setLastBackup] = useState(null);

  const handleDownloadBackup = async () => {
    setDownloading(true);
    setErrorMsg('');

    try {
      const res = await axiosClient.get('/admin/backup', {
        responseType: 'blob',
      });

      const rawData = res.data;
      const blob =
        typeof Blob !== 'undefined' && rawData instanceof Blob
          ? rawData
          : typeof Blob !== 'undefined'
          ? new Blob([rawData], { type: 'application/octet-stream' })
          : null;

      if (
        blob &&
        typeof URL !== 'undefined' &&
        typeof URL.createObjectURL === 'function'
      ) {
        const objectUrl = URL.createObjectURL(blob);
        try {
          const link = document.createElement('a');
          link.href = objectUrl;
          link.setAttribute('download', 'uniportal-backup.db');
          link.style.display = 'none';
          document.body.appendChild(link);
          if (typeof link.click === 'function') {
            link.click();
          }
          document.body.removeChild(link);
        } finally {
          if (typeof URL.revokeObjectURL === 'function') {
            URL.revokeObjectURL(objectUrl);
          }
        }
      }

      setLastBackup({
        fileName: 'uniportal-backup.db',
        downloadedAt: new Date().toISOString(),
        sizeBytes: blob?.size ?? 0,
      });
    } catch (err) {
      const msg = await extractBlobErrorMessage(err);
      setErrorMsg(msg);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div>
        <div className="text-xs font-medium text-[#64748B]">
          Quản trị viên / Hệ thống
        </div>
        <h1 className="text-2xl font-bold text-[#0F172A] tracking-tight mt-0.5">
          Sao lưu dữ liệu hệ thống (uniportal.db)
        </h1>
        <p className="text-sm text-[#475569] mt-1">
          Tạo và tải xuống bản sao lưu trực tuyến nguyên vẹn của cơ sở dữ liệu SQLite phục vụ lưu trữ và kiểm toán an toàn dữ liệu.
        </p>
      </div>

      {/* Main Backup Card */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="p-6 border-b border-[#E2E8F0] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#EFF6FF] text-[#1E3A8A] flex items-center justify-center shrink-0">
              <DatabaseBackup className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-[18px] font-semibold text-[#0F172A]">
                Sao lưu cơ sở dữ liệu (uniportal.db)
              </h2>
              <p className="text-sm text-[#475569] mt-0.5">
                Thực hiện SQLite online backup qua endpoint{' '}
                <span className="font-mono text-xs bg-[#F1F5F9] px-1.5 py-0.5 rounded text-[#0F172A]">
                  GET /api/admin/backup
                </span>{' '}
                và tự động ghi nhận nhật ký{' '}
                <span className="font-mono text-xs bg-[#EFF6FF] text-[#1E3A8A] px-1.5 py-0.5 rounded">
                  SAO_LUU_DU_LIEU
                </span>
                .
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDownloadBackup}
            disabled={downloading}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#1E3A8A] hover:bg-[#00236F] text-white text-sm font-medium transition-colors shadow-sm disabled:opacity-60 cursor-pointer shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>
              {downloading ? 'Đang tạo bản sao lưu...' : 'Tải xuống bản sao lưu (.db)'}
            </span>
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Technical Metadata Strip */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-white border border-[#E2E8F0] text-[#1E3A8A] flex items-center justify-center shrink-0">
                <Database className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs text-[#64748B]">Định dạng tệp sao lưu</div>
                <div className="text-sm font-mono font-semibold text-[#0F172A]">
                  uniportal-backup.db (SQLite)
                </div>
              </div>
            </div>

            <div className="p-4 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-white border border-[#E2E8F0] text-emerald-700 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs text-[#64748B]">Cơ chế sao lưu</div>
                <div className="text-sm font-semibold text-[#0F172A]">
                  SQLite Online Backup + Audit Log
                </div>
              </div>
            </div>

            <div className="p-4 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-white border border-[#E2E8F0] text-[#1E3A8A] flex items-center justify-center shrink-0">
                <Info className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs text-[#64748B]">Trạng thái sao lưu phiên này</div>
                <div className="text-sm font-semibold text-[#0F172A] tabular-nums">
                  {lastBackup
                    ? `Đã tải (${formatBytes(lastBackup.sizeBytes)})`
                    : 'Sẵn sàng tải xuống'}
                </div>
              </div>
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="p-4 rounded-lg bg-red-50 border border-red-200 flex items-start gap-3 text-sm text-red-700"
            >
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {lastBackup && (
            <div
              role="status"
              className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 flex items-start gap-3 text-sm text-emerald-800"
            >
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-emerald-600" />
              <div className="space-y-1">
                <div className="font-semibold">
                  Tải xuống bản sao lưu {lastBackup.fileName} thành công!
                </div>
                <div className="text-xs font-mono text-emerald-700 tabular-nums">
                  Thời điểm: {formatDateTime(lastBackup.downloadedAt)}
                  {lastBackup.sizeBytes > 0
                    ? ` • Dung lượng: ${formatBytes(lastBackup.sizeBytes)}`
                    : ''}
                </div>
              </div>
            </div>
          )}

          {/* Policy Note about Offline Restore */}
          <div className="p-4 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] flex items-start gap-3 text-sm text-[#1E3A8A]">
            <Info className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold">
                Lưu ý về quy trình khôi phục dữ liệu (Restore)
              </p>
              <p className="text-xs text-[#334155] leading-relaxed">
                Để đảm bảo tính toàn vẹn dữ liệu và tránh gián đoạn phiên làm việc trực tuyến, thao tác khôi phục (restore) hoặc nạp lại tệp cơ sở dữ liệu được kỹ sư hệ thống thực hiện ngoại tuyến (offline) trên máy chủ theo quy trình bảo trì. Giao diện quản trị web chỉ cung cấp chức năng trích xuất bản sao lưu an toàn.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
