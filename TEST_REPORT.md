# Báo cáo Kiểm thử Toàn diện — UniPortal (University Academic Portal)

**Ngày thực hiện:** `2026-12-12`  
**Trạng thái tổng thể:** **PASS (100%)**  
**Môi trường kiểm thử:**
- **Backend:** Node.js `v26.13.1`, Express `5.3.0`, cổng `5000` (`http://localhost:5000`)
- **Cơ sở dữ liệu:** SQLite `backend/database/uniportal.db` (`better-sqlite3` `13.2.0`, `foreign_keys = ON`, `journal_mode = WAL`)
- **Frontend:** `/frontend` (React + Vite `8.4.2`, Vitest `5.1.2` jsdom, `oxlint`)

---

## 1. Tóm tắt điều hành (Executive Summary)

Toàn bộ hệ thống **UniPortal** đã được kiểm thử đầu-cuối (End-to-End API, Database Invariants, Frontend Integration & Build) trên cả **5 vai trò** (`SINH_VIEN`, `GIANG_VIEN`, `PHONG_DAO_TAO`, `PHONG_TAI_CHINH`, `QUAN_TRI_VIEN`) kết hợp trực tiếp với Backend đang chạy trên cổng `5000` và CSDL SQLite `uniportal.db`:

| Hạng mục kiểm thử | Lệnh thực thi | Kết quả | Mã thoát |
|---|---|---|---|
| **Backend E2E API & DB Invariants** (`backend/tests/e2e_all_roles.test.js`) | `node tests/e2e_all_roles.test.js` | **51 / 51 PASS** | `0` |
| **Backend Phase 2 Acceptance** (`backend/test_phase2.js`) | `npm test` | **14 / 14 PASS** | `0` |
| **Backend Phase 3 Acceptance** (`backend/test_phase3.js`) | `npm run test:phase3` | **16 / 16 PASS** | `0` |
| **Frontend Vitest Integration** (`frontend/src/__tests__/*.test.jsx`) | `npm test` | **49 / 49 PASS** (3 files) | `0` |
| **Frontend Lint** (`oxlint`) | `npm run lint` | **0 errors** (27 warnings) | `0` |
| **Frontend Production Build** (`vite build`) | `npm run build` | **PASS** (built in 398ms) | `0` |

### Ghi nhận xử lý & Trạng thái sau kiểm thử
- **Backend:** Không phát hiện lỗi nghiệp vụ hay bảo mật nào trong quá trình kiểm thử (`0` lỗi Backend; toàn bộ 81 test backend đều đạt 100%).
- **Frontend:** Cập nhật `frontend/src/__tests__/acceptance.test.jsx` để đồng bộ với thay đổi chủ đích trên `frontend/src/pages/LoginPage.jsx` (loại bỏ các nút điền nhanh tài khoản Demo và đổi placeholder mật khẩu thành `'Nhập mật khẩu'`), sử dụng thao tác nhập form đăng nhập tiêu chuẩn (`submitLoginForm`).
- **Khôi phục dữ liệu sạch:** Sau khi toàn bộ kiểm thử hoàn tất, đã dừng server, chạy lại `node database/seed.js` và khởi động lại `node server.js` trên cổng `5000` (`GET /api/health` trả về `200 {"status":"ok"}`), xác minh toàn bộ số lượng bản ghi ban đầu của `uniportal.db` ở trạng thái chuẩn sẵn sàng demo.

---

## 2. Kết quả Kiểm thử Backend E2E & DB Invariants (`backend/tests/e2e_all_roles.test.js`) — 51/51 PASS

### Phần 1: Luồng chung — Xác thực, Phân quyền & Bảo mật (Sequence 05A)

| ID | Vai trò | Tên kịch bản | Đầu vào | Kết quả mong đợi | Kết quả thực tế |
|---|---|---|---|---|---|
| `S1-01` | Chung (5 vai trò) | Đăng nhập thành công cả 5 vai trò, trả về JWT, đúng `maVaiTro`, `VAITRO_QUYEN` và ghi `NHATKYHETHONG` không chứa mật khẩu | `sv20230145`, `gv.hunglv`, `pdt.huongnt`, `ptc.quanpm`, `sys.khoipm` / `123456` | HTTP 200, JWT hợp lệ, `quyen` khớp `VAITRO_QUYEN`, log `DangNhap` thành công không lưu mật khẩu | PASS |
| `S1-02` | Chung | Đăng nhập thất bại (a): sai mật khẩu -> thông báo chung & ghi log thất bại không chứa mật khẩu | `sv20230145` / `WrongPass!` | HTTP 401 `"Đăng nhập không thành công"`, log `DangNhap` thất bại không lưu mật khẩu | PASS |
| `S1-03` | Chung | Đăng nhập thất bại (b): tên đăng nhập không tồn tại -> thông báo chung & ghi log thất bại | `no_user_xyz` / `123456` | HTTP 401 `"Đăng nhập không thành công"`, log `DangNhap` với `maNguoiThucHien=NULL` | PASS |
| `S1-04` | Chung | Đăng nhập thất bại (c): tài khoản trạng thái `BiKhoa` -> thông báo chung & ghi log thất bại | `sv20230199` / `123456` (`BiKhoa`) | HTTP 401 `"Đăng nhập không thành công"`, log `DangNhap` bị khóa | PASS |
| `S1-05` | Chung | Đổi mật khẩu: nhập sai mật khẩu cũ bị từ chối | `POST /api/auth/change-password` `{ matKhauCu: "wrong_old", matKhauMoi: "NewPass123" }` | HTTP 400 `"Mật khẩu cũ không chính xác"` | PASS |
| `S1-06` | Chung | Đổi mật khẩu đúng mật khẩu cũ thành công, đăng nhập được bằng mật khẩu mới và khôi phục mật khẩu | `POST /api/auth/change-password` `{ matKhauCu: "123456", matKhauMoi: "NewPass123" }` | HTTP 200, mật khẩu cũ bị từ chối (401), mật khẩu mới đăng nhập 200 | PASS |
| `S1-07` | `SINH_VIEN` | RBAC 403: Sinh viên gọi API của Giảng viên, Phòng Đào tạo, Phòng Tài chính, Quản trị viên | `GET /api/lecturer/classes`, `/api/academic/students`, `/api/finance/invoices`, `/api/admin/accounts-and-profiles` | Tất cả trả về HTTP 403 | PASS |
| `S1-08` | `PHONG_DAO_TAO` | RBAC 403: Phòng Đào tạo gọi API nhập/sửa điểm | `POST /api/lecturer/classes/LHP_261_CS201_01/grades` | HTTP 403 (và không có endpoint ghi điểm trên `/api/academic`) | PASS |
| `S1-09` | `QUAN_TRI_VIEN` | RBAC 403: Quản trị viên gọi API nhập điểm và API thu tiền học phí | `POST /api/lecturer/classes/LHP_261_CS201_01/grades` & `POST /api/finance/payments` | Cả 2 trả về HTTP 403 | PASS |

