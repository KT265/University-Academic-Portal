# UniPortal — University Academic & Student Management Portal

Hệ thống Quản lý Đào tạo, Học vụ, Học phí và Phân quyền Nội bộ cho Trường Đại học, xây dựng theo kiến trúc **Client–Server (RESTful API)** với **26 bảng – 32 khóa ngoại** trên SQLite và **5 cổng phân hệ theo vai trò (RBAC động)**.

---

## 1. Công nghệ sử dụng

| Tầng hệ thống | Công nghệ & Thư viện |
| :--- | :--- |
| **Frontend** | React 19, Vite 8, Tailwind CSS v4 (`@tailwindcss/vite`), React Router v7, Axios, Lucide React |
| **Backend** | Node.js, Express 5, `dotenv`, `cors` |
| **Database** | SQLite (`better-sqlite3`, luôn bật `PRAGMA foreign_keys = ON` và `journal_mode = WAL`) |
| **Bảo mật & Auth** | `bcryptjs` (hash mật khẩu), `jsonwebtoken` (JWT Bearer Token), RBAC động kiểm tra bảng `VAITRO_QUYEN` |
| **Kiểm thử & Lint** | Node test scripts (`test_phase2.js`, `test_phase3.js`), Vitest, Testing Library, Oxlint |

---

## 2. Kiến trúc hệ thống & Cấu trúc thư mục

- **Mô hình 3 lớp (Presentation – API/Business Logic – Data):**
  - **Frontend (`/frontend`)**: SPA React giao tiếp với Backend qua `axiosClient` (tự động gắn JWT `Authorization: Bearer <token>` và điều hướng về `/login` khi gặp HTTP `401`). Vite proxy `/api` về `http://localhost:5000`.
  - **Backend (`/backend`)**:
    - `middleware/auth.js`: `authenticateToken` (xác thực JWT và truy vấn lại `TAIKHOAN` để chặn tức thời tài khoản `BiKhoa`), `requireRole`, `requirePermission(maQuyen)` (kiểm tra động bảng `VAITRO_QUYEN`), và helper `ghiNhatKy` ghi vào `NHATKYHETHONG`.
    - `routes/`: Tách theo từng tác nhân (`auth.js`, `common.js`, `student.js`, `lecturer.js`, `academic.js`, `finance.js`, `admin.js`).
    - `utils/academicHelpers.js`: Logic dùng chung cho kiểm tra `THOIHANHOCKY`, `MONTIENQUYET`, trùng lịch `LICHHOC`, tính GPA/tín chỉ tích lũy, và tự động nhận diện khoản thu quá hạn `ConNo`.
  - **Database (`/backend/database`)**: `schema.sql` (26 bảng, 32 FK), `db.js` (kết nối singleton), `seed.js` (khởi tạo 5 vai trò, 43 quyền `Q01`–`Q43`, dữ liệu mẫu học kỳ/môn học/điểm/học phí).

```text
University Academic portal/
├── .gitignore
├── README.md
├── backend/
│   ├── database/
│   │   ├── schema.sql          # Lược đồ 26 bảng, 32 khóa ngoại
│   │   ├── db.js               # Kết nối better-sqlite3 (foreign_keys = ON)
│   │   └── seed.js             # Seed dữ liệu mẫu & 43 quyền RBAC
│   ├── middleware/
│   │   └── auth.js             # JWT, kiểm tra BiKhoa, RBAC động, ghiNhatKy
│   ├── routes/
│   │   ├── auth.js             # Đăng nhập, đổi mật khẩu
│   │   ├── common.js           # Hồ sơ cá nhân, thông báo chung/cá nhân
│   │   ├── student.js          # API Sinh viên (/api/student)
│   │   ├── lecturer.js         # API Giảng viên (/api/lecturer)
│   │   ├── academic.js         # API Phòng Đào tạo (/api/academic)
│   │   ├── finance.js          # API Phòng Tài chính (/api/finance)
│   │   └── admin.js            # API Quản trị viên (/api/admin)
│   ├── utils/
│   │   └── academicHelpers.js  # Tiện ích nghiệp vụ đào tạo & học phí
│   ├── server.js               # Khởi tạo Express server (port 5000)
│   ├── test_phase2.js          # Kiểm thử Auth, Common & Admin
│   └── test_phase3.js          # Kiểm thử 4 tác nhân & Sequence 01A–04B
└── frontend/
    ├── vite.config.js          # Vite + Tailwind v4 + proxy /api -> :5000
    └── src/
        ├── api/axiosClient.js  # Interceptor JWT & xử lý 401
        ├── context/            # AuthContext quản lý phiên & quyền
        ├── components/         # AppLayout, Modals, ProtectedRoute
        ├── pages/
        │   ├── LoginPage.jsx
        │   ├── student/        # 5 màn hình Sinh viên (1.1–1.5)
        │   ├── lecturer/       # 4 màn hình Giảng viên (2.1–2.4)
        │   ├── academic/       # 7 màn hình Phòng Đào tạo (3.1–3.7)
        │   ├── finance/        # 4 màn hình Phòng Tài chính (4.1–4.4)
        │   └── admin/          # 5 màn hình Quản trị viên (5.1–5.5)
        └── __tests__/          # Kiểm thử tích hợp Frontend + Backend
```

