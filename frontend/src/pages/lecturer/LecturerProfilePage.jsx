import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Lock,
  Mail,
  Pencil,
  Phone,
  RotateCcw,
  Save,
  UserCheck,
} from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { useAuth } from '../../context/authContext';
import { calculateAge, getInitials } from '../../utils/formatters';

function buildFormState(hoSo) {
  return {
    ngaySinh: hoSo?.ngaySinh || '',
    gioiTinh: hoSo?.gioiTinh || 'Nam',
    soDienThoai: hoSo?.soDienThoai || '',
    email: hoSo?.email || '',
  };
}

export default function LecturerProfilePage() {
  const { updateHoSo } = useAuth();

  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState(() => buildFormState(null));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const fetchProfile = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await axiosClient.get('/common/profile');
      const hoSo = res.data?.hoSo || null;
      setProfile(hoSo);
      setForm(buildFormState(hoSo));
      if (hoSo) {
        updateHoSo(hoSo);
      }
    } catch (err) {
      setLoadError(
        err.response?.data?.message || 'Không thể tải thông tin hồ sơ giảng viên.'
      );
    } finally {
      setLoading(false);
    }
  }, [updateHoSo]);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  const handleFieldChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errorMsg) setErrorMsg('');
    if (successMsg) setSuccessMsg('');
  };

  const handleReset = () => {
    setForm(buildFormState(profile));
    setErrorMsg('');
    setSuccessMsg('');
  };

  const validateForm = () => {
    if (!form.ngaySinh || !/^\d{4}-\d{2}-\d{2}$/.test(form.ngaySinh.trim())) {
      return 'Vui lòng chọn ngày sinh hợp lệ (YYYY-MM-DD).';
    }
    const [y, m, d] = form.ngaySinh.trim().split('-').map(Number);
    const checkDate = new Date(y, m - 1, d);
    if (
      checkDate.getFullYear() !== y ||
      checkDate.getMonth() !== m - 1 ||
      checkDate.getDate() !== d
    ) {
      return 'Ngày sinh không hợp lệ.';
    }
    if (!form.gioiTinh || !form.gioiTinh.trim()) {
      return 'Vui lòng chọn giới tính.';
    }
    if (!form.soDienThoai || !form.soDienThoai.trim()) {
      return 'Số điện thoại không được để trống.';
    }
    if (!form.email || !form.email.trim()) {
      return 'Email không được để trống.';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      return 'Định dạng email không hợp lệ.';
    }
    return '';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const validationError = validateForm();
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ngaySinh: form.ngaySinh.trim(),
        gioiTinh: form.gioiTinh.trim(),
        soDienThoai: form.soDienThoai.trim(),
        email: form.email.trim(),
      };
      const res = await axiosClient.put('/lecturer/profile', payload);
      const updatedHoSo = res.data?.hoSo;
      if (updatedHoSo) {
        setProfile(updatedHoSo);
        setForm(buildFormState(updatedHoSo));
        updateHoSo(updatedHoSo);
      }
      setSuccessMsg(res.data?.message || 'Cập nhật hồ sơ giảng viên thành công');
    } catch (err) {
      setErrorMsg(
        err.response?.data?.message || 'Không thể cập nhật hồ sơ giảng viên.'
      );
    } finally {
      setSaving(false);
    }
  };

  const age = calculateAge(form.ngaySinh);
  const isDirty =
    profile !== null &&
    (form.ngaySinh !== (profile.ngaySinh || '') ||
      form.gioiTinh !== (profile.gioiTinh || 'Nam') ||
      form.soDienThoai !== (profile.soDienThoai || '') ||
      form.email !== (profile.email || ''));

  if (loading) {
    return (
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-8 flex items-center justify-center gap-3 text-sm text-[#475569]">
        <span className="w-5 h-5 border-2 border-[#1E3A8A] border-t-transparent rounded-full animate-spin" />
        <span>Đang tải hồ sơ giảng viên...</span>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="bg-white border border-red-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 text-red-700">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span className="text-sm font-medium">{loadError}</span>
        </div>
        <button
          type="button"
          onClick={fetchProfile}
          className="px-4 py-2 rounded-lg bg-[#1E3A8A] hover:bg-[#00236F] text-white text-sm font-medium transition-colors cursor-pointer"
        >
          Thử lại
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      {/* Header Section */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold text-[#0F172A] tracking-tight">
            Tổng quan &amp; Hồ sơ giảng viên
          </h1>
          <p className="text-sm text-[#475569]">
            Xem thông tin công tác và cập nhật thông tin liên hệ cá nhân của giảng viên.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={handleReset}
            disabled={saving || !isDirty}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#E2E8F0] bg-white text-[#0F172A] text-sm font-medium hover:bg-[#F8FAFC] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Hủy</span>
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1E3A8A] hover:bg-[#00236F] text-white text-sm font-medium shadow-sm disabled:opacity-60 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Đang lưu...' : 'Lưu thay đổi'}</span>
          </button>
        </div>
      </div>

      {/* Status Alerts */}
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
            className="text-xs text-emerald-700 hover:underline cursor-pointer"
          >
            Đóng
          </button>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="flex items-center gap-2.5 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm font-medium"
        >
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Card 1: Thông tin cơ bản & Học vị */}
      <section className="bg-white border border-[#E2E8F0] rounded-xl shadow-xs p-6 flex flex-col gap-6">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-4">
          <h2 className="text-lg font-semibold text-[#0F172A]">
            1. Thông tin cơ bản &amp; Công tác
          </h2>
          <span className="text-xs font-semibold uppercase tracking-wider text-[#475569]">
            Hồ sơ giảng viên
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Avatar & Summary Box */}
          <div className="lg:col-span-3 flex flex-col items-center text-center p-6 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] gap-3">
            <div className="w-20 h-20 rounded-full bg-[#1E3A8A] text-white flex items-center justify-center text-2xl font-bold shadow-sm">
              {getInitials(profile?.hoTen)}
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-base font-semibold text-[#0F172A]">
                {profile?.hocVi ? `${profile.hocVi} ` : ''}
                {profile?.hoTen || '—'}
              </span>
              <span className="font-mono text-xs text-[#475569]">
                {profile?.maGiangVien || '—'}
              </span>
              {profile?.boMon && (
                <span className="text-xs text-[#1E3A8A] font-medium">
                  Bộ môn {profile.boMon}
                </span>
              )}
            </div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#BFDBFE] text-[#1E3A8A] text-xs font-semibold">
              <UserCheck className="w-3.5 h-3.5" />
              <span>Đang công tác</span>
            </span>
          </div>

          {/* Fields Grid */}
          <div className="lg:col-span-9 grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Mã giảng viên (Read-only) */}
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-[#475569]">
                Mã giảng viên
              </label>
              <div className="relative flex items-center">
                <input
                  type="text"
                  readOnly
                  disabled
                  value={profile?.maGiangVien || ''}
                  className="w-full px-3.5 py-2.5 pr-10 rounded-lg border border-[#E2E8F0] bg-[#F1F5F9] text-[#475569] font-mono text-sm cursor-not-allowed focus:outline-none"
                />
                <Lock className="w-4 h-4 text-[#64748B] absolute right-3 pointer-events-none" />
              </div>
            </div>

            {/* Họ và tên (Read-only) */}
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-[#475569]">
                Họ và tên
              </label>
              <div className="relative flex items-center">
                <input
                  type="text"
                  readOnly
                  disabled
                  value={profile?.hoTen || ''}
                  className="w-full px-3.5 py-2.5 pr-10 rounded-lg border border-[#E2E8F0] bg-[#F1F5F9] text-[#475569] text-sm cursor-not-allowed focus:outline-none"
                />
                <Lock className="w-4 h-4 text-[#64748B] absolute right-3 pointer-events-none" />
              </div>
            </div>

            {/* Học vị (Read-only) */}
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-[#475569]">
                Học hàm / Học vị
              </label>
              <div className="relative flex items-center">
                <input
                  type="text"
                  readOnly
                  disabled
                  value={profile?.hocVi || 'Chưa cập nhật'}
                  className="w-full px-3.5 py-2.5 pr-10 rounded-lg border border-[#E2E8F0] bg-[#F1F5F9] text-[#475569] text-sm cursor-not-allowed focus:outline-none"
                />
                <Lock className="w-4 h-4 text-[#64748B] absolute right-3 pointer-events-none" />
              </div>
            </div>

            {/* Bộ môn (Read-only) */}
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-[#475569]">
                Bộ môn công tác
              </label>
              <div className="relative flex items-center">
                <input
                  type="text"
                  readOnly
                  disabled
                  value={profile?.boMon || 'Chưa cập nhật'}
                  className="w-full px-3.5 py-2.5 pr-10 rounded-lg border border-[#E2E8F0] bg-[#F1F5F9] text-[#475569] text-sm cursor-not-allowed focus:outline-none"
                />
                <Lock className="w-4 h-4 text-[#64748B] absolute right-3 pointer-events-none" />
              </div>
            </div>

            {/* Ngày sinh (Editable) */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="lecturer-dob"
                  className="text-xs font-medium text-[#0F172A]"
                >
                  Ngày sinh
                </label>
                {age !== null && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#EFF6FF] text-[#1E3A8A] text-xs font-semibold tabular-nums">
                    {age} tuổi
                  </span>
                )}
              </div>
              <div className="relative flex items-center">
                <input
                  id="lecturer-dob"
                  type="date"
                  value={form.ngaySinh}
                  onChange={(e) => handleFieldChange('ngaySinh', e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#CBD5E1] bg-white text-[#0F172A] text-sm tabular-nums focus:outline-none focus:border-[#1E3A8A] focus:ring-2 focus:ring-[#1E3A8A]/15 transition-colors"
                />
              </div>
            </div>

            {/* Giới tính (Editable) */}
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="lecturer-gender"
                className="text-xs font-medium text-[#0F172A]"
              >
                Giới tính
              </label>
              <div className="relative flex items-center">
                <select
                  id="lecturer-gender"
                  value={form.gioiTinh}
                  onChange={(e) => handleFieldChange('gioiTinh', e.target.value)}
                  className="w-full px-3.5 py-2.5 pr-10 rounded-lg border border-[#CBD5E1] bg-white text-[#0F172A] text-sm focus:outline-none focus:border-[#1E3A8A] focus:ring-2 focus:ring-[#1E3A8A]/15 transition-colors"
                >
                  <option value="Nam">Nam</option>
                  <option value="Nữ">Nữ</option>
                  <option value="Khác">Khác</option>
                </select>
                <Pencil className="w-4 h-4 text-[#1E3A8A] absolute right-8 pointer-events-none opacity-60" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Card 2: Thông tin liên hệ */}
      <section className="bg-white border border-[#E2E8F0] rounded-xl shadow-xs p-6 flex flex-col gap-5">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-4">
          <h2 className="text-lg font-semibold text-[#0F172A]">
            2. Thông tin liên hệ cá nhân
          </h2>
          <span className="text-xs font-semibold uppercase tracking-wider text-[#475569]">
            Có thể chỉnh sửa
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Số điện thoại */}
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="lecturer-phone"
              className="text-xs font-medium text-[#0F172A]"
            >
              Số điện thoại
            </label>
            <div className="relative flex items-center">
              <Phone className="w-4 h-4 text-[#64748B] absolute left-3.5 pointer-events-none" />
              <input
                id="lecturer-phone"
                type="tel"
                value={form.soDienThoai}
                onChange={(e) => handleFieldChange('soDienThoai', e.target.value)}
                placeholder="Nhập số điện thoại liên hệ"
                className="w-full pl-10 pr-10 py-2.5 rounded-lg border border-[#CBD5E1] bg-white text-[#0F172A] font-mono text-sm focus:outline-none focus:border-[#1E3A8A] focus:ring-2 focus:ring-[#1E3A8A]/15 transition-colors"
              />
              <Pencil className="w-4 h-4 text-[#1E3A8A] absolute right-3 pointer-events-none opacity-70" />
            </div>
          </div>

          {/* Email */}
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="lecturer-email"
              className="text-xs font-medium text-[#0F172A]"
            >
              Email liên hệ
            </label>
            <div className="relative flex items-center">
              <Mail className="w-4 h-4 text-[#64748B] absolute left-3.5 pointer-events-none" />
              <input
                id="lecturer-email"
                type="email"
                value={form.email}
                onChange={(e) => handleFieldChange('email', e.target.value)}
                placeholder="Nhập email giảng viên"
                className="w-full pl-10 pr-10 py-2.5 rounded-lg border border-[#CBD5E1] bg-white text-[#0F172A] text-sm focus:outline-none focus:border-[#1E3A8A] focus:ring-2 focus:ring-[#1E3A8A]/15 transition-colors"
              />
              <Pencil className="w-4 h-4 text-[#1E3A8A] absolute right-3 pointer-events-none opacity-70" />
            </div>
          </div>
        </div>
      </section>
    </form>
  );
}