### Phần 2: Vai trò 1 — Sinh viên (Sequence 01A, 01B, 04B)

| ID | Vai trò | Tên kịch bản | Đầu vào | Kết quả mong đợi | Kết quả thực tế |
|---|---|---|---|---|---|
| `S2-01` | `SINH_VIEN` | Cập nhật thông tin cá nhân (`soDienThoai`, `diaChi`, `email`) thành công & lưu DB | `PUT /api/student/profile` (`0999888777`, `Số 1 Đại Cồ Việt, Hà Nội`, `an.e2e@uniportal.edu.vn`) | HTTP 200, `SINHVIEN` trong SQLite được cập nhật | PASS |
| `S2-02` | `SINH_VIEN` | Sinh viên không thể sửa hồ sơ sinh viên khác | `PUT /api/student/profile` `{ maSinhVien: "SV20230146" }` & `PUT /api/academic/students/SV20230146` | `SV20230146` không bị thay đổi; endpoint học vụ trả về 403 | PASS |
| `S2-03` | `SINH_VIEN` | `soTinChiTichLuy` được tính chính xác từ các môn Đạt | `GET /api/student/grades` (`SV20230145`) | `soTinChiTichLuy === 3` (chỉ tính `CS101` Đạt) | PASS |
| `S2-04` | `SINH_VIEN` | Đăng ký học phần (01A-B1a): Học kỳ chưa cấu hình `THOIHANHOCKY` bị chặn | Tạm tạo `HOCKY` `HK_TMP_NODL` không có `THOIHANHOCKY` -> `POST /api/student/registrations` | HTTP 400 `"Ngoài thời hạn đăng ký học phần"`, sĩ số không đổi | PASS |
| `S2-05` | `SINH_VIEN` | Đăng ký học phần (01A-B1b): Ngoài thời hạn `THOIHANHOCKY(DangKyHocPhan)` bị chặn | Đóng `DangKyHocPhan` `HK1_2026_2027` -> `POST /api/student/registrations` | HTTP 400 `"Ngoài thời hạn đăng ký học phần"` | PASS |
| `S2-06` | `SINH_VIEN` | Đăng ký học phần (01A-B2): Đã đăng ký lớp này (`ConHieuLuc`) bị chặn trước kiểm tra sĩ số, `siSoHienTai` không tăng | `SV20230145` đăng ký lại `LHP_261_CS201_01` (đang 50/50 và đã `ConHieuLuc`) | HTTP 409 `"Bạn đã đăng ký lớp học phần này"`, `siSoHienTai` vẫn = 50 | PASS |
| `S2-07` | `SINH_VIEN` | Đăng ký học phần (01A-B3): Thiếu môn tiên quyết (`MONTIENQUYET`) bị chặn | `SV20230145` đăng ký `LHP_261_CS301_01` (thiếu `CS202`) | HTTP 400 thông báo thiếu tiên quyết `CS202`, `siSoHienTai` giữ nguyên 15 | PASS |
| `S2-08` | `SINH_VIEN` | Đăng ký học phần (01A-B4): Lớp đủ sĩ số (`siSoHienTai == siSoToiDa`) bị chặn | `SV20230146` (đủ tiên quyết, chưa đăng ký, không trùng lịch) đăng ký `LHP_261_CS201_01` (50/50) | HTTP 409 `"Lớp học phần đã đủ sĩ số"`, `siSoHienTai` vẫn = 50 | PASS |
| `S2-09` | `SINH_VIEN` | Đăng ký học phần (01A-B5): Trùng lịch học (`LICHHOC`) bị chặn | Tạo lớp tạm `LHP_TMP_CONF` trùng Thứ 2 tiết 2–3 với `LHP_261_CS201_01` -> `SV20230145` đăng ký | HTTP 409 `"Trùng lịch học với lớp học phần đã đăng ký"` | PASS |
| `S2-10` | `SINH_VIEN` | Đăng ký học phần (01A-B6): Hợp lệ -> tạo `DANGKY(TuDangKy, ConHieuLuc)`, tăng `siSoHienTai` +1, ghi `NHATKYHETHONG` | `SV20230145` đăng ký `LHP_261_CS102_01` | HTTP 201, `DANGKY(TuDangKy, ConHieuLuc)`, `siSoHienTai` 12->13, log `DANG_KY_HOC_PHAN` | PASS |
| `S2-11` | `SINH_VIEN` | Hủy đăng ký (01B): Ngoài hạn `THOIHANHOCKY(HuyDangKy)` bị chặn | Đóng `HuyDangKy` -> `DELETE /api/student/registrations/LHP_261_CS102_01` | HTTP 400 `"Đã hết thời hạn hủy, liên hệ Phòng đào tạo để được xem xét"` | PASS |
| `S2-12` | `SINH_VIEN` | Hủy đăng ký (01B): Trong hạn -> đặt `DaHuy` (không xóa dòng), giảm `siSoHienTai` -1, ghi log | `DELETE /api/student/registrations/LHP_261_CS102_01` | HTTP 200, `DANGKY.trangThai="DaHuy"` (bản ghi giữ lại), `siSoHienTai` 13->12, log `HUY_DANG_KY_HOC_PHAN` | PASS |
| `S2-13` | `SINH_VIEN` | Hủy lại bản ghi đã `DaHuy` bị chặn và không giảm `siSoHienTai` lần 2 | `DELETE /api/student/registrations/LHP_261_CS102_01` (lần 2) | HTTP 404, `siSoHienTai` giữ nguyên 12 | PASS |
| `S2-14` | `SINH_VIEN` | Đăng ký lại lớp đã hủy: kích hoạt lại bản ghi `DaHuy` thành `ConHieuLuc`, không tạo dòng trùng và tăng `siSoHienTai` +1 | `POST /api/student/registrations` `{ maLopHocPhan: "LHP_261_CS102_01" }` | HTTP 201, `COUNT(*)=1` với cùng `maDangKy`, `trangThai="ConHieuLuc"`, `siSoHienTai` 12->13 | PASS |
| `S2-15` | `SINH_VIEN` | Xem thời khóa biểu cá nhân chỉ trả về lịch học các lớp `ConHieuLuc` | `GET /api/student/schedule` (`SV20230145`) | HTTP 200, chứa `LHP_261_CS201_01` và `LHP_261_CS202_01`, không chứa lớp `DaHuy` `LHP_261_MA101_01` | PASS |
| `S2-16` | `SINH_VIEN` | Xem lịch thi cá nhân chỉ trả về lịch thi có `daCongBo = 1` | `GET /api/student/exam-schedule` (`SV20230146`) | HTTP 200, có `LT_261_CS202` (`daCongBo=1`), loại bỏ `LT_261_CS301` (`daCongBo=0`) | PASS |
| `S2-17` | `SINH_VIEN` | Bảng điểm phân loại đúng 3 trạng thái: `Học lại` (`GK < 4.0`), `Thi lại` (`GK >= 4.0 & TK <= 4.0`), `Đạt` | `GET /api/student/grades` (`SV20230145`) | `DK_03="Học lại"`, `DK_02="Thi lại"`, `DK_01="Đạt"` | PASS |
| `S2-18` | `SINH_VIEN` | Tra cứu học phí (04B): Tổng hợp đúng `phaiDong`, `daDong`, `conNo` và tự chuyển `ChuaDong` quá hạn thành `ConNo` | Chèn tạm `KT_E2E_OVERDUE` (`ChuaDong`, `hanNop=2026-12-01`, `500000`) -> `GET /api/student/tuition` | `KT_E2E_OVERDUE` chuyển thành `ConNo`; `phaiDong=12450000`, `daDong=5850000`, `conNo=6600000` | PASS |

