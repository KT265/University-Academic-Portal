import { StrictMode } from 'react';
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
import { MemoryRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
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
import { calculateAge, getRoleHomePath } from '../utils/formatters';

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

function TestGradesNavHelper() {
  const navigate = useNavigate();
  return (
    <button
      type="button"
      data-testid="nav-cs202"
      onClick={() => navigate('/lecturer/grades?classId=LHP_261_CS202_01')}
    >
      Chuyển CS202
    </button>
  );
}

function renderPortal(initialRoute = '/login', { strict = false, withGradesNav = false } = {}) {
  const tree = (
    <MemoryRouter initialEntries={[initialRoute]}>
      <AuthProvider>
        <TestLocationProbe />
        {withGradesNav && <TestGradesNavHelper />}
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
  return render(strict ? <StrictMode>{tree}</StrictMode> : tree);
}

async function apiLogin(tenDangNhap, matKhau = '123456') {
  const res = await axiosClient.post('/auth/login', { tenDangNhap, matKhau });
  return res.data;
}

function seedAuthStorage(loginData) {
  localStorage.setItem(TOKEN_STORAGE_KEY, loginData.token);
  localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(loginData.user));
  localStorage.setItem(PERMISSIONS_STORAGE_KEY, JSON.stringify(loginData.quyen || []));
}

describe('UniPortal Phase 4 Orthogonal Edge & Regression Suite', () => {
  beforeAll(async () => {
    const res = await axiosClient.get('/health');
    expect(res.status).toBe(200);
  });

  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
    localStorage.clear();
  });

  describe('Auth, 401 & Cross-Role Guard Boundaries', () => {
    it('rejects empty, whitespace, wrong credentials, and locked sv20230199 with exact message without breaking /login', async () => {
      renderPortal('/login');
      const userInput = screen.getByLabelText('Tên đăng nhập');
      const pwInput = screen.getByLabelText('Mật khẩu');
      const submitBtn = screen.getByRole('button', { name: /Đăng nhập/i });

      fireEvent.click(submitBtn);
      expect(await screen.findByRole('alert')).toHaveTextContent('Đăng nhập không thành công');

      fireEvent.change(userInput, { target: { value: '   ' } });
      fireEvent.change(pwInput, { target: { value: '123456' } });
      fireEvent.click(submitBtn);
      expect(await screen.findByRole('alert')).toHaveTextContent('Đăng nhập không thành công');

      fireEvent.change(userInput, { target: { value: 'sv20230145' } });
      fireEvent.change(pwInput, { target: { value: '   ' } });
      fireEvent.click(submitBtn);
      await waitFor(() => {
        expect(screen.getByRole('alert')).toHaveTextContent('Đăng nhập không thành công');
      });

      fireEvent.change(userInput, { target: { value: 'sv20230199' } });
      fireEvent.change(pwInput, { target: { value: '123456' } });
      fireEvent.click(submitBtn);
      await waitFor(() => {
        expect(screen.getByRole('alert')).toHaveTextContent('Đăng nhập không thành công');
      });
    });

    it('clears storage and redirects to /login on 401 for tampered Bearer token', async () => {
      localStorage.setItem(TOKEN_STORAGE_KEY, 'tampered.bearer.token');
      localStorage.setItem(
        USER_STORAGE_KEY,
        JSON.stringify({ maVaiTro: 'GIANG_VIEN', tenDangNhap: 'gv.hunglv' })
      );
      localStorage.setItem(PERMISSIONS_STORAGE_KEY, JSON.stringify(['Q03']));

      renderPortal('/lecturer/grades');
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Đăng nhập/i })).toBeInTheDocument();
      });
      expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull();
      expect(localStorage.getItem(USER_STORAGE_KEY)).toBeNull();
      expect(localStorage.getItem(PERMISSIONS_STORAGE_KEY)).toBeNull();
    });

    it('enforces cross-role route guards for SINH_VIEN, GIANG_VIEN, PHONG_DAO_TAO, PHONG_TAI_CHINH, and QUAN_TRI_VIEN', async () => {
      const svAuth = await apiLogin('sv20230145');
      seedAuthStorage(svAuth);
      renderPortal('/lecturer/grades');
      await waitFor(() => {
        expect(screen.getByText('Tổng quan & Hồ sơ sinh viên')).toBeInTheDocument();
      });
      cleanup();
      localStorage.clear();

      const gvAuth = await apiLogin('gv.hunglv');
      seedAuthStorage(gvAuth);
      renderPortal('/student/tuition');
      await waitFor(() => {
        expect(screen.getByText('Tổng quan & Hồ sơ giảng viên')).toBeInTheDocument();
      });
      cleanup();
      localStorage.clear();

      const pdtAuth = await apiLogin('pdt.huongnt');
      seedAuthStorage(pdtAuth);
      renderPortal('/student/profile');
      await waitFor(() => {
        expect(screen.getByTestId('test-location-pathname')).toHaveTextContent('/academic/students');
      });
      expect(
        within(screen.getByRole('navigation', { name: 'Điều hướng chính' })).getAllByRole('link')
      ).toHaveLength(7);
      cleanup();
      localStorage.clear();

      const ptcAuth = await apiLogin('ptc.quanpm');
      seedAuthStorage(ptcAuth);
      renderPortal('/academic/students');
      await waitFor(() => {
        expect(screen.getByTestId('test-location-pathname')).toHaveTextContent('/finance/fees');
      });
      expect(
        within(screen.getByRole('navigation', { name: 'Điều hướng chính' })).getAllByRole('link')
      ).toHaveLength(4);
      cleanup();
      localStorage.clear();

      const adminAuth = await apiLogin('sys.khoipm');
      seedAuthStorage(adminAuth);
      renderPortal('/finance/fees');
      await waitFor(() => {
        expect(screen.getByTestId('test-location-pathname')).toHaveTextContent('/admin/accounts');
      });
      expect(
        within(screen.getByRole('navigation', { name: 'Điều hướng chính' })).getAllByRole('link')
      ).toHaveLength(5);
    });
  });

  describe('Student Portal Edge Cases (1.1 – 1.5)', () => {
    it('1.1 blocks whitespace-only profile submit, resets on Hủy, and computes age at birthday boundaries', async () => {
      const now = new Date();
      const pad = (n) => String(n).padStart(2, '0');
      const y21 = now.getFullYear() - 21;
      expect(calculateAge(`${y21}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`)).toBe(21);

      const tomorrow = new Date(y21, now.getMonth(), now.getDate() + 1);
      expect(
        calculateAge(
          `${tomorrow.getFullYear()}-${pad(tomorrow.getMonth() + 1)}-${pad(tomorrow.getDate())}`
        )
      ).toBe(20);

      const yesterday = new Date(y21, now.getMonth(), now.getDate() - 1);
      expect(
        calculateAge(
          `${yesterday.getFullYear()}-${pad(yesterday.getMonth() + 1)}-${pad(yesterday.getDate())}`
        )
      ).toBe(21);

      const svAuth = await apiLogin('sv20230145');
      seedAuthStorage(svAuth);
      const putSpy = vi.spyOn(axiosClient, 'put');

      renderPortal('/student/profile');
      await waitFor(() => {
        expect(screen.getByText('Tổng quan & Hồ sơ sinh viên')).toBeInTheDocument();
      });

      const phoneInput = screen.getByLabelText('Số điện thoại');
      const origPhone = phoneInput.value;

      fireEvent.change(phoneInput, { target: { value: '   ' } });
      fireEvent.click(screen.getByRole('button', { name: /Lưu thay đổi/i }));
      expect(await screen.findByRole('alert')).toHaveTextContent('Vui lòng điền đầy đủ');
      expect(putSpy).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole('button', { name: /Hủy/i }));
      expect(phoneInput).toHaveValue(origPhone);
      expect(screen.queryByRole('alert')).toBeNull();
    });

    it('1.2 preserves registration on ConfirmModal cancel and displays 400 when HuyDangKy window is closed', async () => {
      const svAuth = await apiLogin('sv20230145');
      seedAuthStorage(svAuth);
      renderPortal('/student/register');

      const regSectionCard = await screen
        .findByText('2. Danh sách lớp học phần đã đăng ký')
        .then((el) => el.closest('section'));
      const cs202RegRow = await within(regSectionCard)
        .findByText('LHP_261_CS202_01')
        .then((el) => el.closest('tr'));

      // Cancel ConfirmModal -> keeps registration
      fireEvent.click(within(cs202RegRow).getByRole('button', { name: 'Hủy đăng ký' }));
      const modal = await screen.findByRole('dialog');
      fireEvent.click(within(modal).getByRole('button', { name: 'Giữ lại' }));
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(within(regSectionCard).getByText('LHP_261_CS202_01')).toBeInTheDocument();

      // Close HuyDangKy deadline via PDT API (bypassing axiosClient localStorage token interceptor)
      const pdtAuth = await apiLogin('pdt.huongnt');
      const apiBase = axiosClient.defaults.baseURL;
      await axios.put(
        `${apiBase}/academic/deadlines`,
        {
          maHocKy: 'HK1_2026_2027',
          loaiThoiHan: 'HuyDangKy',
          batDau: '2026-08-25T00:00:00',
          ketThuc: '2026-09-01T23:59:59',
        },
        { headers: { Authorization: `Bearer ${pdtAuth.token}` } }
      );

      try {
        fireEvent.click(within(cs202RegRow).getByRole('button', { name: 'Hủy đăng ký' }));
        const modal2 = await screen.findByRole('dialog');
        fireEvent.click(within(modal2).getByRole('button', { name: 'Xác nhận hủy' }));

        await waitFor(() => {
          expect(screen.getByRole('alert')).toHaveTextContent(
            'Đã hết thời hạn hủy, liên hệ Phòng đào tạo để được xem xét'
          );
        });
        expect(within(regSectionCard).getByText('LHP_261_CS202_01')).toBeInTheDocument();
      } finally {
        await axios.put(
          `${apiBase}/academic/deadlines`,
          {
            maHocKy: 'HK1_2026_2027',
            loaiThoiHan: 'HuyDangKy',
            batDau: '2026-08-25T00:00:00',
            ketThuc: '2027-01-25T23:59:59',
          },
          { headers: { Authorization: `Bearer ${pdtAuth.token}` } }
        );
      }
    });

    it('1.3 handles empty Week 01, week boundary buttons, semester switch, and grid borders', async () => {
      const svAuth = await apiLogin('sv20230145');
      seedAuthStorage(svAuth);
      renderPortal('/student/schedule');

      await waitFor(() => {
        expect(screen.getByText('LHP_261_CS201_01')).toBeInTheDocument();
      });

      fireEvent.change(screen.getByLabelText('Chọn tuần'), { target: { value: '0' } });
      expect(screen.getByText('0 buổi')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Tuần trước/i })).toBeDisabled();

      fireEvent.change(screen.getByLabelText('Chọn học kỳ'), {
        target: { value: 'HK2_2025_2026' },
      });
      await waitFor(() => {
        expect(screen.getByText(/Tuần 02 \(19\/01\/2026/)).toBeInTheDocument();
      });
      fireEvent.change(screen.getByLabelText('Chọn tuần'), { target: { value: '1' } });

      await waitFor(() => {
        expect(screen.getByText('LHP_252_CS101_01')).toBeInTheDocument();
      });
      expect(screen.getByText('LHP_252_MA101_01')).toBeInTheDocument();

      const grid = document.querySelector('.grid-cols-8');
      expect(grid.className).toContain('border-[#CBD5E1]');
    });

    it('1.4 REGRESSION (BUG): preserves 2-decimal diemTongKet precision (e.g. 8.25, 4.03) instead of toFixed(1)', async () => {
      const svAuth = await apiLogin('sv20230145');
      seedAuthStorage(svAuth);

      // Stub /student/grades response with exact backend 2-decimal values (8.25 and 4.03)
      const resInterceptor = axiosClient.interceptors.response.use((response) => {
        if (response.config?.url?.includes('/student/grades')) {
          const cloned = structuredClone(response.data);
          const hk1 = cloned.hocKy.find((h) => h.maHocKy === 'HK1_2026_2027');
          if (hk1 && hk1.monHoc.length >= 2) {
            hk1.monHoc[0].thanhPhan = { CC: 10, GK: 4.5, CK: 2.8 };
            hk1.monHoc[0].diemTongKet = 4.03;
            hk1.monHoc[0].trangThai = 'Đạt';

            hk1.monHoc[1].thanhPhan = { CC: 9, GK: 7.5, CK: 8.5 };
            hk1.monHoc[1].diemTongKet = 8.25;
            hk1.monHoc[1].trangThai = 'Đạt';
          }
          response.data = cloned;
        }
        return response;
      });

      try {
        renderPortal('/student/grades');
        await waitFor(() => {
          expect(screen.getByText('Kết quả học tập & Lịch thi')).toBeInTheDocument();
        });

        const cs201Row = screen.getByText('LHP: LHP_261_CS201_01').closest('tr');
        const cs202Row = screen.getByText('LHP: LHP_261_CS202_01').closest('tr');

        // Expected: 4.03 (not 4.0 which contradicts <= 4.0 -> Thi lại) and 8.25 (not 8.3)
        expect(within(cs201Row).getByText('4.03')).toBeInTheDocument();
        expect(within(cs202Row).getByText('8.25')).toBeInTheDocument();
      } finally {
        axiosClient.interceptors.response.eject(resInterceptor);
      }
    });

    it('1.5 renders overdue ConNo, DaDong, ChuaDong totals and closes receipt modal on Escape', async () => {
      const svAuth = await apiLogin('sv20230145');
      seedAuthStorage(svAuth);
      renderPortal('/student/tuition');

      await waitFor(() => {
        expect(screen.getByText('KT_03')).toBeInTheDocument();
      });

      const kt03Row = screen.getByText('KT_03').closest('tr');
      expect(within(kt03Row).getByText('Quá hạn')).toBeInTheDocument();
      expect(within(kt03Row).getByText('Còn nợ (Quá hạn)')).toBeInTheDocument();
      expect(within(kt03Row).getAllByText('1.200.000 đ').length).toBe(2);

      fireEvent.click(screen.getByRole('button', { name: /Xem biên lai/i }));
      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getByText('Nguyễn Văn An (SV20230145)')).toBeInTheDocument();
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  describe('Lecturer Portal Edge Cases (2.1 – 2.4)', () => {
    it('2.1 omits maGiangVien, hoTen, hocVi, boMon from PUT /lecturer/profile payload', async () => {
      const gvAuth = await apiLogin('gv.hunglv');
      seedAuthStorage(gvAuth);
      const putSpy = vi.spyOn(axiosClient, 'put');

      renderPortal('/lecturer/profile');
      await waitFor(() => {
        expect(screen.getByText('Tổng quan & Hồ sơ giảng viên')).toBeInTheDocument();
      });

      const phoneInput = screen.getByLabelText('Số điện thoại');
      const origPhone = phoneInput.value;

      fireEvent.change(phoneInput, { target: { value: '0988111333' } });
      fireEvent.click(screen.getByRole('button', { name: /Lưu thay đổi/i }));

      await waitFor(() => {
        expect(screen.getByText('Cập nhật hồ sơ giảng viên thành công')).toBeInTheDocument();
      });

      const sentPayload = putSpy.mock.calls[0][1];
      expect(Object.keys(sentPayload).sort()).toEqual([
        'email',
        'gioiTinh',
        'ngaySinh',
        'soDienThoai',
      ]);

      // Restore
      fireEvent.change(phoneInput, { target: { value: origPhone } });
      fireEvent.click(screen.getByRole('button', { name: /Lưu thay đổi/i }));
      await waitFor(() => {
        expect(screen.getByText('Cập nhật hồ sơ giảng viên thành công')).toBeInTheDocument();
      });
    });

    it('2.2 REGRESSION (BUG): ignores stale /students response after rapid class switch', async () => {
      const gvAuth = await apiLogin('gv.hunglv');
      seedAuthStorage(gvAuth);

      let releaseSlowFirst;
      let notifySlowStarted;
      const slowStarted = new Promise((r) => {
        notifySlowStarted = r;
      });
      let delayedOnce = false;

      const resInterceptor = axiosClient.interceptors.response.use(async (response) => {
        if (
          !delayedOnce &&
          response.config?.url?.includes('/lecturer/classes/LHP_261_CS201_01/students')
        ) {
          delayedOnce = true;
          notifySlowStarted();
          await new Promise((resolve) => {
            releaseSlowFirst = resolve;
          });
        }
        return response;
      });

      try {
        renderPortal('/lecturer/schedule');
        await waitFor(() => {
          expect(
            screen.getByText('Thời khóa biểu giảng dạy & Danh sách sinh viên')
          ).toBeInTheDocument();
        });

        await slowStarted;
        const cs202Btns = await screen.findAllByRole('button', { name: /LHP_261_CS202_01/ });
        fireEvent.click(cs202Btns[0]);

        await waitFor(() => {
          expect(screen.getByText('SV20230146')).toBeInTheDocument();
        });

        releaseSlowFirst();
        await new Promise((r) => setTimeout(r, 150));

        expect(screen.getByText('SV20230146')).toBeInTheDocument();
      } finally {
        axiosClient.interceptors.response.eject(resInterceptor);
      }
    });

    it('2.4 accepts boundary scores (0, 0.0, 10, 10.0), rejects (-0.01, 10.01, 1e2), supports partial CC save, and locks unconfigured window', async () => {
      const gvAuth = await apiLogin('gv.hunglv');
      seedAuthStorage(gvAuth);

      renderPortal('/lecturer/grades?classId=LHP_261_CS202_01', { strict: true });
      await waitFor(() => {
        expect(screen.getByLabelText('Lớp học phần')).toHaveValue('LHP_261_CS202_01');
      });

      const cc146 = await screen.findByLabelText('CC - SV20230146');
      const row146 = cc146.closest('tr');

      for (const badVal of ['-0.01', '10.01', '1e2']) {
        fireEvent.change(cc146, { target: { value: badVal } });
        expect(within(row146).getByText('Điểm phải từ 0.0 đến 10.0')).toBeInTheDocument();
        expect(within(row146).getByRole('button', { name: 'Lưu điểm' })).toBeDisabled();
      }

      for (const okVal of ['0', '0.0', '10', '10.0']) {
        fireEvent.change(cc146, { target: { value: okVal } });
        expect(within(row146).queryByText('Điểm phải từ 0.0 đến 10.0')).toBeNull();
      }

      // Partial save (CC only)
      fireEvent.change(cc146, { target: { value: '9.0' } });
      fireEvent.click(within(row146).getByRole('button', { name: 'Lưu điểm' }));
      await waitFor(() => {
        expect(screen.getByText('Đã lưu điểm cho sinh viên SV20230146.')).toBeInTheDocument();
      });
      expect(within(row146).getByText('Chưa tổng kết')).toBeInTheDocument();
      expect(within(row146).getByText('—')).toBeInTheDocument();

      cleanup();

      // Unconfigured nhapDiemWindow lock check
      const resInterceptor = axiosClient.interceptors.response.use((response) => {
        if (response.config?.url?.includes('/grades')) {
          response.data = {
            ...response.data,
            nhapDiemWindow: {
              configured: false,
              isOpen: false,
              isBeforeStart: false,
              isExpired: false,
              deadline: null,
            },
          };
        }
        return response;
      });

      try {
        renderPortal('/lecturer/grades');
        await waitFor(() => {
          expect(
            screen.getAllByText('Chưa cấu hình thời hạn nhập điểm (Chỉ xem)').length
          ).toBeGreaterThan(0);
        });
        expect(screen.getByLabelText('CC - SV20230145')).toBeDisabled();
        expect(screen.getByRole('button', { name: 'Lưu tất cả' })).toBeDisabled();
      } finally {
        axiosClient.interceptors.response.eject(resInterceptor);
      }
    });

    it('2.4 REGRESSION (BUG): ignores stale /grades response after rapid class switch', async () => {
      const gvAuth = await apiLogin('gv.hunglv');
      seedAuthStorage(gvAuth);

      let releaseSlowFirst;
      let notifySlowStarted;
      const slowStarted = new Promise((r) => {
        notifySlowStarted = r;
      });
      let delayedOnce = false;

      const resInterceptor = axiosClient.interceptors.response.use(async (response) => {
        if (
          !delayedOnce &&
          response.config?.url?.includes('/lecturer/classes/LHP_261_CS201_01/grades')
        ) {
          delayedOnce = true;
          notifySlowStarted();
          await new Promise((resolve) => {
            releaseSlowFirst = resolve;
          });
        }
        return response;
      });

      try {
        renderPortal('/lecturer/grades');
        await slowStarted;

        fireEvent.change(screen.getByLabelText('Lớp học phần'), {
          target: { value: 'LHP_261_CS202_01' },
        });

        await waitFor(() => {
          expect(screen.getByText('SV20230146')).toBeInTheDocument();
        });

        releaseSlowFirst();
        await new Promise((r) => setTimeout(r, 150));

        expect(screen.getByLabelText('Lớp học phần')).toHaveValue('LHP_261_CS202_01');
        expect(screen.getByText('SV20230146')).toBeInTheDocument();
      } finally {
        axiosClient.interceptors.response.eject(resInterceptor);
      }
    });

    it('2.4 REGRESSION (BUG): updates selected class when ?classId= query param changes while mounted', async () => {
      const gvAuth = await apiLogin('gv.hunglv');
      seedAuthStorage(gvAuth);

      renderPortal('/lecturer/grades?classId=LHP_261_CS201_01', { withGradesNav: true });
      await waitFor(() => {
        expect(screen.getByLabelText('Lớp học phần')).toHaveValue('LHP_261_CS201_01');
      });

      fireEvent.click(screen.getByTestId('nav-cs202'));
      await waitFor(() => {
        expect(screen.getByLabelText('Lớp học phần')).toHaveValue('LHP_261_CS202_01');
      });
    });
  });
});
