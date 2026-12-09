import axios from 'axios';
import '@testing-library/jest-dom/vitest';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import axiosClient, {
  PERMISSIONS_STORAGE_KEY,
  TOKEN_STORAGE_KEY,
  USER_STORAGE_KEY,
} from '../api/axiosClient';
import ProtectedRoute from '../components/common/ProtectedRoute';
import AppLayout from '../components/layout/AppLayout';
import { AuthProvider } from '../context/AuthContext';
import { useAuth } from '../context/authContext';
import LoginPage from '../pages/LoginPage';
import AcademicCoursesPage from '../pages/academic/AcademicCoursesPage';
import AcademicExamsPage from '../pages/academic/AcademicExamsPage';
import AcademicLecturersPage from '../pages/academic/AcademicLecturersPage';
import AcademicReportsNotificationsPage from '../pages/academic/AcademicReportsNotificationsPage';
import AcademicRoomsSchedulesPage from '../pages/academic/AcademicRoomsSchedulesPage';
import AcademicSpecialRegPage from '../pages/academic/AcademicSpecialRegPage';
import AcademicStudentsPage from '../pages/academic/AcademicStudentsPage';
import AdminAccountsPage from '../pages/admin/AdminAccountsPage';
import AdminBackupPage from '../pages/admin/AdminBackupPage';
import AdminConfigsPage from '../pages/admin/AdminConfigsPage';
import AdminLogsPage from '../pages/admin/AdminLogsPage';
import AdminNotificationsPage from '../pages/admin/AdminNotificationsPage';
import FinanceFeesInvoicesPage from '../pages/finance/FinanceFeesInvoicesPage';
import FinanceNotificationsPage from '../pages/finance/FinanceNotificationsPage';
import FinancePaymentsPage from '../pages/finance/FinancePaymentsPage';
import FinanceStatsPage from '../pages/finance/FinanceStatsPage';
import LecturerGradesPage from '../pages/lecturer/LecturerGradesPage';
import LecturerProctoringPage from '../pages/lecturer/LecturerProctoringPage';
import LecturerProfilePage from '../pages/lecturer/LecturerProfilePage';
import LecturerSchedulePage from '../pages/lecturer/LecturerSchedulePage';
import CourseRegistrationPage from '../pages/student/CourseRegistrationPage';
import StudentGradesExamsPage from '../pages/student/StudentGradesExamsPage';
import StudentProfilePage from '../pages/student/StudentProfilePage';
import StudentSchedulePage from '../pages/student/StudentSchedulePage';
import StudentTuitionPage from '../pages/student/StudentTuitionPage';
import { getRoleHomePath } from '../utils/formatters';

const API_BASE = axiosClient.defaults.baseURL || 'http://localhost:5000/api';

function TestLocationProbe() {
  const location = useLocation();
  return (
    <span data-testid="test-location-pathname" hidden>
      {location.pathname}
    </span>
  );
}

function TestRootRedirect() {
  const { token, user, maVaiTro, loading } = useAuth();
  if (loading) return <div>Đang tải...</div>;
  if (!token || !user) return <Navigate to="/login" replace />;
  return <Navigate to={getRoleHomePath(maVaiTro)} replace />;
}