### Phần 3: Vai trò 2 — Giảng viên (Sequence 03)

| ID | Vai trò | Tên kịch bản | Đầu vào | Kết quả mong đợi | Kết quả thực tế |
|---|---|---|---|---|---|
| `S3-01` | `GIANG_VIEN` | Giảng viên chỉ xem lớp được phân công, lịch giảng dạy và lịch coi thi của mình | `GET /api/lecturer/classes`, `/schedule`, `/exam-supervision` (`GV001`) | Chỉ trả về lớp/lịch/ca coi thi của `GV001` (không chứa lớp `GV002`) | PASS |
| `S3-02` | `GIANG_VIEN` | Giảng viên truy cập sinh viên / bảng điểm / nhập điểm của lớp giảng viên khác bị chặn 403 | `GV001` gọi `/students`, `GET /grades`, `POST /grades` trên `LHP_261_CS102_01` (`GV002`) | Cả 3 trả về HTTP 403 | PASS |
| `S3-03` | `GIANG_VIEN` | Khi hết hạn `THOIHANHOCKY(NhapDiem)`: giảng viên VẪN xem được bảng điểm, nhưng gửi yêu cầu nhập/sửa điểm bị chặn | Đóng `NhapDiem` `HK1_2026_2027` -> `GET` & `POST /api/lecturer/classes/LHP_261_CS202_01/grades` | `GET` trả về 200 (`isOpen=false`), `POST` trả về 400 `"Đã hết hoặc chưa đến thời hạn nhập điểm"` | PASS |
| `S3-04` | `GIANG_VIEN` | Nhập điểm ngoài khoảng `[0.0, 10.0]` (`-0.5`, `10.5`) bị chặn và không lưu DB | `POST /grades` với `CC=-0.5` và `GK=10.5` cho `SV20230145` lớp `LHP_261_CS202_01` | HTTP 400, không tạo bản ghi `DIEM` cho `DK_08` | PASS |
| `S3-05` | `GIANG_VIEN` | Nhập điểm cho sinh viên chưa đăng ký hoặc có đăng ký `DaHuy` bị chặn | `SV20230146` (chưa đăng ký) & `SV20230145` (`DK_09` `DaHuy`) trong `LHP_261_MA101_01` | Cả 2 trả về HTTP 404 | PASS |
| `S3-06` | `GIANG_VIEN` | Nhập điểm mới hợp lệ (`CC=8, GK=7, CK=9`): tạo `DIEM` + `DIEMTHANHPHAN`, tính `diemTongKet=8.3`, ghi log `NhapDiem` | `POST /api/lecturer/classes/LHP_261_CS202_01/grades` `{ maSinhVien: "SV20230145", CC: 8, GK: 7, CK: 9 }` | HTTP 200, `diemTongKet=8.3`, có 3 `DIEMTHANHPHAN`, log `NhapDiem` | PASS |
| `S3-07` | `GIANG_VIEN` | Cập nhật điểm đã có (`CC=9, GK=8.5, CK=9.5`): cập nhật `DIEMTHANHPHAN`, tính lại `diemTongKet=9.15`, ghi log `CapNhatDiem` (`8.3 -> 9.15`) | `POST /api/lecturer/classes/LHP_261_CS202_01/grades` `{ maSinhVien: "SV20230145", CC: 9, GK: 8.5, CK: 9.5 }` | HTTP 200, `diemTongKet=9.15`, log `CapNhatDiem` chứa `"diemCu=8.3 -> diemMoi=9.15"` | PASS |

### Phần 4: Vai trò 3 — Phòng Đào tạo (Sequence 02A, 02B)

| ID | Vai trò | Tên kịch bản | Đầu vào | Kết quả mong đợi | Kết quả thực tế |
|---|---|---|---|---|---|
| `S4-01` | `PHONG_DAO_TAO` | CRUD danh mục: `SINHVIEN` (không tạo `TAIKHOAN`), `GIANGVIEN`, `MONHOC`, `MONTIENQUYET` (chặn tự tham chiếu), `HOCPHAN`, `LOPHOCPHAN`, `PHONGHOC` | `POST`/`PUT`/`DELETE` các danh mục với dữ liệu tạm | Tất cả CRUD hợp lệ thành công; SV mới có `maTaiKhoan=NULL`; tự tiên quyết trả về 400 | PASS |
| `S4-02` | `PHONG_DAO_TAO` | Xếp lịch học (chặn trùng phòng/giảng viên), lịch thi, phân công coi thi (chặn trùng coi thi) & xem điểm read-only | `LICHHOC` / `LICHTHI` / `PHANCONGCOITHI` conflict checks + `GET /api/academic/students/SV20230145/grades` | Xung đột phòng/GV/coi thi trả về 409; xem điểm trả về 200 | PASS |
| `S4-03` | `PHONG_DAO_TAO` | Đăng ký đặc biệt (02A): mã SV không tồn tại -> 404; từ chối nguyện vọng -> ghi `NHATKYHETHONG` + `THONGBAO` cá nhân | `POST /api/academic/special-registrations/enroll` (`SV_MISSING` & `tuChoiNguyenVong=true`) | 404 cho SV không tồn tại; 200 `rejected=true` + log + `THONGBAO` `CaNhan` cho `TK_SV01` | PASS |
| `S4-04` | `PHONG_DAO_TAO` | Đăng ký đặc biệt (02A): `DangKyBoSung` ngoài hạn bị từ chối; `EpCung` ngoài hạn thành công; `EpCung` vào lớp đầy bị từ chối | Đóng `DangKyHocPhan` -> `DangKyBoSung` (400), `EpCung` `LHP_261_CS102_01` (200), `EpCung` `LHP_261_CS201_01` 50/50 (409) | `DangKyBoSung` bị chặn + log + TB; `EpCung` hợp lệ lưu (`EpCung`, `NV_PDT01`) + `siSo` 12->13; `EpCung` lớp đầy 409 | PASS |
| `S4-05` | `PHONG_DAO_TAO` | Xử lý hủy ngoài hạn (02B): trong hạn tự hủy bị từ chối; quá hạn hủy thành công (`DaHuy`, giảm sĩ số, log + TB) | `POST /api/academic/special-registrations/cancel` (trong hạn -> 400; quá hạn -> 200) | Trong hạn: 400; Quá hạn: 200, `DaHuy`, `siSoHienTai` 13->12, log `HUY_DANG_KY_NGOAI_HAN` + `THONGBAO` | PASS |
| `S4-06` | `PHONG_DAO_TAO` | Quyền thông báo: Tạo/sửa/xóa thông báo `DaoTao` thành công; sửa/xóa thông báo `HocPhi` (`TB_02`) bị chặn 403 | `POST`/`PUT`/`DELETE /api/academic/notifications` & `PUT`/`DELETE TB_02` | `DaoTao` 201/200/200; `TB_02` trả về 403 | PASS |

