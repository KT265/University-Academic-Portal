import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Info,
  Search,
  Send,
  ShieldAlert,
  UserSearch,
} from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { formatDateTime } from '../../utils/formatters';

const ACTION_OPTIONS = [
  {
    value: 'DangKyBoSung',
    label: 'Đăng ký bổ sung',
    description:
      'Kiểm tra trong thời hạn đăng ký học phần (DangKyHocPhan), môn tiên quyết, sĩ số còn chỗ và trùng lịch.',
  },
  {
    value: 'EpCung',
    label: 'Ép cứng',
    description:
      'Bỏ qua kiểm tra thời hạn đăng ký học phần; vẫn kiểm tra môn tiên quyết, sĩ số còn chỗ và trùng lịch học.',
  },
  {
    value: 'HuyNgoaiHan',
    label: 'Hủy ngoài thời hạn',
    description:
      'Chỉ được hủy khi đã quá hạn tự hủy (HuyDangKy) của sinh viên; nếu còn trong hạn, hướng dẫn sinh viên tự hủy.',
  },
  {
    value: 'TuChoi',
    label: 'Từ chối nguyện vọng',
    description:
      'Ghi nhận từ chối yêu cầu đăng ký/hủy học phần và gửi thông báo cá nhân cho sinh viên.',
  },
];

function formatThu(thu) {
  const num = Number(thu);
  if (num === 8 || num === 1) return 'CN';
  return `T${num}`;
}

function getDeadlineBadge(windowInfo) {
  if (!windowInfo || !windowInfo.configured) {
    return {
      label: 'Chưa cấu hình',
      classes: 'bg-slate-100 text-slate-700 border-slate-200',
    };
  }
  if (windowInfo.isOpen) {
    return {
      label: 'Đang mở',
      classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    };
  }
  if (windowInfo.isBeforeStart) {
    return {
      label: 'Chưa tới hạn',
      classes: 'bg-amber-50 text-amber-800 border-amber-200',
    };
  }
  return {
    label: 'Đã quá hạn / Đã đóng',
    classes: 'bg-red-50 text-red-700 border-red-200',
  };
}

