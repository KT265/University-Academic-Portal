import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Award,
  BookOpen,
  CheckCircle2,
  Lock,
  Pencil,
  RotateCcw,
  Save,
  User,
} from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { useAuth } from '../../context/authContext';
import { calculateAge, getInitials } from '../../utils/formatters';

function buildFormState(hoSo) {
  return {
    ngaySinh: hoSo?.ngaySinh ? String(hoSo.ngaySinh).slice(0, 10) : '',
    gioiTinh: hoSo?.gioiTinh || 'Nam',
    soDienThoai: hoSo?.soDienThoai || '',
    email: hoSo?.email || '',
    diaChi: hoSo?.diaChi || '',
  };
}

export default function StudentProfilePage() {
  const { user, updateHoSo } = useAuth();
  const [profile, setProfile] = useState(user?.hoSo || null);
  const [gradeSummary, setGradeSummary] = useState({
    soTinChiTichLuy: 0,
    gpa: 0,
    gpaHe4: 0,
  });
  const [form, setForm] = useState(() => buildFormState(user?.hoSo));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [profileRes, gradesRes] = await Promise.all([
        axiosClient.get('/common/profile'),
        axiosClient.get('/student/grades'),
      ]);

      const hoSo = profileRes.data?.hoSo || null;
      setProfile(hoSo);
      setForm(buildFormState(hoSo));
      if (hoSo) {
        updateHoSo(hoSo);
      }

      setGradeSummary({
        soTinChiTichLuy: Number(gradesRes.data?.soTinChiTichLuy ?? 0),
        gpa: Number(gradesRes.data?.gpa ?? 0),
        gpaHe4: Number(gradesRes.data?.gpaHe4 ?? 0),
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err.response?.data?.message || 'Không thể tải thông tin hồ sơ sinh viên.',
      });
    } finally {
      setLoading(false);
    }
  }, [updateHoSo]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
    if (feedback) {
      setFeedback(null);
    }
  };

  const handleReset = () => {
    setForm(buildFormState(profile));
    setFeedback(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFeedback(null);

    const ngaySinh = form.ngaySinh.trim();
    const gioiTinh = form.gioiTinh.trim();
    const soDienThoai = form.soDienThoai.trim();
    const email = form.email.trim();
    const diaChi = form.diaChi.trim();

    if (!ngaySinh || !/^\d{4}-\d{2}-\d{2}$/.test(ngaySinh)) {
      setFeedback({
        type: 'error',
        message: 'Vui lòng chọn ngày sinh hợp lệ (định dạng YYYY-MM-DD).',
      });
      return;
    }

    const [year, month, day] = ngaySinh.split('-').map(Number);
    const checkDate = new Date(year, month - 1, day);
    if (
      checkDate.getFullYear() !== year ||
      checkDate.getMonth() !== month - 1 ||
      checkDate.getDate() !== day
    ) {
      setFeedback({
        type: 'error',
        message: 'Ngày sinh không hợp lệ (ngày không tồn tại trên lịch).',
      });
      return;
    }

    if (!gioiTinh || !soDienThoai || !email || !diaChi) {
      setFeedback({
        type: 'error',
        message: 'Vui lòng điền đầy đủ giới tính, số điện thoại, email và địa chỉ.',
      });
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setFeedback({
        type: 'error',
        message: 'Định dạng email không hợp lệ.',
      });
      return;
    }

    setSaving(true);
    try {
      const res = await axiosClient.put('/student/profile', {
        ngaySinh,
        gioiTinh,
        soDienThoai,
        email,
        diaChi,
      });

      const updatedHoSo = res.data?.hoSo || null;
      if (updatedHoSo) {
        setProfile(updatedHoSo);
        setForm(buildFormState(updatedHoSo));
        updateHoSo(updatedHoSo);
      }

      setFeedback({
        type: 'success',
        message: res.data?.message || 'Cập nhật hồ sơ sinh viên thành công',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err.response?.data?.message || 'Cập nhật hồ sơ sinh viên thất bại.',
      });
    } finally {
      setSaving(false);
    }
  };

  const computedAge = calculateAge(form.ngaySinh);
  const fullName = profile?.hoTen || user?.hoSo?.hoTen || user?.tenDangNhap || 'Sinh viên';
  const studentCode = profile?.maSinhVien || user?.maHoSo || '—';

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="flex items-center gap-3 text-[#475569]">
          <div className="w-6 h-6 border-2 border-[#1E3A8A] border-t-transparent rounded-full animate-spin" />
          <span className="text-sm font-medium">Đang tải hồ sơ sinh viên...</span>
        </div>
      </div>
    );
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#0F172A] tracking-tight">
            Tổng quan &amp; Hồ sơ sinh viên
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Quản lý thông tin hồ sơ sinh viên (bảng SINHVIEN) và thông tin liên hệ cá nhân.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleReset}
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white border border-[#E2E8F0] text-[#334155] text-sm font-medium hover:bg-[#F1F5F9] transition-colors disabled:opacity-50 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Hủy</span>
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#1E3A8A] text-white text-sm font-medium hover:bg-[#00236F] transition-colors disabled:opacity-60 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Đang lưu...' : 'Lưu thay đổi'}</span>
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`flex items-center gap-3 px-4 py-3 rounded-lg border text-sm font-medium ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Academic Quick Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-[#475569] uppercase tracking-wider">
              Mã sinh viên
            </p>
            <p className="text-lg font-semibold font-mono text-[#0F172A] mt-1">
              {studentCode}
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-[#EFF6FF] text-[#1E3A8A] flex items-center justify-center">
            <User className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-[#475569] uppercase tracking-wider">
              Tín chỉ tích lũy
            </p>
            <p className="text-lg font-semibold text-[#1E3A8A] tabular-nums mt-1">
              {gradeSummary.soTinChiTichLuy} TC
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-[#EFF6FF] text-[#1E3A8A] flex items-center justify-center">
            <BookOpen className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-[#475569] uppercase tracking-wider">
              GPA tích lũy
            </p>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-lg font-semibold text-[#0F172A] tabular-nums">
                {gradeSummary.gpaHe4.toFixed(2)} / 4.0
              </span>
              <span className="text-xs text-[#64748B] tabular-nums">
                (Hệ 10: {gradeSummary.gpa.toFixed(2)})
              </span>
            </div>
          </div>
          <div className="w-10 h-10 rounded-lg bg-[#EFF6FF] text-[#1E3A8A] flex items-center justify-center">
            <Award className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Card 1: Thông tin cơ bản (SINHVIEN) */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg p-6">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-3">
            <span className="w-7 h-7 rounded-lg bg-[#EFF6FF] text-[#1E3A8A] font-mono text-xs font-semibold flex items-center justify-center">
              01
            </span>
            <h2 className="text-lg font-semibold text-[#0F172A]">
              1. Thông tin cơ bản
            </h2>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-[#EFF6FF] text-[#1E3A8A] text-xs font-semibold">
            Đang học
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Identity Summary Box */}
          <div className="lg:col-span-3 flex flex-col items-center justify-center p-5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-center">
            <div className="w-20 h-20 rounded-full bg-[#1E3A8A] text-white flex items-center justify-center text-2xl font-semibold mb-3">
              {getInitials(fullName)}
            </div>
            <div className="text-base font-semibold text-[#0F172A]">{fullName}</div>
            <div className="font-mono text-xs text-[#475569] mt-0.5">{studentCode}</div>
            <div className="mt-3 px-2.5 py-1 rounded-md bg-white border border-[#E2E8F0] text-xs font-medium text-[#475569]">
              {profile?.lopSinhHoat || '—'}
            </div>
          </div>

          {/* Fields */}
          <div className="lg:col-span-9 grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Read-only: Mã sinh viên */}
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="maSinhVien"
                className="text-xs font-medium text-[#475569]"
              >
                Mã sinh viên
              </label>
              <div className="relative">
                <input
                  id="maSinhVien"
                  type="text"
                  readOnly
                  value={studentCode}
                  className="w-full pl-3.5 pr-9 py-2.5 rounded-lg bg-[#F1F5F9] border border-[#E2E8F0] text-[#475569] font-mono text-sm cursor-not-allowed focus:outline-none"
                />
                <Lock className="w-4 h-4 text-[#64748B] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            {/* Read-only: Họ và tên */}
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="hoTen"
                className="text-xs font-medium text-[#475569]"
              >
                Họ và tên
              </label>
              <div className="relative">
                <input
                  id="hoTen"
                  type="text"
                  readOnly
                  value={profile?.hoTen || ''}
                  className="w-full pl-3.5 pr-9 py-2.5 rounded-lg bg-[#F1F5F9] border border-[#E2E8F0] text-[#475569] text-sm cursor-not-allowed focus:outline-none"
                />
                <Lock className="w-4 h-4 text-[#64748B] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            {/* Read-only: Lớp sinh hoạt */}
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="lopSinhHoat"
                className="text-xs font-medium text-[#475569]"
              >
                Lớp sinh hoạt
              </label>
              <div className="relative">
                <input
                  id="lopSinhHoat"
                  type="text"
                  readOnly
                  value={profile?.lopSinhHoat || ''}
                  className="w-full pl-3.5 pr-9 py-2.5 rounded-lg bg-[#F1F5F9] border border-[#E2E8F0] text-[#475569] text-sm cursor-not-allowed focus:outline-none"
                />
                <Lock className="w-4 h-4 text-[#64748B] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            {/* Read-only: Số tín chỉ tích lũy (derived) */}
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="soTinChiTichLuy"
                className="text-xs font-medium text-[#475569]"
              >
                Số tín chỉ tích lũy
              </label>
              <div className="relative">
                <input
                  id="soTinChiTichLuy"
                  type="text"
                  readOnly
                  value={`${gradeSummary.soTinChiTichLuy} tín chỉ`}
                  className="w-full pl-3.5 pr-9 py-2.5 rounded-lg bg-[#F1F5F9] border border-[#E2E8F0] text-[#475569] text-sm font-medium tabular-nums cursor-not-allowed focus:outline-none"
                />
                <Lock className="w-4 h-4 text-[#64748B] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            {/* Editable: Ngày sinh + Derived Age */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="ngaySinh"
                  className="text-xs font-medium text-[#0F172A]"
                >
                  Ngày sinh
                </label>
                {computedAge !== null && (
                  <span className="px-2 py-0.5 rounded-full bg-[#EFF6FF] text-[#1E3A8A] text-xs font-semibold tabular-nums">
                    {computedAge} tuổi
                  </span>
                )}
              </div>
              <div className="relative">
                <input
                  id="ngaySinh"
                  type="date"
                  value={form.ngaySinh}
                  onChange={handleChange('ngaySinh')}
                  required
                  className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#E2E8F0] text-[#0F172A] text-sm focus:outline-none focus:border-[#1E3A8A] focus:ring-2 focus:ring-[#1E3A8A]/10 transition-colors"
                />
              </div>
            </div>

            {/* Editable: Giới tính */}
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="gioiTinh"
                className="text-xs font-medium text-[#0F172A]"
              >
                Giới tính
              </label>
              <div className="relative">
                <select
                  id="gioiTinh"
                  value={form.gioiTinh}
                  onChange={handleChange('gioiTinh')}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#E2E8F0] text-[#0F172A] text-sm focus:outline-none focus:border-[#1E3A8A] focus:ring-2 focus:ring-[#1E3A8A]/10 transition-colors cursor-pointer"
                >
                  <option value="Nam">Nam</option>
                  <option value="Nữ">Nữ</option>
                  <option value="Khác">Khác</option>
                </select>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Card 2: Thông tin liên hệ */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg p-6">
        <div className="flex items-center gap-3 mb-5">
          <span className="w-7 h-7 rounded-lg bg-[#EFF6FF] text-[#1E3A8A] font-mono text-xs font-semibold flex items-center justify-center">
            02
          </span>
          <h2 className="text-lg font-semibold text-[#0F172A]">
            2. Thông tin liên hệ
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* Editable: Số điện thoại */}
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="soDienThoai"
              className="text-xs font-medium text-[#0F172A]"
            >
              Số điện thoại
            </label>
            <div className="relative">
              <input
                id="soDienThoai"
                type="tel"
                value={form.soDienThoai}
                onChange={handleChange('soDienThoai')}
                required
                placeholder="09xxxxxxxx"
                className="w-full pl-3.5 pr-9 py-2.5 rounded-lg bg-white border border-[#E2E8F0] text-[#0F172A] font-mono text-sm focus:outline-none focus:border-[#1E3A8A] focus:ring-2 focus:ring-[#1E3A8A]/10 transition-colors"
              />
              <Pencil className="w-4 h-4 text-[#1E3A8A]/60 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          {/* Editable: Email */}
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="email"
              className="text-xs font-medium text-[#0F172A]"
            >
              Email
            </label>
            <div className="relative">
              <input
                id="email"
                type="email"
                value={form.email}
                onChange={handleChange('email')}
                required
                placeholder="sinhvien@example.edu.vn"
                className="w-full pl-3.5 pr-9 py-2.5 rounded-lg bg-white border border-[#E2E8F0] text-[#0F172A] text-sm focus:outline-none focus:border-[#1E3A8A] focus:ring-2 focus:ring-[#1E3A8A]/10 transition-colors"
              />
              <Pencil className="w-4 h-4 text-[#1E3A8A]/60 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          {/* Editable: Địa chỉ */}
          <div className="flex flex-col gap-1.5 md:col-span-2 lg:col-span-1">
            <label
              htmlFor="diaChi"
              className="text-xs font-medium text-[#0F172A]"
            >
              Địa chỉ
            </label>
            <div className="relative">
              <input
                id="diaChi"
                type="text"
                value={form.diaChi}
                onChange={handleChange('diaChi')}
                required
                placeholder="Nhập địa chỉ liên hệ"
                className="w-full pl-3.5 pr-9 py-2.5 rounded-lg bg-white border border-[#E2E8F0] text-[#0F172A] text-sm focus:outline-none focus:border-[#1E3A8A] focus:ring-2 focus:ring-[#1E3A8A]/10 transition-colors"
              />
              <Pencil className="w-4 h-4 text-[#1E3A8A]/60 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>
        </div>
      </section>
    </form>
  );
}
