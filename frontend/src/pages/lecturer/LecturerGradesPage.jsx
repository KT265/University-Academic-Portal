import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lock,
  Save,
  Search,
  SearchX,
} from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { formatDateTime } from '../../utils/formatters';

function getTodayYMD() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function toInputStr(val) {
  if (val === null || val === undefined) return '';
  return String(val);
}

function validateScoreValue(rawValue) {
  const str = String(rawValue ?? '').trim();
  if (str === '') {
    return { valid: true, isEmpty: true, num: null, error: '' };
  }
  const num = Number(str);
  if (Number.isNaN(num) || !Number.isFinite(num) || num < 0 || num > 10) {
    return {
      valid: false,
      isEmpty: false,
      num: null,
      error: 'Điểm phải từ 0.0 đến 10.0',
    };
  }
  return { valid: true, isEmpty: false, num, error: '' };
}

function getGradeStatusBadge(trangThai, gkValue) {
  switch (trangThai) {
    case 'Đạt':
      return (
        <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold">
          Đạt
        </span>
      );
    case 'Thi lại':
      return (
        <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-xs font-semibold">
          Thi lại
        </span>
      );
    case 'Học lại':
      return (
        <div className="flex flex-col items-center gap-0.5">
          <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-red-50 text-red-700 border border-red-200 text-xs font-semibold">
            Học lại
          </span>
          {gkValue !== null && gkValue !== undefined && Number(gkValue) < 4.0 && (
            <span className="text-[11px] text-red-600">Điểm GK &lt; 4.0</span>
          )}
        </div>
      );
    default:
      return (
        <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold">
          Chưa tổng kết
        </span>
      );
  }
}

function buildDraftMap(gradesList) {
  const map = {};
  for (const row of gradesList) {
    map[row.maSinhVien] = {
      CC: toInputStr(row.thanhPhan?.CC),
      GK: toInputStr(row.thanhPhan?.GK),
      CK: toInputStr(row.thanhPhan?.CK),
    };
  }
  return map;
}