---

## 3. Phân hệ & Chức năng theo vai trò

1. **Sinh viên (`SINH_VIEN`)**: Xem/cập nhật thông tin liên hệ, đăng ký & hủy học phần (kiểm tra thời hạn, tiên quyết, sĩ số, trùng lịch), thời khóa biểu tuần, bảng điểm & lịch thi đã công bố, công nợ & chứng từ học phí.
2. **Giảng viên (`GIANG_VIEN`)**: Xem/cập nhật hồ sơ cá nhân, xem lớp phụ trách & danh sách sinh viên, lịch giảng dạy, lịch coi thi, nhập/cập nhật điểm thành phần (`CC`, `GK`, `CK`) trong thời hạn `NhapDiem` và tự động tính điểm tổng kết.
3. **Phòng Đào tạo (`PHONG_DAO_TAO`)**: Quản lý hồ sơ SV/GV, môn học & tiên quyết, học phần, lớp học phần, phòng học, thời khóa biểu (cảnh báo trùng phòng/trùng lịch GV), lịch thi & phân công coi thi, xử lý ĐKHP phát sinh (Đăng ký bổ sung, Ép cứng, Hủy ngoài thời hạn, Từ chối nguyện vọng), thống kê & thông báo Đào tạo.
4. **Phòng Tài chính (`PHONG_TAI_CHINH`)**: Quản lý biểu mức học phí & khoản thu, tra cứu & ghi nhận thanh toán học phí (kiểm tra trùng `maChungTu`, đối khớp `soTienNop === soTienPhaiThu`, tự động chuyển trạng thái `DaDong`), thống kê doanh thu/dư nợ, quản lý thông báo Học phí.
5. **Quản trị viên (`QUAN_TRI_VIEN`)**: Quản lý tài khoản gắn hồ sơ & đổi vai trò/khóa mở khóa (cấm tự khóa hoặc khóa Admin cuối cùng), thiết lập thời hạn học kỳ (`THOIHANHOCKY`) & tham số hệ thống (`CAUHINHHETHONG`), tra cứu nhật ký (`NHATKYHETHONG`), sao lưu tệp `.db`.

---

## 4. Cài đặt & Chạy nhanh

### Yêu cầu môi trường
- Node.js >= 20 (đã kiểm thử trên Node v26.13.1)

### Bước 1: Cấu hình & Khởi động Backend
```bash
cd backend
npm install
```
Tạo tệp `backend/.env` (không commit lên GitHub):
```env
PORT=5000
JWT_SECRET=your_jwt_secret_here
DB_PATH=./database/uniportal.db
```
Khởi tạo database mẫu và chạy server:
```bash
npm run seed
npm start
```

### Bước 2: Khởi động Frontend
```bash
cd frontend
npm install
npm run dev
```
Truy cập ứng dụng tại URL do Vite hiển thị (mặc định `http://localhost:5173`).

### Kiểm thử
- Backend: `cd backend && npm test && npm run test:phase3`
- Frontend (khi Backend đang chạy ở port `5000`): `cd frontend && npm run lint && npm run build && npm test`

---

## 5. Tài khoản Demo (Mật khẩu chung: `123456`)

| Vai trò | Tên đăng nhập | Ghi chú |
| :--- | :--- | :--- |
| **Sinh viên** | `sv20230145` | Có dữ liệu điểm (Đạt / Thi lại / Học lại) & học phí |
| **Sinh viên (bị khóa)** | `sv20230199` | Trạng thái `BiKhoa` dùng để kiểm thử từ chối đăng nhập |
| **Giảng viên** | `gv.hunglv` | Có lớp giảng dạy và phân công coi thi |
| **Phòng Đào tạo** | `pdt.huongnt` | Quản lý học vụ & ĐKHP phát sinh |
| **Phòng Tài chính** | `ptc.quanpm` | Quản lý khoản thu & thanh toán |
| **Quản trị viên** | `sys.khoipm` | Quản trị tài khoản, cấu hình, log & backup |
# University-Academic-Portal