### Phần 5: Vai trò 4 — Phòng Tài chính (Sequence 04A)

| ID | Vai trò | Tên kịch bản | Đầu vào | Kết quả mong đợi | Kết quả thực tế |
|---|---|---|---|---|---|
| `S5-01` | `PHONG_TAI_CHINH` | CRUD `HOCPHI` & `KHOANTHU` (cả có `maHocPhi` và khoản thu khác `maHocPhi = NULL`) | `POST`/`PUT`/`DELETE /api/finance/tuition-rates` & `/api/finance/invoices` | Tạo/cập nhật/xóa `HOCPHI`, `KHOANTHU(maHocPhi)` và `KHOANTHU(NULL)` thành công | PASS |
| `S5-02` | `PHONG_TAI_CHINH` | Thanh toán (04A): tra cứu mã SV sai -> 404, SV chưa có khoản thu -> `[]`, mã khoản thu không tồn tại -> 404 | `GET /payments/student/SV_MISSING`, `/payments/student/SV20230201`, `POST /payments` `{ maKhoanThu: "KT_MISSING" }` | 404 / 200 (`khoanThu=[]`) / 404 | PASS |
| `S5-03` | `PHONG_TAI_CHINH` | Thanh toán (04A): chặn `soTienNop <= 0`, `soTienNop != soTienPhaiThu`, trùng `maChungTu`, và khoản thu đã `DaDong` | `POST /api/finance/payments` với `0`, `500000`, `CT-2026-0001`, `KT_01` | 400 / 400 / 409 / 409 | PASS |
| `S5-04` | `PHONG_TAI_CHINH` | Thanh toán hợp lệ (04A): tạo `THANHTOAN` gắn `maKhoanThu`/`maChungTu`/`NV_PTC01`, tự chuyển `KHOANTHU` thành `DaDong` & ghi log | `POST /api/finance/payments` `{ maKhoanThu: "KT_03", maChungTu: "CT-2026-E2E-01", soTienNop: 1200000 }` | HTTP 201, `THANHTOAN` liên kết đúng, `KHOANTHU.trangThai="DaDong"`, log `GHI_NHAN_THANH_TOAN` | PASS |
| `S5-05` | `PHONG_TAI_CHINH` | Quyền thông báo: Tạo/sửa/xóa thông báo `HocPhi` thành công; sửa/xóa thông báo `DaoTao` (`TB_01`) bị chặn 403 | `POST`/`PUT`/`DELETE /api/finance/notifications` & `PUT`/`DELETE TB_01` | `HocPhi` 201/200/200; `TB_01` trả về 403 | PASS |

### Phần 6: Vai trò 5 — Quản trị viên Hệ thống (Sequence 05B & Cấu hình)

| ID | Vai trò | Tên kịch bản | Đầu vào | Kết quả mong đợi | Kết quả thực tế |
|---|---|---|---|---|---|
| `S6-01` | `QUAN_TRI_VIEN` | Tạo tài khoản (05B): chặn hồ sơ không tồn tại, đã có tài khoản, trùng `tenDangNhap`, và sai vai trò theo loại hồ sơ | `POST /api/admin/accounts` (`SV_MISSING` / `SV20230145` / dup `sv20230145` / `GIANG_VIEN` cho `SINHVIEN`) | 404 / 409 / 409 / 400 | PASS |
| `S6-02` | `QUAN_TRI_VIEN` | Tạo tài khoản hợp lệ cho hồ sơ SV/GV chưa liên kết: cập nhật `maTaiKhoan`, đăng nhập được ngay, ghi log | `POST /api/admin/accounts` cho `SV20230201` và `GV003` | HTTP 201, `maTaiKhoan` được gắn trên `SINHVIEN`/`GIANGVIEN`, login 200 ngay lập tức, log `TAO_TAI_KHOAN` | PASS |
| `S6-03` | `QUAN_TRI_VIEN` | Đổi vai trò: chặn vai trò ngoài 5 vai trò cố định; đổi vai trò hợp lệ cho `NHANVIEN` ghi log `giaTriCu -> giaTriMoi` | `PUT /api/admin/accounts/TK_PDT01/role` (`SUPER_ADMIN` -> 400; `PHONG_TAI_CHINH` -> 200) | 400 cho `SUPER_ADMIN`; 200 và log `DOI_VAI_TRO` chứa `"PHONG_DAO_TAO -> PHONG_TAI_CHINH"` | PASS |
| `S6-04` | `QUAN_TRI_VIEN` | Khóa/mở khóa tài khoản: chặn tự khóa, chặn khóa/hạ quyền QTV cuối cùng đang hoạt động, khóa tài khoản khác hiệu lực ngay & ghi log | Luồng 2 admin tạm (`TK_PTC01 -> QUAN_TRI_VIEN`) + khóa/mở `TK_SV02` | Tự khóa=400; khóa QTV thứ 2=200; khóa/hạ quyền QTV cuối=400; khóa `TK_SV02` token trả 401 ngay | PASS |
| `S6-05` | `QUAN_TRI_VIEN` | Cấu hình thời hạn học kỳ (`THOIHANHOCKY`): chặn `batDau >= ketThuc`; khoảng hợp lệ lưu DB và ghi log cũ -> mới | `PUT /api/admin/semesters-deadlines` (`batDau >= ketThuc` -> 400; hợp lệ -> 200) | 400 khi `batDau >= ketThuc`; 200 khi hợp lệ và ghi log `CAP_NHAT_THOI_HAN` | PASS |
| `S6-06` | `QUAN_TRI_VIEN` | Tra cứu `NHATKYHETHONG` có bộ lọc & tải sao lưu `.db` trả về HTTP 200 là file SQLite hợp lệ | `GET /api/admin/logs?hanhDong=DangNhap&nguoiThucHien=sv20230145...` & `GET /api/admin/backup` | Logs lọc chính xác; file backup bắt đầu bằng `"SQLite format 3\0"` và đọc được qua `better-sqlite3` | PASS |

---