export default function AcademicSpecialRegPage() {
  const [studentsList, setStudentsList] = useState([]);
  const [searchId, setSearchId] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState('');

  const [studentData, setStudentData] = useState(null);

  // Action form state
  const [actionType, setActionType] = useState('DangKyBoSung'); // 'DangKyBoSung' | 'EpCung' | 'HuyNgoaiHan' | 'TuChoi'
  const [rejectTargetMode, setRejectTargetMode] = useState('enroll'); // 'enroll' | 'cancel' (when actionType === 'TuChoi')
  const [selectedSectionId, setSelectedSectionId] = useState('');
  const [lyDoXuLy, setLyDoXuLy] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submitResult, setSubmitResult] = useState(null); // { type: 'success'|'error', message, details? }

  // Load student quick-pick dropdown once
  useEffect(() => {
    axiosClient
      .get('/academic/students')
      .then((res) => {
        setStudentsList(Array.isArray(res.data?.students) ? res.data.students : []);
      })
      .catch(() => {
        // Non-blocking: manual search still works
      });
  }, []);

  const fetchStudentState = useCallback(async (maSV, preserveResult = false) => {
    const id = String(maSV || '').trim();
    if (!id) {
      setLookupError('Vui lòng nhập Mã sinh viên để tra cứu.');
      return;
    }
    setLookupLoading(true);
    setLookupError('');
    if (!preserveResult) setSubmitResult(null);

    try {
      const res = await axiosClient.get(
        `/academic/special-registrations/student/${encodeURIComponent(id)}`
      );
      const data = res.data || null;
      setStudentData(data);
      setSearchId(id);

      const avail = Array.isArray(data?.availableSections) ? data.availableSections : [];
      const activeRegs = Array.isArray(data?.registrations) ? data.registrations : [];
      setSelectedSectionId(avail[0]?.maLopHocPhan || activeRegs[0]?.maLopHocPhan || '');
    } catch (err) {
      setStudentData(null);
      setLookupError(
        err.response?.data?.message || `Không tìm thấy thông tin sinh viên ${id}.`
      );
    } finally {
      setLookupLoading(false);
    }
  }, []);

  const handleLookupSubmit = (e) => {
    e.preventDefault();
    fetchStudentState(searchId, false);
  };

  const isCancelFlow =
    actionType === 'HuyNgoaiHan' ||
    (actionType === 'TuChoi' && rejectTargetMode === 'cancel');

  const selectableSections = useMemo(() => {
    if (!studentData) return [];
    if (isCancelFlow) {
      return Array.isArray(studentData.registrations) ? studentData.registrations : [];
    }
    return Array.isArray(studentData.availableSections) ? studentData.availableSections : [];
  }, [studentData, isCancelFlow]);

  const effectiveSectionId = useMemo(() => {
    if (selectableSections.length === 0) return '';
    const exists = selectableSections.some(
      (s) => s.maLopHocPhan === selectedSectionId
    );
    return exists ? selectedSectionId : selectableSections[0].maLopHocPhan;
  }, [selectableSections, selectedSectionId]);

  const selectedSectionObj = useMemo(() => {
    if (!studentData || !effectiveSectionId) return null;
    if (isCancelFlow) {
      return (studentData.registrations || []).find(
        (r) => r.maLopHocPhan === effectiveSectionId
      );
    }
    return (studentData.availableSections || []).find(
      (s) => s.maLopHocPhan === effectiveSectionId
    );
  }, [studentData, effectiveSectionId, isCancelFlow]);

  const handleSubmitAction = async (e) => {
    e.preventDefault();
    if (!studentData?.student?.maSinhVien) return;

    if (!effectiveSectionId) {
      setSubmitResult({
        type: 'error',
        message: isCancelFlow
          ? 'Sinh viên chưa có học phần đang hiệu lực để xử lý hủy.'
          : 'Không có lớp học phần khả dụng trong học kỳ hiện tại để xử lý.',
      });
      return;
    }

    const reason = lyDoXuLy.trim();
    if (!reason) {
      setSubmitResult({
        type: 'error',
        message: 'Vui lòng nhập Lý do xử lý (lyDoXuLy) trước khi xác nhận.',
      });
      return;
    }

    setSubmitting(true);
    setSubmitResult(null);

    const maSinhVien = studentData.student.maSinhVien;
    try {
      let res;
      if (actionType === 'TuChoi') {
        if (rejectTargetMode === 'cancel') {
          res = await axiosClient.post('/academic/special-registrations/cancel', {
            maSinhVien,
            maLopHocPhan: effectiveSectionId,
            lyDoXuLy: reason,
            tuChoiNguyenVong: true,
          });
        } else {
          res = await axiosClient.post('/academic/special-registrations/enroll', {
            maSinhVien,
            maLopHocPhan: effectiveSectionId,
            lyDoXuLy: reason,
            tuChoiNguyenVong: true,
          });
        }
      } else if (actionType === 'HuyNgoaiHan') {
        res = await axiosClient.post('/academic/special-registrations/cancel', {
          maSinhVien,
          maLopHocPhan: effectiveSectionId,
          lyDoXuLy: reason,
        });
      } else {
        // 'DangKyBoSung' | 'EpCung'
        res = await axiosClient.post('/academic/special-registrations/enroll', {
          maSinhVien,
          maLopHocPhan: effectiveSectionId,
          hinhThuc: actionType,
          lyDoXuLy: reason,
        });
      }

      setSubmitResult({
        type: 'success',
        message: res.data?.message || 'Xử lý yêu cầu thành công.',
        auditNote:
          'Hệ thống đã ghi nhật ký (NHATKYHETHONG) và gửi thông báo cá nhân cho sinh viên.',
      });
      setLyDoXuLy('');
      await fetchStudentState(maSinhVien, true);
    } catch (err) {
      const errData = err.response?.data || {};
      setSubmitResult({
        type: 'error',
        message: errData.message || 'Không thể xử lý yêu cầu đăng ký học phần.',
        missingPrerequisites: Array.isArray(errData.missingPrerequisites)
          ? errData.missingPrerequisites
          : [],
        conflicts: Array.isArray(errData.conflicts) ? errData.conflicts : [],
        auditNote:
          err.response?.status === 400 || err.response?.status === 409
            ? 'Hệ thống đã ghi nhận quyết định từ chối vào nhật ký (NHATKYHETHONG) và gửi thông báo cá nhân (THONGBAO) cho sinh viên.'
            : '',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const dkBadge = getDeadlineBadge(studentData?.deadlines?.dangKyHocPhan);
  const huyBadge = getDeadlineBadge(studentData?.deadlines?.huyDangKy);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#0F172A] tracking-tight">
            Theo dõi &amp; Xử lý ĐKHP phát sinh
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Tra cứu hồ sơ đăng ký sinh viên và xử lý các trường hợp Đăng ký bổ sung, Ép cứng, Hủy ngoài thời hạn hoặc Từ chối nguyện vọng.
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#EFF6FF] border border-[#BFDBFE] text-[#1E3A8A] text-xs font-semibold shrink-0">
          <ClipboardCheck className="w-4 h-4" />
          <span>Chuẩn Sequence 02A &amp; 02B</span>
        </span>
      </div>

      {/* Student Lookup Bar */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-5">
        <form
          onSubmit={handleLookupSubmit}
          className="flex flex-col md:flex-row items-stretch md:items-end gap-3"
        >
          <div className="flex-1">
            <label
              htmlFor="special-reg-student-input"
              className="block text-xs font-semibold text-[#334155] mb-1.5"
            >
              Tìm kiếm theo Mã sinh viên (MSSV)
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="special-reg-student-input"
                type="text"
                value={searchId}
                onChange={(e) => setSearchId(e.target.value)}
                placeholder="Nhập Mã SV (VD: SV20230145)..."
                className="w-full pl-9 pr-3 py-2 text-sm font-mono border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#1E3A8A]"
              />
            </div>
          </div>

          <div className="md:w-72">
            <label
              htmlFor="special-reg-student-select"
              className="block text-xs font-semibold text-[#334155] mb-1.5"
            >
              Hoặc chọn nhanh sinh viên
            </label>
            <select
              id="special-reg-student-select"
              value={studentData?.student?.maSinhVien || ''}
              onChange={(e) => {
                if (e.target.value) fetchStudentState(e.target.value, false);
              }}
              className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white focus:outline-none focus:border-[#1E3A8A] cursor-pointer"
            >
              <option value="">-- Chọn sinh viên --</option>
              {studentsList.map((sv) => (
                <option key={sv.maSinhVien} value={sv.maSinhVien}>
                  {sv.maSinhVien} — {sv.hoTen}
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            disabled={lookupLoading}
            className="inline-flex items-center justify-center gap-2 px-5 py-2 rounded-lg bg-[#1E3A8A] hover:bg-[#00236F] text-white text-sm font-medium transition-colors disabled:opacity-60 cursor-pointer shrink-0"
          >
            <UserSearch className="w-4 h-4" />
            <span>{lookupLoading ? 'Đang tra cứu...' : 'Tra cứu'}</span>
          </button>
        </form>

        {lookupError && (
          <div
            role="alert"
            className="mt-4 flex items-center gap-2.5 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm font-medium"
          >
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
            <span>{lookupError}</span>
          </div>
        )}
      </div>

      {!studentData ? (
        <div className="bg-white border border-dashed border-[#CBD5E1] rounded-lg py-16 text-center px-4">
          <UserSearch className="w-10 h-10 text-[#94A3B8] mx-auto mb-2.5" />
          <p className="text-sm font-semibold text-[#334155]">
            Nhập Mã sinh viên và bấm &ldquo;Tra cứu&rdquo; để bắt đầu xử lý ĐKHP phát sinh
          </p>
          <p className="text-xs text-[#64748B] mt-1">
            Hệ thống sẽ tải hồ sơ sinh viên, các môn đã đạt, thời hạn học kỳ và danh sách học phần đã/có thể đăng ký.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Student Profile & Current Semester Deadlines Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                    Hồ sơ sinh viên
                  </span>
                  <h2 className="text-lg font-semibold text-[#0F172A] mt-0.5">
                    {studentData.student?.hoTen}
                  </h2>
                  <div className="flex flex-wrap items-center gap-2 mt-1">
                    <span className="font-mono text-xs font-semibold text-[#1E3A8A] bg-[#EFF6FF] px-2 py-0.5 rounded">
                      {studentData.student?.maSinhVien}
                    </span>
                    {studentData.student?.lopSinhHoat && (
                      <span className="font-mono text-xs text-[#475569]">
                        {studentData.student.lopSinhHoat}
                      </span>
                    )}
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
                  {studentData.registrations?.length || 0} HP đang hiệu lực
                </span>
              </div>

              <div className="pt-2 border-t border-[#F1F5F9] text-xs text-[#475569] space-y-1">
                <div>
                  Email: <span className="text-[#0F172A]">{studentData.student?.email || '—'}</span>
                </div>
                <div>
                  Môn đã đạt (xét tiên quyết):{' '}
                  <span className="font-mono text-[#0F172A]">
                    {Array.isArray(studentData.passedSubjects) &&
                    studentData.passedSubjects.length > 0
                      ? studentData.passedSubjects.join(', ')
                      : 'Chưa ghi nhận'}
                  </span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                  Trạng thái thời hạn học kỳ hiện tại
                </span>
                {studentData.currentSemester ? (
                  <span className="font-mono text-xs font-semibold text-[#1E3A8A] bg-[#EFF6FF] px-2.5 py-1 rounded">
                    {studentData.currentSemester.tenHocKy} ({studentData.currentSemester.namHoc})
                  </span>
                ) : (
                  <span className="px-2.5 py-1 rounded bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
                    Chưa xác định học kỳ hiện tại
                  </span>
                )}
              </div>

              {!studentData.currentSemester || !studentData.deadlines ? (
                <div className="p-3.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Chưa xác định học kỳ hiện tại hoặc chưa cấu hình thời hạn học kỳ (`THOIHANHOCKY`). Danh sách lớp học phần mở trong kỳ hiện tại tạm thời trống.
                  </span>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#334155]">
                        Thời hạn Đăng ký HP
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${dkBadge.classes}`}
                      >
                        {dkBadge.label}
                      </span>
                    </div>
                    {studentData.deadlines.dangKyHocPhan?.deadline ? (
                      <div className="font-mono text-[11px] text-[#64748B]">
                        {formatDateTime(studentData.deadlines.dangKyHocPhan.deadline.batDau)} →{' '}
                        {formatDateTime(studentData.deadlines.dangKyHocPhan.deadline.ketThuc)}
                      </div>
                    ) : (
                      <div className="text-[11px] text-[#64748B]">Chưa thiết lập mốc thời gian</div>
                    )}
                  </div>

                  <div className="p-3.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#334155]">
                        Thời hạn Hủy đăng ký
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${huyBadge.classes}`}
                      >
                        {huyBadge.label}
                      </span>
                    </div>
                    {studentData.deadlines.huyDangKy?.deadline ? (
                      <div className="font-mono text-[11px] text-[#64748B]">
                        {formatDateTime(studentData.deadlines.huyDangKy.deadline.batDau)} →{' '}
                        {formatDateTime(studentData.deadlines.huyDangKy.deadline.ketThuc)}
                      </div>
                    ) : (
                      <div className="text-[11px] text-[#64748B]">Chưa thiết lập mốc thời gian</div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Processing Panel & Condition Checklist */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleSubmitAction}
              className="xl:col-span-7 bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-5"
            >
              <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
                <h3 className="text-base font-semibold text-[#0F172A]">
                  Biểu mẫu Xử lý ĐKHP phát sinh
                </h3>
                <span className="text-xs text-[#64748B]">Chọn 1 trong 4 hình thức xử lý</span>
              </div>

              {/* Submit Result / Rejection Alert */}
              {submitResult && (
                <div
                  role={submitResult.type === 'error' ? 'alert' : 'status'}
                  className={`p-4 rounded-lg border text-sm space-y-2 ${
                    submitResult.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-red-50 border-red-200 text-red-800'
                  }`}
                >
                  <div className="flex items-start gap-2.5 font-semibold">
                    {submitResult.type === 'success' ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <ShieldAlert className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                    )}
                    <span>{submitResult.message}</span>
                  </div>

                  {Array.isArray(submitResult.missingPrerequisites) &&
                    submitResult.missingPrerequisites.length > 0 && (
                      <div className="pl-7 text-xs">
                        Môn tiên quyết còn thiếu:{' '}
                        <span className="font-mono font-semibold">
                          {submitResult.missingPrerequisites
                            .map((m) => `${m.maMonTienQuyet} (${m.tenMonHoc})`)
                            .join(', ')}
                        </span>
                      </div>
                    )}

                  {Array.isArray(submitResult.conflicts) &&
                    submitResult.conflicts.length > 0 && (
                      <div className="pl-7 text-xs font-mono space-y-0.5">
                        {submitResult.conflicts.map((c, idx) => (
                          <div key={idx}>
                            • Trùng lịch: {c.maLopHocPhan || c.candidate?.maLopHocPhan} (
                            {formatThu(c.thu || c.existing?.thu)} Tiết{' '}
                            {c.tietBatDau || c.existing?.tietBatDau}–
                            {c.tietKetThuc || c.existing?.tietKetThuc})
                          </div>
                        ))}
                      </div>
                    )}

                  {submitResult.auditNote && (
                    <div className="pl-7 text-xs opacity-90 flex items-center gap-1.5">
                      <Info className="w-3.5 h-3.5 shrink-0" />
                      <span>{submitResult.auditNote}</span>
                    </div>
                  )}
                </div>
              )}

              {/* 4 Action Options (Radio cards) */}
              <div className="space-y-2">
                <span className="block text-xs font-semibold text-[#334155]">
                  Hình thức xử lý <span className="text-red-600">*</span>
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {ACTION_OPTIONS.map((opt) => {
                    const checked = actionType === opt.value;
                    return (
                      <label
                        key={opt.value}
                        className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer transition-colors ${
                          checked
                            ? 'bg-[#EFF6FF] border-[#1E3A8A] text-[#0F172A]'
                            : 'bg-[#F8FAFC] border-[#E2E8F0] hover:bg-[#F1F5F9]'
                        }`}
                      >
                        <input
                          type="radio"
                          name="special_reg_action"
                          value={opt.value}
                          checked={checked}
                          onChange={() => setActionType(opt.value)}
                          className="mt-1 accent-[#1E3A8A]"
                        />
                        <div>
                          <div className="text-sm font-semibold text-[#0F172A]">{opt.label}</div>
                          <div className="text-[11px] text-[#475569] leading-relaxed mt-0.5">
                            {opt.description}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Sub-toggle when actionType === 'TuChoi' */}
              {actionType === 'TuChoi' && (
                <div className="p-3.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex flex-wrap items-center gap-4">
                  <span className="text-xs font-semibold text-[#334155]">
                    Loại nguyện vọng bị từ chối:
                  </span>
                  <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
                    <input
                      type="radio"
                      name="reject_target_mode"
                      value="enroll"
                      checked={rejectTargetMode === 'enroll'}
                      onChange={() => setRejectTargetMode('enroll')}
                      className="accent-[#1E3A8A]"
                    />
                    <span>Từ chối nguyện vọng đăng ký</span>
                  </label>
                  <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
                    <input
                      type="radio"
                      name="reject_target_mode"
                      value="cancel"
                      checked={rejectTargetMode === 'cancel'}
                      onChange={() => setRejectTargetMode('cancel')}
                      className="accent-[#1E3A8A]"
                    />
                    <span>Từ chối yêu cầu hủy đăng ký</span>
                  </label>
                </div>
              )}

              {/* Section selection */}
              <div>
                <label
                  htmlFor="special-reg-section-select"
                  className="block text-xs font-semibold text-[#334155] mb-1.5"
                >
                  {isCancelFlow
                    ? 'Chọn học phần đang hiệu lực để xử lý hủy'
                    : 'Chọn lớp học phần trong học kỳ hiện tại'}
                </label>
                <select
                  id="special-reg-section-select"
                  value={effectiveSectionId}
                  onChange={(e) => setSelectedSectionId(e.target.value)}
                  disabled={selectableSections.length === 0}
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg bg-white disabled:bg-[#F1F5F9] focus:outline-none focus:border-[#1E3A8A]"
                >
                  {selectableSections.length === 0 ? (
                    <option value="">
                      {isCancelFlow
                        ? 'Sinh viên chưa có học phần đang hiệu lực'
                        : 'Không có lớp học phần khả dụng'}
                    </option>
                  ) : (
                    selectableSections.map((sec) => (
                      <option key={sec.maLopHocPhan} value={sec.maLopHocPhan}>
                        {sec.maLopHocPhan} — {sec.tenMonHoc} ({sec.soTinChi} TC • Sĩ số{' '}
                        {sec.siSoHienTai}/{sec.siSoToiDa})
                      </option>
                    ))
                  )}
                </select>
              </div>

              {/* 5-Condition Checklist for Enroll modes */}
              {!isCancelFlow && selectedSectionObj && (
                <div className="p-4 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] space-y-2">
                  <div className="text-xs font-semibold text-[#0F172A]">
                    Kiểm tra 5 điều kiện học vụ cho lớp {selectedSectionObj.maLopHocPhan}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    <div className="flex items-center justify-between px-2.5 py-1.5 rounded bg-white border border-[#E2E8F0]">
                      <span className="text-[#475569]">1. Sĩ số còn chỗ</span>
                      <span
                        className={`font-semibold ${
                          selectedSectionObj.conCho ? 'text-emerald-700' : 'text-red-600'
                        }`}
                      >
                        {selectedSectionObj.conCho
                          ? `Đạt (${selectedSectionObj.siSoHienTai}/${selectedSectionObj.siSoToiDa})`
                          : `Đủ sĩ số (${selectedSectionObj.siSoHienTai}/${selectedSectionObj.siSoToiDa})`}
                      </span>
                    </div>

                    <div className="flex items-center justify-between px-2.5 py-1.5 rounded bg-white border border-[#E2E8F0]">
                      <span className="text-[#475569]">2. Môn tiên quyết</span>
                      <span
                        className={`font-semibold ${
                          selectedSectionObj.datTienQuyet ? 'text-emerald-700' : 'text-red-600'
                        }`}
                      >
                        {selectedSectionObj.datTienQuyet
                          ? 'Đạt'
                          : `Thiếu (${(selectedSectionObj.monTienQuyetConThieu || [])
                              .map((m) => m.maMonTienQuyet)
                              .join(', ')})`}
                      </span>
                    </div>

                    <div className="flex items-center justify-between px-2.5 py-1.5 rounded bg-white border border-[#E2E8F0]">
                      <span className="text-[#475569]">3. Trùng lịch học</span>
                      <span
                        className={`font-semibold ${
                          !selectedSectionObj.trungLich ? 'text-emerald-700' : 'text-red-600'
                        }`}
                      >
                        {selectedSectionObj.trungLich ? 'Bị trùng lịch' : 'Không trùng'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between px-2.5 py-1.5 rounded bg-white border border-[#E2E8F0]">
                      <span className="text-[#475569]">4. Trạng thái ĐK</span>
                      <span
                        className={`font-semibold ${
                          !selectedSectionObj.daDangKy ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {selectedSectionObj.daDangKy ? 'Đã đăng ký' : 'Chưa đăng ký'}
                      </span>
                    </div>

                    <div className="sm:col-span-2 flex items-center justify-between px-2.5 py-1.5 rounded bg-white border border-[#E2E8F0]">
                      <span className="text-[#475569]">5. Thời hạn đăng ký</span>
                      <span className="font-semibold text-[#1E3A8A]">
                        {actionType === 'EpCung'
                          ? 'Bỏ qua kiểm tra thời hạn (Ép cứng)'
                          : studentData.deadlines?.dangKyHocPhan?.isOpen
                            ? 'Trong hạn đăng ký'
                            : 'Ngoài hạn / Chưa mở'}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Mandatory Reason */}
              <div>
                <label
                  htmlFor="special-reg-reason"
                  className="block text-xs font-semibold text-[#334155] mb-1.5"
                >
                  Lý do xử lý (lyDoXuLy) <span className="text-red-600">*</span>
                </label>
                <textarea
                  id="special-reg-reason"
                  rows={3}
                  value={lyDoXuLy}
                  onChange={(e) => setLyDoXuLy(e.target.value)}
                  placeholder="Nhập căn cứ học vụ / lý do xử lý hoặc từ chối (bắt buộc)..."
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#1E3A8A]"
                />
                {lyDoXuLy.trim() === '' && (
                  <p className="text-[11px] text-[#64748B] mt-1">
                    Bắt buộc nhập lý do xử lý trước khi xác nhận.
                  </p>
                )}
              </div>

              <div className="flex justify-end pt-2 border-t border-[#E2E8F0]">
                <button
                  type="submit"
                  disabled={submitting || !effectiveSectionId}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1E3A8A] hover:bg-[#00236F] text-white text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>{submitting ? 'Đang xử lý...' : 'Xác nhận xử lý'}</span>
                </button>
              </div>
            </form>

            {/* Right Column: Active & Cancelled Registrations */}
            <div className="xl:col-span-5 space-y-5">
              <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
                <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#0F172A]">
                    Học phần đã đăng ký ({studentData.registrations?.length || 0})
                  </h3>
                  <span className="text-xs text-emerald-700 font-medium">Còn hiệu lực</span>
                </div>
                <div className="divide-y divide-[#E2E8F0] max-h-80 overflow-y-auto">
                  {!studentData.registrations || studentData.registrations.length === 0 ? (
                    <div className="py-8 text-center text-xs text-[#64748B]">
                      Sinh viên chưa có học phần nào đang hiệu lực.
                    </div>
                  ) : (
                    studentData.registrations.map((reg) => (
                      <div key={reg.maDangKy} className="p-3.5 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-semibold text-[#1E3A8A] bg-[#EFF6FF] px-2 py-0.5 rounded">
                            {reg.maLopHocPhan}
                          </span>
                          <span className="text-[11px] font-mono text-[#64748B]">
                            {reg.hinhThuc} • {reg.soTinChi} TC
                          </span>
                        </div>
                        <div className="text-sm font-semibold text-[#0F172A]">
                          {reg.tenMonHoc}
                        </div>
                        <div className="text-xs text-[#64748B]">
                          {reg.tenHocKy} ({reg.namHoc}) • {reg.tenGiangVien || 'Chưa phân công GV'}
                        </div>
                        {reg.lyDoXuLy && (
                          <div className="text-[11px] text-[#475569] bg-[#F8FAFC] px-2 py-1 rounded">
                            Lý do: {reg.lyDoXuLy}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
                <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#0F172A]">
                    Học phần đã hủy ({studentData.cancelledRegistrations?.length || 0})
                  </h3>
                  <span className="text-xs text-[#64748B]">Lịch sử hủy</span>
                </div>
                <div className="divide-y divide-[#E2E8F0] max-h-64 overflow-y-auto">
                  {!studentData.cancelledRegistrations ||
                  studentData.cancelledRegistrations.length === 0 ? (
                    <div className="py-6 text-center text-xs text-[#64748B]">
                      Chưa có đăng ký đã hủy.
                    </div>
                  ) : (
                    studentData.cancelledRegistrations.map((reg) => (
                      <div key={reg.maDangKy} className="p-3.5 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                            {reg.maLopHocPhan}
                          </span>
                          <span className="text-[11px] text-red-700 font-semibold">Đã hủy</span>
                        </div>
                        <div className="text-sm font-medium text-[#0F172A]">
                          {reg.tenMonHoc}
                        </div>
                        {reg.lyDoXuLy && (
                          <div className="text-[11px] text-[#475569]">
                            Lý do: {reg.lyDoXuLy}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