export default function LecturerGradesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialClassParam = searchParams.get('classId') || '';

  const [classes, setClasses] = useState([]);
  const [classesLoading, setClassesLoading] = useState(true);
  const [classesError, setClassesError] = useState('');

  const [selectedSemester, setSelectedSemester] = useState('');
  const [selectedClassId, setSelectedClassId] = useState('');

  const [gradesLoading, setGradesLoading] = useState(false);
  const [gradesError, setGradesError] = useState('');
  const [lopHocPhan, setLopHocPhan] = useState(null);
  const [nhapDiemWindow, setNhapDiemWindow] = useState(null);
  const [grades, setGrades] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [badInputs, setBadInputs] = useState({});

  const classesReqSeqRef = useRef(0);
  const gradesReqSeqRef = useRef(0);

  const [searchQuery, setSearchQuery] = useState('');
  const [savingRowId, setSavingRowId] = useState('');
  const [savingAll, setSavingAll] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState('');
  const [saveError, setSaveError] = useState('');

  const todayYMD = useMemo(() => getTodayYMD(), []);

  const fetchClasses = useCallback(async () => {
    const reqSeq = ++classesReqSeqRef.current;
    setClassesLoading(true);
    setClassesError('');
    try {
      const res = await axiosClient.get('/lecturer/classes');
      if (reqSeq !== classesReqSeqRef.current) return;
      const list = Array.isArray(res.data?.classes) ? res.data.classes : [];
      setClasses(list);
    } catch (err) {
      if (reqSeq !== classesReqSeqRef.current) return;
      setClassesError(
        err.response?.data?.message || 'Không thể tải danh sách lớp giảng dạy.'
      );
    } finally {
      if (reqSeq === classesReqSeqRef.current) {
        setClassesLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    fetchClasses();
  }, [fetchClasses]);

  const semesters = useMemo(() => {
    const map = new Map();
    for (const cls of classes) {
      if (cls.maHocKy && !map.has(cls.maHocKy)) {
        map.set(cls.maHocKy, {
          maHocKy: cls.maHocKy,
          tenHocKy: cls.tenHocKy,
          namHoc: cls.namHoc,
          ngayBatDau: cls.hocKyNgayBatDau || '',
          ngayKetThuc: cls.hocKyNgayKetThuc || '',
        });
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      String(b.ngayBatDau).localeCompare(String(a.ngayBatDau))
    );
  }, [classes]);

  // Initialize & sync semester + classId from ?classId= or current semester
  useEffect(() => {
    if (classes.length === 0) return;

    if (initialClassParam) {
      const matched = classes.find((c) => c.maLopHocPhan === initialClassParam);
      if (matched) {
        setSelectedSemester(matched.maHocKy);
        setSelectedClassId(matched.maLopHocPhan);
        return;
      }
    }

    if (selectedClassId && classes.some((c) => c.maLopHocPhan === selectedClassId)) {
      return;
    }

    const currentSem = semesters.find(
      (s) =>
        s.ngayBatDau &&
        s.ngayKetThuc &&
        s.ngayBatDau <= todayYMD &&
        todayYMD <= s.ngayKetThuc
    );
    const targetSem = currentSem || semesters[0];
    if (targetSem) {
      setSelectedSemester(targetSem.maHocKy);
      const firstInSem = classes.find((c) => c.maHocKy === targetSem.maHocKy);
      setSelectedClassId(
        firstInSem ? firstInSem.maLopHocPhan : classes[0].maLopHocPhan
      );
    } else {
      setSelectedClassId(classes[0].maLopHocPhan);
    }
  }, [classes, semesters, initialClassParam, selectedClassId, todayYMD]);

  const semesterClasses = useMemo(
    () => classes.filter((c) => !selectedSemester || c.maHocKy === selectedSemester),
    [classes, selectedSemester]
  );

  const handleSemesterChange = (newSemester) => {
    setSelectedSemester(newSemester);
    const firstInSem = classes.find((c) => c.maHocKy === newSemester);
    if (firstInSem) {
      setSelectedClassId(firstInSem.maLopHocPhan);
      setSearchParams({ classId: firstInSem.maLopHocPhan }, { replace: true });
    } else {
      setSelectedClassId('');
    }
  };

  const handleClassChange = (newClassId) => {
    setSelectedClassId(newClassId);
    if (newClassId) {
      setSearchParams({ classId: newClassId }, { replace: true });
    }
  };

  const fetchClassGrades = useCallback(async (classId) => {
    const reqSeq = ++gradesReqSeqRef.current;
    if (!classId) {
      setLopHocPhan(null);
      setNhapDiemWindow(null);
      setGrades([]);
      setDrafts({});
      setBadInputs({});
      setGradesLoading(false);
      return;
    }
    setGradesLoading(true);
    setGradesError('');
    setSaveSuccess('');
    setSaveError('');
    try {
      const res = await axiosClient.get(
        `/lecturer/classes/${encodeURIComponent(classId)}/grades`
      );
      if (reqSeq !== gradesReqSeqRef.current) return;
      const nextGrades = Array.isArray(res.data?.grades) ? res.data.grades : [];
      setLopHocPhan(res.data?.lopHocPhan || null);
      setNhapDiemWindow(res.data?.nhapDiemWindow || null);
      setGrades(nextGrades);
      setDrafts(buildDraftMap(nextGrades));
      setBadInputs({});
    } catch (err) {
      if (reqSeq !== gradesReqSeqRef.current) return;
      setGradesError(
        err.response?.data?.message || 'Không thể tải bảng điểm của lớp học phần.'
      );
      setLopHocPhan(null);
      setNhapDiemWindow(null);
      setGrades([]);
      setDrafts({});
      setBadInputs({});
    } finally {
      if (reqSeq === gradesReqSeqRef.current) {
        setGradesLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    fetchClassGrades(selectedClassId);
  }, [selectedClassId, fetchClassGrades]);

  const isWindowOpen = Boolean(nhapDiemWindow?.configured && nhapDiemWindow?.isOpen);

  const handleScoreChange = (maSinhVien, field, value, isBadInput = false) => {
    if (!isWindowOpen) return;
    setDrafts((prev) => ({
      ...prev,
      [maSinhVien]: {
        ...(prev[maSinhVien] || { CC: '', GK: '', CK: '' }),
        [field]: value,
      },
    }));
    const badKey = `${maSinhVien}:${field}`;
    setBadInputs((prev) => {
      if (Boolean(prev[badKey]) === Boolean(isBadInput)) return prev;
      const next = { ...prev };
      if (isBadInput) {
        next[badKey] = true;
      } else {
        delete next[badKey];
      }
      return next;
    });
    if (saveSuccess) setSaveSuccess('');
    if (saveError) setSaveError('');
  };

  // Precompute validation for all rows
  const rowValidations = useMemo(() => {
    const map = {};
    for (const row of grades) {
      const d = drafts[row.maSinhVien] || { CC: '', GK: '', CK: '' };
      const checkField = (comp, rawVal) => {
        if (badInputs[`${row.maSinhVien}:${comp}`]) {
          return {
            valid: false,
            isEmpty: false,
            num: null,
            error: 'Điểm phải từ 0.0 đến 10.0',
          };
        }
        return validateScoreValue(rawVal);
      };
      const ccVal = checkField('CC', d.CC);
      const gkVal = checkField('GK', d.GK);
      const ckVal = checkField('CK', d.CK);
      const hasError = !ccVal.valid || !gkVal.valid || !ckVal.valid;
      const hasAnyValue = !ccVal.isEmpty || !gkVal.isEmpty || !ckVal.isEmpty;
      map[row.maSinhVien] = {
        CC: ccVal,
        GK: gkVal,
        CK: ckVal,
        hasError,
        hasAnyValue,
      };
    }
    return map;
  }, [grades, drafts, badInputs]);

  const anyInvalidInput = useMemo(
    () => Object.values(rowValidations).some((v) => v.hasError),
    [rowValidations]
  );

  const savableRowsCount = useMemo(
    () => Object.values(rowValidations).filter((v) => !v.hasError && v.hasAnyValue).length,
    [rowValidations]
  );

  const applySavedResults = (results) => {
    if (!Array.isArray(results) || results.length === 0) return;
    const byStudent = new Map(results.map((r) => [r.maSinhVien, r]));

    setGrades((prev) =>
      prev.map((row) => {
        const updated = byStudent.get(row.maSinhVien);
        if (!updated) return row;
        return {
          ...row,
          maDiem: updated.maDiem,
          thanhPhan: updated.thanhPhan,
          chiTietThanhPhan: updated.chiTietThanhPhan,
          diemTongKet: updated.diemTongKet,
          trangThai: updated.trangThai,
          ngayCapNhat: updated.ngayCapNhat,
        };
      })
    );

    setDrafts((prev) => {
      const next = { ...prev };
      for (const updated of results) {
        next[updated.maSinhVien] = {
          CC: toInputStr(updated.thanhPhan?.CC),
          GK: toInputStr(updated.thanhPhan?.GK),
          CK: toInputStr(updated.thanhPhan?.CK),
        };
      }
      return next;
    });
  };

  const buildPayloadEntry = (maSinhVien) => {
    const val = rowValidations[maSinhVien];
    if (!val || val.hasError || !val.hasAnyValue) return null;
    const entry = { maSinhVien };
    if (!val.CC.isEmpty) entry.CC = val.CC.num;
    if (!val.GK.isEmpty) entry.GK = val.GK.num;
    if (!val.CK.isEmpty) entry.CK = val.CK.num;
    return entry;
  };

  const handleSaveRow = async (maSinhVien) => {
    if (!isWindowOpen || !selectedClassId) return;
    const entry = buildPayloadEntry(maSinhVien);
    if (!entry) return;

    setSavingRowId(maSinhVien);
    setSaveSuccess('');
    setSaveError('');
    try {
      const res = await axiosClient.post(
        `/lecturer/classes/${encodeURIComponent(selectedClassId)}/grades`,
        entry
      );
      applySavedResults(res.data?.results);
      setSaveSuccess(`Đã lưu điểm cho sinh viên ${maSinhVien}.`);
    } catch (err) {
      setSaveError(
        err.response?.data?.message || `Không thể lưu điểm cho sinh viên ${maSinhVien}.`
      );
    } finally {
      setSavingRowId('');
    }
  };

  const handleSaveAll = async () => {
    if (!isWindowOpen || !selectedClassId || anyInvalidInput) return;

    const entries = [];
    for (const row of grades) {
      const entry = buildPayloadEntry(row.maSinhVien);
      if (entry) entries.push(entry);
    }
    if (entries.length === 0) return;

    setSavingAll(true);
    setSaveSuccess('');
    setSaveError('');
    try {
      const res = await axiosClient.post(
        `/lecturer/classes/${encodeURIComponent(selectedClassId)}/grades`,
        { grades: entries }
      );
      applySavedResults(res.data?.results);
      setSaveSuccess(
        res.data?.message || `Lưu điểm thành công cho ${entries.length} sinh viên.`
      );
    } catch (err) {
      setSaveError(err.response?.data?.message || 'Không thể lưu bảng điểm.');
    } finally {
      setSavingAll(false);
    }
  };

  const filteredGrades = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return grades;
    return grades.filter((row) => {
      const haystack = [row.maDangKy, row.maSinhVien, row.hoTen, row.lopSinhHoat]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [grades, searchQuery]);

  if (classesLoading) {
    return (
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-8 flex items-center justify-center gap-3 text-sm text-[#475569]">
        <span className="w-5 h-5 border-2 border-[#1E3A8A] border-t-transparent rounded-full animate-spin" />
        <span>Đang tải danh sách lớp giảng dạy...</span>
      </div>
    );
  }

  if (classesError) {
    return (
      <div className="bg-white border border-red-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 text-red-700">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span className="text-sm font-medium">{classesError}</span>
        </div>
        <button
          type="button"
          onClick={fetchClasses}
          className="px-4 py-2 rounded-lg bg-[#1E3A8A] hover:bg-[#00236F] text-white text-sm font-medium transition-colors cursor-pointer"
        >
          Thử lại
        </button>
      </div>
    );
  }

  const deadlineMessage = (() => {
    if (!nhapDiemWindow) return '';
    if (isWindowOpen) return 'Trong thời hạn nhập điểm';
    if (!nhapDiemWindow.configured) {
      return 'Chưa cấu hình thời hạn nhập điểm (Chỉ xem)';
    }
    if (nhapDiemWindow.isBeforeStart) {
      return 'Chưa đến thời hạn nhập điểm (Chỉ xem)';
    }
    return 'Đã hết hạn nhập điểm (Chỉ xem)';
  })();

  return (
    <div className="flex flex-col gap-6">
      {/* Header Section */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold text-[#0F172A] tracking-tight">
            Nhập &amp; Cập nhật điểm
          </h1>
          <p className="text-sm text-[#475569]">
            Nhập điểm thành phần (0.0 – 10.0), kiểm tra điểm tổng kết do hệ thống tự tính và lưu bảng điểm theo lớp học phần.
          </p>
        </div>

        {nhapDiemWindow && (
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-xs font-semibold ${
                isWindowOpen
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-red-50 text-red-700 border-red-200'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isWindowOpen ? 'bg-emerald-500' : 'bg-red-500'
                }`}
              />
              <span>{deadlineMessage}</span>
            </div>

            {nhapDiemWindow.deadline && (
              <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white border border-[#E2E8F0] text-xs text-[#475569]">
                <Clock className="w-3.5 h-3.5 text-[#1E3A8A]" />
                <span>
                  Hạn nhập:{' '}
                  <strong className="font-mono text-[#0F172A] tabular-nums">
                    {formatDateTime(nhapDiemWindow.deadline.ketThuc)}
                  </strong>
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Prominent Deadline Lock Banner when closed / expired / unconfigured */}
      {nhapDiemWindow && !isWindowOpen && (
        <div
          role="alert"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900"
        >
          <div className="flex items-start sm:items-center gap-3">
            <Lock className="w-5 h-5 text-amber-700 shrink-0 mt-0.5 sm:mt-0" />
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-semibold">{deadlineMessage}</span>
              <span className="text-xs text-amber-800">
                {nhapDiemWindow.deadline
                  ? `Thời hạn Nhập điểm của học kỳ này: ${formatDateTime(
                      nhapDiemWindow.deadline.batDau
                    )} – ${formatDateTime(
                      nhapDiemWindow.deadline.ketThuc
                    )}. Các ô nhập điểm đã tự động khóa.`
                  : 'Phòng Đào tạo chưa mở thời hạn Nhập điểm cho học kỳ này. Các ô nhập điểm đang ở chế độ chỉ xem.'}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Section 1: Class Selector */}
      <section className="bg-white border border-[#E2E8F0] rounded-xl shadow-xs p-5 flex flex-col gap-4">
        <div className="flex items-center gap-2.5">
          <span className="w-6 h-6 rounded-full bg-[#1E3A8A] text-white flex items-center justify-center text-xs font-bold">
            1
          </span>
          <h2 className="text-base font-semibold text-[#0F172A]">
            Chọn lớp học phần phụ trách
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-3 flex flex-col gap-1.5">
            <label
              htmlFor="grades-semester-select"
              className="text-xs font-medium text-[#475569]"
            >
              Học kỳ
            </label>
            <select
              id="grades-semester-select"
              value={selectedSemester}
              onChange={(e) => handleSemesterChange(e.target.value)}
              className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2.5 text-sm text-[#0F172A] focus:outline-none focus:border-[#1E3A8A] focus:bg-white transition-colors"
            >
              {semesters.map((sem) => (
                <option key={sem.maHocKy} value={sem.maHocKy}>
                  {sem.tenHocKy} ({sem.namHoc})
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-5 flex flex-col gap-1.5">
            <label
              htmlFor="grades-class-select"
              className="text-xs font-medium text-[#475569]"
            >
              Lớp học phần
            </label>
            <select
              id="grades-class-select"
              value={selectedClassId}
              onChange={(e) => handleClassChange(e.target.value)}
              disabled={semesterClasses.length === 0}
              className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2.5 text-sm text-[#0F172A] focus:outline-none focus:border-[#1E3A8A] focus:bg-white transition-colors"
            >
              {semesterClasses.length === 0 ? (
                <option value="">Không có lớp học phần</option>
              ) : (
                semesterClasses.map((cls) => (
                  <option key={cls.maLopHocPhan} value={cls.maLopHocPhan}>
                    {cls.maLopHocPhan} - {cls.tenMonHoc} ({cls.siSoHienTai} SV)
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="md:col-span-4 flex flex-col gap-1.5">
            <label
              htmlFor="grades-student-search"
              className="text-xs font-medium text-[#475569]"
            >
              Tìm kiếm sinh viên
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="grades-student-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Nhập mã SV, họ tên, lớp..."
                className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] pl-9 pr-3 py-2.5 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:border-[#1E3A8A] focus:bg-white transition-colors"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Feedback Alerts */}
      {saveSuccess && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 px-4 py-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium"
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{saveSuccess}</span>
          </div>
          <button
            type="button"
            onClick={() => setSaveSuccess('')}
            className="text-xs text-emerald-700 hover:underline cursor-pointer"
          >
            Đóng
          </button>
        </div>
      )}

      {saveError && (
        <div
          role="alert"
          className="flex items-center gap-2.5 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm font-medium"
        >
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
          <span>{saveError}</span>
        </div>
      )}

      {anyInvalidInput && (
        <div
          role="alert"
          className="flex items-center gap-2.5 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm font-medium"
        >
          <AlertTriangle className="w-5 h-5 text-red-600 shrink-0" />
          <span>
            Có điểm thành phần nằm ngoài khoảng hợp lệ (0.0 – 10.0). Vui lòng kiểm tra và sửa lại trước khi lưu.
          </span>
        </div>
      )}

      {/* Section 2: Grades Table */}
      <section className="bg-white border border-[#E2E8F0] rounded-xl shadow-xs p-5 flex flex-col gap-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E2E8F0] pb-4">
          <div className="flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-full bg-[#1E3A8A] text-white flex items-center justify-center text-xs font-bold shrink-0">
              2
            </span>
            <div className="flex flex-col">
              <h2 className="text-base font-semibold text-[#0F172A]">
                Bảng nhập điểm sinh viên
              </h2>
              <span className="text-xs text-[#475569]">
                {lopHocPhan ? (
                  <>
                    Lớp{' '}
                    <span className="font-mono font-semibold text-[#1E3A8A]">
                      {lopHocPhan.maLopHocPhan}
                    </span>{' '}
                    • {lopHocPhan.tenMonHoc} • Công thức: 10% CC + 30% GK + 60% CK
                  </>
                ) : (
                  'Công thức: 10% CC + 30% GK + 60% CK'
                )}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSaveAll}
            disabled={
              !isWindowOpen ||
              anyInvalidInput ||
              savableRowsCount === 0 ||
              savingAll ||
              Boolean(savingRowId)
            }
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#1E3A8A] hover:bg-[#00236F] text-white text-sm font-medium shadow-xs disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer shrink-0"
          >
            <Save className="w-4 h-4" />
            <span>{savingAll ? 'Đang lưu tất cả...' : 'Lưu tất cả'}</span>
          </button>
        </div>

        {gradesLoading ? (
          <div className="py-10 flex items-center justify-center gap-3 text-sm text-[#475569]">
            <span className="w-5 h-5 border-2 border-[#1E3A8A] border-t-transparent rounded-full animate-spin" />
            <span>Đang tải bảng điểm lớp học phần...</span>
          </div>
        ) : gradesError ? (
          <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{gradesError}</span>
          </div>
        ) : filteredGrades.length === 0 ? (
          <div className="py-10 text-center flex flex-col items-center gap-2 text-sm text-[#475569]">
            <SearchX className="w-8 h-8 text-[#94A3B8]" />
            <span>
              {grades.length === 0
                ? 'Lớp học phần này chưa có sinh viên đăng ký.'
                : 'Không tìm thấy sinh viên phù hợp với từ khóa tìm kiếm.'}
            </span>
          </div>
        ) : (
          <div className="w-full overflow-x-auto border border-[#E2E8F0] rounded-lg">
            <table className="w-full min-w-[1060px] text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-semibold uppercase tracking-wide text-[#475569]">
                  <th className="py-3 px-3 text-center w-12">STT</th>
                  <th className="py-3 px-3 w-28">Mã ĐK</th>
                  <th className="py-3 px-3 w-28">Mã SV</th>
                  <th className="py-3 px-3">Họ và tên</th>
                  <th className="py-3 px-3 text-center w-32">CC (10%)</th>
                  <th className="py-3 px-3 text-center w-32">GK (30%)</th>
                  <th className="py-3 px-3 text-center w-32">CK (60%)</th>
                  <th className="py-3 px-3 text-center w-28">Tổng kết</th>
                  <th className="py-3 px-3 text-center w-36">Trạng thái</th>
                  <th className="py-3 px-3 text-right w-32">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-sm">
                {filteredGrades.map((row, idx) => {
                  const d = drafts[row.maSinhVien] || { CC: '', GK: '', CK: '' };
                  const val = rowValidations[row.maSinhVien] || {
                    CC: { valid: true, error: '' },
                    GK: { valid: true, error: '' },
                    CK: { valid: true, error: '' },
                    hasError: false,
                    hasAnyValue: false,
                  };
                  const isRowSaving = savingRowId === row.maSinhVien;
                  const gkForBadge = !val.GK.isEmpty && val.GK.valid ? val.GK.num : row.thanhPhan?.GK;

                  return (
                    <tr
                      key={row.maDangKy}
                      className={`transition-colors ${
                        val.hasError
                          ? 'bg-red-50/60 hover:bg-red-50'
                          : 'hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <td className="py-3.5 px-3 text-center text-[#475569] tabular-nums align-top pt-4">
                        {idx + 1}
                      </td>
                      <td className="py-3.5 px-3 align-top pt-4">
                        <span className="font-mono text-xs bg-[#F1F5F9] text-[#334155] px-2 py-0.5 rounded">
                          {row.maDangKy}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 font-mono font-semibold text-[#1E3A8A] align-top pt-4">
                        {row.maSinhVien}
                      </td>
                      <td className="py-3.5 px-3 align-top pt-3.5">
                        <div className="font-medium text-[#0F172A]">{row.hoTen}</div>
                        <div className="text-xs text-[#64748B]">
                          {row.lopSinhHoat || '—'}
                        </div>
                      </td>

                      {(['CC', 'GK', 'CK']).map((comp) => {
                        const fieldVal = val[comp];
                        const isInvalid = !fieldVal.valid;
                        return (
                          <td key={comp} className="py-3 px-2.5 text-center align-top">
                            <div className="flex flex-col items-center gap-1">
                              <input
                                type="number"
                                step="0.1"
                                aria-label={`${comp} - ${row.maSinhVien}`}
                                value={d[comp]}
                                disabled={!isWindowOpen}
                                onChange={(e) =>
                                  handleScoreChange(
                                    row.maSinhVien,
                                    comp,
                                    e.target.value,
                                    Boolean(e.target.validity?.badInput)
                                  )
                                }
                                placeholder="--"
                                className={`w-22 text-center font-mono text-sm rounded-lg px-2 py-1.5 border tabular-nums focus:outline-none transition-colors ${
                                  !isWindowOpen
                                    ? 'border-[#E2E8F0] bg-[#F1F5F9] text-[#64748B] cursor-not-allowed'
                                    : isInvalid
                                      ? 'border-red-500 bg-red-50 text-red-700 focus:ring-2 focus:ring-red-200'
                                      : 'border-[#CBD5E1] bg-white text-[#0F172A] focus:border-[#1E3A8A] focus:ring-2 focus:ring-[#1E3A8A]/15'
                                }`}
                              />
                              {isInvalid && (
                                <span className="text-[11px] font-medium text-red-600 leading-tight">
                                  {fieldVal.error}
                                </span>
                              )}
                            </div>
                          </td>
                        );
                      })}

                      <td className="py-3.5 px-3 text-center font-mono text-sm font-bold tabular-nums align-top pt-4">
                        {val.hasError ? (
                          <span className="text-red-600">--</span>
                        ) : row.diemTongKet !== null && row.diemTongKet !== undefined ? (
                          <span className="text-[#1E3A8A]">
                            {Number(row.diemTongKet).toFixed(2).replace(/\.?0+$/, '')}
                          </span>
                        ) : (
                          <span className="text-[#94A3B8]">—</span>
                        )}
                      </td>

                      <td className="py-3.5 px-3 text-center align-top pt-3.5">
                        {val.hasError ? (
                          <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-red-50 text-red-700 border border-red-200 text-xs font-semibold">
                            Lỗi dữ liệu
                          </span>
                        ) : (
                          getGradeStatusBadge(row.trangThai, gkForBadge)
                        )}
                      </td>

                      <td className="py-3.5 px-3 text-right align-top pt-3">
                        <button
                          type="button"
                          onClick={() => handleSaveRow(row.maSinhVien)}
                          disabled={
                            !isWindowOpen ||
                            val.hasError ||
                            !val.hasAnyValue ||
                            isRowSaving ||
                            savingAll
                          }
                          className="px-3 py-1.5 rounded-lg bg-[#1E3A8A] hover:bg-[#00236F] text-white text-xs font-semibold disabled:bg-[#E2E8F0] disabled:text-[#64748B] disabled:cursor-not-allowed transition-colors cursor-pointer"
                        >
                          {isRowSaving ? 'Đang lưu...' : 'Lưu điểm'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#475569] pt-1">
          <span>
            Quy tắc phân loại học phần: Điểm GK &lt; 4.0 → <strong>Học lại</strong>; GK ≥ 4.0 và Điểm TK ≤ 4.0 → <strong>Thi lại</strong>; Điểm TK &gt; 4.0 → <strong>Đạt</strong>.
          </span>
          <span className="tabular-nums">
            Hiển thị {filteredGrades.length} / {grades.length} sinh viên
          </span>
        </div>
      </section>
    </div>
  );
}