## 3. Kết quả Kiểm thử Backend Phase 2 & Phase 3 (`test_phase2.js`, `test_phase3.js`) — 30/30 PASS

### 3.1 Phase 2 Acceptance Suite (`backend/test_phase2.js` — 14/14 PASS)

| ID | Vai trò | Tên kịch bản | Đầu vào | Kết quả mong đợi | Kết quả thực tế |
|---|---|---|---|---|---|
| `P2-01` | Hệ thống | Health check & Express 5 error/404 guards | `GET /api/health`, malformed JSON, unknown route | 200 `ok`, 400 JSON lỗi, 404 | PASS |
| `P2-02` | Chung | Login từ chối user lạ, sai MK, tài khoản khóa, payload sai | `POST /api/auth/login` với các input lỗi | HTTP 401 thông báo chung, ghi log thất bại | PASS |
| `P2-03` | Chung | Login thành công cả 5 vai trò với JWT, profile & `VAITRO_QUYEN` | 5 tài khoản mẫu / `123456` | HTTP 200, JWT + đúng quyền | PASS |
| `P2-04` | RBAC | Unauthenticated trả 401 và non-admin trả 403 trên `/api/admin/*` | Các request không token / token SV, GV, PĐT, PTC | 401 / 403 | PASS |
| `P2-05` | Chung | Đổi mật khẩu kiểm tra MK cũ, cập nhật hash, không log plaintext | `POST /api/auth/change-password` | 400 sai MK cũ, 200 hợp lệ, log sạch | PASS |
| `P2-06` | Chung | `GET /api/common/profile` & `/notifications` lọc đúng phạm vi | Token từng vai trò + `?linhVuc` | Đúng hồ sơ & thông báo theo phạm vi | PASS |
| `P2-07` | `QUAN_TRI_VIEN` | Khóa/mở khóa live, chặn tự khóa & bảo vệ QTV cuối cùng | `PUT /api/admin/accounts/:id/status` | 400 bảo vệ / 200 cập nhật, token bị khóa 401 ngay | PASS |
| `P2-08` | `QUAN_TRI_VIEN` | Lấy danh sách tài khoản/hồ sơ chưa liên kết & tạo tài khoản atomic | `GET /accounts-and-profiles`, `POST /accounts` | 200 danh sách / 201 tạo & gắn `maTaiKhoan` | PASS |
| `P2-09` | `QUAN_TRI_VIEN` | Đổi vai trò chặn sai loại hồ sơ/vai trò lạ & log `giaTriCu -> giaTriMoi` | `PUT /api/admin/accounts/:id/role` | 400 lỗi / 200 + log `DOI_VAI_TRO` | PASS |
| `P2-10` | `QUAN_TRI_VIEN` | Quản lý `THOIHANHOCKY` kiểm tra khoảng ngày & giữ nguyên `VAITRO_QUYEN` | `GET/PUT /api/admin/semesters-deadlines` | 400 sai khoảng / 200 lưu DB | PASS |
| `P2-11` | `QUAN_TRI_VIEN` | Đọc và cập nhật `CAUHINHHETHONG` có ghi nhật ký | `GET/PUT /api/admin/configs` | 200 cập nhật + log `CAP_NHAT_CAU_HINH` | PASS |
| `P2-12` | `QUAN_TRI_VIEN` | Lọc `NHATKYHETHONG` theo `hanhDong`, `nguoiThucHien`, ngày & validate query | `GET /api/admin/logs` | 200 lọc đúng / 400 tham số sai | PASS |
| `P2-13` | `QUAN_TRI_VIEN` | Tải backup trả về file SQLite hợp lệ | `GET /api/admin/backup` | 200 binary SQLite hợp lệ | PASS |
| `P2-14` | `QUAN_TRI_VIEN` | Không có route sửa điểm/học phí/đào tạo trên `/api/admin` & 0 password trong log | Probe 12 route cấm + quét toàn bộ `NHATKYHETHONG` | 404 toàn bộ route cấm, 0 rò rỉ mật khẩu | PASS |

### 3.2 Phase 3 Acceptance Suite (`backend/test_phase3.js` — 16/16 PASS)

| ID | Vai trò | Tên kịch bản | Đầu vào | Kết quả mong đợi | Kết quả thực tế |
|---|---|---|---|---|---|
| `P3-01` | RBAC | Unauthenticated 401 & cross-role 403 trên cả 4 nhóm Phase 3 | Các endpoint `/student`, `/lecturer`, `/academic`, `/finance` | 401 / 403 | PASS |
| `P3-02` | `SINH_VIEN` | `PUT /api/student/profile` cập nhật liên hệ, chặn input rỗng/sai, bảo toàn trường bất biến | `PUT /api/student/profile` | 200 cập nhật, 400 input sai | PASS |
| `P3-03` | `SINH_VIEN` | `GET /api/student/courses` trả về cờ sẵn sàng (`daDangKy`, `datTienQuyet`, `conCho`, `trungLich`) | `GET /api/student/courses` | 200 với đầy đủ cờ chính xác | PASS |
| `P3-04` | `SINH_VIEN` | `POST /api/student/registrations` chạy đúng thứ tự Sequence 01A & kích hoạt lại `DaHuy` | `POST /api/student/registrations` | 400/409 đúng thứ tự, 201 hợp lệ & tái kích hoạt | PASS |
| `P3-05` | `SINH_VIEN` | `GET /registrations` & `DELETE /registrations/:maLopHocPhan` (Sequence 01B) | `GET` & `DELETE /api/student/registrations/...` | 400 ngoài hạn, 200 `DaHuy` & giảm sĩ số | PASS |
| `P3-06` | `SINH_VIEN` | `/schedule`, `/exam-schedule` (`daCongBo=1`), `/grades` (`CC/GK/CK`, `gpa`, phân loại) | `GET /schedule`, `/exam-schedule`, `/grades` | 200 đúng lọc & tính toán | PASS |
| `P3-07` | `SINH_VIEN` | `GET /api/student/tuition` (Sequence 04B tự chuyển `ChuaDong` quá hạn -> `ConNo`) | `GET /api/student/tuition` | 200 tổng hợp `phaiDong`, `daDong`, `conNo` | PASS |
| `P3-08` | `GIANG_VIEN` | Hồ sơ, danh sách lớp, danh sách SV lớp (403 lớp khác, chỉ `ConHieuLuc`), lịch dạy & coi thi | Các endpoint `/api/lecturer/*` | 200 đúng phạm vi phân công / 403 | PASS |
| `P3-09` | `GIANG_VIEN` | Sequence 03: `GET /grades` ngoài hạn vẫn xem được; `POST /grades` kiểm tra hạn, ngưỡng, trùng, công thức `0.1*CC+0.3*GK+0.6*CK` & log | `GET` & `POST /api/lecturer/classes/:id/grades` | 200/400/403/404 đúng quy tắc, log `NhapDiem`/`CapNhatDiem` | PASS |
| `P3-10` | `PHONG_DAO_TAO` | CRUD Sinh viên (không `TAIKHOAN`), Giảng viên, Học kỳ, Thời hạn, Môn học & Tiên quyết (chu trình/tự tham chiếu) | `/api/academic/students`, `/lecturers`, `/semesters`, `/deadlines`, `/courses` | CRUD thành công, chặn chu trình 400 | PASS |
| `P3-11` | `PHONG_DAO_TAO` | CRUD Học phần, Lớp học phần (tăng `siSoToiDa` mở lại `DaDay -> DangMo`), Phòng học, Lịch học (chặn xung đột) | `/api/academic/offerings`, `/sections`, `/rooms`, `/schedules` | CRUD thành công, xung đột 409 | PASS |
| `P3-12` | `PHONG_DAO_TAO` | Lịch thi & phân công coi thi (chuẩn `HH:MM`, `daCongBo`, trùng phòng/giám thị) | `/api/academic/exams`, `/exam-proctors` | CRUD thành công, trùng lịch thi/coi thi 409 | PASS |
| `P3-13` | `PHONG_DAO_TAO` | Xem điểm read-only (0 route sửa điểm), báo cáo học vụ & thông báo `DaoTao` (403 trên `HocPhi`/`CaNhan`) | `/api/academic/students/:id/grades`, `/reports`, `/notifications` | 200 read-only, 403 ngoài lĩnh vực | PASS |
| `P3-14` | `PHONG_DAO_TAO` | Sequence 02A & 02B: xử lý đặc biệt (`tuChoi`, `DangKyBoSung`, `EpCung`, hủy ngoài hạn) + log + `THONGBAO` `CaNhan` | `/api/academic/special-registrations/*` | Đúng từng nhánh + log + thông báo cá nhân | PASS |
| `P3-15` | `PHONG_TAI_CHINH` | CRUD `HOCPHI`, `KHOANTHU` (tự tính theo tín chỉ, khoản thu khác `NULL`, bảo vệ `DaDong`), nợ, thống kê & thông báo `HocPhi` | `/api/finance/tuition-rates`, `/invoices`, `/debts`, `/stats`, `/notifications` | CRUD thành công, 403 thông báo `DaoTao` | PASS |
| `P3-16` | `PHONG_TAI_CHINH` | Sequence 04A: tra cứu SV (`ConNo` tự động) & `POST /payments` (atomic 1 transaction + log) | `/api/finance/payments/student/:id`, `POST /api/finance/payments` | 409/400 guard, 201 atomic + log | PASS |

