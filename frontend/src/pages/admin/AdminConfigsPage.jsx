import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  RefreshCw,
  Save,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { formatDate, formatDateTime } from '../../utils/formatters';

const DEADLINE_DEFS = [
  {
    loaiThoiHan: 'DangKyHocPhan',
    label: 'Đăng ký học phần',
    description: 'Khoảng thời gian sinh viên được phép đăng ký lớp học phần trực tuyến.',
  },
  {
    loaiThoiHan: 'HuyDangKy',
    label: 'Hủy đăng ký học phần',
    description: 'Khoảng thời gian sinh viên được phép tự hủy học phần đã đăng ký.',
  },
  {
    loaiThoiHan: 'NhapDiem',
    label: 'Nhập & chốt điểm giảng viên',
    description: 'Khoảng thời gian giảng viên nhập điểm thành phần và tổng kết học phần.',
  },
];

function createEmptyDeadlineDrafts() {
  return {
    DangKyHocPhan: { batDau: '', ketThuc: '' },
    HuyDangKy: { batDau: '', ketThuc: '' },
    NhapDiem: { batDau: '', ketThuc: '' },
  };
}

function toDatetimeLocalValue(isoStr) {
  if (!isoStr) return '';
  const trimmed = String(isoStr).trim().replace(' ', 'T');
  // Support YYYY-MM-DDTHH:mm:ss or YYYY-MM-DDTHH:mm
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(trimmed)) {
    return trimmed.slice(0, 19);
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)) {
    return `${trimmed}:00`;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return `${trimmed}T00:00:00`;
  }
  return trimmed.slice(0, 19);
}

function normalizeForApi(val) {
  const trimmed = String(val || '').trim();
  if (!trimmed) return '';
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)) {
    return `${trimmed}:00`;
  }
  return trimmed;
}

function buildDeadlineDraftsForSemester(semester) {
  const drafts = createEmptyDeadlineDrafts();
  const list = Array.isArray(semester?.thoiHan) ? semester.thoiHan : [];
  for (const row of list) {
    if (drafts[row.loaiThoiHan]) {
      drafts[row.loaiThoiHan] = {
        batDau: toDatetimeLocalValue(row.batDau),
        ketThuc: toDatetimeLocalValue(row.ketThuc),
      };
    }
  }
  return drafts;
}

function pickDefaultSemesterId(semestersList) {
  if (!Array.isArray(semestersList) || semestersList.length === 0) return '';
  const nowYMD = new Date().toISOString().slice(0, 10);
  const current = semestersList.find(
    (s) => s.ngayBatDau <= nowYMD && s.ngayKetThuc >= nowYMD
  );
  return current ? current.maHocKy : semestersList[semestersList.length - 1].maHocKy;
}

