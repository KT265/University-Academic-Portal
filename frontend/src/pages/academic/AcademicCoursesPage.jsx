import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CalendarPlus,
  CheckCircle2,
  Edit3,
  GitBranch,
  Layers,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import ConfirmModal from '../../components/common/ConfirmModal';

function getOfferingStatusBadge(trangThai) {
  if (trangThai === 'DangMo') {
    return {
      label: 'Đang mở',
      classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    };
  }
  return {
    label: 'Đã kết thúc',
    classes: 'bg-slate-100 text-slate-700 border-slate-200',
  };
}

function getSectionStatusBadge(trangThai) {
  switch (trangThai) {
    case 'DangMo':
      return {
        label: 'Đang mở',
        classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      };
    case 'DaDay':
      return {
        label: 'Đã đầy',
        classes: 'bg-amber-50 text-amber-800 border-amber-200',
      };
    case 'DaKetThuc':
      return {
        label: 'Đã kết thúc',
        classes: 'bg-slate-100 text-slate-700 border-slate-200',
      };
    default:
      return {
        label: trangThai || '—',
        classes: 'bg-slate-100 text-slate-700 border-slate-200',
      };
  }
}

export default function AcademicCoursesPage() {
  const [activeTab, setActiveTab] = useState('courses'); // 'courses' | 'offerings' | 'sections'

  const [courses, setCourses] = useState([]);
  const [semesters, setSemesters] = useState([]);
  const [offerings, setOfferings] = useState([]);
  const [sections, setSections] = useState([]);
  const [lecturers, setLecturers] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Filters
  const [courseSearch, setCourseSearch] = useState('');
  const [offeringSemFilter, setOfferingSemFilter] = useState('');
  const [sectionSemFilter, setSectionSemFilter] = useState('');
  const [sectionOfferingFilter, setSectionOfferingFilter] = useState('');

  // Course CRUD modal
  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [courseModalMode, setCourseModalMode] = useState('create');
  const [courseForm, setCourseForm] = useState({ maMonHoc: '', tenMonHoc: '', moTa: '' });
  const [courseFormErr, setCourseFormErr] = useState('');
  const [savingCourse, setSavingCourse] = useState(false);

  // Prerequisites modal
  const [prereqCourse, setPrereqCourse] = useState(null);
  const [prereqTargetId, setPrereqTargetId] = useState('');
  const [prereqErr, setPrereqErr] = useState('');
  const [savingPrereq, setSavingPrereq] = useState(false);

  // Semester quick modal
  const [semesterModalOpen, setSemesterModalOpen] = useState(false);
  const [semesterForm, setSemesterForm] = useState({
    maHocKy: '',
    tenHocKy: '',
    namHoc: '',
    ngayBatDau: '',
    ngayKetThuc: '',
  });
  const [semesterFormErr, setSemesterFormErr] = useState('');
  const [savingSemester, setSavingSemester] = useState(false);

  // Offering CRUD modal
  const [offeringModalOpen, setOfferingModalOpen] = useState(false);
  const [offeringModalMode, setOfferingModalMode] = useState('create');
  const [offeringForm, setOfferingForm] = useState({
    maHocPhan: '',
    maMonHoc: '',
    maHocKy: '',
    soTinChi: '3',
    trangThai: 'DangMo',
  });
  const [offeringFormErr, setOfferingFormErr] = useState('');
  const [savingOffering, setSavingOffering] = useState(false);

  // Section CRUD modal
  const [sectionModalOpen, setSectionModalOpen] = useState(false);
  const [sectionModalMode, setSectionModalMode] = useState('create');
  const [sectionForm, setSectionForm] = useState({
    maLopHocPhan: '',
    maHocPhan: '',
    maGiangVien: '',
    siSoToiDa: '50',
    siSoHienTai: 0,
    trangThai: 'DangMo',
  });
  const [sectionFormErr, setSectionFormErr] = useState('');
  const [sectionConflict, setSectionConflict] = useState(null);
  const [savingSection, setSavingSection] = useState(false);

  // Delete Confirm
  const [deleteTarget, setDeleteTarget] = useState(null); // { type: 'course'|'offering'|'section', id, label }
  const [deleting, setDeleting] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [cRes, sRes, oRes, secRes, lRes] = await Promise.all([
        axiosClient.get('/academic/courses'),
        axiosClient.get('/academic/semesters'),
        axiosClient.get('/academic/offerings'),
        axiosClient.get('/academic/sections'),
        axiosClient.get('/academic/lecturers'),
      ]);
      const loadedCourses = Array.isArray(cRes.data?.courses) ? cRes.data.courses : [];
      setCourses(loadedCourses);
      setSemesters(Array.isArray(sRes.data?.semesters) ? sRes.data.semesters : []);
      setOfferings(Array.isArray(oRes.data?.offerings) ? oRes.data.offerings : []);
      setSections(Array.isArray(secRes.data?.sections) ? secRes.data.sections : []);
      setLecturers(Array.isArray(lRes.data?.lecturers) ? lRes.data.lecturers : []);
      setPrereqCourse((prev) =>
        prev ? loadedCourses.find((c) => c.maMonHoc === prev.maMonHoc) || null : null
      );
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể tải dữ liệu môn học & lớp học phần.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const filteredCourses = useMemo(() => {
    const q = courseSearch.trim().toLowerCase();
    return courses.filter(
      (c) =>
        !q ||
        String(c.maMonHoc || '').toLowerCase().includes(q) ||
        String(c.tenMonHoc || '').toLowerCase().includes(q)
    );
  }, [courses, courseSearch]);

  const filteredOfferings = useMemo(() => {
    return offerings.filter(
      (hp) => !offeringSemFilter || hp.maHocKy === offeringSemFilter
    );
  }, [offerings, offeringSemFilter]);

  const filteredSections = useMemo(() => {
    return sections.filter((lhp) => {
      const matchSem = !sectionSemFilter || lhp.maHocKy === sectionSemFilter;
      const matchOff = !sectionOfferingFilter || lhp.maHocPhan === sectionOfferingFilter;
      return matchSem && matchOff;
    });
  }, [sections, sectionSemFilter, sectionOfferingFilter]);

  // Escape handler for open modals
  useEffect(() => {
    const anyOpen =
      courseModalOpen ||
      Boolean(prereqCourse) ||
      semesterModalOpen ||
      offeringModalOpen ||
      sectionModalOpen;
    if (!anyOpen) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      if (courseModalOpen && !savingCourse) setCourseModalOpen(false);
      if (prereqCourse && !savingPrereq) setPrereqCourse(null);
      if (semesterModalOpen && !savingSemester) setSemesterModalOpen(false);
      if (offeringModalOpen && !savingOffering) setOfferingModalOpen(false);
      if (sectionModalOpen && !savingSection) setSectionModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    courseModalOpen,
    savingCourse,
    prereqCourse,
    savingPrereq,
    semesterModalOpen,
    savingSemester,
    offeringModalOpen,
    savingOffering,
    sectionModalOpen,
    savingSection,
  ]);

  // Course handlers
  const openCreateCourse = () => {
    setCourseModalMode('create');
    setCourseForm({ maMonHoc: '', tenMonHoc: '', moTa: '' });
    setCourseFormErr('');
    setCourseModalOpen(true);
  };

  const openEditCourse = (c) => {
    setCourseModalMode('edit');
    setCourseForm({
      maMonHoc: c.maMonHoc || '',
      tenMonHoc: c.tenMonHoc || '',
      moTa: c.moTa || '',
    });
    setCourseFormErr('');
    setCourseModalOpen(true);
  };

  const handleSaveCourse = async (e) => {
    e.preventDefault();
    setCourseFormErr('');
    setSuccessMsg('');
    const maMonHoc = courseForm.maMonHoc.trim();
    const tenMonHoc = courseForm.tenMonHoc.trim();
    if (courseModalMode === 'create' && !maMonHoc) {
      setCourseFormErr('Vui lòng nhập Mã môn học.');
      return;
    }
    if (!tenMonHoc) {
      setCourseFormErr('Vui lòng nhập Tên môn học.');
      return;
    }
    setSavingCourse(true);
    try {
      if (courseModalMode === 'create') {
        const res = await axiosClient.post('/academic/courses', {
          maMonHoc,
          tenMonHoc,
          moTa: courseForm.moTa.trim() || null,
        });
        setSuccessMsg(res.data?.message || `Đã tạo môn học ${maMonHoc}.`);
      } else {
        const res = await axiosClient.put(
          `/academic/courses/${encodeURIComponent(maMonHoc)}`,
          {
            tenMonHoc,
            moTa: courseForm.moTa.trim() || null,
          }
        );
        setSuccessMsg(res.data?.message || `Đã cập nhật môn học ${maMonHoc}.`);
      }
      setCourseModalOpen(false);
      await loadAll();
    } catch (err) {
      setCourseFormErr(err.response?.data?.message || 'Không thể lưu môn học.');
    } finally {
      setSavingCourse(false);
    }
  };

  // Prerequisite handlers
  const openPrereqModal = (course) => {
    setPrereqCourse(course);
    setPrereqTargetId('');
    setPrereqErr('');
  };

  const handleAddPrereq = async (e) => {
    e.preventDefault();
    if (!prereqCourse) return;
    if (!prereqTargetId) {
      setPrereqErr('Vui lòng chọn môn học tiên quyết.');
      return;
    }
    setPrereqErr('');
    setSavingPrereq(true);
    try {
      const res = await axiosClient.post(
        `/academic/courses/${encodeURIComponent(prereqCourse.maMonHoc)}/prerequisites`,
        { maMonTienQuyet: prereqTargetId }
      );
      setSuccessMsg(res.data?.message || 'Thêm môn tiên quyết thành công.');
      setPrereqTargetId('');
      await loadAll();
    } catch (err) {
      setPrereqErr(err.response?.data?.message || 'Không thể thêm môn tiên quyết.');
    } finally {
      setSavingPrereq(false);
    }
  };

  const handleRemovePrereq = async (maMonHoc, maMonTienQuyet) => {
    setPrereqErr('');
    setSavingPrereq(true);
    try {
      const res = await axiosClient.delete(
        `/academic/courses/${encodeURIComponent(maMonHoc)}/prerequisites/${encodeURIComponent(maMonTienQuyet)}`
      );
      setSuccessMsg(res.data?.message || 'Xóa môn tiên quyết thành công.');
      await loadAll();
    } catch (err) {
      setPrereqErr(err.response?.data?.message || 'Không thể xóa môn tiên quyết.');
    } finally {
      setSavingPrereq(false);
    }
  };

  // Semester quick-add handler
  const handleSaveSemester = async (e) => {
    e.preventDefault();
    setSemesterFormErr('');
    setSuccessMsg('');
    if (
      !semesterForm.maHocKy.trim() ||
      !semesterForm.tenHocKy.trim() ||
      !semesterForm.namHoc.trim() ||
      !semesterForm.ngayBatDau ||
      !semesterForm.ngayKetThuc
    ) {
      setSemesterFormErr('Vui lòng điền đầy đủ thông tin học kỳ.');
      return;
    }
    if (semesterForm.ngayBatDau >= semesterForm.ngayKetThuc) {
      setSemesterFormErr('Ngày bắt đầu phải nhỏ hơn ngày kết thúc.');
      return;
    }
    setSavingSemester(true);
    try {
      const res = await axiosClient.post('/academic/semesters', {
        maHocKy: semesterForm.maHocKy.trim(),
        tenHocKy: semesterForm.tenHocKy.trim(),
        namHoc: semesterForm.namHoc.trim(),
        ngayBatDau: semesterForm.ngayBatDau,
        ngayKetThuc: semesterForm.ngayKetThuc,
      });
      setSuccessMsg(res.data?.message || 'Tạo học kỳ thành công.');
      setSemesterModalOpen(false);
      setSemesterForm({
        maHocKy: '',
        tenHocKy: '',
        namHoc: '',
        ngayBatDau: '',
        ngayKetThuc: '',
      });
      await loadAll();
    } catch (err) {
      setSemesterFormErr(err.response?.data?.message || 'Không thể tạo học kỳ.');
    } finally {
      setSavingSemester(false);
    }
  };

  // Offering handlers
  const openCreateOffering = () => {
    setOfferingModalMode('create');
    setOfferingForm({
      maHocPhan: '',
      maMonHoc: courses[0]?.maMonHoc || '',
      maHocKy: offeringSemFilter || semesters[0]?.maHocKy || '',
      soTinChi: '3',
      trangThai: 'DangMo',
    });
    setOfferingFormErr('');
    setOfferingModalOpen(true);
  };

  const openEditOffering = (hp) => {
    setOfferingModalMode('edit');
    setOfferingForm({
      maHocPhan: hp.maHocPhan || '',
      maMonHoc: hp.maMonHoc || '',
      maHocKy: hp.maHocKy || '',
      soTinChi: String(hp.soTinChi ?? 3),
      trangThai: hp.trangThai || 'DangMo',
    });
    setOfferingFormErr('');
    setOfferingModalOpen(true);
  };

  const handleSaveOffering = async (e) => {
    e.preventDefault();
    setOfferingFormErr('');
    setSuccessMsg('');
    const maHocPhan = offeringForm.maHocPhan.trim();
    const soTinChiNum = Number(offeringForm.soTinChi);
    if (offeringModalMode === 'create' && !maHocPhan) {
      setOfferingFormErr('Vui lòng nhập Mã học phần.');
      return;
    }
    if (!offeringForm.maMonHoc || !offeringForm.maHocKy) {
      setOfferingFormErr('Vui lòng chọn Môn học và Học kỳ.');
      return;
    }
    if (!Number.isInteger(soTinChiNum) || soTinChiNum <= 0) {
      setOfferingFormErr('Số tín chỉ phải là số nguyên dương.');
      return;
    }
    setSavingOffering(true);
    try {
      const payload = {
        maMonHoc: offeringForm.maMonHoc,
        maHocKy: offeringForm.maHocKy,
        soTinChi: soTinChiNum,
        trangThai: offeringForm.trangThai,
      };
      if (offeringModalMode === 'create') {
        const res = await axiosClient.post('/academic/offerings', {
          maHocPhan,
          ...payload,
        });
        setSuccessMsg(res.data?.message || `Đã mở học phần ${maHocPhan}.`);
      } else {
        const res = await axiosClient.put(
          `/academic/offerings/${encodeURIComponent(maHocPhan)}`,
          payload
        );
        setSuccessMsg(res.data?.message || `Đã cập nhật học phần ${maHocPhan}.`);
      }
      setOfferingModalOpen(false);
      await loadAll();
    } catch (err) {
      setOfferingFormErr(err.response?.data?.message || 'Không thể lưu học phần.');
    } finally {
      setSavingOffering(false);
    }
  };

  // Section handlers
  const openCreateSection = () => {
    setSectionModalMode('create');
    setSectionForm({
      maLopHocPhan: '',
      maHocPhan: sectionOfferingFilter || offerings[0]?.maHocPhan || '',
      maGiangVien: '',
      siSoToiDa: '50',
      siSoHienTai: 0,
      trangThai: 'DangMo',
    });
    setSectionFormErr('');
    setSectionConflict(null);
    setSectionModalOpen(true);
  };

  const openEditSection = (lhp) => {
    setSectionModalMode('edit');
    setSectionForm({
      maLopHocPhan: lhp.maLopHocPhan || '',
      maHocPhan: lhp.maHocPhan || '',
      maGiangVien: lhp.maGiangVien || '',
      siSoToiDa: String(lhp.siSoToiDa ?? 50),
      siSoHienTai: Number(lhp.siSoHienTai ?? 0),
      trangThai: lhp.trangThai || 'DangMo',
    });
    setSectionFormErr('');
    setSectionConflict(null);
    setSectionModalOpen(true);
  };

  const handleSaveSection = async (e) => {
    e.preventDefault();
    setSectionFormErr('');
    setSectionConflict(null);
    setSuccessMsg('');
    const maLopHocPhan = sectionForm.maLopHocPhan.trim();
    const siSoToiDaNum = Number(sectionForm.siSoToiDa);
    if (sectionModalMode === 'create' && !maLopHocPhan) {
      setSectionFormErr('Vui lòng nhập Mã lớp học phần.');
      return;
    }
    if (!sectionForm.maHocPhan) {
      setSectionFormErr('Vui lòng chọn Học phần.');
      return;
    }
    if (!Number.isInteger(siSoToiDaNum) || siSoToiDaNum <= 0) {
      setSectionFormErr('Sĩ số tối đa phải là số nguyên dương.');
      return;
    }
    setSavingSection(true);
    try {
      const payload = {
        maHocPhan: sectionForm.maHocPhan,
        maGiangVien: sectionForm.maGiangVien || null,
        siSoToiDa: siSoToiDaNum,
        trangThai: sectionForm.trangThai,
      };
      if (sectionModalMode === 'create') {
        const res = await axiosClient.post('/academic/sections', {
          maLopHocPhan,
          ...payload,
        });
        setSuccessMsg(res.data?.message || `Đã tạo lớp học phần ${maLopHocPhan}.`);
      } else {
        const res = await axiosClient.put(
          `/academic/sections/${encodeURIComponent(maLopHocPhan)}`,
          payload
        );
        setSuccessMsg(res.data?.message || `Đã cập nhật lớp học phần ${maLopHocPhan}.`);
      }
      setSectionModalOpen(false);
      await loadAll();
    } catch (err) {
      setSectionFormErr(err.response?.data?.message || 'Không thể lưu lớp học phần.');
      if (err.response?.data?.conflict) {
        setSectionConflict(err.response.data.conflict);
      }
    } finally {
      setSavingSection(false);
    }
  };

  // Delete handler
  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError('');
    setSuccessMsg('');
    try {
      let url = '';
      if (deleteTarget.type === 'course') {
        url = `/academic/courses/${encodeURIComponent(deleteTarget.id)}`;
      } else if (deleteTarget.type === 'offering') {
        url = `/academic/offerings/${encodeURIComponent(deleteTarget.id)}`;
      } else {
        url = `/academic/sections/${encodeURIComponent(deleteTarget.id)}`;
      }
      const res = await axiosClient.delete(url);
      setSuccessMsg(res.data?.message || `Đã xóa ${deleteTarget.label}.`);
      setDeleteTarget(null);
      await loadAll();
    } catch (err) {
      setError(err.response?.data?.message || `Không thể xóa ${deleteTarget.label}.`);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & KPI Row */}
      <div className="flex flex-col xl:flex-row xl:items-start xl:justify-between gap-5">
        <div>
          <h1 className="text-2xl font-semibold text-[#0F172A] tracking-tight">
            Môn học, Học phần &amp; Lớp học phần
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Quản lý danh mục môn học, điều kiện tiên quyết, học phần mở theo kỳ và phân công giảng viên.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 shrink-0">
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 min-w-[175px] flex items-center justify-between gap-3">
            <div>
              <span className="text-xs font-medium text-[#475569]">Danh mục môn học</span>
              <div className="text-2xl font-semibold text-[#0F172A] font-mono tabular-nums mt-1">
                {courses.length}
              </div>
              <span className="text-[11px] text-[#64748B]">Môn học đào tạo</span>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[#EFF6FF] text-[#1E3A8A] flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 min-w-[175px] flex items-center justify-between gap-3">
            <div>
              <span className="text-xs font-medium text-[#475569]">Học phần theo kỳ</span>
              <div className="text-2xl font-semibold text-[#1E3A8A] font-mono tabular-nums mt-1">
                {offerings.length}
              </div>
              <span className="text-[11px] text-[#64748B]">
                {offerings.filter((o) => o.trangThai === 'DangMo').length} đang mở
              </span>
            </div>
            <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 min-w-[175px] flex items-center justify-between gap-3">
            <div>
              <span className="text-xs font-medium text-[#475569]">Lớp học phần</span>
              <div className="text-2xl font-semibold text-[#0F172A] font-mono tabular-nums mt-1">
                {sections.length}
              </div>
              <span className="text-[11px] text-[#64748B]">
                {sections.filter((s) => s.maGiangVien).length} đã phân công GV
              </span>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[#F1F5F9] text-[#334155] flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm font-medium"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError('')}
            aria-label="Đóng thông báo lỗi"
            className="text-red-500 hover:text-red-700 p-1 cursor-pointer"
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
            aria-label="Đóng thông báo"
            className="text-emerald-600 hover:text-emerald-800 p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Card with 3 Tabs */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="flex flex-wrap items-center justify-between border-b border-[#E2E8F0] px-4 gap-4">
          <div className="flex items-center gap-6 overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab('courses')}
              className={`relative h-[46px] inline-flex items-center gap-2 text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === 'courses'
                  ? 'text-[#1E3A8A]'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <BookOpen className="w-4 h-4" />
              <span>Danh mục Môn học</span>
              {activeTab === 'courses' && (
                <span className="absolute left-0 right-0 bottom-0 h-[2px] bg-[#1E3A8A]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('offerings')}
              className={`relative h-[46px] inline-flex items-center gap-2 text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === 'offerings'
                  ? 'text-[#1E3A8A]'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <Layers className="w-4 h-4" />
              <span>Mở Học phần theo kỳ</span>
              {activeTab === 'offerings' && (
                <span className="absolute left-0 right-0 bottom-0 h-[2px] bg-[#1E3A8A]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('sections')}
              className={`relative h-[46px] inline-flex items-center gap-2 text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === 'sections'
                  ? 'text-[#1E3A8A]'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Lớp học phần &amp; Phân công GV</span>
              {activeTab === 'sections' && (
                <span className="absolute left-0 right-0 bottom-0 h-[2px] bg-[#1E3A8A]" />
              )}
            </button>
          </div>
        </div>

        {loading ? (
          <div className="py-16 flex items-center justify-center gap-3 text-[#475569]">
            <div className="w-6 h-6 border-2 border-[#1E3A8A] border-t-transparent rounded-full animate-spin" />
            <span className="text-sm font-medium">Đang tải dữ liệu...</span>
          </div>
        ) : activeTab === 'courses' ? (
          /* TAB 1: MONHOC & MONTIENQUYET */
          <div>
            <div className="p-4 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={courseSearch}
                  onChange={(e) => setCourseSearch(e.target.value)}
                  placeholder="Tìm kiếm theo Mã môn học hoặc Tên môn..."
                  className="w-full bg-white border border-[#E2E8F0] text-[#0F172A] placeholder:text-[#64748B] text-sm rounded-lg pl-9 pr-3 py-2 focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>

              <button
                type="button"
                onClick={openCreateCourse}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#1E3A8A] hover:bg-[#00236F] text-white text-sm font-medium transition-colors cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Thêm môn học mới</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                      Mã môn
                    </th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider min-w-[200px]">
                      Tên môn học
                    </th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider min-w-[220px]">
                      Mô tả
                    </th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider min-w-[220px]">
                      Môn tiên quyết
                    </th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-right whitespace-nowrap">
                      Thao tác
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] bg-white">
                  {filteredCourses.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-sm text-[#64748B]">
                        Không có môn học nào phù hợp.
                      </td>
                    </tr>
                  ) : (
                    filteredCourses.map((c) => (
                      <tr key={c.maMonHoc} className="hover:bg-[#F8FAFC] transition-colors">
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span className="font-mono text-xs font-semibold text-[#1E3A8A] bg-[#EFF6FF] px-2 py-1 rounded">
                            {c.maMonHoc}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-sm font-semibold text-[#0F172A]">
                          {c.tenMonHoc}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[#475569]">
                          {c.moTa || <span className="text-[#94A3B8]">—</span>}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {Array.isArray(c.tienQuyet) && c.tienQuyet.length > 0 ? (
                              c.tienQuyet.map((pr) => (
                                <span
                                  key={pr.maMonTienQuyet}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 font-mono text-xs font-medium"
                                  title={pr.tenMonHoc}
                                >
                                  {pr.maMonTienQuyet}
                                </span>
                              ))
                            ) : (
                              <span className="text-xs text-[#94A3B8]">Không có</span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openPrereqModal(c)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#EFF6FF] text-[#1E3A8A] hover:bg-[#DBEAFE] text-xs font-semibold transition-colors cursor-pointer"
                            >
                              <GitBranch className="w-3.5 h-3.5" />
                              <span>Tiên quyết</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditCourse(c)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-white border border-[#E2E8F0] text-[#334155] hover:bg-[#F1F5F9] text-xs font-semibold transition-colors cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Sửa</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDeleteTarget({
                                  type: 'course',
                                  id: c.maMonHoc,
                                  label: `môn học ${c.maMonHoc}`,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-red-50 border border-red-200 text-red-700 hover:bg-red-100 text-xs font-semibold transition-colors cursor-pointer"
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
          </div>
        ) : activeTab === 'offerings' ? (
          /* TAB 2: HOCPHAN */
          <div>
            <div className="p-4 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <select
                  aria-label="Lọc học phần theo học kỳ"
                  value={offeringSemFilter}
                  onChange={(e) => setOfferingSemFilter(e.target.value)}
                  className="sm:w-64 bg-white border border-[#E2E8F0] text-[#0F172A] text-sm font-medium rounded-lg px-3 py-2 focus:outline-none focus:border-[#1E3A8A] cursor-pointer"
                >
                  <option value="">Tất cả học kỳ</option>
                  {semesters.map((hk) => (
                    <option key={hk.maHocKy} value={hk.maHocKy}>
                      {hk.tenHocKy} ({hk.namHoc}) {hk.laHocKyHienTai ? '• Hiện tại' : ''}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => {
                    setSemesterFormErr('');
                    setSemesterModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-[#E2E8F0] text-[#334155] hover:bg-[#F1F5F9] text-xs font-semibold transition-colors cursor-pointer"
                >
                  <CalendarPlus className="w-4 h-4 text-[#1E3A8A]" />
                  <span>Thêm học kỳ</span>
                </button>
              </div>

              <button
                type="button"
                onClick={openCreateOffering}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#1E3A8A] hover:bg-[#00236F] text-white text-sm font-medium transition-colors cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Mở học phần mới</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                      Mã học phần
                    </th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider min-w-[200px]">
                      Môn học
                    </th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                      Học kỳ
                    </th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-center whitespace-nowrap">
                      Số tín chỉ
                    </th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                      Trạng thái
                    </th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-right whitespace-nowrap">
                      Thao tác
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] bg-white">
                  {filteredOfferings.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-sm text-[#64748B]">
                        Chưa có học phần nào trong bộ lọc này.
                      </td>
                    </tr>
                  ) : (
                    filteredOfferings.map((hp) => {
                      const badge = getOfferingStatusBadge(hp.trangThai);
                      return (
                        <tr key={hp.maHocPhan} className="hover:bg-[#F8FAFC] transition-colors">
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <span className="font-mono text-xs font-semibold text-[#1E3A8A] bg-[#EFF6FF] px-2 py-1 rounded">
                              {hp.maHocPhan}
                            </span>
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="text-sm font-semibold text-[#0F172A]">
                              {hp.tenMonHoc}
                            </div>
                            <div className="font-mono text-xs text-[#64748B]">
                              {hp.maMonHoc}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-sm text-[#334155] whitespace-nowrap">
                            {hp.tenHocKy} ({hp.namHoc})
                          </td>
                          <td className="px-4 py-3.5 text-center font-mono text-sm font-semibold text-[#0F172A] tabular-nums">
                            {hp.soTinChi}
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-xs font-semibold ${badge.classes}`}
                            >
                              {badge.label}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditOffering(hp)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-white border border-[#E2E8F0] text-[#334155] hover:bg-[#F1F5F9] text-xs font-semibold transition-colors cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>Sửa</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setDeleteTarget({
                                    type: 'offering',
                                    id: hp.maHocPhan,
                                    label: `học phần ${hp.maHocPhan}`,
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-red-50 border border-red-200 text-red-700 hover:bg-red-100 text-xs font-semibold transition-colors cursor-pointer"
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
          </div>
        ) : (
          /* TAB 3: LOPHOCPHAN */
          <div>
            <div className="p-4 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
                <select
                  aria-label="Lọc lớp học phần theo học kỳ"
                  value={sectionSemFilter}
                  onChange={(e) => setSectionSemFilter(e.target.value)}
                  className="sm:w-56 bg-white border border-[#E2E8F0] text-[#0F172A] text-sm font-medium rounded-lg px-3 py-2 focus:outline-none focus:border-[#1E3A8A] cursor-pointer"
                >
                  <option value="">Tất cả học kỳ</option>
                  {semesters.map((hk) => (
                    <option key={hk.maHocKy} value={hk.maHocKy}>
                      {hk.tenHocKy} ({hk.namHoc})
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Lọc lớp học phần theo học phần"
                  value={sectionOfferingFilter}
                  onChange={(e) => setSectionOfferingFilter(e.target.value)}
                  className="sm:w-64 bg-white border border-[#E2E8F0] text-[#0F172A] text-sm font-medium rounded-lg px-3 py-2 focus:outline-none focus:border-[#1E3A8A] cursor-pointer"
                >
                  <option value="">Tất cả học phần</option>
                  {offerings.map((hp) => (
                    <option key={hp.maHocPhan} value={hp.maHocPhan}>
                      {hp.maHocPhan} — {hp.tenMonHoc}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={openCreateSection}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#1E3A8A] hover:bg-[#00236F] text-white text-sm font-medium transition-colors cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Tạo lớp học phần</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                      Mã LHP
                    </th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider min-w-[190px]">
                      Học phần
                    </th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-center whitespace-nowrap">
                      TC
                    </th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                      Học kỳ
                    </th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider min-w-[170px]">
                      Giảng viên phụ trách
                    </th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-center whitespace-nowrap">
                      Sĩ số
                    </th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                      Trạng thái
                    </th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-right whitespace-nowrap">
                      Thao tác
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] bg-white">
                  {filteredSections.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-sm text-[#64748B]">
                        Không có lớp học phần phù hợp.
                      </td>
                    </tr>
                  ) : (
                    filteredSections.map((lhp) => {
                      const badge = getSectionStatusBadge(lhp.trangThai);
                      return (
                        <tr key={lhp.maLopHocPhan} className="hover:bg-[#F8FAFC] transition-colors">
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <span className="font-mono text-xs font-semibold text-[#1E3A8A] bg-[#EFF6FF] px-2 py-1 rounded">
                              {lhp.maLopHocPhan}
                            </span>
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="text-sm font-semibold text-[#0F172A]">
                              {lhp.tenMonHoc}
                            </div>
                            <div className="font-mono text-xs text-[#64748B]">
                              {lhp.maHocPhan} ({lhp.maMonHoc})
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-center font-mono text-sm text-[#0F172A] tabular-nums">
                            {lhp.soTinChi}
                          </td>
                          <td className="px-4 py-3.5 text-xs text-[#475569] whitespace-nowrap">
                            {lhp.tenHocKy} ({lhp.namHoc})
                          </td>
                          <td className="px-4 py-3.5 text-sm text-[#334155]">
                            {lhp.tenGiangVien ? (
                              <div>
                                <div className="font-medium">{lhp.tenGiangVien}</div>
                                <div className="font-mono text-[11px] text-[#64748B]">
                                  {lhp.maGiangVien}
                                </div>
                              </div>
                            ) : (
                              <span className="text-xs text-amber-700 font-medium">
                                Chưa phân công
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-center font-mono text-sm font-semibold text-[#0F172A] tabular-nums whitespace-nowrap">
                            {lhp.siSoHienTai} / {lhp.siSoToiDa}
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-xs font-semibold ${badge.classes}`}
                            >
                              {badge.label}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditSection(lhp)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-white border border-[#E2E8F0] text-[#334155] hover:bg-[#F1F5F9] text-xs font-semibold transition-colors cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>Sửa / Phân công</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setDeleteTarget({
                                    type: 'section',
                                    id: lhp.maLopHocPhan,
                                    label: `lớp học phần ${lhp.maLopHocPhan}`,
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-red-50 border border-red-200 text-red-700 hover:bg-red-100 text-xs font-semibold transition-colors cursor-pointer"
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
          </div>
        )}
      </div>

      {/* Course Create/Edit Modal */}
      {courseModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/40"
          role="dialog"
          aria-modal="true"
          aria-labelledby="course-modal-title"
        >
          <div className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-lg shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E8F0]">
              <h3 id="course-modal-title" className="text-[16px] font-semibold text-[#0F172A]">
                {courseModalMode === 'create'
                  ? 'Thêm môn học mới'
                  : `Cập nhật môn học (${courseForm.maMonHoc})`}
              </h3>
              <button
                type="button"
                onClick={() => !savingCourse && setCourseModalOpen(false)}
                aria-label="Đóng"
                className="p-1 rounded-md text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveCourse} className="p-5 space-y-4">
              {courseFormErr && (
                <div
                  role="alert"
                  className="flex items-center gap-2 px-3 py-2.5 rounded-md bg-red-50 border border-red-200 text-red-700 text-xs font-medium"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{courseFormErr}</span>
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Mã môn học <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  value={courseForm.maMonHoc}
                  onChange={(e) =>
                    setCourseForm((prev) => ({ ...prev, maMonHoc: e.target.value }))
                  }
                  disabled={courseModalMode === 'edit'}
                  placeholder="VD: IT4010"
                  className="w-full px-3 py-2 text-sm font-mono border border-[#E2E8F0] rounded-md disabled:bg-[#F1F5F9] focus:outline-none focus:border-[#1E3A8A]"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Tên môn học <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  value={courseForm.tenMonHoc}
                  onChange={(e) =>
                    setCourseForm((prev) => ({ ...prev, tenMonHoc: e.target.value }))
                  }
                  placeholder="Tên môn học..."
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#1E3A8A]"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">Mô tả</label>
                <textarea
                  rows={3}
                  value={courseForm.moTa}
                  onChange={(e) =>
                    setCourseForm((prev) => ({ ...prev, moTa: e.target.value }))
                  }
                  placeholder="Mô tả nội dung môn học..."
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>
              <div className="pt-3 border-t border-[#E2E8F0] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => !savingCourse && setCourseModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-[#334155] bg-white border border-[#E2E8F0] rounded-md hover:bg-[#F1F5F9] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingCourse}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#1E3A8A] hover:bg-[#00236F] rounded-md disabled:opacity-60 cursor-pointer"
                >
                  {savingCourse ? 'Đang lưu...' : 'Lưu môn học'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Prerequisite Management Modal */}
      {prereqCourse && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/40"
          role="dialog"
          aria-modal="true"
          aria-labelledby="prereq-modal-title"
        >
          <div className="w-full max-w-lg bg-white border border-[#E2E8F0] rounded-lg shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E8F0]">
              <div>
                <h3 id="prereq-modal-title" className="text-[16px] font-semibold text-[#0F172A]">
                  Thiết lập môn tiên quyết
                </h3>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Môn học: <span className="font-mono font-semibold">{prereqCourse.maMonHoc}</span> —{' '}
                  {prereqCourse.tenMonHoc}
                </p>
              </div>
              <button
                type="button"
                onClick={() => !savingPrereq && setPrereqCourse(null)}
                aria-label="Đóng"
                className="p-1 rounded-md text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              {prereqErr && (
                <div
                  role="alert"
                  className="flex items-center gap-2 px-3 py-2.5 rounded-md bg-red-50 border border-red-200 text-red-700 text-xs font-medium"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{prereqErr}</span>
                </div>
              )}

              <form onSubmit={handleAddPrereq} className="flex items-center gap-2">
                <select
                  aria-label="Chọn môn tiên quyết"
                  value={prereqTargetId}
                  onChange={(e) => setPrereqTargetId(e.target.value)}
                  className="flex-1 px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white focus:outline-none focus:border-[#1E3A8A]"
                >
                  <option value="">-- Chọn môn học tiên quyết --</option>
                  {courses
                    .filter((c) => c.maMonHoc !== prereqCourse.maMonHoc)
                    .map((c) => (
                      <option key={c.maMonHoc} value={c.maMonHoc}>
                        {c.maMonHoc} — {c.tenMonHoc}
                      </option>
                    ))}
                </select>
                <button
                  type="submit"
                  disabled={savingPrereq}
                  className="px-3.5 py-2 text-sm font-medium text-white bg-[#1E3A8A] hover:bg-[#00236F] rounded-md disabled:opacity-60 cursor-pointer shrink-0"
                >
                  Thêm
                </button>
              </form>

              <div className="border border-[#E2E8F0] rounded-md divide-y divide-[#E2E8F0]">
                {!prereqCourse.tienQuyet || prereqCourse.tienQuyet.length === 0 ? (
                  <div className="py-6 text-center text-xs text-[#64748B]">
                    Chưa có môn tiên quyết nào cho môn học này.
                  </div>
                ) : (
                  prereqCourse.tienQuyet.map((pr) => (
                    <div
                      key={pr.maMonTienQuyet}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-2"
                    >
                      <div>
                        <span className="font-mono text-xs font-semibold text-[#1E3A8A] mr-2">
                          {pr.maMonTienQuyet}
                        </span>
                        <span className="text-sm text-[#0F172A]">{pr.tenMonHoc}</span>
                      </div>
                      <button
                        type="button"
                        disabled={savingPrereq}
                        onClick={() =>
                          handleRemovePrereq(prereqCourse.maMonHoc, pr.maMonTienQuyet)
                        }
                        className="px-2.5 py-1 rounded bg-red-50 border border-red-200 text-red-700 hover:bg-red-100 text-xs font-semibold cursor-pointer"
                      >
                        Gỡ bỏ
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Semester Quick-Add Modal */}
      {semesterModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/40"
          role="dialog"
          aria-modal="true"
          aria-labelledby="semester-modal-title"
        >
          <div className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-lg shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E8F0]">
              <h3 id="semester-modal-title" className="text-[16px] font-semibold text-[#0F172A]">
                Thêm học kỳ mới
              </h3>
              <button
                type="button"
                onClick={() => !savingSemester && setSemesterModalOpen(false)}
                aria-label="Đóng"
                className="p-1 rounded-md text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveSemester} className="p-5 space-y-3.5">
              {semesterFormErr && (
                <div
                  role="alert"
                  className="flex items-center gap-2 px-3 py-2 rounded-md bg-red-50 border border-red-200 text-red-700 text-xs font-medium"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{semesterFormErr}</span>
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Mã học kỳ *
                </label>
                <input
                  type="text"
                  value={semesterForm.maHocKy}
                  onChange={(e) =>
                    setSemesterForm((p) => ({ ...p, maHocKy: e.target.value }))
                  }
                  placeholder="VD: HK1_2627"
                  className="w-full px-3 py-2 text-sm font-mono border border-[#E2E8F0] rounded-md"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Tên học kỳ *
                  </label>
                  <input
                    type="text"
                    value={semesterForm.tenHocKy}
                    onChange={(e) =>
                      setSemesterForm((p) => ({ ...p, tenHocKy: e.target.value }))
                    }
                    placeholder="Học kỳ 1"
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Năm học *
                  </label>
                  <input
                    type="text"
                    value={semesterForm.namHoc}
                    onChange={(e) =>
                      setSemesterForm((p) => ({ ...p, namHoc: e.target.value }))
                    }
                    placeholder="2026-2027"
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md"
                    required
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Ngày bắt đầu *
                  </label>
                  <input
                    type="date"
                    value={semesterForm.ngayBatDau}
                    onChange={(e) =>
                      setSemesterForm((p) => ({ ...p, ngayBatDau: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-[#E2E8F0] rounded-md"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Ngày kết thúc *
                  </label>
                  <input
                    type="date"
                    value={semesterForm.ngayKetThuc}
                    onChange={(e) =>
                      setSemesterForm((p) => ({ ...p, ngayKetThuc: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-[#E2E8F0] rounded-md"
                    required
                  />
                </div>
              </div>
              <div className="pt-3 border-t border-[#E2E8F0] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => !savingSemester && setSemesterModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-[#334155] bg-white border border-[#E2E8F0] rounded-md hover:bg-[#F1F5F9] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingSemester}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#1E3A8A] hover:bg-[#00236F] rounded-md disabled:opacity-60 cursor-pointer"
                >
                  {savingSemester ? 'Đang lưu...' : 'Tạo học kỳ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Offering Create/Edit Modal */}
      {offeringModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/40"
          role="dialog"
          aria-modal="true"
          aria-labelledby="offering-modal-title"
        >
          <div className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-lg shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E8F0]">
              <h3 id="offering-modal-title" className="text-[16px] font-semibold text-[#0F172A]">
                {offeringModalMode === 'create'
                  ? 'Mở học phần theo kỳ'
                  : `Cập nhật học phần (${offeringForm.maHocPhan})`}
              </h3>
              <button
                type="button"
                onClick={() => !savingOffering && setOfferingModalOpen(false)}
                aria-label="Đóng"
                className="p-1 rounded-md text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveOffering} className="p-5 space-y-4">
              {offeringFormErr && (
                <div
                  role="alert"
                  className="flex items-center gap-2 px-3 py-2.5 rounded-md bg-red-50 border border-red-200 text-red-700 text-xs font-medium"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{offeringFormErr}</span>
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Mã học phần <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  value={offeringForm.maHocPhan}
                  onChange={(e) =>
                    setOfferingForm((p) => ({ ...p, maHocPhan: e.target.value }))
                  }
                  disabled={offeringModalMode === 'edit'}
                  placeholder="VD: HP_IT4010_261"
                  className="w-full px-3 py-2 text-sm font-mono border border-[#E2E8F0] rounded-md disabled:bg-[#F1F5F9] focus:outline-none focus:border-[#1E3A8A]"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Môn học <span className="text-red-600">*</span>
                </label>
                <select
                  value={offeringForm.maMonHoc}
                  onChange={(e) =>
                    setOfferingForm((p) => ({ ...p, maMonHoc: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white focus:outline-none focus:border-[#1E3A8A]"
                  required
                >
                  <option value="">-- Chọn môn học --</option>
                  {courses.map((c) => (
                    <option key={c.maMonHoc} value={c.maMonHoc}>
                      {c.maMonHoc} — {c.tenMonHoc}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Học kỳ <span className="text-red-600">*</span>
                </label>
                <select
                  value={offeringForm.maHocKy}
                  onChange={(e) =>
                    setOfferingForm((p) => ({ ...p, maHocKy: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white focus:outline-none focus:border-[#1E3A8A]"
                  required
                >
                  <option value="">-- Chọn học kỳ --</option>
                  {semesters.map((hk) => (
                    <option key={hk.maHocKy} value={hk.maHocKy}>
                      {hk.tenHocKy} ({hk.namHoc})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Số tín chỉ <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={offeringForm.soTinChi}
                    onChange={(e) =>
                      setOfferingForm((p) => ({ ...p, soTinChi: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#1E3A8A]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Trạng thái
                  </label>
                  <select
                    value={offeringForm.trangThai}
                    onChange={(e) =>
                      setOfferingForm((p) => ({ ...p, trangThai: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white focus:outline-none focus:border-[#1E3A8A]"
                  >
                    <option value="DangMo">Đang mở (DangMo)</option>
                    <option value="DaKetThuc">Đã kết thúc (DaKetThuc)</option>
                  </select>
                </div>
              </div>
              <div className="pt-3 border-t border-[#E2E8F0] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => !savingOffering && setOfferingModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-[#334155] bg-white border border-[#E2E8F0] rounded-md hover:bg-[#F1F5F9] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingOffering}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#1E3A8A] hover:bg-[#00236F] rounded-md disabled:opacity-60 cursor-pointer"
                >
                  {savingOffering ? 'Đang lưu...' : 'Lưu học phần'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Section Create/Edit Modal */}
      {sectionModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/40"
          role="dialog"
          aria-modal="true"
          aria-labelledby="section-modal-title"
        >
          <div className="w-full max-w-lg bg-white border border-[#E2E8F0] rounded-lg shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E8F0]">
              <h3 id="section-modal-title" className="text-[16px] font-semibold text-[#0F172A]">
                {sectionModalMode === 'create'
                  ? 'Tạo lớp học phần mới'
                  : `Cập nhật lớp học phần (${sectionForm.maLopHocPhan})`}
              </h3>
              <button
                type="button"
                onClick={() => !savingSection && setSectionModalOpen(false)}
                aria-label="Đóng"
                className="p-1 rounded-md text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveSection} className="p-5 space-y-4">
              {sectionFormErr && (
                <div
                  role="alert"
                  className="p-3 rounded-md bg-red-50 border border-red-200 text-red-700 text-xs space-y-1"
                >
                  <div className="flex items-center gap-2 font-semibold">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{sectionFormErr}</span>
                  </div>
                  {sectionConflict && (
                    <div className="pl-6 font-mono text-[11px] text-red-600">
                      Trùng với lịch: {sectionConflict.maLopHocPhan} — Thứ {sectionConflict.thu},
                      Tiết {sectionConflict.tietBatDau}–{sectionConflict.tietKetThuc} (
                      {sectionConflict.ngayBatDau} → {sectionConflict.ngayKetThuc})
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Mã lớp học phần <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  value={sectionForm.maLopHocPhan}
                  onChange={(e) =>
                    setSectionForm((p) => ({ ...p, maLopHocPhan: e.target.value }))
                  }
                  disabled={sectionModalMode === 'edit'}
                  placeholder="VD: LHP_IT4010_01"
                  className="w-full px-3 py-2 text-sm font-mono border border-[#E2E8F0] rounded-md disabled:bg-[#F1F5F9] focus:outline-none focus:border-[#1E3A8A]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Học phần <span className="text-red-600">*</span>
                </label>
                <select
                  value={sectionForm.maHocPhan}
                  onChange={(e) =>
                    setSectionForm((p) => ({ ...p, maHocPhan: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white focus:outline-none focus:border-[#1E3A8A]"
                  required
                >
                  <option value="">-- Chọn học phần --</option>
                  {offerings.map((hp) => (
                    <option key={hp.maHocPhan} value={hp.maHocPhan}>
                      {hp.maHocPhan} — {hp.tenMonHoc} ({hp.tenHocKy} {hp.namHoc})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Giảng viên phụ trách
                </label>
                <select
                  value={sectionForm.maGiangVien}
                  onChange={(e) =>
                    setSectionForm((p) => ({ ...p, maGiangVien: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white focus:outline-none focus:border-[#1E3A8A]"
                >
                  <option value="">-- Chưa phân công --</option>
                  {lecturers.map((gv) => (
                    <option key={gv.maGiangVien} value={gv.maGiangVien}>
                      {gv.maGiangVien} — {gv.hoTen} ({gv.boMon || 'N/A'})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Sĩ số tối đa <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={sectionForm.siSoToiDa}
                    onChange={(e) =>
                      setSectionForm((p) => ({ ...p, siSoToiDa: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#1E3A8A]"
                    required
                  />
                  {sectionModalMode === 'edit' && (
                    <p className="text-[11px] text-[#64748B] mt-1 font-mono">
                      Sĩ số hiện tại (chỉ đọc): {sectionForm.siSoHienTai}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Trạng thái
                  </label>
                  <select
                    value={sectionForm.trangThai}
                    onChange={(e) =>
                      setSectionForm((p) => ({ ...p, trangThai: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white focus:outline-none focus:border-[#1E3A8A]"
                  >
                    <option value="DangMo">Đang mở (DangMo)</option>
                    <option value="DaDay">Đã đầy (DaDay)</option>
                    <option value="DaKetThuc">Đã kết thúc (DaKetThuc)</option>
                  </select>
                </div>
              </div>

              <div className="pt-3 border-t border-[#E2E8F0] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => !savingSection && setSectionModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-[#334155] bg-white border border-[#E2E8F0] rounded-md hover:bg-[#F1F5F9] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingSection}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#1E3A8A] hover:bg-[#00236F] rounded-md disabled:opacity-60 cursor-pointer"
                >
                  {savingSection ? 'Đang lưu...' : 'Lưu lớp học phần'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        variant="danger"
        title="Xác nhận xóa"
        message={
          deleteTarget
            ? `Bạn có chắc chắn muốn xóa ${deleteTarget.label}? Thao tác sẽ bị từ chối nếu đang có dữ liệu tham chiếu.`
            : ''
        }
        confirmText="Xác nhận xóa"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => !deleting && setDeleteTarget(null)}
      />
    </div>
  );
}