---

## 4. Kết quả Kiểm thử Tích hợp Frontend & Build (`frontend`) — 49/49 PASS

### 4.1 Bộ kiểm thử Chấp nhận (`frontend/src/__tests__/acceptance.test.jsx` — 18/18 PASS)

| ID | Vai trò | Tên kịch bản | Đầu vào | Kết quả mong đợi | Kết quả thực tế |
|---|---|---|---|---|---|
| `FE-A01` | Hệ thống | Kiểm tra dependencies `axios`, `react-router-dom`, `lucide-react` trong `frontend/package.json` | Đọc `frontend/package.json` | Đủ cả 3 thư viện | PASS |
| `FE-A02` | Chung | Hiển thị chính xác `"Đăng nhập không thành công"` khi sai mật khẩu hoặc tài khoản `sv20230199` bị khóa | Nhập form `/login` với mật khẩu sai & `sv20230199` | Alert hiển thị đúng thông báo, không lưu token | PASS |
| `FE-A03` | Chung | Form `/login` chuẩn có nút hiện/ẩn mật khẩu, không có nút điền nhanh Demo, đăng nhập thành công bằng tài khoản/mật khẩu | Kiểm tra placeholder `'Nhập mật khẩu'`, toggle mắt, đăng nhập `sv20230145` | Không có nút Demo, điều hướng `/student/profile` | PASS |
| `FE-A04` | `PHONG_DAO_TAO` | Đăng nhập `pdt.huongnt` điều hướng `/academic/students`, 7 mục sidebar & Đăng xuất hoạt động | `submitLoginForm('pdt.huongnt', '123456')` -> Đăng xuất | 7 link sidebar, hiển thị `'Phòng Đào tạo'`, xóa token khi thoát | PASS |
| `FE-A05` | `PHONG_TAI_CHINH` | Đăng nhập `ptc.quanpm` điều hướng `/finance/fees`, 4 mục sidebar & Đăng xuất hoạt động | `submitLoginForm('ptc.quanpm', '123456')` -> Đăng xuất | 4 link sidebar, hiển thị `'Phòng Tài chính'`, xóa token khi thoát | PASS |
| `FE-A06` | `QUAN_TRI_VIEN` | Đăng nhập `sys.khoipm` điều hướng `/admin/accounts`, 5 mục sidebar & Đăng xuất hoạt động | `submitLoginForm('sys.khoipm', '123456')` -> Đăng xuất | 5 link sidebar, hiển thị `'Quản trị viên'`, xóa token khi thoát | PASS |
| `FE-A07` | Chung | Xóa auth và chuyển về `/login` khi `GET /api/common/profile` trả 401 với JWT không hợp lệ | `localStorage` chứa token giả -> mở `/student/profile` | Xóa `localStorage` và điều hướng `/login` | PASS |
| `FE-A08` | `SINH_VIEN` | Giao diện vỏ cổng Sinh viên (không có bộ chuyển 5 vai trò), menu tài khoản, modal đổi mật khẩu & thông báo | Đăng nhập `sv20230145`, mở ChangePasswordModal & NotificationsModal | Đổi MK thành công (và khôi phục `123456`), hiển thị thông báo | PASS |
| `FE-A09` | `GIANG_VIEN` | Sidebar cổng Giảng viên hiển thị đúng điều hướng cho `gv.hunglv` | Đăng nhập `gv.hunglv` | Điều hướng đúng các mục Giảng viên | PASS |
| `FE-A10` | `SINH_VIEN` | Màn hình 1.1 hiển thị trường ERD `SINHVIEN`, tuổi tính theo ngày sinh, `soTinChiTichLuy` read-only & lưu cập nhật hồ sơ | Sửa SĐT/địa chỉ trên `/student/profile` | Lưu thành công qua `PUT /student/profile` | PASS |
| `FE-A11` | `SINH_VIEN` | Màn hình 1.2 hiển thị banner `THOIHANHOCKY`, lớp mở kèm cờ tiên quyết/sĩ số & `ConfirmModal` trước khi hủy | Tương tác `/student/courses` | Hiển thị cờ đúng, xác nhận hủy qua modal | PASS |
| `FE-A12` | `SINH_VIEN` | Màn hình 1.3 hiển thị bảng thời khóa biểu dạng lưới tuần có viền từ `LICHHOC` | Mở `/student/schedule` | Render bảng lưới tuần chính xác | PASS |
| `FE-A13` | `SINH_VIEN` | Màn hình 1.4 hiển thị điểm theo kỳ với badge `Đạt`/`Thi lại`/`Học lại` và lịch thi đã công bố (`daCongBo=1`) | Mở `/student/grades` & tab lịch thi | Hiển thị đủ 3 loại badge & chỉ lịch thi `daCongBo=1` | PASS |
| `FE-A14` | `SINH_VIEN` | Màn hình 1.5 hiển thị KPI học phí, `KHOANTHU` (gồm `ConNo` quá hạn), biên lai `THANHTOAN` & modal chi tiết | Mở `/student/tuition` | Tổng hợp khớp API và mở được modal biên lai | PASS |
| `FE-A15` | `GIANG_VIEN` | Màn hình 2.1 giữ nguyên read-only `maGiangVien`, `hoTen`, `hocVi`, `boMon` và lưu trường hợp lệ qua `PUT /lecturer/profile` | Mở `/lecturer/profile`, sửa email/SĐT | Các trường cố định disabled, lưu 200 | PASS |
| `FE-A16` | `GIANG_VIEN` | Màn hình 2.2 bấm vào lớp đang dạy tải danh sách SV và điều hướng `/lecturer/grades?classId=...` | Tương tác `/lecturer/classes` | Tải danh sách SV và chuyển route đúng `classId` | PASS |
| `FE-A17` | `GIANG_VIEN` | Màn hình 2.3 hiển thị ca coi thi được phân công từ `/lecturer/exam-supervision` | Mở `/lecturer/exam-supervision` | Hiển thị đúng các ca coi thi của `GV001` | PASS |
| `FE-A18` | `GIANG_VIEN` | Màn hình 2.4 kiểm tra điểm ngoài `[0, 10]` tức thì, lưu điểm cập nhật `diemTongKet` & khóa ô nhập khi hết hạn `NhapDiem` | Thao tác `/lecturer/grades` (cả khi mở và đóng hạn) | Chặn điểm sai, lưu điểm hợp lệ, khóa input khi hết hạn | PASS |