export default function AdminConfigsPage() {
  const [semesters, setSemesters] = useState([]);
  const [selectedSemesterId, setSelectedSemesterId] = useState('');
  const [deadlineDrafts, setDeadlineDrafts] = useState(createEmptyDeadlineDrafts);
  const [deadlinesLoading, setDeadlinesLoading] = useState(true);
  const [deadlinesSaving, setDeadlinesSaving] = useState(false);
  const [deadlineError, setDeadlineError] = useState('');
  const [deadlineSuccess, setDeadlineSuccess] = useState('');

  const [configs, setConfigs] = useState([]);
  const [configDrafts, setConfigDrafts] = useState({});
  const [configsLoading, setConfigsLoading] = useState(true);
  const [configsSaving, setConfigsSaving] = useState(false);
  const [savingRowId, setSavingRowId] = useState('');
  const [configError, setConfigError] = useState('');
  const [configSuccess, setConfigSuccess] = useState('');

  const fetchSemestersDeadlines = useCallback(async (preferredSemesterId) => {
    setDeadlinesLoading(true);
    setDeadlineError('');
    try {
      const res = await axiosClient.get('/admin/semesters-deadlines');
      const list = Array.isArray(res.data?.semesters) ? res.data.semesters : [];
      setSemesters(list);
      const targetId =
        preferredSemesterId && list.some((s) => s.maHocKy === preferredSemesterId)
          ? preferredSemesterId
          : pickDefaultSemesterId(list);
      setSelectedSemesterId(targetId);
      const selected = list.find((s) => s.maHocKy === targetId);
      setDeadlineDrafts(buildDeadlineDraftsForSemester(selected));
    } catch (err) {
      setDeadlineError(
        err.response?.data?.message || 'Không thể tải danh sách học kỳ và thời hạn.'
      );
    } finally {
      setDeadlinesLoading(false);
    }
  }, []);

  const fetchConfigs = useCallback(async () => {
    setConfigsLoading(true);
    setConfigError('');
    try {
      const res = await axiosClient.get('/admin/configs');
      const list = Array.isArray(res.data?.configs) ? res.data.configs : [];
      setConfigs(list);
      const map = {};
      for (const cfg of list) {
        map[cfg.maCauHinh] = {
          giaTri: cfg.giaTri ?? '',
          moTa: cfg.moTa ?? '',
        };
      }
      setConfigDrafts(map);
    } catch (err) {
      setConfigError(
        err.response?.data?.message || 'Không thể tải tham số cấu hình hệ thống.'
      );
    } finally {
      setConfigsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSemestersDeadlines('');
    fetchConfigs();
  }, [fetchSemestersDeadlines, fetchConfigs]);

  const selectedSemester = useMemo(
    () => semesters.find((s) => s.maHocKy === selectedSemesterId) || null,
    [semesters, selectedSemesterId]
  );

  const handleSelectSemester = (nextId) => {
    setSelectedSemesterId(nextId);
    setDeadlineError('');
    setDeadlineSuccess('');
    const found = semesters.find((s) => s.maHocKy === nextId);
    setDeadlineDrafts(buildDeadlineDraftsForSemester(found));
  };

  const handleDeadlineFieldChange = (loaiThoiHan, field, value) => {
    setDeadlineError('');
    setDeadlineSuccess('');
    setDeadlineDrafts((prev) => ({
      ...prev,
      [loaiThoiHan]: {
        ...(prev[loaiThoiHan] || { batDau: '', ketThuc: '' }),
        [field]: value,
      },
    }));
  };

  const handleSaveDeadlines = async (e) => {
    e.preventDefault();
    setDeadlineError('');
    setDeadlineSuccess('');

    if (!selectedSemesterId) {
      setDeadlineError('Vui lòng chọn học kỳ cần cấu hình.');
      return;
    }

    const payloadItems = [];
    for (const def of DEADLINE_DEFS) {
      const row = deadlineDrafts[def.loaiThoiHan] || { batDau: '', ketThuc: '' };
      const startRaw = String(row.batDau || '').trim();
      const endRaw = String(row.ketThuc || '').trim();

      if (!startRaw && !endRaw) {
        continue;
      }

      if (!startRaw || !endRaw) {
        setDeadlineError(
          `Mốc "${def.label}": vui lòng nhập đầy đủ cả thời gian bắt đầu và thời gian kết thúc (hoặc để trống cả hai nếu chưa thiết lập).`
        );
        return;
      }

      const startApi = normalizeForApi(startRaw);
      const endApi = normalizeForApi(endRaw);

      const startMs = new Date(startApi).getTime();
      const endMs = new Date(endApi).getTime();
      if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
        setDeadlineError(`Mốc "${def.label}": định dạng thời gian không hợp lệ.`);
        return;
      }

      if (!(startMs < endMs)) {
        setDeadlineError(
          `Mốc "${def.label}": thời gian bắt đầu phải nhỏ hơn thời gian kết thúc.`
        );
        return;
      }

      payloadItems.push({
        loaiThoiHan: def.loaiThoiHan,
        batDau: startApi,
        ketThuc: endApi,
      });
    }

    if (payloadItems.length === 0) {
      setDeadlineError('Vui lòng nhập đầy đủ ít nhất một mốc thời hạn học kỳ để lưu.');
      return;
    }

    setDeadlinesSaving(true);
    try {
      const res = await axiosClient.put('/admin/semesters-deadlines', {
        maHocKy: selectedSemesterId,
        deadlines: payloadItems,
      });
      setDeadlineSuccess(
        res.data?.message || `Cập nhật thời hạn học kỳ ${selectedSemesterId} thành công.`
      );
      await fetchSemestersDeadlines(selectedSemesterId);
    } catch (err) {
      setDeadlineError(
        err.response?.data?.message || 'Không thể lưu thời hạn học kỳ.'
      );
    } finally {
      setDeadlinesSaving(false);
    }
  };

  const handleConfigDraftChange = (maCauHinh, field, value) => {
    setConfigError('');
    setConfigSuccess('');
    setConfigDrafts((prev) => ({
      ...prev,
      [maCauHinh]: {
        ...(prev[maCauHinh] || { giaTri: '', moTa: '' }),
        [field]: value,
      },
    }));
  };

  const handleSaveSingleConfig = async (cfg) => {
    setConfigError('');
    setConfigSuccess('');
    const draft = configDrafts[cfg.maCauHinh];
    const giaTri = String(draft?.giaTri ?? '').trim();
    const moTa = String(draft?.moTa ?? '').trim();

    if (!giaTri) {
      setConfigError(`Giá trị của tham số ${cfg.tenThamSo} không được để trống.`);
      return;
    }

    setSavingRowId(cfg.maCauHinh);
    try {
      const res = await axiosClient.put('/admin/configs', {
        configs: [
          {
            maCauHinh: cfg.maCauHinh,
            tenThamSo: cfg.tenThamSo,
            giaTri,
            moTa,
          },
        ],
      });
      setConfigSuccess(
        res.data?.message || `Đã cập nhật tham số ${cfg.tenThamSo} thành công.`
      );
      await fetchConfigs();
    } catch (err) {
      setConfigError(
        err.response?.data?.message || `Không thể cập nhật tham số ${cfg.tenThamSo}.`
      );
    } finally {
      setSavingRowId('');
    }
  };

  const handleSaveAllConfigs = async () => {
    setConfigError('');
    setConfigSuccess('');

    if (configs.length === 0) return;

    const payload = [];
    for (const cfg of configs) {
      const draft = configDrafts[cfg.maCauHinh];
      const giaTri = String(draft?.giaTri ?? '').trim();
      const moTa = String(draft?.moTa ?? '').trim();
      if (!giaTri) {
        setConfigError(`Giá trị của tham số ${cfg.tenThamSo} không được để trống.`);
        return;
      }
      payload.push({
        maCauHinh: cfg.maCauHinh,
        tenThamSo: cfg.tenThamSo,
        giaTri,
        moTa,
      });
    }

    setConfigsSaving(true);
    try {
      const res = await axiosClient.put('/admin/configs', { configs: payload });
      setConfigSuccess(
        res.data?.message || 'Cập nhật toàn bộ tham số cấu hình hệ thống thành công.'
      );
      await fetchConfigs();
    } catch (err) {
      setConfigError(
        err.response?.data?.message || 'Không thể lưu các tham số cấu hình hệ thống.'
      );
    } finally {
      setConfigsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A] tracking-tight">
            Quản lý Cấu hình hệ thống
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Thiết lập 3 mốc thời hạn học kỳ (THOIHANHOCKY) và cập nhật các tham số vận hành chung (CAUHINHHETHONG).
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            fetchSemestersDeadlines(selectedSemesterId);
            fetchConfigs();
          }}
          disabled={deadlinesLoading || configsLoading}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#E2E8F0] bg-white text-sm font-medium text-[#334155] hover:bg-[#F8FAFC] disabled:opacity-50 self-start md:self-auto cursor-pointer"
        >
          <RefreshCw
            className={`w-4 h-4 ${deadlinesLoading || configsLoading ? 'animate-spin' : ''}`}
          />
          <span>Làm mới dữ liệu</span>
        </button>
      </div>

      {/* Primary Section: THOIHANHOCKY */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] text-[#1E3A8A] flex items-center justify-center shrink-0">
              <CalendarClock className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-[16px] font-semibold text-[#0F172A]">
                1. Thời hạn học kỳ (THOIHANHOCKY)
              </h2>
              <p className="text-xs text-[#64748B]">
                Chọn học kỳ và cấu hình thời gian bắt đầu / kết thúc cho Đăng ký học phần, Hủy đăng ký và Nhập điểm.
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSaveDeadlines} className="p-6 space-y-5">
          {deadlineError && (
            <div
              role="alert"
              className="p-3.5 rounded-lg bg-red-50 border border-red-200 flex items-start justify-between gap-3 text-sm text-red-700"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                <span>{deadlineError}</span>
              </div>
              <button
                type="button"
                onClick={() => setDeadlineError('')}
                aria-label="Đóng lỗi"
                className="text-red-500 hover:text-red-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {deadlineSuccess && (
            <div
              role="status"
              className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 flex items-start justify-between gap-3 text-sm text-emerald-800"
            >
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                <span>{deadlineSuccess}</span>
              </div>
              <button
                type="button"
                onClick={() => setDeadlineSuccess('')}
                aria-label="Đóng thông báo"
                className="text-emerald-600 hover:text-emerald-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Semester Selector */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center pb-4 border-b border-[#E2E8F0]">
            <label
              htmlFor="semester-deadline-select"
              className="lg:col-span-4 text-sm font-semibold text-[#0F172A]"
            >
              Học kỳ cấu hình
            </label>
            <div className="lg:col-span-5">
              <select
                id="semester-deadline-select"
                value={selectedSemesterId}
                onChange={(e) => handleSelectSemester(e.target.value)}
                disabled={deadlinesLoading || semesters.length === 0}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E2E8F0] bg-white text-sm text-[#0F172A] focus:outline-none focus:border-[#1E3A8A] focus:ring-2 focus:ring-[#1E3A8A]/15"
              >
                {semesters.length === 0 ? (
                  <option value="">Không có học kỳ</option>
                ) : (
                  semesters.map((s) => (
                    <option key={s.maHocKy} value={s.maHocKy}>
                      {s.tenHocKy} ({s.namHoc}) — {s.maHocKy}
                    </option>
                  ))
                )}
              </select>
            </div>
            {selectedSemester && (
              <div className="lg:col-span-3 text-xs font-mono text-[#64748B] tabular-nums">
                {formatDate(selectedSemester.ngayBatDau)} → {formatDate(selectedSemester.ngayKetThuc)}
              </div>
            )}
          </div>

          {/* 3 Deadline Windows */}
          {deadlinesLoading ? (
            <div className="py-10 flex flex-col items-center justify-center gap-2 text-[#64748B]">
              <div className="w-6 h-6 border-2 border-[#1E3A8A] border-t-transparent rounded-full animate-spin" />
              <span className="text-sm">Đang tải thời hạn học kỳ...</span>
            </div>
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {DEADLINE_DEFS.map((def) => {
                const draft = deadlineDrafts[def.loaiThoiHan] || {
                  batDau: '',
                  ketThuc: '',
                };
                const isConfigured = Boolean(draft.batDau && draft.ketThuc);
                return (
                  <div
                    key={def.loaiThoiHan}
                    className="py-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center"
                  >
                    <div className="lg:col-span-4 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-[#0F172A]">
                          {def.label}
                        </span>
                        <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                          {def.loaiThoiHan}
                        </span>
                        {isConfigured ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            Đã thiết lập
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                            Chưa thiết lập
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#64748B]">{def.description}</p>
                    </div>

                    <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label
                          htmlFor={`deadline-start-${def.loaiThoiHan}`}
                          className="block text-xs font-medium text-[#475569] mb-1"
                        >
                          Thời gian bắt đầu
                        </label>
                        <input
                          id={`deadline-start-${def.loaiThoiHan}`}
                          type="datetime-local"
                          step="1"
                          value={draft.batDau}
                          onChange={(e) =>
                            handleDeadlineFieldChange(
                              def.loaiThoiHan,
                              'batDau',
                              e.target.value
                            )
                          }
                          className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] font-mono text-xs text-[#0F172A] bg-white focus:outline-none focus:border-[#1E3A8A] focus:ring-2 focus:ring-[#1E3A8A]/15"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`deadline-end-${def.loaiThoiHan}`}
                          className="block text-xs font-medium text-[#475569] mb-1"
                        >
                          Thời gian kết thúc
                        </label>
                        <input
                          id={`deadline-end-${def.loaiThoiHan}`}
                          type="datetime-local"
                          step="1"
                          value={draft.ketThuc}
                          onChange={(e) =>
                            handleDeadlineFieldChange(
                              def.loaiThoiHan,
                              'ketThuc',
                              e.target.value
                            )
                          }
                          className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] font-mono text-xs text-[#0F172A] bg-white focus:outline-none focus:border-[#1E3A8A] focus:ring-2 focus:ring-[#1E3A8A]/15"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="pt-4 border-t border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-[#64748B]">
              Hệ thống kiểm tra chặt chẽ điều kiện{' '}
              <span className="font-mono font-semibold text-[#334155]">
                batDau &lt; ketThuc
              </span>{' '}
              và chỉ gửi các mốc thời hạn được điền đầy đủ cả hai trường.
            </p>
            <button
              type="submit"
              disabled={deadlinesSaving || deadlinesLoading || !selectedSemesterId}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1E3A8A] hover:bg-[#00236F] text-white text-sm font-medium disabled:opacity-60 cursor-pointer shrink-0"
            >
              <Save className="w-4 h-4" />
              <span>{deadlinesSaving ? 'Đang lưu...' : 'Lưu thời hạn học kỳ'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Secondary Section: CAUHINHHETHONG */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] text-[#1E3A8A] flex items-center justify-center shrink-0">
              <SlidersHorizontal className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-[16px] font-semibold text-[#0F172A]">
                2. Tham số cấu hình chung (CAUHINHHETHONG)
              </h2>
              <p className="text-xs text-[#64748B]">
                Điều chỉnh số tín chỉ tối đa, trọng số điểm thành phần và ngưỡng điểm đạt tối thiểu.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSaveAllConfigs}
            disabled={configsSaving || configsLoading || configs.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1E3A8A] hover:bg-[#00236F] text-white text-sm font-medium disabled:opacity-60 cursor-pointer self-start sm:self-auto"
          >
            <Save className="w-4 h-4" />
            <span>{configsSaving ? 'Đang lưu...' : 'Lưu tham số cấu hình'}</span>
          </button>
        </div>

        <div className="p-6 space-y-4">
          {configError && (
            <div
              role="alert"
              className="p-3.5 rounded-lg bg-red-50 border border-red-200 flex items-start justify-between gap-3 text-sm text-red-700"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                <span>{configError}</span>
              </div>
              <button
                type="button"
                onClick={() => setConfigError('')}
                aria-label="Đóng lỗi"
                className="text-red-500 hover:text-red-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {configSuccess && (
            <div
              role="status"
              className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 flex items-start justify-between gap-3 text-sm text-emerald-800"
            >
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                <span>{configSuccess}</span>
              </div>
              <button
                type="button"
                onClick={() => setConfigSuccess('')}
                aria-label="Đóng thông báo"
                className="text-emerald-600 hover:text-emerald-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {configsLoading ? (
            <div className="py-10 flex flex-col items-center justify-center gap-2 text-[#64748B]">
              <div className="w-6 h-6 border-2 border-[#1E3A8A] border-t-transparent rounded-full animate-spin" />
              <span className="text-sm">Đang tải tham số cấu hình...</span>
            </div>
          ) : configs.length === 0 ? (
            <div className="py-10 text-center text-sm text-[#64748B]">
              Chưa có tham số cấu hình nào trong hệ thống.
            </div>
          ) : (
            <div className="overflow-x-auto border border-[#E2E8F0] rounded-lg">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                    <th className="py-3 px-4 whitespace-nowrap">Mã CH</th>
                    <th className="py-3 px-4 whitespace-nowrap">Tên tham số</th>
                    <th className="py-3 px-4 whitespace-nowrap">Giá trị</th>
                    <th className="py-3 px-4">Mô tả</th>
                    <th className="py-3 px-4 whitespace-nowrap">Cập nhật gần nhất</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-sm">
                  {configs.map((cfg) => {
                    const draft = configDrafts[cfg.maCauHinh] || {
                      giaTri: '',
                      moTa: '',
                    };
                    const isRowSaving = savingRowId === cfg.maCauHinh;
                    return (
                      <tr key={cfg.maCauHinh} className="hover:bg-[#F8FAFC] transition-colors">
                        <td className="py-3 px-4 font-mono text-xs font-semibold text-[#1E3A8A] whitespace-nowrap">
                          {cfg.maCauHinh}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs font-medium text-[#0F172A] whitespace-nowrap">
                          {cfg.tenThamSo}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <input
                            type="text"
                            aria-label={`Giá trị ${cfg.tenThamSo}`}
                            value={draft.giaTri}
                            onChange={(e) =>
                              handleConfigDraftChange(cfg.maCauHinh, 'giaTri', e.target.value)
                            }
                            className="w-28 px-2.5 py-1.5 rounded-md border border-[#E2E8F0] font-mono text-xs text-[#0F172A] bg-white focus:outline-none focus:border-[#1E3A8A] focus:ring-2 focus:ring-[#1E3A8A]/15"
                          />
                        </td>
                        <td className="py-3 px-4 min-w-[240px]">
                          <input
                            type="text"
                            aria-label={`Mô tả ${cfg.tenThamSo}`}
                            value={draft.moTa}
                            onChange={(e) =>
                              handleConfigDraftChange(cfg.maCauHinh, 'moTa', e.target.value)
                            }
                            className="w-full px-2.5 py-1.5 rounded-md border border-[#E2E8F0] text-xs text-[#334155] bg-white focus:outline-none focus:border-[#1E3A8A] focus:ring-2 focus:ring-[#1E3A8A]/15"
                          />
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-[#64748B] tabular-nums whitespace-nowrap">
                          {formatDateTime(cfg.ngayCapNhat)}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleSaveSingleConfig(cfg)}
                            disabled={isRowSaving || configsSaving}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#BFDBFE] bg-[#EFF6FF] text-[#1E3A8A] hover:bg-[#1E3A8A] hover:text-white text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>{isRowSaving ? 'Đang lưu...' : 'Lưu'}</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
