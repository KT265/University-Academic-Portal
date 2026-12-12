import fs from 'node:fs';
import path from 'node:path';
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
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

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
  if (loading) {
    return <div>Đang tải...</div>;
  }
  if (!token || !user) {
    return <Navigate to="/login" replace />;
  }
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

async function submitLoginForm(username, password) {
  const userInput = screen.getByLabelText('Tên đăng nhập');
  const pwInput = screen.getByLabelText('Mật khẩu');
  fireEvent.change(userInput, { target: { value: username } });
  fireEvent.change(pwInput, { target: { value: password } });
  fireEvent.click(screen.getByRole('button', { name: /Đăng nhập/i }));
}

describe('UniPortal Phase 4 Black-Box Acceptance & Live Integration Suite', () => {
  beforeAll(async () => {
    const res = await axiosClient.get('/health');
    expect(res.status).toBe(200);
    expect(res.data?.status).toBe('ok');
  });

  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  describe('1. Build & Dependencies Verification', () => {
    it('includes axios, react-router-dom, and lucide-react in frontend/package.json', () => {
      const pkgPath = path.resolve(process.cwd(), 'package.json');
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      expect(pkg.dependencies).toBeDefined();
      expect(pkg.dependencies.axios).toBeTruthy();
      expect(pkg.dependencies['react-router-dom']).toBeTruthy();
      expect(pkg.dependencies['lucide-react']).toBeTruthy();
    });
  });

  describe('2. Login, RBAC & 401 Session Handling (Live Backend)', () => {
    it('displays exact "Đăng nhập không thành công" for wrong password and locked account sv20230199', async () => {
      renderPortal('/login');

      // Wrong password
      await submitLoginForm('sv20230145', 'wrong_password_123');
      const alertWrong = await screen.findByRole('alert');
      expect(alertWrong).toHaveTextContent('Đăng nhập không thành công');
      expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull();

      // Locked account sv20230199 (correct password 123456 but BiKhoa)
      await submitLoginForm('sv20230199', '123456');
      const alertLocked = await screen.findByRole('alert');
      expect(alertLocked).toHaveTextContent('Đăng nhập không thành công');
      expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull();
    });

    it('renders standard login form with password toggle, no quick-fill demo buttons, and logs in via username/password', async () => {
      renderPortal('/login');

      const userInput = screen.getByLabelText('Tên đăng nhập');
      const pwInput = screen.getByLabelText('Mật khẩu');
      expect(userInput).toHaveAttribute('placeholder', 'Nhập mã sinh viên hoặc mã cán bộ');
      expect(pwInput).toHaveAttribute('placeholder', 'Nhập mật khẩu');
      expect(pwInput).toHaveAttribute('type', 'password');

      // Show/hide password toggle
      const showBtn = screen.getByRole('button', { name: 'Hiện mật khẩu' });
      fireEvent.click(showBtn);
      expect(pwInput).toHaveAttribute('type', 'text');
      const hideBtn = screen.getByRole('button', { name: 'Ẩn mật khẩu' });
      fireEvent.click(hideBtn);
      expect(pwInput).toHaveAttribute('type', 'password');

      // Absence of Quick-Fill Demo Accounts section & buttons
      expect(screen.queryByText(/Điền nhanh tài khoản Demo/i)).toBeNull();
      for (const label of [
        'Sinh viên',
        'Giảng viên',
        'Phòng Đào tạo',
        'Phòng Tài chính',
        'Quản trị viên',
      ]) {
        expect(screen.queryByRole('button', { name: label })).toBeNull();
      }

      // Standard username/password form submission
      await submitLoginForm('sv20230145', '123456');
      await waitFor(
        () => {
          expect(screen.getByTestId('test-location-pathname')).toHaveTextContent('/student/profile');
        },
        { timeout: 4000 }
      );
      expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBeTruthy();
    });

    it.each([
      {
        username: 'pdt.huongnt',
        roleName: 'Phòng Đào tạo',
        expectedPath: '/academic/students',
        expectedSidebarCount: 7,
      },
      {
        username: 'ptc.quanpm',
        roleName: 'Phòng Tài chính',
        expectedPath: '/finance/fees',
        expectedSidebarCount: 4,
      },
      {
        username: 'sys.khoipm',
        roleName: 'Quản trị viên',
        expectedPath: '/admin/accounts',
        expectedSidebarCount: 5,
      },
    ])(
      'routes $username ($roleName) to $expectedPath with $expectedSidebarCount sidebar items and working Logout',
      async ({ username, roleName, expectedPath, expectedSidebarCount }) => {
        renderPortal('/login');

        await submitLoginForm(username, '123456');

        await waitFor(
          () => {
            expect(screen.getByTestId('test-location-pathname')).toHaveTextContent(expectedPath);
          },
          { timeout: 4000 }
        );

        expect(
          screen.queryByText(
            'Chức năng nghiệp vụ cho vai trò này thuộc Giai đoạn 5 và đang được phát triển.'
          )
        ).toBeNull();

        const nav = screen.getByRole('navigation', { name: 'Điều hướng chính' });
        expect(within(nav).getAllByRole('link')).toHaveLength(expectedSidebarCount);
        expect(screen.getAllByText(roleName).length).toBeGreaterThan(0);

        // Open Account dropdown and click Đăng xuất
        const accountBtn = document.querySelector('header button[aria-haspopup="menu"]');
        expect(accountBtn).not.toBeNull();
        fireEvent.click(accountBtn);

        const menu = await screen.findByRole('menu');
        fireEvent.click(within(menu).getByRole('menuitem', { name: /Đăng xuất/i }));

        await waitFor(() => {
          expect(screen.getByRole('button', { name: /Đăng nhập/i })).toBeInTheDocument();
        });
        expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull();
      }
    );

    it('clears auth and redirects to /login when GET /api/common/profile returns 401 for an invalid JWT', async () => {
      localStorage.setItem(TOKEN_STORAGE_KEY, 'invalid.jwt.token.value');
      localStorage.setItem(
        USER_STORAGE_KEY,
        JSON.stringify({ maVaiTro: 'SINH_VIEN', tenDangNhap: 'sv20230145' })
      );
      localStorage.setItem(PERMISSIONS_STORAGE_KEY, JSON.stringify(['Q01']));

      renderPortal('/student/profile');

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Đăng nhập/i })).toBeInTheDocument();
      });
      expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull();
      expect(localStorage.getItem(USER_STORAGE_KEY)).toBeNull();
      expect(localStorage.getItem(PERMISSIONS_STORAGE_KEY)).toBeNull();
    });
  });

  describe('3. Shared Shell (AppLayout, Account Menu, ChangePasswordModal, NotificationsModal)', () => {
    it('renders student portal shell without 5-role switcher, and verifies Account Menu, ChangePasswordModal (restored to 123456), and NotificationsModal', async () => {
      renderPortal('/login');
      await submitLoginForm('sv20230145', '123456');

      await waitFor(
        () => {
          expect(screen.getByText('Tổng quan & Hồ sơ sinh viên')).toBeInTheDocument();
        },
        { timeout: 4000 }
      );

      // Top Header & Sidebar: Portal label = Cổng Sinh viên, NO 5-role switcher buttons
      const header = document.querySelector('header');
      expect(header).not.toBeNull();
      expect(within(header).queryByRole('button', { name: 'Phòng Đào tạo' })).toBeNull();
      expect(within(header).queryByRole('button', { name: 'Phòng Tài chính' })).toBeNull();
      expect(within(header).queryByRole('button', { name: 'Quản trị viên' })).toBeNull();
      expect(within(header).queryByRole('button', { name: 'Giảng viên' })).toBeNull();

      // Sidebar has Student links, not Lecturer links
      const nav = screen.getByRole('navigation', { name: 'Điều hướng chính' });
      expect(within(nav).getByText('Tổng quan')).toBeInTheDocument();
      expect(within(nav).getByText('Đăng ký học phần')).toBeInTheDocument();
      expect(within(nav).getByText('Thời khóa biểu')).toBeInTheDocument();
      expect(within(nav).getByText('Kết quả học tập')).toBeInTheDocument();
      expect(within(nav).getByText('Học phí & Công nợ')).toBeInTheDocument();
      expect(within(nav).queryByText('Lịch coi thi')).toBeNull();
      expect(within(nav).queryByText('Nhập điểm')).toBeNull();

      // NotificationsModal with live /api/common/notifications
      fireEvent.click(screen.getByRole('button', { name: 'Thông báo' }));
      const notifDialog = await screen.findByRole('dialog');
      expect(within(notifDialog).getByText('Thông báo hệ thống')).toBeInTheDocument();
      await waitFor(() => {
        expect(
          within(notifDialog).getByText('Mở cổng đăng ký học phần HK1 2026-2027')
        ).toBeInTheDocument();
      });
      // Filter by Cá nhân
      fireEvent.click(within(notifDialog).getByRole('button', { name: 'Cá nhân' }));
      await waitFor(() => {
        expect(
          within(notifDialog).getByText('Nhắc nhở khoản thu quá hạn cá nhân')
        ).toBeInTheDocument();
      });
      fireEvent.click(within(notifDialog).getAllByRole('button', { name: 'Đóng' })[0]);

      // Account dropdown menu: Xem thông tin cá nhân, Đổi mật khẩu, Đăng xuất
      const accountBtn = screen.getByRole('button', { name: /SV20230145/i });
      fireEvent.click(accountBtn);
      const menu = screen.getByRole('menu');
      expect(within(menu).getByRole('menuitem', { name: /Xem thông tin cá nhân/i })).toBeInTheDocument();
      expect(within(menu).getByRole('menuitem', { name: /Đổi mật khẩu/i })).toBeInTheDocument();
      expect(within(menu).getByRole('menuitem', { name: /Đăng xuất/i })).toBeInTheDocument();

      // Open ChangePasswordModal and change password then restore to '123456'
      fireEvent.click(within(menu).getByRole('menuitem', { name: /Đổi mật khẩu/i }));
      const pwDialog = await screen.findByRole('dialog');

      fireEvent.change(within(pwDialog).getByLabelText('Mật khẩu hiện tại'), {
        target: { value: '123456' },
      });
      fireEvent.change(within(pwDialog).getByLabelText(/^Mật khẩu mới/i), {
        target: { value: '654321' },
      });
      fireEvent.change(within(pwDialog).getByLabelText('Xác nhận mật khẩu mới'), {
        target: { value: '654321' },
      });
      fireEvent.click(within(pwDialog).getByRole('button', { name: 'Cập nhật mật khẩu' }));

      await waitFor(() => {
        expect(within(pwDialog).getByText('Đổi mật khẩu thành công')).toBeInTheDocument();
      });

      // Immediately restore password back to '123456'
      fireEvent.change(within(pwDialog).getByLabelText('Mật khẩu hiện tại'), {
        target: { value: '654321' },
      });
      fireEvent.change(within(pwDialog).getByLabelText(/^Mật khẩu mới/i), {
        target: { value: '123456' },
      });
      fireEvent.change(within(pwDialog).getByLabelText('Xác nhận mật khẩu mới'), {
        target: { value: '123456' },
      });
      fireEvent.click(within(pwDialog).getByRole('button', { name: 'Cập nhật mật khẩu' }));

      await waitFor(() => {
        expect(within(pwDialog).getByText('Đổi mật khẩu thành công')).toBeInTheDocument();
      });
    });

    it('renders lecturer portal navigation in Left Sidebar for gv.hunglv', async () => {
      renderPortal('/login');
      await submitLoginForm('gv.hunglv', '123456');

      await waitFor(() => {
        expect(screen.getByText('Tổng quan & Hồ sơ giảng viên')).toBeInTheDocument();
      });

      const nav = screen.getByRole('navigation', { name: 'Điều hướng chính' });
      expect(within(nav).getByText('Tổng quan')).toBeInTheDocument();
      expect(within(nav).getByText('Thời khóa biểu')).toBeInTheDocument();
      expect(within(nav).getByText('Lịch coi thi')).toBeInTheDocument();
      expect(within(nav).getByText('Nhập điểm')).toBeInTheDocument();
      expect(within(nav).queryByText('Đăng ký học phần')).toBeNull();
      expect(within(nav).queryByText('Học phí & Công nợ')).toBeNull();
    });
  });

  describe('4. Student Portal Screens 1.1 – 1.5 (sv20230145, Live Backend)', () => {
    it('1.1 displays SINHVIEN ERD fields + derived age + read-only soTinChiTichLuy without relative section, and saves profile update', async () => {
      renderPortal('/login');
      await submitLoginForm('sv20230145', '123456');

      await waitFor(
        () => {
          expect(screen.getByText('Tổng quan & Hồ sơ sinh viên')).toBeInTheDocument();
        },
        { timeout: 4000 }
      );

      // Read-only SINHVIEN fields
      const maSvInput = screen.getByLabelText('Mã sinh viên');
      const hoTenInput = screen.getByLabelText('Họ và tên');
      const lopInput = screen.getByLabelText('Lớp sinh hoạt');
      const tcInput = screen.getByLabelText('Số tín chỉ tích lũy');

      expect(maSvInput).toHaveValue('SV20230145');
      expect(maSvInput).toHaveAttribute('readonly');
      expect(hoTenInput).toHaveValue('Nguyễn Văn An');
      expect(hoTenInput).toHaveAttribute('readonly');
      expect(lopInput).toHaveValue('CNTT-K68A');
      expect(lopInput).toHaveAttribute('readonly');
      expect(tcInput).toHaveValue('3 tín chỉ');
      expect(tcInput).toHaveAttribute('readonly');

      // Derived age badge present
      expect(screen.getByText(/\d+\s+tuổi/)).toBeInTheDocument();

      // NO relative/guardian section
      expect(screen.queryByText(/người thân/i)).toBeNull();
      expect(screen.queryByText(/phụ huynh/i)).toBeNull();

      // Update phone & address via PUT /api/student/profile
      const phoneInput = screen.getByLabelText('Số điện thoại');
      const addrInput = screen.getByLabelText('Địa chỉ');
      const origPhone = phoneInput.value;
      const origAddr = addrInput.value;

      fireEvent.change(phoneInput, { target: { value: '0912345999' } });
      fireEvent.change(addrInput, { target: { value: 'Quận Tây Hồ, Hà Nội' } });
      fireEvent.click(screen.getByRole('button', { name: /Lưu thay đổi/i }));

      await waitFor(() => {
        expect(
          screen.getByText('Cập nhật hồ sơ sinh viên thành công')
        ).toBeInTheDocument();
      });

      // Restore original values
      fireEvent.change(phoneInput, { target: { value: origPhone } });
      fireEvent.change(addrInput, { target: { value: origAddr } });
      fireEvent.click(screen.getByRole('button', { name: /Lưu thay đổi/i }));
      await waitFor(() => {
        expect(
          screen.getByText('Cập nhật hồ sơ sinh viên thành công')
        ).toBeInTheDocument();
      });
    });

    it('1.2 displays THOIHANHOCKY status banner, open courses with prereq/capacity indicators, and ConfirmModal before canceling', async () => {
      renderPortal('/login');
      await submitLoginForm('sv20230145', '123456');

      fireEvent.click(
        await screen.findByRole('link', { name: 'Đăng ký học phần' }, { timeout: 4000 })
      );

      await waitFor(() => {
        expect(screen.getByText('Đăng ký & Hủy học phần')).toBeInTheDocument();
      });

      // THOIHANHOCKY status banner
      expect(
        screen.getByText(/THOIHANHOCKY: Đang mở đăng ký học phần/i)
      ).toBeInTheDocument();

      // Open courses indicators: prereq missing (CS301 requires CS202) & full (CS201_01 50/50)
      expect(screen.getByText(/Thiếu tiên quyết:\s*CS202/i)).toBeInTheDocument();
      expect(screen.getByText('Đủ sĩ số')).toBeInTheDocument();
      expect(screen.getByText('LHP_261_CS102_01')).toBeInTheDocument();

      // Register LHP_261_CS102_01
      const openSectionCard = screen
        .getByText('1. Danh sách lớp học phần đang mở')
        .closest('section');
      const cs102Row = within(openSectionCard)
        .getByText('LHP_261_CS102_01')
        .closest('tr');
      fireEvent.click(within(cs102Row).getByRole('button', { name: 'Đăng ký' }));

      await waitFor(() => {
        expect(screen.getByText('Đăng ký học phần thành công')).toBeInTheDocument();
      });

      // Wait for registration list to reload with LHP_261_CS102_01
      const regSectionCard = screen
        .getByText('2. Danh sách lớp học phần đã đăng ký')
        .closest('section');
      const regCodeCell = await within(regSectionCard).findByText(
        'LHP_261_CS102_01',
        {},
        { timeout: 4000 }
      );
      const regRow = regCodeCell.closest('tr');
      fireEvent.click(within(regRow).getByRole('button', { name: 'Hủy đăng ký' }));

      const confirmDialog = await screen.findByRole('dialog');
      expect(
        within(confirmDialog).getByText('Xác nhận hủy đăng ký học phần')
      ).toBeInTheDocument();
      expect(within(confirmDialog).getByText('LHP_261_CS102_01')).toBeInTheDocument();

      fireEvent.click(within(confirmDialog).getByRole('button', { name: 'Xác nhận hủy' }));

      await waitFor(
        () => {
          expect(screen.getByText('Hủy đăng ký học phần thành công')).toBeInTheDocument();
          expect(within(regSectionCard).queryByText('LHP_261_CS102_01')).toBeNull();
        },
        { timeout: 4000 }
      );
    });

    it('1.3 renders bordered weekly grid table populated from LICHHOC', async () => {
      renderPortal('/login');
      await submitLoginForm('sv20230145', '123456');

      fireEvent.click(
        await screen.findByRole('link', { name: 'Thời khóa biểu' }, { timeout: 4000 })
      );

      await waitFor(() => {
        expect(screen.getByText('Thời khóa biểu tuần')).toBeInTheDocument();
      });

      // Grid header & slots
      expect(screen.getByText('Ca / Tiết')).toBeInTheDocument();
      expect(screen.getByText('Thứ 2')).toBeInTheDocument();
      expect(screen.getByText('Chủ nhật')).toBeInTheDocument();
      expect(screen.getByText('Tiết 1–3')).toBeInTheDocument();

      // Populated from LICHHOC for SV20230145 in HK1_2026_2027
      await waitFor(() => {
        expect(screen.getByText('LHP_261_CS201_01')).toBeInTheDocument();
      });
      expect(screen.getByText('LHP_261_CS202_01')).toBeInTheDocument();
      expect(screen.getByText('Cấu trúc Dữ liệu & Giải thuật')).toBeInTheDocument();
      expect(screen.getByText('Cơ sở Dữ liệu')).toBeInTheDocument();
    });

    it('1.4 renders semester grades with Đạt/Thi lại/Học lại badges and published exam schedule (daCongBo = 1)', async () => {
      renderPortal('/login');
      await submitLoginForm('sv20230145', '123456');

      fireEvent.click(
        await screen.findByRole('link', { name: 'Kết quả học tập' }, { timeout: 4000 })
      );

      await waitFor(
        () => {
          expect(screen.getByText('Kết quả học tập & Lịch thi')).toBeInTheDocument();
        },
        { timeout: 4000 }
      );

      // Grades & Badges
      expect(screen.getByText('Nhập môn Lập trình')).toBeInTheDocument();
      expect(screen.getByText('Toán rời rạc')).toBeInTheDocument();
      expect(screen.getByText('Kỹ thuật Lập trình')).toBeInTheDocument();
      expect(screen.getAllByText('Đạt').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Thi lại').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Học lại').length).toBeGreaterThan(0);

      // Published exams tab (daCongBo = 1)
      fireEvent.click(screen.getByRole('button', { name: /Lịch thi đã công bố/i }));

      await waitFor(() => {
        expect(screen.getByText('LT_261_CS201')).toBeInTheDocument();
      });
      expect(screen.getByText('LT_261_CS202')).toBeInTheDocument();
      // Unpublished exam (daCongBo = 0) must NOT appear
      expect(screen.queryByText('LT_261_CS301')).toBeNull();
    });

    it('1.5 renders tuition KPIs, KHOANTHU (including overdue ConNo), and THANHTOAN receipts + receipt modal', async () => {
      renderPortal('/login');
      await submitLoginForm('sv20230145', '123456');

      fireEvent.click(
        await screen.findByRole('link', { name: 'Học phí & Công nợ' }, { timeout: 4000 })
      );

      await waitFor(
        () => {
          expect(screen.getByText('Tổng phải thu')).toBeInTheDocument();
        },
        { timeout: 4000 }
      );

      // KPI cards & totals
      expect(screen.getAllByText('11.950.000 đ').length).toBeGreaterThan(0);
      expect(screen.getAllByText('5.850.000 đ').length).toBeGreaterThan(0);
      expect(screen.getAllByText('6.100.000 đ').length).toBeGreaterThan(0);

      // KHOANTHU including overdue ConNo (KT_03)
      expect(screen.getByText('KT_03')).toBeInTheDocument();
      expect(screen.getByText('Còn nợ (Quá hạn)')).toBeInTheDocument();
      expect(screen.getByText('Quá hạn')).toBeInTheDocument();
      expect(screen.getAllByText('Đã đóng').length).toBeGreaterThan(1);
      expect(screen.getByText('Chưa đóng')).toBeInTheDocument();

      // THANHTOAN receipt & Electronic Receipt Modal
      expect(screen.getByText('CT-2026-0001')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /Xem biên lai/i }));

      const receiptDialog = await screen.findByRole('dialog');
      expect(within(receiptDialog).getByText('Biên lai điện tử')).toBeInTheDocument();
      expect(within(receiptDialog).getByText('CT-2026-0001')).toBeInTheDocument();
      expect(within(receiptDialog).getByText('5.850.000 đ')).toBeInTheDocument();
    });
  });

  describe('5. Lecturer Portal Screens 2.1 – 2.4 (gv.hunglv, Live Backend)', () => {
    it('2.1 keeps maGiangVien, hoTen, hocVi, boMon read-only and saves allowed fields via PUT /lecturer/profile', async () => {
      renderPortal('/login');
      await submitLoginForm('gv.hunglv', '123456');

      await waitFor(() => {
        expect(screen.getByText('Tổng quan & Hồ sơ giảng viên')).toBeInTheDocument();
      });

      // Read-only inputs
      const maGvInput = screen.getByDisplayValue('GV001');
      const hoTenInput = screen.getByDisplayValue('Lê Văn Hùng');
      const hocViInput = screen.getByDisplayValue('Tiến sĩ');
      const boMonInput = screen.getByDisplayValue('Khoa học Máy tính');

      expect(maGvInput).toHaveAttribute('readonly');
      expect(maGvInput).toBeDisabled();
      expect(hoTenInput).toHaveAttribute('readonly');
      expect(hoTenInput).toBeDisabled();
      expect(hocViInput).toHaveAttribute('readonly');
      expect(hocViInput).toBeDisabled();
      expect(boMonInput).toHaveAttribute('readonly');
      expect(boMonInput).toBeDisabled();

      // Update editable phone via PUT /lecturer/profile
      const phoneInput = screen.getByLabelText('Số điện thoại');
      const origPhone = phoneInput.value;

      fireEvent.change(phoneInput, { target: { value: '0988111999' } });
      fireEvent.click(screen.getByRole('button', { name: /Lưu thay đổi/i }));

      await waitFor(() => {
        expect(
          screen.getByText('Cập nhật hồ sơ giảng viên thành công')
        ).toBeInTheDocument();
      });

      // Restore original phone
      fireEvent.change(phoneInput, { target: { value: origPhone } });
      fireEvent.click(screen.getByRole('button', { name: /Lưu thay đổi/i }));
      await waitFor(() => {
        expect(
          screen.getByText('Cập nhật hồ sơ giảng viên thành công')
        ).toBeInTheDocument();
      });
    });

    it('2.2 clicking a scheduled class loads student roster and navigates to /lecturer/grades?classId=...', async () => {
      renderPortal('/login');
      await submitLoginForm('gv.hunglv', '123456');

      await waitFor(() => {
        expect(screen.getByText('Tổng quan & Hồ sơ giảng viên')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('link', { name: 'Thời khóa biểu' }));

      await waitFor(() => {
        expect(
          screen.getByText('Thời khóa biểu giảng dạy & Danh sách sinh viên')
        ).toBeInTheDocument();
      });

      // Wait for initial roster (LHP_261_CS201_01) to settle, then click LHP_261_CS202_01
      await screen.findByText(/2\. Danh sách sinh viên lớp học phần: LHP_261_CS201_01/, {}, { timeout: 4000 });
      const cs202Buttons = await screen.findAllByRole('button', {
        name: /LHP_261_CS202_01/,
      });
      fireEvent.click(cs202Buttons[0]);

      await waitFor(
        () => {
          expect(
            screen.getByText(/2\. Danh sách sinh viên lớp học phần: LHP_261_CS202_01/)
          ).toBeInTheDocument();
        },
        { timeout: 4000 }
      );
      expect(await screen.findByText('SV20230146', {}, { timeout: 4000 })).toBeInTheDocument();
      expect(screen.getByText('SV20230145')).toBeInTheDocument();

      // Quick navigate to /lecturer/grades?classId=LHP_261_CS202_01
      fireEvent.click(
        screen.getByRole('button', { name: /Chuyển sang Nhập điểm lớp này/i })
      );

      await waitFor(
        () => {
          expect(screen.getByText('Nhập & Cập nhật điểm')).toBeInTheDocument();
          expect(screen.getByText('Trong thời hạn nhập điểm')).toBeInTheDocument();
        },
        { timeout: 4000 }
      );
      expect(screen.getByLabelText('Lớp học phần')).toHaveValue('LHP_261_CS202_01');
    });

    it('2.3 displays assigned proctoring shifts from /lecturer/exam-supervision', async () => {
      renderPortal('/login');
      await submitLoginForm('gv.hunglv', '123456');

      await waitFor(() => {
        expect(screen.getByText('Tổng quan & Hồ sơ giảng viên')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('link', { name: 'Lịch coi thi' }));

      await waitFor(() => {
        expect(screen.getByText('Lịch coi thi được phân công')).toBeInTheDocument();
      });

      expect(screen.getByText('PC_01')).toBeInTheDocument();
      expect(screen.getByText('PC_03')).toBeInTheDocument();
      expect(screen.getByText('LT_252_CS101')).toBeInTheDocument();
      expect(screen.getByText('LT_261_CS201')).toBeInTheDocument();
    });

    it('2.4 validates out-of-range scores immediately, saves live open grades with diemTongKet update, and locks inputs when NhapDiem window is expired', async () => {
      renderPortal('/login');
      await submitLoginForm('gv.hunglv', '123456');

      await waitFor(() => {
        expect(screen.getByText('Tổng quan & Hồ sơ giảng viên')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('link', { name: 'Nhập điểm' }));

      await waitFor(() => {
        expect(screen.getByText('Nhập & Cập nhật điểm')).toBeInTheDocument();
      });

      // Open NhapDiem window for HK1_2026_2027 (LHP_261_CS201_01)
      await waitFor(() => {
        expect(screen.getByText('Trong thời hạn nhập điểm')).toBeInTheDocument();
      });

      const ccInput = screen.getByLabelText('CC - SV20230145');
      const gkInput = screen.getByLabelText('GK - SV20230145');
      const ckInput = screen.getByLabelText('CK - SV20230145');
      expect(ccInput).not.toBeDisabled();

      // Immediate red inline validation when score > 10 or < 0
      fireEvent.change(ccInput, { target: { value: '10.5' } });
      expect(screen.getByText('Điểm phải từ 0.0 đến 10.0')).toBeInTheDocument();
      const svRow = ccInput.closest('tr');
      expect(within(svRow).getByRole('button', { name: 'Lưu điểm' })).toBeDisabled();

      fireEvent.change(ccInput, { target: { value: '-1' } });
      expect(screen.getByText('Điểm phải từ 0.0 đến 10.0')).toBeInTheDocument();

      // Enter valid scores and save -> backend computes diemTongKet = 7.9 (Đạt)
      fireEvent.change(ccInput, { target: { value: '8.5' } });
      fireEvent.change(gkInput, { target: { value: '7.5' } });
      fireEvent.change(ckInput, { target: { value: '8.0' } });
      fireEvent.click(within(svRow).getByRole('button', { name: 'Lưu điểm' }));

      await waitFor(() => {
        expect(
          screen.getByText('Đã lưu điểm cho sinh viên SV20230145.')
        ).toBeInTheDocument();
      });
      expect(within(svRow).getByText('7.9')).toBeInTheDocument();
      expect(within(svRow).getByText('Đạt')).toBeInTheDocument();

      // Switch to past semester HK2_2025_2026 where NhapDiem window is expired -> inputs locked read-only
      const semesterSelect = screen.getByLabelText('Học kỳ');
      fireEvent.change(semesterSelect, { target: { value: 'HK2_2025_2026' } });

      await waitFor(() => {
        expect(
          screen.getAllByText('Đã hết hạn nhập điểm (Chỉ xem)').length
        ).toBeGreaterThan(0);
      });

      const lockedCcInput = screen.getByLabelText('CC - SV20230145');
      const lockedGkInput = screen.getByLabelText('GK - SV20230145');
      const lockedCkInput = screen.getByLabelText('CK - SV20230145');
      expect(lockedCcInput).toBeDisabled();
      expect(lockedGkInput).toBeDisabled();
      expect(lockedCkInput).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Lưu tất cả' })).toBeDisabled();
    });
  });
});