### 4.2 Bộ kiểm thử Biên & Hồi quy (`frontend/src/__tests__/regression.test.jsx` — 13/13 PASS)

| ID | Vai trò | Tên kịch bản | Đầu vào | Kết quả mong đợi | Kết quả thực tế |
|---|---|---|---|---|---|
| `FE-R01` | Chung | Từ chối input rỗng, khoảng trắng, sai thông tin và `sv20230199` bị khóa trên `/login` | Submit chuỗi rỗng, spaces, sai MK, `sv20230199` | Giữ nguyên `/login` với thông báo lỗi phù hợp | PASS |
| `FE-R02` | Chung | Xóa `localStorage` và chuyển về `/login` khi gặp 401 do Bearer token bị sửa đổi | Token sai chữ ký trong `localStorage` | Redirect `/login` & xóa sạch storage | PASS |
| `FE-R03` | RBAC | Kiểm tra guard chéo vai trò cho cả 5 vai trò (`SINH_VIEN`, `GIANG_VIEN`, `PHONG_DAO_TAO`, `PHONG_TAI_CHINH`, `QUAN_TRI_VIEN`) | Truy cập trái phép route của vai trò khác | Chặn và điều hướng về trang chủ vai trò | PASS |
| `FE-R04` | `SINH_VIEN` | 1.1 chặn lưu hồ sơ toàn khoảng trắng, khôi phục khi bấm `Hủy`, và tính tuổi đúng ranh giới sinh nhật | Input khoảng trắng, bấm Hủy, ngày sinh biên | Chặn lưu rỗng, reset đúng, tính tuổi chuẩn | PASS |
| `FE-R05` | `SINH_VIEN` | 1.2 giữ nguyên đăng ký khi hủy `ConfirmModal` và hiển thị lỗi 400 khi hết hạn `HuyDangKy` | Hủy modal & thao tác khi đóng hạn `HuyDangKy` | Không hủy nhầm; hiện thông báo 400 | PASS |
| `FE-R06` | `SINH_VIEN` | 1.3 xử lý Tuần 01 trống, nút biên tuần, chuyển học kỳ và viền lưới | Chuyển tuần/học kỳ trên `/student/schedule` | Render ổn định không lỗi | PASS |
| `FE-R07` | `SINH_VIEN` | 1.4 Regression: bảo toàn độ chính xác 2 chữ số thập phân `diemTongKet` (VD: `8.25`, `4.03`) | Mock/dữ liệu điểm 2 chữ số thập phân | Không làm tròn sai bằng `toFixed(1)` | PASS |
| `FE-R08` | `SINH_VIEN` | 1.5 hiển thị đúng tổng `ConNo`, `DaDong`, `ChuaDong` và đóng modal biên lai bằng phím `Escape` | Mở `/student/tuition`, nhấn `Escape` | Tổng đúng và modal đóng khi nhấn `Escape` | PASS |
| `FE-R09` | `GIANG_VIEN` | 2.1 không gửi `maGiangVien`, `hoTen`, `hocVi`, `boMon` trong payload `PUT /lecturer/profile` | Submit form `/lecturer/profile` | Payload chỉ gồm các trường cho phép | PASS |
| `FE-R10` | `GIANG_VIEN` | 2.2 Regression: bỏ qua response `/students` cũ khi chuyển lớp nhanh liên tiếp | Chuyển nhanh giữa 2 lớp | Không ghi đè dữ liệu lớp mới bằng response cũ | PASS |
| `FE-R11` | `GIANG_VIEN` | 2.4 chấp nhận giá trị biên (`0`, `0.0`, `10`, `10.0`), chặn (`-0.01`, `10.01`, `1e2`), lưu từng phần `CC` & khóa khi chưa cấu hình hạn | Nhập các giá trị biên & chưa cấu hình hạn | Đạt đúng từng điều kiện biên | PASS |
| `FE-R12` | `GIANG_VIEN` | 2.4 Regression: bỏ qua response `/grades` cũ khi chuyển lớp nhanh liên tiếp | Chuyển lớp nhanh trên `/lecturer/grades` | Dữ liệu hiển thị khớp lớp mới chọn | PASS |
| `FE-R13` | `GIANG_VIEN` | 2.4 Regression: cập nhật lớp đang chọn khi query `?classId=` thay đổi lúc component đang mount | Thay đổi URL `?classId=...` | Chọn đúng lớp mới theo URL | PASS |

### 4.3 Bộ kiểm thử Phase 5 — 3 Vai trò Quản lý (`frontend/src/__tests__/phase5.test.jsx` — 18/18 PASS)