function renderPortal(initialRoute = '/login') {
  return render(
    <MemoryRouter initialEntries={[initialRoute]}>
      <AuthProvider>
        <TestLocationProbe />
        <Routes>
          <Route path="/login" element={<LoginPage />} />

          <Route element={<ProtectedRoute allowedRoles={['SINH_VIEN']} />}>
            <Route element={<AppLayout />}>
              <Route path="/student/profile" element={<StudentProfilePage />} />
              <Route path="/student/register" element={<CourseRegistrationPage />} />
              <Route path="/student/schedule" element={<StudentSchedulePage />} />
              <Route path="/student/grades" element={<StudentGradesExamsPage />} />
              <Route path="/student/tuition" element={<StudentTuitionPage />} />
            </Route>
          </Route>

          <Route element={<ProtectedRoute allowedRoles={['GIANG_VIEN']} />}>
            <Route element={<AppLayout />}>
              <Route path="/lecturer/profile" element={<LecturerProfilePage />} />
              <Route path="/lecturer/schedule" element={<LecturerSchedulePage />} />
              <Route path="/lecturer/proctoring" element={<LecturerProctoringPage />} />
              <Route path="/lecturer/grades" element={<LecturerGradesPage />} />
            </Route>
          </Route>

          <Route element={<ProtectedRoute allowedRoles={['PHONG_DAO_TAO']} />}>
            <Route element={<AppLayout />}>
              <Route path="/academic" element={<Navigate to="/academic/students" replace />} />
              <Route path="/academic/students" element={<AcademicStudentsPage />} />
              <Route path="/academic/lecturers" element={<AcademicLecturersPage />} />
              <Route path="/academic/courses" element={<AcademicCoursesPage />} />
              <Route path="/academic/rooms-schedules" element={<AcademicRoomsSchedulesPage />} />
              <Route path="/academic/special-registrations" element={<AcademicSpecialRegPage />} />
              <Route path="/academic/exams" element={<AcademicExamsPage />} />
              <Route
                path="/academic/notifications-stats"
                element={<AcademicReportsNotificationsPage />}
              />
            </Route>
          </Route>

          <Route element={<ProtectedRoute allowedRoles={['PHONG_TAI_CHINH']} />}>
            <Route element={<AppLayout />}>
              <Route path="/finance" element={<Navigate to="/finance/fees" replace />} />
              <Route path="/finance/fees" element={<FinanceFeesInvoicesPage />} />
              <Route path="/finance/payments" element={<FinancePaymentsPage />} />
              <Route path="/finance/stats" element={<FinanceStatsPage />} />
              <Route path="/finance/notifications" element={<FinanceNotificationsPage />} />
            </Route>
          </Route>

          <Route element={<ProtectedRoute allowedRoles={['QUAN_TRI_VIEN']} />}>
            <Route element={<AppLayout />}>
              <Route path="/admin" element={<Navigate to="/admin/accounts" replace />} />
              <Route path="/admin/accounts" element={<AdminAccountsPage />} />
              <Route path="/admin/configs" element={<AdminConfigsPage />} />
              <Route path="/admin/logs" element={<AdminLogsPage />} />
              <Route path="/admin/backup" element={<AdminBackupPage />} />
              <Route path="/admin/notifications" element={<AdminNotificationsPage />} />
            </Route>
          </Route>

          <Route path="/" element={<TestRootRedirect />} />
          <Route path="*" element={<TestRootRedirect />} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

async function apiLogin(tenDangNhap, matKhau = '123456') {
  const res = await axios.post(`${API_BASE}/auth/login`, { tenDangNhap, matKhau });
  return res.data;
}

function seedAuthStorage(loginData) {
  localStorage.setItem(TOKEN_STORAGE_KEY, loginData.token);
  localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(loginData.user));
  localStorage.setItem(PERMISSIONS_STORAGE_KEY, JSON.stringify(loginData.quyen || []));
}

function authConfig(token) {
  return { headers: { Authorization: `Bearer ${token}` } };
}

function uid() {
  return `${Date.now().toString(36).slice(-5)}${Math.random().toString(36).slice(2, 5)}`.toUpperCase();
}

/**
 * Resiliently find a form input/select/textarea inside a container by label or placeholder.
 */
function findField(container, labelRegex) {
  const byLabel = within(container).queryAllByLabelText(labelRegex);
  if (byLabel.length > 0) return byLabel[0];

  const labels = Array.from(container.querySelectorAll('label'));
  for (const label of labels) {
    if (labelRegex.test(label.textContent || '')) {
      const forId = label.getAttribute('for');
      if (forId) {
        const target = container.querySelector(`[id="${CSS.escape(forId)}"]`);
        if (target) return target;
      }
      const nested = label.querySelector('input, select, textarea');
      if (nested) return nested;
      const sibling = label.parentElement?.querySelector('input, select, textarea');
      if (sibling) return sibling;
    }
  }

  const byPlaceholder = within(container).queryAllByPlaceholderText(labelRegex);
  if (byPlaceholder.length > 0) return byPlaceholder[0];

  throw new Error(`Could not find form field matching ${labelRegex}`);
}

function getLatestDialog() {
  const dialogs = screen.getAllByRole('dialog');
  return dialogs[dialogs.length - 1];
}

function confirmDangerModal(dialog) {
  const btn =
    within(dialog).queryByRole('button', { name: /^Xóa(\s|$)/i }) ||
    within(dialog).queryByRole('button', { name: /Xác nhận/i }) ||
    within(dialog).getByRole('button', { name: /Đồng ý/i });
  fireEvent.click(btn);
}

describe('UniPortal Phase 5 Acceptance & Live Integration Suite', () => {
  beforeAll(async () => {
    const res = await axios.get(`${API_BASE}/health`);
    expect(res.status).toBe(200);
    expect(res.data?.status).toBe('ok');
  });

  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
    localStorage.clear();
  });

  describe('1. Role Routing & Left Sidebar Verification', () => {
    it('maps getRoleHomePath for all 5 roles without /coming-soon', () => {
      expect(getRoleHomePath('SINH_VIEN')).toBe('/student/profile');
      expect(getRoleHomePath('GIANG_VIEN')).toBe('/lecturer/profile');
      expect(getRoleHomePath('PHONG_DAO_TAO')).toBe('/academic/students');
      expect(getRoleHomePath('PHONG_TAI_CHINH')).toBe('/finance/fees');
      expect(getRoleHomePath('QUAN_TRI_VIEN')).toBe('/admin/accounts');
      expect(getRoleHomePath('UNKNOWN')).toBe('/login');
    });

    it('renders 7 sidebar links for PHONG_DAO_TAO, 4 for PHONG_TAI_CHINH, and 5 for QUAN_TRI_VIEN', async () => {
      const pdtAuth = await apiLogin('pdt.huongnt');
      seedAuthStorage(pdtAuth);
      renderPortal('/');
      await waitFor(() => {
        expect(screen.getByTestId('test-location-pathname')).toHaveTextContent('/academic/students');
      });
      const pdtNav = screen.getByRole('navigation', { name: 'Điều hướng chính' });
      const pdtLinks = within(pdtNav).getAllByRole('link');
      expect(pdtLinks).toHaveLength(7);
      expect(pdtLinks.map((a) => a.getAttribute('href'))).toEqual([
        '/academic/students',
        '/academic/lecturers',
        '/academic/courses',
        '/academic/rooms-schedules',
        '/academic/special-registrations',
        '/academic/exams',
        '/academic/notifications-stats',
      ]);
      cleanup();
      localStorage.clear();

      const ptcAuth = await apiLogin('ptc.quanpm');
      seedAuthStorage(ptcAuth);
      renderPortal('/');
      await waitFor(() => {
        expect(screen.getByTestId('test-location-pathname')).toHaveTextContent('/finance/fees');
      });
      const ptcNav = screen.getByRole('navigation', { name: 'Điều hướng chính' });
      const ptcLinks = within(ptcNav).getAllByRole('link');
      expect(ptcLinks).toHaveLength(4);
      expect(ptcLinks.map((a) => a.getAttribute('href'))).toEqual([
        '/finance/fees',
        '/finance/payments',
        '/finance/stats',
        '/finance/notifications',
      ]);
      cleanup();
      localStorage.clear();

      const adminAuth = await apiLogin('sys.khoipm');
      seedAuthStorage(adminAuth);
      renderPortal('/');
      await waitFor(() => {
        expect(screen.getByTestId('test-location-pathname')).toHaveTextContent('/admin/accounts');
      });
      const adminNav = screen.getByRole('navigation', { name: 'Điều hướng chính' });
      const adminLinks = within(adminNav).getAllByRole('link');
      expect(adminLinks).toHaveLength(5);
      expect(adminLinks.map((a) => a.getAttribute('href'))).toEqual([
        '/admin/accounts',
        '/admin/configs',
        '/admin/logs',
        '/admin/backup',
        '/admin/notifications',
      ]);
    });
  });

  describe('2. Phân hệ Phòng Đào tạo (3.1 – 3.7, Live Backend)', () => {
    it('3.1 performs Student CRUD and renders read-only Grades tab with zero grade edit controls', async () => {
      const pdtAuth = await apiLogin('pdt.huongnt');
      const testId = `SV_P5_${uid()}`;

      try {
        seedAuthStorage(pdtAuth);
        renderPortal('/academic/students');

        await waitFor(() => {
          expect(screen.getByText('SV20230145')).toBeInTheDocument();
        });

        // Create student
        fireEvent.click(screen.getByRole('button', { name: /Thêm sinh viên/i }));
        const createDialog = getLatestDialog();
        fireEvent.change(findField(createDialog, /Mã sinh viên/i), {
          target: { value: testId },
        });
        fireEvent.change(findField(createDialog, /Họ.*tên/i), {
          target: { value: 'Sinh Viên Test P5' },
        });
        fireEvent.change(findField(createDialog, /Lớp sinh hoạt/i), {
          target: { value: 'CNTT-K68T' },
        });
        fireEvent.change(findField(createDialog, /Email/i), {
          target: { value: `${testId.toLowerCase()}@uniportal.edu.vn` },
        });
        fireEvent.click(
          within(createDialog).getByRole('button', { name: /Lưu|Tạo|Thêm/i })
        );

        await waitFor(() => {
          expect(screen.getByText(testId)).toBeInTheDocument();
        });
        expect(screen.getByText('Sinh Viên Test P5')).toBeInTheDocument();

        // Edit student
        const studentRow = screen.getByText(testId).closest('tr');
        fireEvent.click(within(studentRow).getByRole('button', { name: /Sửa/i }));
        const editDialog = getLatestDialog();
        expect(findField(editDialog, /Mã sinh viên/i)).toBeDisabled();
        fireEvent.change(findField(editDialog, /Họ.*tên/i), {
          target: { value: 'Sinh Viên Test P5 Updated' },
        });
        fireEvent.click(
          within(editDialog).getByRole('button', { name: /Lưu|Cập nhật/i })
        );

        await waitFor(() => {
          expect(screen.getByText('Sinh Viên Test P5 Updated')).toBeInTheDocument();
        });

        // Delete student via ConfirmModal
        const updatedRow = screen.getByText(testId).closest('tr');
        fireEvent.click(within(updatedRow).getByRole('button', { name: /Xóa/i }));
        confirmDangerModal(getLatestDialog());

        await waitFor(() => {
          expect(screen.queryByText(testId)).toBeNull();
        });

        // Wait for student list reload and switch to read-only Grades tab for SV20230145
        const sv145Cell = await screen.findByText('SV20230145');
        const sv145Row = sv145Cell.closest('tr');
        const viewGradesBtn = within(sv145Row).queryByRole('button', {
          name: /Xem bảng điểm|Kết quả/i,
        });
        if (viewGradesBtn) {
          fireEvent.click(viewGradesBtn);
        } else {
          fireEvent.click(
            screen.getByRole('button', { name: /Kết quả học tập/i })
          );
        }

        await waitFor(() => {
          expect(screen.getAllByText(/Chế độ chỉ đọc/i).length).toBeGreaterThan(0);
        });

        await waitFor(() => {
          expect(screen.getByText('Nhập môn Lập trình')).toBeInTheDocument();
        });
        expect(screen.getByText(/Không có quyền nhập hoặc sửa điểm/i)).toBeInTheDocument();

        // Strictly zero grade inputs or edit-grade buttons in main content
        const main = document.querySelector('main');
        expect(main.querySelectorAll('input[type="number"]')).toHaveLength(0);
        expect(within(main).queryByRole('button', { name: /Lưu điểm|Sửa điểm|Nhập điểm/i })).toBeNull();
      } finally {
        await axios
          .delete(`${API_BASE}/academic/students/${testId}`, authConfig(pdtAuth.token))
          .catch(() => {});
      }
    });

    it('3.2 performs Lecturer CRUD', async () => {
      const pdtAuth = await apiLogin('pdt.huongnt');
      const testId = `GV_P5_${uid()}`;

      try {
        seedAuthStorage(pdtAuth);
        renderPortal('/academic/lecturers');

        await waitFor(() => {
          expect(screen.getByText('GV001')).toBeInTheDocument();
        });

        fireEvent.click(screen.getByRole('button', { name: /Thêm giảng viên/i }));
        const createDialog = getLatestDialog();
        fireEvent.change(findField(createDialog, /Mã giảng viên/i), {
          target: { value: testId },
        });
        fireEvent.change(findField(createDialog, /Họ.*tên/i), {
          target: { value: 'Giảng Viên Test P5' },
        });
        fireEvent.change(findField(createDialog, /Học vị/i), {
          target: { value: 'Tiến sĩ' },
        });
        fireEvent.change(findField(createDialog, /Bộ môn/i), {
          target: { value: 'An toàn Thông tin' },
        });
        fireEvent.click(
          within(createDialog).getByRole('button', { name: /Lưu|Tạo|Thêm/i })
        );

        await waitFor(() => {
          expect(screen.getByText(testId)).toBeInTheDocument();
        });

        // Edit
        const gvRow = screen.getByText(testId).closest('tr');
        fireEvent.click(within(gvRow).getByRole('button', { name: /Sửa/i }));
        const editDialog = getLatestDialog();
        fireEvent.change(findField(editDialog, /Bộ môn/i), {
          target: { value: 'Trí tuệ Nhân tạo' },
        });
        fireEvent.click(
          within(editDialog).getByRole('button', { name: /Lưu|Cập nhật/i })
        );

        await waitFor(() => {
          expect(screen.getAllByText('Trí tuệ Nhân tạo').length).toBeGreaterThan(0);
        });

        // Delete
        const updatedRow = screen.getByText(testId).closest('tr');
        fireEvent.click(within(updatedRow).getByRole('button', { name: /Xóa/i }));
        confirmDangerModal(getLatestDialog());

        await waitFor(() => {
          expect(screen.queryByText(testId)).toBeNull();
        });
      } finally {
        await axios
          .delete(`${API_BASE}/academic/lecturers/${testId}`, authConfig(pdtAuth.token))
          .catch(() => {});
      }
    });

    it('3.3 performs Courses + Prerequisites, Offerings, and Sections CRUD', async () => {
      const pdtAuth = await apiLogin('pdt.huongnt');
      const s = uid();
      const maMon = `MH_P5_${s}`;
      const maHP = `HP_P5_${s}`;
      const maLHP = `LHP_P5_${s}`;

      try {
        seedAuthStorage(pdtAuth);
        renderPortal('/academic/courses');

        // Tab 1: Môn học & Tiên quyết
        await waitFor(() => {
          expect(screen.getAllByText('CS101').length).toBeGreaterThan(0);
        });

        fireEvent.click(screen.getByRole('button', { name: /Thêm môn học/i }));
        const courseDialog = getLatestDialog();
        fireEvent.change(findField(courseDialog, /Mã môn học/i), {
          target: { value: maMon },
        });
        fireEvent.change(findField(courseDialog, /Tên môn học/i), {
          target: { value: 'Môn học Kiểm thử P5' },
        });
        fireEvent.click(
          within(courseDialog).getByRole('button', { name: /Lưu|Tạo|Thêm/i })
        );

        await waitFor(() => {
          expect(screen.getByText(maMon)).toBeInTheDocument();
        });

        // Add prerequisite CS101 to maMon
        const courseRow = screen.getByText(maMon).closest('tr') || screen.getByText(maMon).closest('div');
        const prereqBtn =
          within(courseRow).queryAllByRole('button', { name: /^Tiên quyết$/i })[0] ||
          within(courseRow).queryAllByRole('button', { name: /Tiên quyết|Thêm tiên quyết/i })[0];
        if (prereqBtn) {
          fireEvent.click(prereqBtn);
          const pqDialog = getLatestDialog();
          const pqSelect = findField(pqDialog, /Môn tiên quyết|Tiên quyết/i);
          fireEvent.change(pqSelect, { target: { value: 'CS101' } });
          const addPqBtn = within(pqDialog).getByRole('button', {
            name: /Thêm tiên quyết|Thêm/i,
          });
          fireEvent.click(addPqBtn);
          await waitFor(() => {
            expect(
              within(pqDialog).getByRole('button', { name: /Gỡ bỏ/i })
            ).toBeInTheDocument();
          });
          // Close dialog once savingPrereq completes
          const closeBtn = within(pqDialog).queryByRole('button', { name: /Đóng|Hoàn tất|Xong/i });
          if (closeBtn) fireEvent.click(closeBtn);
          await waitFor(() => {
            expect(screen.queryByRole('dialog')).toBeNull();
          });
        }

        // Tab 2: Học phần
        fireEvent.click(screen.getByRole('button', { name: /Mở Học phần|Học phần theo kỳ/i }));
        await waitFor(() => {
          expect(screen.getByText('HP_261_CS102')).toBeInTheDocument();
        });

        fireEvent.click(screen.getByRole('button', { name: /Mở học phần mới/i }));
        const hpDialog = getLatestDialog();
        fireEvent.change(findField(hpDialog, /Mã học phần/i), {
          target: { value: maHP },
        });
        fireEvent.change(findField(hpDialog, /Môn học/i), {
          target: { value: maMon },
        });
        fireEvent.change(findField(hpDialog, /Học kỳ/i), {
          target: { value: 'HK1_2026_2027' },
        });
        fireEvent.change(findField(hpDialog, /Số tín chỉ/i), {
          target: { value: '3' },
        });
        fireEvent.click(
          within(hpDialog).getByRole('button', { name: /Lưu|Tạo|Mở|Thêm/i })
        );

        await waitFor(() => {
          expect(screen.getByText(maHP)).toBeInTheDocument();
        });

        // Tab 3: Lớp học phần
        fireEvent.click(screen.getByRole('button', { name: /Lớp học phần/i }));
        await waitFor(() => {
          expect(screen.getByText('LHP_261_CS102_01')).toBeInTheDocument();
        });

        fireEvent.click(screen.getByRole('button', { name: /Thêm lớp học phần|Tạo lớp học phần|Mở lớp/i }));
        const lhpDialog = getLatestDialog();
        fireEvent.change(findField(lhpDialog, /^Mã lớp học phần|^Mã LHP/i), {
          target: { value: maLHP },
        });
        fireEvent.change(findField(lhpDialog, /^Học phần/i), {
          target: { value: maHP },
        });
        fireEvent.change(findField(lhpDialog, /Giảng viên/i), {
          target: { value: 'GV003' },
        });
        fireEvent.change(findField(lhpDialog, /Sĩ số tối đa/i), {
          target: { value: '35' },
        });
        fireEvent.click(
          within(lhpDialog).getByRole('button', { name: /Lưu|Tạo|Thêm/i })
        );

        await waitFor(() => {
          expect(screen.getByText(maLHP)).toBeInTheDocument();
        });

        // Delete section -> offering -> course cleanly
        const lhpRow = screen.getByText(maLHP).closest('tr');
        fireEvent.click(within(lhpRow).getByRole('button', { name: /Xóa/i }));
        confirmDangerModal(getLatestDialog());
        await waitFor(() => {
          expect(screen.queryByText(maLHP)).toBeNull();
        });

        fireEvent.click(screen.getByRole('button', { name: /Mở Học phần|Học phần theo kỳ/i }));
        const hpRow = await screen.findByText(maHP).then((el) => el.closest('tr'));
        fireEvent.click(within(hpRow).getByRole('button', { name: /Xóa/i }));
        confirmDangerModal(getLatestDialog());
        await waitFor(() => {
          expect(screen.queryByText(maHP)).toBeNull();
        });
      } finally {
        await axios
          .delete(`${API_BASE}/academic/sections/${maLHP}`, authConfig(pdtAuth.token))
          .catch(() => {});
        await axios
          .delete(`${API_BASE}/academic/offerings/${maHP}`, authConfig(pdtAuth.token))
          .catch(() => {});
        await axios
          .delete(
            `${API_BASE}/academic/courses/${maMon}/prerequisites/CS101`,
            authConfig(pdtAuth.token)
          )
          .catch(() => {});
        await axios
          .delete(`${API_BASE}/academic/courses/${maMon}`, authConfig(pdtAuth.token))
          .catch(() => {});
      }
    });

    it('3.4 performs Room & Schedule CRUD and displays 409 conflict warning on overlapping room/lecturer schedule', async () => {
      const pdtAuth = await apiLogin('pdt.huongnt');
      const s = uid();
      const maPhong = `P_P5_${s}`;
      const createdScheduleIds = [];

      try {
        seedAuthStorage(pdtAuth);
        renderPortal('/academic/rooms-schedules');

        await waitFor(() => {
          expect(screen.getAllByText('P_A101').length).toBeGreaterThan(0);
        });

        // Room CRUD
        fireEvent.click(screen.getByRole('button', { name: /Thêm phòng học/i }));
        const roomDialog = getLatestDialog();
        fireEvent.change(findField(roomDialog, /Mã phòng/i), {
          target: { value: maPhong },
        });
        fireEvent.change(findField(roomDialog, /Tên phòng/i), {
          target: { value: 'Phòng Test P5' },
        });
        fireEvent.change(findField(roomDialog, /Sức chứa/i), {
          target: { value: '45' },
        });
        fireEvent.click(
          within(roomDialog).getByRole('button', { name: /Lưu|Tạo|Thêm/i })
        );

        await waitFor(() => {
          expect(screen.getByText(maPhong)).toBeInTheDocument();
        });

        // Delete test room
        const roomRow = screen.getByText(maPhong).closest('tr');
        fireEvent.click(within(roomRow).getByRole('button', { name: /Xóa/i }));
        confirmDangerModal(getLatestDialog());
        await waitFor(() => {
          expect(screen.queryByText(maPhong)).toBeNull();
        });

        // Attempt overlapping schedule -> 409 conflict warning
        fireEvent.click(screen.getByRole('button', { name: /Xếp lịch học/i }));
        const schedDialog = getLatestDialog();
        fireEvent.change(findField(schedDialog, /Lớp học phần/i), {
          target: { value: 'LHP_261_CS102_01' },
        });
        fireEvent.change(findField(schedDialog, /Phòng học/i), {
          target: { value: 'P_A101' },
        });
        fireEvent.change(findField(schedDialog, /Thứ/i), {
          target: { value: '2' },
        });
        fireEvent.change(findField(schedDialog, /Tiết bắt đầu/i), {
          target: { value: '1' },
        });
        fireEvent.change(findField(schedDialog, /Tiết kết thúc/i), {
          target: { value: '3' },
        });
        fireEvent.change(findField(schedDialog, /Ngày bắt đầu/i), {
          target: { value: '2026-09-07' },
        });
        fireEvent.change(findField(schedDialog, /Ngày kết thúc/i), {
          target: { value: '2026-12-28' },
        });
        fireEvent.click(
          within(schedDialog).getByRole('button', { name: /Lưu|Xếp lịch|Tạo/i })
        );

        await waitFor(() => {
          const alert = within(schedDialog).queryByRole('alert') || screen.getByRole('alert');
          expect(alert).toHaveTextContent(/Phòng học bị trùng lịch học trong khung giờ này/i);
        });

        // Change to non-conflicting slot (Thứ 7, P_B201) -> succeeds
        fireEvent.change(findField(schedDialog, /Phòng học/i), {
          target: { value: 'P_B201' },
        });
        fireEvent.change(findField(schedDialog, /Thứ/i), {
          target: { value: '7' },
        });
        fireEvent.click(
          within(schedDialog).getByRole('button', { name: /Lưu|Xếp lịch|Tạo/i })
        );

        await waitFor(() => {
          expect(screen.queryByRole('dialog')).toBeNull();
        });

        // Verify created schedule via API and clean up
        const schedRes = await axios.get(
          `${API_BASE}/academic/schedules?maLopHocPhan=LHP_261_CS102_01`,
          authConfig(pdtAuth.token)
        );
        const created = (schedRes.data?.schedules || []).find(
          (item) => Number(item.thu) === 7 && item.maPhongHoc === 'P_B201'
        );
        expect(created).toBeTruthy();
        createdScheduleIds.push(created.maLichHoc);
      } finally {
        for (const id of createdScheduleIds) {
          await axios
            .delete(`${API_BASE}/academic/schedules/${id}`, authConfig(pdtAuth.token))
            .catch(() => {});
        }
        await axios
          .delete(`${API_BASE}/academic/rooms/${maPhong}`, authConfig(pdtAuth.token))
          .catch(() => {});
      }
    });

    it('3.5 handles Special Registrations: all 4 choices, notes, mandatory lyDoXuLy, EpCung, HuyNgoaiHan, and TuChoi', async () => {
      const pdtAuth = await apiLogin('pdt.huongnt');
      const svAuth = await apiLogin('sv20230145');

      try {
        seedAuthStorage(pdtAuth);
        renderPortal('/academic/special-registrations');

        const main = await screen.findByRole('main');

        // Lookup SV20230145
        const searchInput =
          screen.queryByPlaceholderText(/Mã sinh viên|SV2023|VD:/i) ||
          findField(main, /Mã sinh viên/i);
        fireEvent.change(searchInput, { target: { value: 'SV20230145' } });
        fireEvent.click(screen.getByRole('button', { name: /Tra cứu/i }));

        await waitFor(() => {
          expect(screen.getByText('Nguyễn Văn An')).toBeInTheDocument();
        });

        // Verify all 4 processing options and explanatory notes for EpCung & HuyNgoaiHan
        expect(screen.getAllByText(/Đăng ký bổ sung/i).length).toBeGreaterThan(0);
        expect(screen.getAllByText(/Ép cứng/i).length).toBeGreaterThan(0);
        expect(screen.getByText(/Bỏ qua kiểm tra thời hạn đăng ký/i)).toBeInTheDocument();
        expect(screen.getAllByText(/Hủy ngoài thời hạn/i).length).toBeGreaterThan(0);
        expect(screen.getByText(/quá hạn tự hủy/i)).toBeInTheDocument();
        expect(screen.getAllByText(/Từ chối nguyện vọng/i).length).toBeGreaterThan(0);

        // Mandatory lyDoXuLy check
        const reasonInput = findField(document.querySelector('main'), /Lý do xử lý|lyDoXuLy/i);
        fireEvent.change(reasonInput, { target: { value: '   ' } });
        const submitBtn = screen.getByRole('button', { name: /Xác nhận xử lý|Thực hiện|Gửi xử lý/i });
        if (!submitBtn.disabled) {
          fireEvent.click(submitBtn);
          await waitFor(() => {
            expect(screen.getByRole('alert')).toHaveTextContent(/lý do/i);
          });
        } else {
          expect(submitBtn).toBeDisabled();
        }

        // Test TuChoi (Từ chối nguyện vọng) -> does not mutate DANGKY
        const tuChoiRadio =
          document.querySelector('input[type="radio"][value="TuChoi"]') ||
          screen.getAllByText(/Từ chối nguyện vọng/i).find((el) => el.closest('label'));
        fireEvent.click(tuChoiRadio);
        fireEvent.change(reasonInput, {
          target: { value: 'Sinh viên chưa đủ điều kiện tiên quyết môn CS301' },
        });
        fireEvent.click(screen.getByRole('button', { name: /Xác nhận xử lý|Thực hiện|Gửi xử lý/i }));

        await waitFor(() => {
          expect(screen.getByText(/Đã từ chối nguyện vọng/i)).toBeInTheDocument();
        });
        expect(screen.getByText(/nhật ký|NHATKYHETHONG/i)).toBeInTheDocument();

        // Close DangKyHocPhan & HuyDangKy via API, reload student, test EpCung then HuyNgoaiHan
        await axios.put(
          `${API_BASE}/academic/deadlines`,
          {
            maHocKy: 'HK1_2026_2027',
            loaiThoiHan: 'DangKyHocPhan',
            batDau: '2026-08-20T00:00:00',
            ketThuc: '2026-09-01T23:59:59',
          },
          authConfig(pdtAuth.token)
        );
        await axios.put(
          `${API_BASE}/academic/deadlines`,
          {
            maHocKy: 'HK1_2026_2027',
            loaiThoiHan: 'HuyDangKy',
            batDau: '2026-08-25T00:00:00',
            ketThuc: '2026-09-01T23:59:59',
          },
          authConfig(pdtAuth.token)
        );

        // Reload SV20230145 deadlines
        fireEvent.click(screen.getByRole('button', { name: /Tra cứu/i }));
        await waitFor(() => {
          expect(screen.getAllByText(/LHP_261_CS102_01/).length).toBeGreaterThan(0);
        });

        // Select Ép cứng on LHP_261_CS102_01 (bypasses closed DangKyHocPhan)
        fireEvent.click(screen.getByText(/^Ép cứng$/i));
        const sectionSelect = findField(
          document.querySelector('main'),
          /Chọn lớp học phần|Lớp học phần/i
        );
        fireEvent.change(sectionSelect, { target: { value: 'LHP_261_CS102_01' } });
        fireEvent.change(reasonInput, {
          target: { value: 'Ép cứng mở lớp theo quyết định PĐT' },
        });
        fireEvent.click(screen.getByRole('button', { name: /Xác nhận xử lý|Thực hiện|Gửi xử lý/i }));

        await waitFor(() => {
          expect(screen.getByText(/Xử lý đăng ký thành công/i)).toBeInTheDocument();
        });

        // Now cancel LHP_261_CS102_01 using Hủy ngoài thời hạn (HuyDangKy is closed)
        const huyRadio =
          document.querySelector('input[type="radio"][value="HuyNgoaiHan"]') ||
          screen.getAllByText(/Hủy ngoài thời hạn/i).find((el) => el.closest('label'));
        fireEvent.click(huyRadio);
        await waitFor(() => {
          const cancelSelect = findField(
            document.querySelector('main'),
            /Chọn (lớp )?học phần/i
          );
          expect(
            within(cancelSelect).queryByText(/LHP_261_CS102_01/)
          ).not.toBeNull();
        });
        const cancelSelect = findField(
          document.querySelector('main'),
          /Chọn (lớp )?học phần/i
        );
        fireEvent.change(cancelSelect, { target: { value: 'LHP_261_CS102_01' } });
        fireEvent.change(reasonInput, {
          target: { value: 'Sinh viên xin rút học phần do chuyển kế hoạch' },
        });
        fireEvent.click(screen.getByRole('button', { name: /Xác nhận xử lý|Thực hiện|Gửi xử lý/i }));

        await waitFor(() => {
          expect(screen.getByText(/Hủy đăng ký ngoài thời hạn thành công/i)).toBeInTheDocument();
        });
      } finally {
        await axios.put(
          `${API_BASE}/academic/deadlines`,
          {
            maHocKy: 'HK1_2026_2027',
            loaiThoiHan: 'DangKyHocPhan',
            batDau: '2026-08-20T00:00:00',
            ketThuc: '2027-01-25T23:59:59',
          },
          authConfig(pdtAuth.token)
        );
        await axios.put(
          `${API_BASE}/academic/deadlines`,
          {
            maHocKy: 'HK1_2026_2027',
            loaiThoiHan: 'HuyDangKy',
            batDau: '2026-08-25T00:00:00',
            ketThuc: '2027-01-25T23:59:59',
          },
          authConfig(pdtAuth.token)
        );
        await axios
          .delete(
            `${API_BASE}/student/registrations/LHP_261_CS102_01`,
            authConfig(svAuth.token)
          )
          .catch(() => {});
      }
    });

    it('3.6 creates, publishes exam and assigns/removes proctor', async () => {
      const pdtAuth = await apiLogin('pdt.huongnt');
      const maLichThi = `LT_P5_${uid()}`;

      try {
        seedAuthStorage(pdtAuth);
        renderPortal('/academic/exams');

        await waitFor(() => {
          expect(screen.getByText('LT_261_CS201')).toBeInTheDocument();
        });

        fireEvent.click(screen.getByRole('button', { name: /Tạo ca thi|Thêm lịch thi/i }));
        const examDialog = getLatestDialog();
        fireEvent.change(findField(examDialog, /Mã lịch thi|Mã ca thi/i), {
          target: { value: maLichThi },
        });
        fireEvent.change(findField(examDialog, /Học phần/i), {
          target: { value: 'HP_261_CS102' },
        });
        fireEvent.change(findField(examDialog, /Phòng thi|Phòng học/i), {
          target: { value: 'P_A101' },
        });
        fireEvent.change(findField(examDialog, /Ngày thi/i), {
          target: { value: '2027-01-22' },
        });
        fireEvent.change(findField(examDialog, /Giờ bắt đầu/i), {
          target: { value: '08:00' },
        });
        fireEvent.change(findField(examDialog, /Thời lượng/i), {
          target: { value: '90' },
        });
        fireEvent.change(findField(examDialog, /Hình thức/i), {
          target: { value: 'Tự luận' },
        });
        fireEvent.click(
          within(examDialog).getByRole('button', { name: /Lưu|Tạo|Thêm/i })
        );

        await waitFor(() => {
          expect(screen.getByText(maLichThi)).toBeInTheDocument();
        });

        // Publish exam
        const examRow = screen.getByText(maLichThi).closest('tr');
        fireEvent.click(within(examRow).getByRole('button', { name: /^Công bố$/i }));
        await waitFor(() => {
          const refreshedRow = screen.getByText(maLichThi).closest('tr');
          expect(within(refreshedRow).getByText(/Đã công bố/i)).toBeInTheDocument();
        });

        // Assign proctor GV003
        const refreshedRow = screen.getByText(maLichThi).closest('tr');
        fireEvent.click(within(refreshedRow).getByRole('button', { name: /Phân công coi thi/i }));
        const proctorDialog = getLatestDialog();
        fireEvent.change(findField(proctorDialog, /Giảng viên/i), {
          target: { value: 'GV003' },
        });
        const dutyField = findField(proctorDialog, /Nhiệm vụ/i);
        fireEvent.change(dutyField, { target: { value: 'Cán bộ coi thi 1' } });
        fireEvent.click(
          within(proctorDialog).getByRole('button', { name: /Phân công|Thêm/i })
        );

        await waitFor(() => {
          expect(
            within(proctorDialog).getByRole('button', { name: /Gỡ phân công|Xóa|Gỡ/i })
          ).toBeInTheDocument();
        });

        // Remove proctor
        fireEvent.click(
          within(proctorDialog).getByRole('button', { name: /Gỡ phân công|Xóa|Gỡ/i })
        );
        await waitFor(() => {
          expect(
            within(proctorDialog).queryByRole('button', { name: /Gỡ phân công|Xóa|Gỡ/i })
          ).toBeNull();
        });

        const closeBtn = within(proctorDialog).queryByRole('button', { name: /Đóng/i });
        if (closeBtn) fireEvent.click(closeBtn);

        // Delete exam
        const finalRow = screen.getByText(maLichThi).closest('tr');
        fireEvent.click(within(finalRow).getByRole('button', { name: /Xóa/i }));
        confirmDangerModal(getLatestDialog());
        await waitFor(() => {
          expect(screen.queryByText(maLichThi)).toBeNull();
        });
      } finally {
        const proctorsRes = await axios
          .get(`${API_BASE}/academic/exam-proctors?maLichThi=${maLichThi}`, authConfig(pdtAuth.token))
          .catch(() => null);
        for (const p of proctorsRes?.data?.proctors || []) {
          await axios
            .delete(`${API_BASE}/academic/exam-proctors/${p.maPhanCong}`, authConfig(pdtAuth.token))
            .catch(() => {});
        }
        await axios
          .delete(`${API_BASE}/academic/exams/${maLichThi}`, authConfig(pdtAuth.token))
          .catch(() => {});
      }
    });

    it('3.7 loads academic reports, allows DaoTao notification CRUD, and locks Edit/Delete on HocPhi notification TB_02', async () => {
      const pdtAuth = await apiLogin('pdt.huongnt');
      const title = `Thông báo Đào tạo P5 ${uid()}`;
      let createdId = null;

      try {
        seedAuthStorage(pdtAuth);
        renderPortal('/academic/notifications-stats');

        await waitFor(() => {
          expect(screen.getByText('TB_01')).toBeInTheDocument();
        });
        expect(screen.getByText('TB_02')).toBeInTheDocument();

        // TB_02 (HocPhi) must only have Xem chi tiết — NO Sửa or Xóa
        const tb02Container =
          screen.getByText('TB_02').closest('tr') ||
          screen.getByText('TB_02').closest('article') ||
          screen.getByText('TB_02').closest('div');
        expect(
          within(tb02Container).getByRole('button', { name: /Xem chi tiết/i })
        ).toBeInTheDocument();
        expect(within(tb02Container).queryByRole('button', { name: /Sửa|Chỉnh sửa/i })).toBeNull();
        expect(within(tb02Container).queryByRole('button', { name: /Xóa/i })).toBeNull();

        // Create DaoTao notification
        fireEvent.click(screen.getByRole('button', { name: /Tạo thông báo/i }));
        const createDialog = getLatestDialog();
        fireEvent.change(findField(createDialog, /Tiêu đề/i), {
          target: { value: title },
        });
        fireEvent.change(findField(createDialog, /Nội dung/i), {
          target: { value: 'Nội dung thông báo đào tạo kiểm thử P5' },
        });
        fireEvent.click(
          within(createDialog).getByRole('button', { name: /Đăng|Lưu|Tạo/i })
        );

        await waitFor(() => {
          expect(screen.getByText(title)).toBeInTheDocument();
        });

        const listRes = await axios.get(`${API_BASE}/academic/notifications`, authConfig(pdtAuth.token));
        createdId = (listRes.data?.notifications || []).find((n) => n.tieuDe === title)?.maThongBao;

        // Edit & delete DaoTao notification
        const createdContainer =
          screen.getByText(title).closest('tr') ||
          screen.getByText(title).closest('article') ||
          screen.getByText(title).closest('div');
        fireEvent.click(within(createdContainer).getByRole('button', { name: /Sửa|Chỉnh sửa/i }));
        const editDialog = getLatestDialog();
        const updatedTitle = `${title} Updated`;
        fireEvent.change(findField(editDialog, /Tiêu đề/i), {
          target: { value: updatedTitle },
        });
        fireEvent.click(
          within(editDialog).getByRole('button', { name: /Lưu|Cập nhật/i })
        );

        await waitFor(() => {
          expect(screen.getByText(updatedTitle)).toBeInTheDocument();
        });

        const updatedContainer =
          screen.getByText(updatedTitle).closest('tr') ||
          screen.getByText(updatedTitle).closest('article') ||
          screen.getByText(updatedTitle).closest('div');
        fireEvent.click(within(updatedContainer).getByRole('button', { name: /Xóa/i }));
        confirmDangerModal(getLatestDialog());

        await waitFor(() => {
          expect(screen.queryByText(updatedTitle)).toBeNull();
        });
      } finally {
        if (createdId) {
          await axios
            .delete(`${API_BASE}/academic/notifications/${createdId}`, authConfig(pdtAuth.token))
            .catch(() => {});
        }
      }
    });
  });

  describe('3. Phân hệ Phòng Tài chính (4.1 – 4.4, Live Backend)', () => {
    it('4.1 performs HOCPHI tuition rate and KHOANTHU invoice CRUD', async () => {
      const ptcAuth = await apiLogin('ptc.quanpm');
      const s = uid();
      const maHocPhi = `HP_P5_${s}`;
      const maKhoanThu = `KT_P5_${s}`;

      try {
        seedAuthStorage(ptcAuth);
        renderPortal('/finance/fees');

        await waitFor(() => {
          expect(screen.getAllByText('HP_FEE_261').length).toBeGreaterThan(0);
        });
        expect(screen.getAllByText('KT_02').length).toBeGreaterThan(0);

        // Create HOCPHI
        fireEvent.click(
          screen.getByRole('button', { name: /Thiết lập mức học phí|Thêm biểu học phí|Thêm mức học phí/i })
        );
        const feeDialog = getLatestDialog();
        const maHpField = within(feeDialog).queryByLabelText(/Mã học phí|Mã biểu/i);
        if (maHpField) {
          fireEvent.change(maHpField, { target: { value: maHocPhi } });
        }
        fireEvent.change(findField(feeDialog, /Tên biểu|Tên học phí/i), {
          target: { value: `Biểu phí P5 ${s}` },
        });
        fireEvent.change(findField(feeDialog, /Đơn giá/i), {
          target: { value: '750000' },
        });
        fireEvent.change(findField(feeDialog, /Ngày áp dụng/i), {
          target: { value: '2026-09-01' },
        });
        fireEvent.change(findField(feeDialog, /Hạn nộp/i), {
          target: { value: '2026-12-31' },
        });
        fireEvent.click(within(feeDialog).getByRole('button', { name: /Lưu|Tạo|Thêm/i }));

        await waitFor(() => {
          expect(screen.getByText(`Biểu phí P5 ${s}`)).toBeInTheDocument();
        });

        // Create KHOANTHU for SV20230201
        fireEvent.click(screen.getByRole('button', { name: /Tạo khoản thu/i }));
        const invDialog = getLatestDialog();
        const maKtField = within(invDialog).queryByLabelText(/Mã khoản thu/i);
        if (maKtField) {
          fireEvent.change(maKtField, { target: { value: maKhoanThu } });
        }
        fireEvent.change(findField(invDialog, /Mã sinh viên/i), {
          target: { value: 'SV20230201' },
        });
        fireEvent.change(findField(invDialog, /Nội dung/i), {
          target: { value: `Khoản thu kiểm thử ${s}` },
        });
        fireEvent.change(findField(invDialog, /Số tiền/i), {
          target: { value: '1500000' },
        });
        fireEvent.change(findField(invDialog, /Hạn nộp/i), {
          target: { value: '2026-12-31' },
        });
        fireEvent.click(within(invDialog).getByRole('button', { name: /Lưu|Tạo|Thêm/i }));

        await waitFor(() => {
          expect(screen.getByText(`Khoản thu kiểm thử ${s}`)).toBeInTheDocument();
        });

        // Delete created KHOANTHU then HOCPHI
        const invRow = screen.getByText(`Khoản thu kiểm thử ${s}`).closest('tr');
        fireEvent.click(within(invRow).getByRole('button', { name: /Xóa/i }));
        confirmDangerModal(getLatestDialog());
        await waitFor(() => {
          expect(screen.queryByText(`Khoản thu kiểm thử ${s}`)).toBeNull();
        });

        const feeRow = screen.getByText(`Biểu phí P5 ${s}`).closest('tr');
        fireEvent.click(within(feeRow).getByRole('button', { name: /Xóa/i }));
        confirmDangerModal(getLatestDialog());
        await waitFor(() => {
          expect(screen.queryByText(`Biểu phí P5 ${s}`)).toBeNull();
        });
      } finally {
        const invoicesRes = await axios
          .get(`${API_BASE}/finance/invoices?maSinhVien=SV20230201`, authConfig(ptcAuth.token))
          .catch(() => null);
        for (const inv of invoicesRes?.data?.invoices || []) {
          if (inv.maKhoanThu === maKhoanThu || inv.noiDung === `Khoản thu kiểm thử ${s}`) {
            await axios
              .delete(`${API_BASE}/finance/invoices/${inv.maKhoanThu}`, authConfig(ptcAuth.token))
              .catch(() => {});
          }
        }
        const ratesRes = await axios
          .get(`${API_BASE}/finance/tuition-rates`, authConfig(ptcAuth.token))
          .catch(() => null);
        for (const rate of ratesRes?.data?.tuitionRates || []) {
          if (rate.maHocPhi === maHocPhi || rate.tenHocPhi === `Biểu phí P5 ${s}`) {
            await axios
              .delete(`${API_BASE}/finance/tuition-rates/${rate.maHocPhi}`, authConfig(ptcAuth.token))
              .catch(() => {});
          }
        }
      }
    });

    it('4.2 looks up student, enforces NO status dropdown, shows exact auto-status caption, validates maChungTu & soTienNop, and transitions to DaDong', async () => {
      const ptcAuth = await apiLogin('ptc.quanpm');
      const s = uid();
      const tempInvId = `KT_PAY_${s}`;
      const tempReceipt = `CT-P5-${s}`;

      // Create temporary unpaid invoice for SV20230201 so SV20230145 seeded KT_02/KT_03 stay untouched
      try {
        await axios.post(
          `${API_BASE}/finance/invoices`,
          {
            maKhoanThu: tempInvId,
            maSinhVien: 'SV20230201',
            noiDung: `Phí kiểm thử thanh toán ${s}`,
            soTienPhaiThu: 500000,
            hanNop: '2026-12-30',
          },
          authConfig(ptcAuth.token)
        );
        seedAuthStorage(ptcAuth);
        renderPortal('/finance/payments');

        const main = await screen.findByRole('main');

        // Lookup SV20230145 first to verify seeded debts, caption, NO status dropdown, and validation
        const searchInput =
          within(main).queryAllByPlaceholderText(/Nhập Mã SV/i)[0] ||
          findField(main, /Mã sinh viên/i);
        fireEvent.change(searchInput, { target: { value: 'SV20230145' } });
        fireEvent.click(screen.getByRole('button', { name: /Tra cứu/i }));

        await waitFor(() => {
          expect(screen.getAllByText('KT_02').length).toBeGreaterThan(0);
        });
        expect(screen.getAllByText('KT_03').length).toBeGreaterThan(0);
        expect(
          screen.getByText(
            'Hệ thống tự động chuyển trạng thái sang Đã đóng sau khi lưu giao dịch đủ số tiền'
          )
        ).toBeInTheDocument();

        // Strictly NO status dropdown in payment form
        const selects = Array.from(main.querySelectorAll('select'));
        for (const sel of selects) {
          const optionTexts = Array.from(sel.options).map((o) => o.value || o.textContent);
          expect(optionTexts).not.toContain('DaDong');
        }

        // Select KT_02 and test mismatched amount + duplicate maChungTu
        const kt02Row = screen.getAllByText('KT_02')[0].closest('tr');
        fireEvent.click(within(kt02Row).getByRole('button', { name: /Chọn thanh toán|Thanh toán/i }));

        const chungTuInput = findField(main, /Mã chứng từ/i);
        const soTienInput = findField(main, /Số tiền nộp/i);

        fireEvent.change(chungTuInput, { target: { value: 'CT-TEST-MISMATCH' } });
        fireEvent.change(soTienInput, { target: { value: '100000' } });
        fireEvent.click(
          screen.getByRole('button', { name: /Ghi nhận thanh toán|Xác nhận thanh toán|Lưu giao dịch/i })
        );

        await waitFor(() => {
          expect(screen.getByRole('alert')).toBeInTheDocument();
        });

        // Duplicate maChungTu CT-2026-0001 with exact amount 4900000 -> 409
        fireEvent.change(chungTuInput, { target: { value: 'CT-2026-0001' } });
        fireEvent.change(soTienInput, { target: { value: '4900000' } });
        fireEvent.click(
          screen.getByRole('button', { name: /Ghi nhận thanh toán|Xác nhận thanh toán|Lưu giao dịch/i })
        );

        await waitFor(() => {
          expect(screen.getByRole('alert')).toHaveTextContent(/chứng từ|tồn tại/i);
        });

        // Now lookup SV20230201 and pay tempInvId cleanly
        fireEvent.change(searchInput, { target: { value: 'SV20230201' } });
        fireEvent.click(screen.getByRole('button', { name: /Tra cứu/i }));

        await waitFor(() => {
          expect(screen.getAllByText(tempInvId).length).toBeGreaterThan(0);
        });

        const tempRow = screen.getAllByText(tempInvId)[0].closest('tr');
        fireEvent.click(within(tempRow).getByRole('button', { name: /Chọn thanh toán|Thanh toán/i }));
        fireEvent.change(findField(main, /Mã chứng từ/i), { target: { value: tempReceipt } });
        fireEvent.change(findField(main, /Số tiền nộp/i), { target: { value: '500000' } });
        fireEvent.click(
          screen.getByRole('button', { name: /Ghi nhận thanh toán|Xác nhận thanh toán|Lưu giao dịch/i })
        );

        await waitFor(() => {
          expect(screen.getByText(/Ghi nhận thanh toán thành công/i)).toBeInTheDocument();
        });
        await waitFor(() => {
          const updatedRow = screen.getAllByText(tempInvId)[0].closest('tr');
          expect(within(updatedRow).getAllByText(/Đã đóng|Hoàn tất/i).length).toBeGreaterThan(0);
        });
      } finally {
        await axios
          .delete(`${API_BASE}/finance/invoices/${tempInvId}`, authConfig(ptcAuth.token))
          .catch(() => {});
      }
    });

    it('4.3 renders financial KPIs, breakdowns, and debt list from /finance/stats & /finance/debts', async () => {
      const ptcAuth = await apiLogin('ptc.quanpm');
      const statsRes = await axios.get(`${API_BASE}/finance/stats`, authConfig(ptcAuth.token));
      expect(statsRes.status).toBe(200);

      seedAuthStorage(ptcAuth);
      renderPortal('/finance/stats');

      await waitFor(() => {
        expect(screen.getAllByText('CNTT-K68A').length).toBeGreaterThan(0);
      });
      expect(screen.getAllByText('KT_03').length).toBeGreaterThan(0);
      expect(screen.getAllByText(/HP_FEE_252|Biểu học phí HK2/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/HP_FEE_261|Biểu học phí HK1/i).length).toBeGreaterThan(0);
    });

    it('4.4 performs HocPhi notification CRUD and locks Edit/Delete on DaoTao notification TB_01', async () => {
      const ptcAuth = await apiLogin('ptc.quanpm');
      const title = `Thông báo Học phí P5 ${uid()}`;
      let createdId = null;

      try {
        seedAuthStorage(ptcAuth);
        renderPortal('/finance/notifications');

        await waitFor(() => {
          expect(screen.getByText('TB_02')).toBeInTheDocument();
        });
        expect(screen.getByText('TB_01')).toBeInTheDocument();

        // TB_01 (DaoTao) must only have Xem chi tiết — NO Sửa or Xóa
        const tb01Container =
          screen.getByText('TB_01').closest('tr') ||
          screen.getByText('TB_01').closest('article') ||
          screen.getByText('TB_01').closest('div');
        expect(
          within(tb01Container).getByRole('button', { name: /Xem chi tiết/i })
        ).toBeInTheDocument();
        expect(within(tb01Container).queryByRole('button', { name: /Sửa|Chỉnh sửa/i })).toBeNull();
        expect(within(tb01Container).queryByRole('button', { name: /Xóa/i })).toBeNull();

        // Create HocPhi notification via inline form (or modal if button opens one)
        const main = await screen.findByRole('main');
        const inlineBtn = within(main).queryByRole('button', { name: /Đăng thông báo học phí/i });
        if (inlineBtn) {
          fireEvent.change(findField(main, /Tiêu đề/i), {
            target: { value: title },
          });
          fireEvent.change(findField(main, /Nội dung/i), {
            target: { value: 'Nội dung thông báo học phí kiểm thử P5' },
          });
          fireEvent.click(inlineBtn);
        } else {
          fireEvent.click(screen.getByRole('button', { name: /Tạo thông báo|Đăng thông báo/i }));
          const createDialog = getLatestDialog();
          fireEvent.change(findField(createDialog, /Tiêu đề/i), {
            target: { value: title },
          });
          fireEvent.change(findField(createDialog, /Nội dung/i), {
            target: { value: 'Nội dung thông báo học phí kiểm thử P5' },
          });
          fireEvent.click(within(createDialog).getByRole('button', { name: /Đăng|Lưu|Tạo/i }));
        }

        await waitFor(() => {
          expect(screen.getByText(title)).toBeInTheDocument();
        });

        const listRes = await axios.get(`${API_BASE}/finance/notifications`, authConfig(ptcAuth.token));
        createdId = (listRes.data?.notifications || []).find((n) => n.tieuDe === title)?.maThongBao;

        // Edit HocPhi notification
        const createdContainer =
          screen.getByText(title).closest('tr') ||
          screen.getByText(title).closest('article') ||
          screen.getByText(title).closest('div');
        fireEvent.click(within(createdContainer).getByRole('button', { name: /Sửa|Chỉnh sửa/i }));
        const updatedTitle = `${title} Updated`;
        const editDialogs = screen.queryAllByRole('dialog');
        if (editDialogs.length > 0) {
          const editDialog = editDialogs[editDialogs.length - 1];
          fireEvent.change(findField(editDialog, /Tiêu đề/i), {
            target: { value: updatedTitle },
          });
          fireEvent.click(within(editDialog).getByRole('button', { name: /Lưu|Cập nhật/i }));
        } else {
          fireEvent.change(findField(main, /Tiêu đề/i), {
            target: { value: updatedTitle },
          });
          fireEvent.click(within(main).getByRole('button', { name: /Lưu thay đổi|Cập nhật/i }));
        }

        await waitFor(() => {
          expect(screen.getByText(updatedTitle)).toBeInTheDocument();
        });

        const updatedContainer =
          screen.getByText(updatedTitle).closest('tr') ||
          screen.getByText(updatedTitle).closest('article') ||
          screen.getByText(updatedTitle).closest('div');
        fireEvent.click(within(updatedContainer).getByRole('button', { name: /Xóa/i }));
        confirmDangerModal(getLatestDialog());

        await waitFor(() => {
          expect(screen.queryByText(updatedTitle)).toBeNull();
        });
      } finally {
        if (createdId) {
          await axios
            .delete(`${API_BASE}/finance/notifications/${createdId}`, authConfig(ptcAuth.token))
            .catch(() => {});
        }
      }
    });
  });

  describe('4. Phân hệ Quản trị viên (5.1 – 5.5, Live Backend)', () => {
    it('5.1 filters roles by profile type for unlinked profiles, exposes 5 fixed roles, and blocks self-lock / last active Admin', async () => {
      const adminAuth = await apiLogin('sys.khoipm');
      const pdtAuth = await apiLogin('pdt.huongnt');
      const s = uid();
      const tempStudentId = `SV_ADM_${s}`;
      const tempUsername = `sv.adm.${s.toLowerCase()}`;

      // Create an isolated unlinked student so seeded SV20230201 & GV003 stay untouched
      try {
        await axios.post(
          `${API_BASE}/academic/students`,
          {
            maSinhVien: tempStudentId,
            hoTen: 'Sinh Viên Cấp TK P5',
            lopSinhHoat: 'CNTT-K68A',
          },
          authConfig(pdtAuth.token)
        );
        seedAuthStorage(adminAuth);
        renderPortal('/admin/accounts');

        await waitFor(() => {
          expect(screen.getByText('sys.khoipm')).toBeInTheDocument();
        });

        // Open Create Account modal and verify unlinked profiles + role auto-filtering
        fireEvent.click(screen.getByRole('button', { name: /Tạo tài khoản/i }));
        const createDialog = getLatestDialog();

        const loaiSelect = findField(createDialog, /^Loại hồ sơ/i);
        const hoSoSelect = findField(createDialog, /^Hồ sơ/i);
        const roleSelect = findField(createDialog, /^Vai trò/i);

      // SINHVIEN -> shows SV20230201 & tempStudentId, filters role to SINH_VIEN
      fireEvent.change(loaiSelect, { target: { value: 'SINHVIEN' } });
      expect(within(hoSoSelect).getByText(/SV20230201/)).toBeInTheDocument();
      expect(within(hoSoSelect).getByText(new RegExp(tempStudentId))).toBeInTheDocument();
      expect(Array.from(roleSelect.options).map((o) => o.value).filter(Boolean)).toEqual(['SINH_VIEN']);

      // GIANGVIEN -> shows GV003, filters role to GIANG_VIEN
      fireEvent.change(loaiSelect, { target: { value: 'GIANGVIEN' } });
      expect(within(hoSoSelect).getByText(/GV003/)).toBeInTheDocument();
      expect(Array.from(roleSelect.options).map((o) => o.value).filter(Boolean)).toEqual(['GIANG_VIEN']);

      // NHANVIEN -> filters roles to 3 staff roles
      fireEvent.change(loaiSelect, { target: { value: 'NHANVIEN' } });
      expect(Array.from(roleSelect.options).map((o) => o.value).filter(Boolean).sort()).toEqual([
        'PHONG_DAO_TAO',
        'PHONG_TAI_CHINH',
        'QUAN_TRI_VIEN',
      ]);

      // Switch back to SINHVIEN and create account on tempStudentId
      fireEvent.change(loaiSelect, { target: { value: 'SINHVIEN' } });
      fireEvent.change(hoSoSelect, { target: { value: tempStudentId } });
      fireEvent.change(findField(createDialog, /Tên đăng nhập/i), {
        target: { value: tempUsername },
      });
      fireEvent.change(findField(createDialog, /Mật khẩu/i), {
        target: { value: '123456' },
      });
      fireEvent.click(within(createDialog).getByRole('button', { name: /Tạo tài khoản|Lưu/i }));

      await waitFor(() => {
        expect(screen.getByText(tempUsername)).toBeInTheDocument();
      });

      // Verify Role Change UI has all 5 fixed roles and surfaces 400 error on incompatible role
      const tempRow = screen.getByText(tempUsername).closest('tr');
      fireEvent.click(within(tempRow).getByRole('button', { name: /Đổi vai trò/i }));
      const roleDialog = getLatestDialog();
      const changeRoleSelect = findField(roleDialog, /Vai trò/i);
      expect(Array.from(changeRoleSelect.options).map((o) => o.value).filter(Boolean).sort()).toEqual([
        'GIANG_VIEN',
        'PHONG_DAO_TAO',
        'PHONG_TAI_CHINH',
        'QUAN_TRI_VIEN',
        'SINH_VIEN',
      ]);
      fireEvent.change(changeRoleSelect, { target: { value: 'GIANG_VIEN' } });
      fireEvent.click(within(roleDialog).getByRole('button', { name: /Lưu|Cập nhật|Xác nhận/i }));
      await waitFor(() => {
        expect(within(roleDialog).queryByRole('alert') || screen.getByRole('alert')).toBeInTheDocument();
      });
      const closeRoleBtn = within(roleDialog).queryAllByRole('button', { name: /Đóng|Hủy/i })[0];
      if (closeRoleBtn) fireEvent.click(closeRoleBtn);

      // Verify self-lock / locking last active Admin (sys.khoipm) shows backend error
      const adminRow = screen.getByText('sys.khoipm').closest('tr');
      fireEvent.click(within(adminRow).getByRole('button', { name: /^Khóa$/i }));
      const dialogs = screen.queryAllByRole('dialog');
      if (dialogs.length > 0) {
        const confirmBtn = within(dialogs[dialogs.length - 1]).queryByRole('button', {
          name: /Xác nhận|Khóa|Đồng ý/i,
        });
        if (confirmBtn) fireEvent.click(confirmBtn);
      }

        await waitFor(() => {
          expect(screen.getByRole('alert')).toHaveTextContent(
            /Không thể tự khóa tài khoản của chính mình|Không thể khóa Quản trị viên cuối cùng đang hoạt động/i
          );
        });
      } finally {
        await axios
          .delete(`${API_BASE}/academic/students/${tempStudentId}`, authConfig(pdtAuth.token))
          .catch(() => {});
      }
    });

    it('5.2 validates and saves THOIHANHOCKY deadlines and CAUHINHHETHONG configs, then restores seed values', async () => {
      const adminAuth = await apiLogin('sys.khoipm');
      const dlBefore = await axios.get(`${API_BASE}/admin/semesters-deadlines`, authConfig(adminAuth.token));
      const cfgBefore = await axios.get(`${API_BASE}/admin/configs`, authConfig(adminAuth.token));

      const hk1OrigDeadlines =
        (dlBefore.data?.semesters || []).find((s) => s.maHocKy === 'HK1_2026_2027')?.thoiHan || [];
      const origCh01 = (cfgBefore.data?.configs || []).find((c) => c.maCauHinh === 'CH_01');

      try {
        seedAuthStorage(adminAuth);
        renderPortal('/admin/configs');

        await waitFor(() => {
          expect(screen.getByDisplayValue('24')).toBeInTheDocument();
        });

        // Verify 3 deadline rows exist
        expect(screen.getAllByText(/Đăng ký học phần/i).length).toBeGreaterThan(0);
        expect(screen.getAllByText(/Hủy đăng ký/i).length).toBeGreaterThan(0);
        expect(screen.getAllByText(/Nhập điểm/i).length).toBeGreaterThan(0);

        // Test invalid batDau >= ketThuc validation
        const dtInputs = Array.from(document.querySelectorAll('input[type="datetime-local"]'));
        expect(dtInputs.length).toBeGreaterThanOrEqual(6);
        const origStart0 = dtInputs[0].value;
        fireEvent.change(dtInputs[0], { target: { value: '2027-12-31T23:59' } });
        fireEvent.click(screen.getByRole('button', { name: /Lưu thời hạn/i }));
        await waitFor(() => {
          expect(screen.getByRole('alert')).toBeInTheDocument();
        });

        // Restore valid value and save THOIHANHOCKY
        fireEvent.change(dtInputs[0], { target: { value: origStart0 } });
        fireEvent.click(screen.getByRole('button', { name: /Lưu thời hạn/i }));
        await waitFor(() => {
          expect(screen.getByText(/Cập nhật thời hạn học kỳ thành công|Đã lưu thời hạn/i)).toBeInTheDocument();
        });

        // Update CAUHINHHETHONG CH_01 (24 -> 26)
        const ch01Input = screen.getByDisplayValue('24');
        fireEvent.change(ch01Input, { target: { value: '26' } });
        fireEvent.click(screen.getByRole('button', { name: /Lưu tham số|Lưu cấu hình/i }));
        await waitFor(() => {
          expect(screen.getByText(/Cập nhật cấu hình hệ thống thành công|Đã lưu cấu hình/i)).toBeInTheDocument();
        });
      } finally {
        if (hk1OrigDeadlines.length > 0) {
          await axios
            .put(
              `${API_BASE}/admin/semesters-deadlines`,
              {
                maHocKy: 'HK1_2026_2027',
                deadlines: hk1OrigDeadlines.map((d) => ({
                  loaiThoiHan: d.loaiThoiHan,
                  batDau: d.batDau,
                  ketThuc: d.ketThuc,
                })),
              },
              authConfig(adminAuth.token)
            )
            .catch(() => {});
        }
        if (origCh01) {
          await axios
            .put(
              `${API_BASE}/admin/configs`,
              { configs: [{ maCauHinh: 'CH_01', giaTri: origCh01.giaTri }] },
              authConfig(adminAuth.token)
            )
            .catch(() => {});
        }
      }
    });

    it('5.3 filters NHATKYHETHONG logs by hanhDong, actor, and date range', async () => {
      const adminAuth = await apiLogin('sys.khoipm');
      seedAuthStorage(adminAuth);
      renderPortal('/admin/logs');

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Lọc/i })).not.toBeDisabled();
      });

      const main = document.querySelector('main');
      fireEvent.change(findField(main, /Hành động/i), {
        target: { value: 'SEED_SYSTEM' },
      });
      fireEvent.change(findField(main, /Người thực hiện/i), {
        target: { value: 'sys.khoipm' },
      });
      fireEvent.change(findField(main, /Từ ngày/i), {
        target: { value: '2026-08-01' },
      });
      fireEvent.change(findField(main, /Đến ngày/i), {
        target: { value: '2026-08-31' },
      });
      fireEvent.click(screen.getByRole('button', { name: /Lọc/i }));

      await waitFor(() => {
        expect(screen.getByText('SEED_SYSTEM')).toBeInTheDocument();
        expect(screen.queryByText('SEND_REMINDER')).toBeNull();
      });
    });

    it('5.4 downloads uniportal-backup.db via /admin/backup (responseType: blob)', async () => {
      const adminAuth = await apiLogin('sys.khoipm');
      const origCreateObjectURL = URL.createObjectURL;
      const origRevokeObjectURL = URL.revokeObjectURL;

      URL.createObjectURL = vi.fn(() => 'blob:mock-backup-url');
      URL.revokeObjectURL = vi.fn();
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
      const getSpy = vi.spyOn(axiosClient, 'get');

      try {
        seedAuthStorage(adminAuth);
        renderPortal('/admin/backup');

        const downloadBtn = await screen.findByRole('button', {
          name: /Tải xuống bản sao lưu|Sao lưu/i,
        });
        fireEvent.click(downloadBtn);

        await waitFor(() => {
          expect(getSpy).toHaveBeenCalledWith(
            '/admin/backup',
            expect.objectContaining({ responseType: 'blob' })
          );
        });
        await waitFor(() => {
          expect(URL.createObjectURL).toHaveBeenCalled();
        });
      } finally {
        URL.createObjectURL = origCreateObjectURL;
        URL.revokeObjectURL = origRevokeObjectURL;
      }
    });

    it('5.5 renders read-only notifications page with detail modal and zero create/edit/delete controls', async () => {
      const adminAuth = await apiLogin('sys.khoipm');
      seedAuthStorage(adminAuth);
      renderPortal('/admin/notifications');

      await waitFor(() => {
        expect(screen.getByText(/TB_01/)).toBeInTheDocument();
      });
      expect(screen.getByText(/TB_02/)).toBeInTheDocument();
      expect(screen.getAllByText(/Chỉ đọc|Read-only/i).length).toBeGreaterThan(0);

      const main = document.querySelector('main');
      expect(within(main).queryByRole('button', { name: /Tạo thông báo|Đăng thông báo/i })).toBeNull();
      expect(within(main).queryByRole('button', { name: /Sửa|Chỉnh sửa/i })).toBeNull();
      expect(within(main).queryByRole('button', { name: /Xóa/i })).toBeNull();

      // Open detail modal
      const detailBtns = within(main).getAllByRole('button', { name: /Xem chi tiết/i });
      fireEvent.click(detailBtns[0]);
      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getAllByRole('button', { name: /Đóng/i }).length).toBeGreaterThan(0);
    });
  });
});
