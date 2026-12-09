import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/common/ProtectedRoute';
import AppLayout from './components/layout/AppLayout';
import { AuthProvider } from './context/AuthContext';
import { useAuth } from './context/authContext';
import LoginPage from './pages/LoginPage';
import AcademicCoursesPage from './pages/academic/AcademicCoursesPage';
import AcademicExamsPage from './pages/academic/AcademicExamsPage';
import AcademicLecturersPage from './pages/academic/AcademicLecturersPage';
import AcademicReportsNotificationsPage from './pages/academic/AcademicReportsNotificationsPage';
import AcademicRoomsSchedulesPage from './pages/academic/AcademicRoomsSchedulesPage';
import AcademicSpecialRegPage from './pages/academic/AcademicSpecialRegPage';
import AcademicStudentsPage from './pages/academic/AcademicStudentsPage';
import AdminAccountsPage from './pages/admin/AdminAccountsPage';
import AdminBackupPage from './pages/admin/AdminBackupPage';
import AdminConfigsPage from './pages/admin/AdminConfigsPage';
import AdminLogsPage from './pages/admin/AdminLogsPage';
import AdminNotificationsPage from './pages/admin/AdminNotificationsPage';
import FinanceFeesInvoicesPage from './pages/finance/FinanceFeesInvoicesPage';
import FinanceNotificationsPage from './pages/finance/FinanceNotificationsPage';
import FinancePaymentsPage from './pages/finance/FinancePaymentsPage';
import FinanceStatsPage from './pages/finance/FinanceStatsPage';
import LecturerGradesPage from './pages/lecturer/LecturerGradesPage';
import LecturerProctoringPage from './pages/lecturer/LecturerProctoringPage';
import LecturerProfilePage from './pages/lecturer/LecturerProfilePage';
import LecturerSchedulePage from './pages/lecturer/LecturerSchedulePage';
import CourseRegistrationPage from './pages/student/CourseRegistrationPage';
import StudentGradesExamsPage from './pages/student/StudentGradesExamsPage';
import StudentProfilePage from './pages/student/StudentProfilePage';
import StudentSchedulePage from './pages/student/StudentSchedulePage';
import StudentTuitionPage from './pages/student/StudentTuitionPage';
import { getRoleHomePath } from './utils/formatters';

function RootRedirect() {
  const { token, user, maVaiTro, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-[#1E3A8A] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!token || !user) {
    return <Navigate to="/login" replace />;
  }

  return <Navigate to={getRoleHomePath(maVaiTro)} replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />

          {/* Student Portal Routes */}
          <Route element={<ProtectedRoute allowedRoles={['SINH_VIEN']} />}>
            <Route element={<AppLayout />}>
              <Route path="/student/profile" element={<StudentProfilePage />} />
              <Route path="/student/register" element={<CourseRegistrationPage />} />
              <Route path="/student/schedule" element={<StudentSchedulePage />} />
              <Route path="/student/grades" element={<StudentGradesExamsPage />} />
              <Route path="/student/tuition" element={<StudentTuitionPage />} />
            </Route>
          </Route>

          {/* Lecturer Portal Routes */}
          <Route element={<ProtectedRoute allowedRoles={['GIANG_VIEN']} />}>
            <Route element={<AppLayout />}>
              <Route path="/lecturer/profile" element={<LecturerProfilePage />} />
              <Route path="/lecturer/schedule" element={<LecturerSchedulePage />} />
              <Route path="/lecturer/proctoring" element={<LecturerProctoringPage />} />
              <Route path="/lecturer/grades" element={<LecturerGradesPage />} />
            </Route>
          </Route>

          {/* Academic Office Portal Routes (PHONG_DAO_TAO) */}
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

          {/* Finance Office Portal Routes (PHONG_TAI_CHINH) */}
          <Route element={<ProtectedRoute allowedRoles={['PHONG_TAI_CHINH']} />}>
            <Route element={<AppLayout />}>
              <Route path="/finance" element={<Navigate to="/finance/fees" replace />} />
              <Route path="/finance/fees" element={<FinanceFeesInvoicesPage />} />
              <Route path="/finance/payments" element={<FinancePaymentsPage />} />
              <Route path="/finance/stats" element={<FinanceStatsPage />} />
              <Route path="/finance/notifications" element={<FinanceNotificationsPage />} />
            </Route>
          </Route>

          {/* System Admin Portal Routes (QUAN_TRI_VIEN) */}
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

          <Route path="/" element={<RootRedirect />} />
          <Route path="*" element={<RootRedirect />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