| ID | Vai trò | Tên kịch bản | Đầu vào | Kết quả mong đợi | Kết quả thực tế |
|---|---|---|---|---|---|
| `FE-P5-01` | Hệ thống | `getRoleHomePath` ánh xạ đúng trang chủ cho cả 5 vai trò (không trỏ `/coming-soon`) | Gọi `getRoleHomePath` với 5 mã vai trò | Trả về đúng đường dẫn portal của 5 vai trò | PASS |
| `FE-P5-02` | PĐT / PTC / QTV | Sidebar hiển thị 7 mục cho `PHONG_DAO_TAO`, 4 cho `PHONG_TAI_CHINH`, 5 cho `QUAN_TRI_VIEN` | Render AppLayout cho 3 vai trò | Số lượng link sidebar chính xác (`7 / 4 / 5`) | PASS |
| `FE-P5-03` | `PHONG_DAO_TAO` | 3.1 CRUD Sinh viên và tab xem điểm read-only không có nút nhập/sửa điểm | Thao tác `/academic/students` & tab Kết quả học tập | CRUD 200/201/200, tab điểm chỉ đọc | PASS |
| `FE-P5-04` | `PHONG_DAO_TAO` | 3.2 CRUD Giảng viên | Thao tác `/academic/lecturers` | Tạo/sửa/xóa giảng viên thành công | PASS |
| `FE-P5-05` | `PHONG_DAO_TAO` | 3.3 CRUD Môn học + Tiên quyết, Học phần và Lớp học phần | Thao tác `/academic/courses` & `/academic/sections` | CRUD đầy đủ qua Live Backend | PASS |
| `FE-P5-06` | `PHONG_DAO_TAO` | 3.4 CRUD Phòng học & Lịch học, hiển thị cảnh báo xung đột 409 khi trùng lịch phòng/giảng viên | Thao tác `/academic/rooms-schedules` | Cảnh báo 409 rõ ràng khi trùng lịch | PASS |
| `FE-P5-07` | `PHONG_DAO_TAO` | 3.5 Xử lý đăng ký đặc biệt: đủ 4 lựa chọn, ghi chú, bắt buộc `lyDoXuLy`, `EpCung`, `HuyNgoaiHan` và `TuChoi` | Thao tác `/academic/special-registrations` | Toàn bộ 4 luồng xử lý chính xác | PASS |
| `FE-P5-08` | `PHONG_DAO_TAO` | 3.6 Tạo, công bố lịch thi và phân công/gỡ giám thị coi thi | Thao tác `/academic/exams` | Tạo/công bố/phân công coi thi thành công | PASS |
| `FE-P5-09` | `PHONG_DAO_TAO` | 3.7 Tải báo cáo học vụ, CRUD thông báo `DaoTao` và khóa Sửa/Xóa thông báo `HocPhi` (`TB_02`) | Thao tác `/academic/reports-notifications` | Báo cáo tải OK, khóa sửa/xóa `TB_02` | PASS |
| `FE-P5-10` | `PHONG_TAI_CHINH` | 4.1 CRUD biểu mức học phí `HOCPHI` và khoản thu `KHOANTHU` | Thao tác `/finance/fees` | Tạo/sửa/xóa biểu phí & khoản thu thành công | PASS |
| `FE-P5-11` | `PHONG_TAI_CHINH` | 4.2 Tra cứu SV, không có dropdown trạng thái thủ công, hiện chú thích tự động, validate `maChungTu`/`soTienNop` & chuyển `DaDong` | Thao tác `/finance/payments` | Chuyển `DaDong` sau thanh toán hợp lệ | PASS |
| `FE-P5-12` | `PHONG_TAI_CHINH` | 4.3 Hiển thị KPI tài chính, thống kê phân rã và danh sách công nợ từ `/finance/stats` & `/finance/debts` | Mở `/finance/stats` | Dữ liệu KPI & công nợ khớp Backend | PASS |
| `FE-P5-13` | `PHONG_TAI_CHINH` | 4.4 CRUD thông báo `HocPhi` và khóa Sửa/Xóa thông báo `DaoTao` (`TB_01`) | Thao tác `/finance/notifications` | CRUD `HocPhi` OK, khóa sửa/xóa `TB_01` | PASS |
| `FE-P5-14` | `QUAN_TRI_VIEN` | 5.1 Lọc vai trò theo loại hồ sơ chưa liên kết, đủ 5 vai trò cố định, chặn tự khóa & QTV cuối cùng | Thao tác `/admin/accounts` | Bảo vệ self-lock & last-admin hoạt động | PASS |
| `FE-P5-15` | `QUAN_TRI_VIEN` | 5.2 Validate và lưu thời hạn `THOIHANHOCKY` và `CAUHINHHETHONG`, sau đó khôi phục giá trị mẫu | Thao tác `/admin/configs` | Lưu thành công và khôi phục chuẩn | PASS |
| `FE-P5-16` | `QUAN_TRI_VIEN` | 5.3 Lọc nhật ký `NHATKYHETHONG` theo `hanhDong`, người thực hiện và khoảng ngày | Thao tác `/admin/logs` | Bộ lọc trả về đúng tập bản ghi | PASS |
| `FE-P5-17` | `QUAN_TRI_VIEN` | 5.4 Tải sao lưu `uniportal-backup.db` qua `/api/admin/backup` (`responseType: 'blob'`) | Bấm nút tải sao lưu trên `/admin/configs` | Gọi đúng blob download API 200 | PASS |
| `FE-P5-18` | `QUAN_TRI_VIEN` | 5.5 Trang thông báo chỉ đọc kèm modal chi tiết và không có nút tạo/sửa/xóa | Mở `/admin/notifications` | Chỉ đọc, mở modal chi tiết thành công | PASS |

### 4.4 Kiểm tra Lint & Build (`/frontend`)

| ID | Vai trò | Tên kịch bản | Đầu vào | Kết quả mong đợi | Kết quả thực tế |
|---|---|---|---|---|---|
| `FE-LINT` | Hệ thống | Kiểm tra tĩnh mã nguồn Frontend bằng `oxlint` | `cd frontend && npm run lint` | Exit code 0, `0 errors` (27 warnings không chặn) | PASS |
| `FE-BUILD` | Hệ thống | Đóng gói sản phẩm Frontend bằng `vite build` | `cd frontend && npm run build` | Exit code 0, tạo `dist/` thành công không lỗi | PASS |

---

## 5. Xác nhận Trạng thái CSDL Sạch & Server Demo

Sau khi chạy lại `node database/seed.js` và khởi động lại `node server.js` trên cổng `5000`:
- `GET http://localhost:5000/api/health` -> `200 {"status":"ok"}`
- Số lượng bản ghi kiểm tra trực tiếp trên `backend/database/uniportal.db`:
  - `TAIKHOAN = 8`, `SINHVIEN = 5`, `GIANGVIEN = 3`, `NHANVIEN = 3`
  - `DANGKY = 11`, `DIEM = 7`, `DIEMTHANHPHAN = 20`
  - `KHOANTHU = 5`, `THANHTOAN = 2`, `THONGBAO = 3`, `NHATKYHETHONG = 3`
