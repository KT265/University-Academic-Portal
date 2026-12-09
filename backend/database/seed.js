const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });

const dbPath = process.env.DB_PATH
  ? path.resolve(__dirname, '..', process.env.DB_PATH)
  : path.resolve(__dirname, 'uniportal.db');

// Remove existing database files for an idempotent fresh seed
for (const suffix of ['', '-wal', '-shm']) {
  const target = `${dbPath}${suffix}`;
  if (fs.existsSync(target)) {
    fs.unlinkSync(target);
  }
}

const db = require('./db');

const schemaSql = fs.readFileSync(path.resolve(__dirname, 'schema.sql'), 'utf8');
db.exec(schemaSql);
db.pragma('foreign_keys = ON');

const passwordHash = bcrypt.hashSync('123456', 10);

const seedAll = db.transaction(() => {
  // 1. VAITRO (5 fixed roles)
  const insertVaiTro = db.prepare(
    'INSERT INTO VAITRO (maVaiTro, tenVaiTro, moTa) VALUES (?, ?, ?)'
  );
  const roles = [
    ['SINH_VIEN', 'Sinh viên', 'Đăng ký học phần, xem lịch học/lịch thi, xem điểm và học phí'],
    ['GIANG_VIEN', 'Giảng viên', 'Xem lớp giảng dạy, nhập điểm, xem lịch coi thi'],
    ['PHONG_DAO_TAO', 'Phòng Đào tạo', 'Quản lý học kỳ, môn học, lớp học phần, lịch học/thi và xử lý đăng ký'],
    ['PHONG_TAI_CHINH', 'Phòng Tài chính', 'Quản lý biểu phí, khoản thu, thanh toán học phí và công nợ'],
    ['QUAN_TRI_VIEN', 'Quản trị viên', 'Quản lý hồ sơ, tài khoản, phân quyền RBAC, cấu hình và nhật ký hệ thống'],
  ];
  for (const r of roles) insertVaiTro.run(...r);

  // 2. QUYEN (43 permissions)
  const insertQuyen = db.prepare(
    'INSERT INTO QUYEN (maQuyen, tenChucNang, moTa) VALUES (?, ?, ?)'
  );
  const permissions = [
    ['Q01', 'Đăng nhập / Đăng xuất', 'Xác thực truy cập hệ thống UniPortal'],
    ['Q02', 'Đổi mật khẩu cá nhân', 'Thay đổi mật khẩu tài khoản đang đăng nhập'],
    ['Q03', 'Xem hồ sơ cá nhân', 'Xem thông tin hồ sơ gắn với tài khoản'],
    ['Q04', 'Cập nhật liên hệ cá nhân', 'Cập nhật email, số điện thoại, địa chỉ cá nhân'],
    ['Q05', 'Xem thông báo', 'Xem thông báo chung theo lĩnh vực và thông báo cá nhân'],
    ['Q06', 'Đăng thông báo đào tạo', 'Tạo và gửi thông báo thuộc lĩnh vực Đào tạo'],
    ['Q07', 'Đăng thông báo học phí / cá nhân', 'Tạo và gửi thông báo học phí hoặc thông báo riêng cá nhân'],
    ['Q08', 'Xem danh mục lớp học phần mở', 'Tra cứu môn học, học phần và lớp học phần theo học kỳ'],
    ['Q09', 'Đăng ký học phần trực tuyến', 'Sinh viên tự đăng ký lớp học phần trong thời hạn mở'],
    ['Q10', 'Hủy đăng ký học phần', 'Sinh viên tự hủy đăng ký lớp học phần trong thời hạn cho phép'],
    ['Q11', 'Xem thời khóa biểu cá nhân', 'Xem lịch học theo tuần/học kỳ của sinh viên'],
    ['Q12', 'Xem lịch thi cá nhân', 'Xem lịch thi đã công bố của các học phần đã đăng ký'],
    ['Q13', 'Xem bảng điểm cá nhân', 'Xem điểm thành phần, điểm tổng kết và kết quả học tập'],
    ['Q14', 'Xem công nợ học phí cá nhân', 'Xem danh sách khoản thu và trạng thái nợ học phí'],
    ['Q15', 'Xem lịch sử thanh toán học phí', 'Xem chứng từ và chi tiết giao dịch đã nộp'],
    ['Q16', 'Xem lớp giảng dạy được phân công', 'Giảng viên xem các lớp học phần mình phụ trách'],
    ['Q17', 'Xem danh sách sinh viên lớp học phần', 'Xem danh sách sinh viên đăng ký hợp lệ trong lớp'],
    ['Q18', 'Xem lịch giảng dạy cá nhân', 'Giảng viên xem thời khóa biểu giảng dạy'],
    ['Q19', 'Nhập điểm thành phần', 'Giảng viên nhập và chỉnh sửa điểm CC, GK, CK'],
    ['Q20', 'Tổng kết điểm học phần', 'Giảng viên chốt điểm tổng kết trong thời hạn nhập điểm'],
    ['Q21', 'Xem lịch phân công coi thi', 'Giảng viên xem lịch và nhiệm vụ coi thi được phân công'],
    ['Q22', 'Quản lý học kỳ', 'Tạo mới và cập nhật thông tin học kỳ'],
    ['Q23', 'Thiết lập thời hạn học kỳ', 'Cấu hình thời hạn Đăng ký, Hủy đăng ký, Nhập điểm'],
    ['Q24', 'Quản lý môn học & tiên quyết', 'Tạo sửa môn học và thiết lập điều kiện tiên quyết'],
    ['Q25', 'Mở học phần theo học kỳ', 'Tạo và điều chỉnh trạng thái học phần theo học kỳ'],
    ['Q26', 'Mở lớp học phần & phân công GV', 'Tạo lớp học phần, sĩ số tối đa và gán giảng viên'],
    ['Q27', 'Quản lý phòng học', 'Thêm mới và cập nhật sức chứa, tình trạng phòng học'],
    ['Q28', 'Xếp thời khóa biểu lớp học phần', 'Gán phòng học, thứ, tiết và thời gian học'],
    ['Q29', 'Lập & công bố lịch thi', 'Tạo lịch thi học phần và chuyển trạng thái công bố'],
    ['Q30', 'Phân công giảng viên coi thi', 'Gán giảng viên và nhiệm vụ cho từng ca thi'],
    ['Q31', 'Xử lý đăng ký bổ sung / ép cứng', 'Đăng ký bổ sung hoặc ép cứng sinh viên vào lớp học phần'],
    ['Q32', 'Tra cứu học vụ sinh viên', 'Phòng Đào tạo tra cứu hồ sơ, đăng ký và điểm sinh viên'],
    ['Q33', 'Quản lý biểu mức học phí', 'Thiết lập đơn giá tín chỉ và hạn nộp theo đợt'],
    ['Q34', 'Tạo & quản lý khoản thu', 'Phát hành và cập nhật khoản thu học phí sinh viên'],
    ['Q35', 'Ghi nhận thanh toán học phí', 'Xác nhận thu tiền, cập nhật trạng thái và sinh mã chứng từ'],
    ['Q36', 'Theo dõi công nợ & quá hạn', 'Lọc và nhắc nợ các khoản thu quá hạn hoặc còn nợ'],
    ['Q37', 'Thống kê doanh thu học phí', 'Tổng hợp báo cáo thu học phí theo học kỳ/trạng thái'],
    ['Q38', 'Quản lý hồ sơ nhân sự & sinh viên', 'Tạo, cập nhật hồ sơ SINHVIEN, GIANGVIEN, NHANVIEN'],
    ['Q39', 'Tạo tài khoản người dùng', 'Cấp tài khoản đăng nhập cho hồ sơ chưa có maTaiKhoan'],
    ['Q40', 'Khóa / Mở khóa & reset mật khẩu', 'Thay đổi trạng thái tài khoản và đặt lại mật khẩu'],
    ['Q41', 'Quản lý vai trò & phân quyền RBAC', 'Gán hoặc thu hồi quyền của từng vai trò'],
    ['Q42', 'Xem nhật ký hệ thống', 'Tra cứu lịch sử thao tác người dùng trong NHATKYHETHONG'],
    ['Q43', 'Quản lý cấu hình hệ thống', 'Cập nhật tham số vận hành trong CAUHINHHETHONG'],
  ];
  for (const p of permissions) insertQuyen.run(...p);

  // 3. VAITRO_QUYEN matrix
  const insertVQ = db.prepare(
    'INSERT INTO VAITRO_QUYEN (maVaiTro, maQuyen) VALUES (?, ?)'
  );
  const roleMatrix = {
    SINH_VIEN: [
      'Q01', 'Q02', 'Q03', 'Q04', 'Q05',
      'Q08', 'Q09', 'Q10', 'Q11', 'Q12', 'Q13', 'Q14', 'Q15',
    ],
    GIANG_VIEN: [
      'Q01', 'Q02', 'Q03', 'Q04', 'Q05',
      'Q16', 'Q17', 'Q18', 'Q19', 'Q20', 'Q21',
    ],
    PHONG_DAO_TAO: [
      'Q01', 'Q02', 'Q03', 'Q04', 'Q05', 'Q06', 'Q07', 'Q08',
      'Q16', 'Q17',
      'Q22', 'Q23', 'Q24', 'Q25', 'Q26', 'Q27', 'Q28', 'Q29', 'Q30', 'Q31', 'Q32',
      'Q38',
    ],
    PHONG_TAI_CHINH: [
      'Q01', 'Q02', 'Q03', 'Q04', 'Q05', 'Q07', 'Q15',
      'Q33', 'Q34', 'Q35', 'Q36', 'Q37',
    ],
    QUAN_TRI_VIEN: [
      'Q01', 'Q02', 'Q03', 'Q04', 'Q05', 'Q07',
      'Q38', 'Q39', 'Q40', 'Q41', 'Q42', 'Q43',
    ],
  };
  for (const [role, perms] of Object.entries(roleMatrix)) {
    for (const q of perms) insertVQ.run(role, q);
  }

  // 4. TAIKHOAN (password: 123456)
  const insertTK = db.prepare(
    'INSERT INTO TAIKHOAN (maTaiKhoan, tenDangNhap, matKhauMaHoa, trangThai, maVaiTro) VALUES (?, ?, ?, ?, ?)'
  );
  const accounts = [
    ['TK_SV01', 'sv20230145', passwordHash, 'HoatDong', 'SINH_VIEN'],
    ['TK_SV02', 'sv20230146', passwordHash, 'HoatDong', 'SINH_VIEN'],
    ['TK_SV03', 'sv20230199', passwordHash, 'BiKhoa', 'SINH_VIEN'],
    ['TK_GV01', 'gv.hunglv', passwordHash, 'HoatDong', 'GIANG_VIEN'],
    ['TK_GV02', 'gv.lannt', passwordHash, 'HoatDong', 'GIANG_VIEN'],
    ['TK_PDT01', 'pdt.huongnt', passwordHash, 'HoatDong', 'PHONG_DAO_TAO'],
    ['TK_PTC01', 'ptc.quanpm', passwordHash, 'HoatDong', 'PHONG_TAI_CHINH'],
    ['TK_QTV01', 'sys.khoipm', passwordHash, 'HoatDong', 'QUAN_TRI_VIEN'],
  ];
  for (const a of accounts) insertTK.run(...a);

  // 5. SINHVIEN (includes 2 unlinked profiles for Admin account creation testing)
  const insertSV = db.prepare(
    'INSERT INTO SINHVIEN (maSinhVien, hoTen, ngaySinh, gioiTinh, email, soDienThoai, diaChi, lopSinhHoat, maTaiKhoan) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  const students = [
    ['SV20230145', 'Nguyễn Văn An', '2005-04-12', 'Nam', 'an.nv230145@uniportal.edu.vn', '0912345001', 'Quận Cầu Giấy, Hà Nội', 'CNTT-K68A', 'TK_SV01'],
    ['SV20230146', 'Trần Thị Bình', '2005-08-22', 'Nữ', 'binh.tt230146@uniportal.edu.vn', '0912345002', 'Quận Đống Đa, Hà Nội', 'CNTT-K68A', 'TK_SV02'],
    ['SV20230199', 'Lê Minh Khóa', '2005-11-03', 'Nam', 'khoa.lm230199@uniportal.edu.vn', '0912345099', 'Quận Hai Bà Trưng, Hà Nội', 'CNTT-K68B', 'TK_SV03'],
    ['SV20230201', 'Phạm Hoàng Nam', '2005-02-18', 'Nam', 'nam.ph230201@uniportal.edu.vn', '0912345201', 'Quận Thanh Xuân, Hà Nội', 'KTPM-K68A', null],
    ['SV20230202', 'Vũ Ngọc Mai', '2005-09-30', 'Nữ', 'mai.vn230202@uniportal.edu.vn', '0912345202', 'Quận Ba Đình, Hà Nội', 'KTPM-K68B', null],
  ];
  for (const s of students) insertSV.run(...s);

  // 6. GIANGVIEN (includes 1 unlinked profile for Admin testing)
  const insertGV = db.prepare(
    'INSERT INTO GIANGVIEN (maGiangVien, hoTen, ngaySinh, gioiTinh, email, soDienThoai, hocVi, boMon, maTaiKhoan) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  const lecturers = [
    ['GV001', 'Lê Văn Hùng', '1982-06-15', 'Nam', 'hung.lv@uniportal.edu.vn', '0988111001', 'Tiến sĩ', 'Khoa học Máy tính', 'TK_GV01'],
    ['GV002', 'Nguyễn Thị Lan', '1988-03-25', 'Nữ', 'lan.nt@uniportal.edu.vn', '0988111002', 'Thạc sĩ', 'Hệ thống Thông tin', 'TK_GV02'],
    ['GV003', 'Trần Quốc Tuấn', '1976-12-09', 'Nam', 'tuan.tq@uniportal.edu.vn', '0988111003', 'Phó Giáo sư, Tiến sĩ', 'Công nghệ Phần mềm', null],
  ];
  for (const l of lecturers) insertGV.run(...l);

  // 7. NHANVIEN
  const insertNV = db.prepare(
    'INSERT INTO NHANVIEN (maNhanVien, hoTen, ngaySinh, gioiTinh, email, soDienThoai, donViCongTac, chucVu, maTaiKhoan) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  const staff = [
    ['NV_PDT01', 'Nguyễn Thu Hương', '1987-05-10', 'Nữ', 'huong.nt@uniportal.edu.vn', '0977222001', 'Phòng Đào tạo', 'Chuyên viên Học vụ', 'TK_PDT01'],
    ['NV_PTC01', 'Phạm Minh Quân', '1985-09-14', 'Nam', 'quan.pm@uniportal.edu.vn', '0977222002', 'Phòng Tài chính', 'Kế toán trưởng', 'TK_PTC01'],
    ['NV_QTV01', 'Phạm Minh Khôi', '1990-01-20', 'Nam', 'khoi.pm@uniportal.edu.vn', '0977222003', 'Trung tâm CNTT', 'Quản trị hệ thống', 'TK_QTV01'],
  ];
  for (const st of staff) insertNV.run(...st);

  // 8. HOCKY & THOIHANHOCKY
  const insertHK = db.prepare(
    'INSERT INTO HOCKY (maHocKy, tenHocKy, namHoc, ngayBatDau, ngayKetThuc) VALUES (?, ?, ?, ?, ?)'
  );
  insertHK.run('HK2_2025_2026', 'Học kỳ 2', '2025-2026', '2026-01-15', '2026-06-15');
  insertHK.run('HK1_2026_2027', 'Học kỳ 1', '2026-2027', '2026-09-01', '2027-01-31');

  const insertTH = db.prepare(
    'INSERT INTO THOIHANHOCKY (maHocKy, loaiThoiHan, batDau, ketThuc, maNguoiCapNhat, ngayCapNhat) VALUES (?, ?, ?, ?, ?, ?)'
  );
  // Past semester (closed)
  insertTH.run('HK2_2025_2026', 'DangKyHocPhan', '2026-01-02T00:00:00', '2026-01-12T23:59:59', 'TK_PDT01', '2026-01-01T08:00:00');
  insertTH.run('HK2_2025_2026', 'HuyDangKy', '2026-01-15T00:00:00', '2026-01-25T23:59:59', 'TK_PDT01', '2026-01-01T08:00:00');
  insertTH.run('HK2_2025_2026', 'NhapDiem', '2026-06-01T00:00:00', '2026-06-20T23:59:59', 'TK_PDT01', '2026-01-01T08:00:00');
  // Current semester (all 3 windows open around 2026-12-09)
  insertTH.run('HK1_2026_2027', 'DangKyHocPhan', '2026-08-20T00:00:00', '2027-01-25T23:59:59', 'TK_PDT01', '2026-08-15T08:30:00');
  insertTH.run('HK1_2026_2027', 'HuyDangKy', '2026-08-25T00:00:00', '2027-01-25T23:59:59', 'TK_PDT01', '2026-08-15T08:30:00');
  insertTH.run('HK1_2026_2027', 'NhapDiem', '2026-11-01T00:00:00', '2027-01-28T23:59:59', 'TK_PDT01', '2026-08-15T08:30:00');

  // 9. MONHOC & MONTIENQUYET
  const insertMH = db.prepare('INSERT INTO MONHOC (maMonHoc, tenMonHoc, moTa) VALUES (?, ?, ?)');
  const courses = [
    ['CS101', 'Nhập môn Lập trình', 'Kiến thức nền tảng về thuật toán và lập trình C/Python'],
    ['CS102', 'Kỹ thuật Lập trình', 'Lập trình hướng đối tượng và kỹ thuật tổ chức mã nguồn'],
    ['CS201', 'Cấu trúc Dữ liệu & Giải thuật', 'Cây, đồ thị, sắp xếp, tìm kiếm và phân tích độ phức tạp'],
    ['CS202', 'Cơ sở Dữ liệu', 'Mô hình quan hệ, SQL, chuẩn hóa và giao dịch'],
    ['CS301', 'Công nghệ Phần mềm', 'Quy trình phát triển phần mềm, kiến trúc và kiểm thử'],
    ['MA101', 'Toán rời rạc', 'Logic mệnh đề, tổ hợp, lý thuyết đồ thị'],
  ];
  for (const c of courses) insertMH.run(...c);

  const insertTQ = db.prepare(
    'INSERT INTO MONTIENQUYET (maMonHocSau, maMonTienQuyet) VALUES (?, ?)'
  );
  const prereqs = [
    ['CS102', 'CS101'],
    ['CS201', 'CS101'],
    ['CS202', 'CS102'],
    ['CS202', 'CS201'],
    ['CS301', 'CS202'],
  ];
  for (const pr of prereqs) insertTQ.run(...pr);

  // 10. HOCPHAN & LOPHOCPHAN
  const insertHP = db.prepare(
    'INSERT INTO HOCPHAN (maHocPhan, maMonHoc, maHocKy, soTinChi, trangThai) VALUES (?, ?, ?, ?, ?)'
  );
  const offerings = [
    // Past semester HK2_2025_2026
    ['HP_252_CS101', 'CS101', 'HK2_2025_2026', 3, 'DaKetThuc'],
    ['HP_252_CS102', 'CS102', 'HK2_2025_2026', 3, 'DaKetThuc'],
    ['HP_252_MA101', 'MA101', 'HK2_2025_2026', 3, 'DaKetThuc'],
    ['HP_252_CS201', 'CS201', 'HK2_2025_2026', 4, 'DaKetThuc'],
    // Current semester HK1_2026_2027
    ['HP_261_CS102', 'CS102', 'HK1_2026_2027', 3, 'DangMo'],
    ['HP_261_CS201', 'CS201', 'HK1_2026_2027', 4, 'DangMo'],
    ['HP_261_CS202', 'CS202', 'HK1_2026_2027', 3, 'DangMo'],
    ['HP_261_CS301', 'CS301', 'HK1_2026_2027', 3, 'DangMo'],
    ['HP_261_MA101', 'MA101', 'HK1_2026_2027', 3, 'DangMo'],
  ];
  for (const o of offerings) insertHP.run(...o);

  const insertLHP = db.prepare(
    'INSERT INTO LOPHOCPHAN (maLopHocPhan, maHocPhan, maGiangVien, siSoToiDa, siSoHienTai, trangThai) VALUES (?, ?, ?, ?, ?, ?)'
  );
  const sections = [
    // Past sections
    ['LHP_252_CS101_01', 'HP_252_CS101', 'GV001', 60, 42, 'DaKetThuc'],
    ['LHP_252_CS102_01', 'HP_252_CS102', 'GV002', 55, 38, 'DaKetThuc'],
    ['LHP_252_MA101_01', 'HP_252_MA101', 'GV001', 60, 45, 'DaKetThuc'],
    ['LHP_252_CS201_01', 'HP_252_CS201', 'GV002', 50, 35, 'DaKetThuc'],
    // Current sections (including full 50/50 section and open sections)
    ['LHP_261_CS102_01', 'HP_261_CS102', 'GV002', 45, 12, 'DangMo'],
    ['LHP_261_CS201_01', 'HP_261_CS201', 'GV001', 50, 50, 'DaDay'],
    ['LHP_261_CS201_02', 'HP_261_CS201', 'GV002', 45, 18, 'DangMo'],
    ['LHP_261_CS202_01', 'HP_261_CS202', 'GV001', 50, 22, 'DangMo'],
    ['LHP_261_CS301_01', 'HP_261_CS301', 'GV003', 40, 15, 'DangMo'],
    ['LHP_261_MA101_01', 'HP_261_MA101', 'GV001', 60, 25, 'DangMo'],
  ];
  for (const sec of sections) insertLHP.run(...sec);

  // 11. PHONGHOC
  const insertPH = db.prepare(
    'INSERT INTO PHONGHOC (maPhongHoc, tenPhong, sucChua, tinhTrang) VALUES (?, ?, ?, ?)'
  );
  const rooms = [
    ['P_A101', 'Giảng đường A101', 65, 'SanSang'],
    ['P_A102', 'Giảng đường A102', 60, 'SanSang'],
    ['P_B201', 'Phòng học B201', 50, 'SanSang'],
    ['P_LAB01', 'Phòng máy Lab 01', 45, 'SanSang'],
  ];
  for (const rm of rooms) insertPH.run(...rm);

  // 12. LICHHOC
  const insertLH = db.prepare(
    'INSERT INTO LICHHOC (maLichHoc, maLopHocPhan, maPhongHoc, thu, tietBatDau, tietKetThuc, ngayBatDau, ngayKetThuc) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  );
  const schedules = [
    ['LH_252_01', 'LHP_252_CS101_01', 'P_A101', 2, 1, 3, '2026-01-19', '2026-05-15'],
    ['LH_252_02', 'LHP_252_CS102_01', 'P_A102', 4, 4, 6, '2026-01-21', '2026-05-17'],
    ['LH_252_03', 'LHP_252_MA101_01', 'P_B201', 5, 1, 3, '2026-01-22', '2026-05-18'],
    ['LH_252_04', 'LHP_252_CS201_01', 'P_LAB01', 6, 7, 10, '2026-01-23', '2026-05-19'],
    ['LH_261_01', 'LHP_261_CS102_01', 'P_LAB01', 2, 7, 9, '2026-09-07', '2026-12-28'],
    ['LH_261_02', 'LHP_261_CS201_01', 'P_A101', 2, 1, 4, '2026-09-07', '2026-12-28'],
    ['LH_261_03', 'LHP_261_CS201_02', 'P_A102', 3, 1, 4, '2026-09-08', '2026-12-29'],
    ['LH_261_04', 'LHP_261_CS202_01', 'P_B201', 4, 1, 3, '2026-09-09', '2026-12-30'],
    ['LH_261_05', 'LHP_261_CS301_01', 'P_LAB01', 5, 4, 6, '2026-09-10', '2026-12-31'],
    ['LH_261_06', 'LHP_261_MA101_01', 'P_A102', 6, 1, 3, '2026-09-11', '2027-01-01'],
  ];
  for (const sc of schedules) insertLH.run(...sc);

  // 13. LICHTHI & PHANCONGCOITHI
  const insertLT = db.prepare(
    'INSERT INTO LICHTHI (maLichThi, maHocPhan, maPhongHoc, ngayThi, gioBatDau, thoiLuong, hinhThucThi, daCongBo) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  );
  const exams = [
    ['LT_252_CS101', 'HP_252_CS101', 'P_A101', '2026-05-25', '08:00', 90, 'Tự luận & Code giấy', 1],
    ['LT_252_MA101', 'HP_252_MA101', 'P_A102', '2026-05-28', '13:30', 90, 'Trắc nghiệm + Tự luận', 1],
    ['LT_261_CS201', 'HP_261_CS201', 'P_A101', '2027-01-08', '08:00', 90, 'Thực hành phòng máy', 1],
    ['LT_261_CS202', 'HP_261_CS202', 'P_B201', '2027-01-12', '09:30', 90, 'Tự luận SQL & Thiết kế', 1],
    ['LT_261_CS301', 'HP_261_CS301', 'P_A102', '2027-01-15', '14:00', 120, 'Vấn đáp đồ án', 0],
  ];
  for (const ex of exams) insertLT.run(...ex);

  const insertPC = db.prepare(
    'INSERT INTO PHANCONGCOITHI (maPhanCong, maLichThi, maGiangVien, nhiemVu) VALUES (?, ?, ?, ?)'
  );
  const proctors = [
    ['PC_01', 'LT_252_CS101', 'GV001', 'Cán bộ coi thi 1'],
    ['PC_02', 'LT_252_CS101', 'GV002', 'Cán bộ coi thi 2'],
    ['PC_03', 'LT_261_CS201', 'GV001', 'Cán bộ coi thi 1'],
    ['PC_04', 'LT_261_CS201', 'GV002', 'Cán bộ coi thi 2'],
    ['PC_05', 'LT_261_CS202', 'GV002', 'Cán bộ coi thi 1'],
  ];
  for (const pr of proctors) insertPC.run(...pr);

  // 14. DANGKY (ConHieuLuc & DaHuy, TuDangKy / DangKyBoSung / EpCung)
  const insertDK = db.prepare(
    'INSERT INTO DANGKY (maDangKy, maSinhVien, maLopHocPhan, ngayDangKy, trangThai, hinhThuc, lyDoXuLy, maNhanVienXuLy) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  );
  const enrollments = [
    // Past HK2_2025_2026
    ['DK_01', 'SV20230145', 'LHP_252_CS101_01', '2026-01-05T09:15:00', 'ConHieuLuc', 'TuDangKy', null, null],
    ['DK_02', 'SV20230145', 'LHP_252_MA101_01', '2026-01-05T09:20:00', 'ConHieuLuc', 'TuDangKy', null, null],
    ['DK_03', 'SV20230145', 'LHP_252_CS102_01', '2026-01-05T09:25:00', 'ConHieuLuc', 'TuDangKy', null, null],
    ['DK_04', 'SV20230146', 'LHP_252_CS101_01', '2026-01-06T10:00:00', 'ConHieuLuc', 'TuDangKy', null, null],
    ['DK_05', 'SV20230146', 'LHP_252_CS102_01', '2026-01-06T10:05:00', 'ConHieuLuc', 'TuDangKy', null, null],
    ['DK_06', 'SV20230146', 'LHP_252_CS201_01', '2026-01-16T14:00:00', 'ConHieuLuc', 'DangKyBoSung', 'Sinh viên xin đăng ký bổ sung đầu kỳ', 'NV_PDT01'],
    // Current HK1_2026_2027
    ['DK_07', 'SV20230145', 'LHP_261_CS201_01', '2026-08-22T08:30:00', 'ConHieuLuc', 'TuDangKy', null, null],
    ['DK_08', 'SV20230145', 'LHP_261_CS202_01', '2026-09-02T10:15:00', 'ConHieuLuc', 'EpCung', 'Hỗ trợ ép cứng theo kế hoạch học tập', 'NV_PDT01'],
    ['DK_09', 'SV20230145', 'LHP_261_MA101_01', '2026-08-22T08:40:00', 'DaHuy', 'TuDangKy', 'Sinh viên tự hủy để học lại kỳ sau', null],
    ['DK_10', 'SV20230146', 'LHP_261_CS202_01', '2026-08-23T09:00:00', 'ConHieuLuc', 'TuDangKy', null, null],
    ['DK_11', 'SV20230146', 'LHP_261_CS301_01', '2026-08-23T09:10:00', 'ConHieuLuc', 'TuDangKy', null, null],
  ];
  for (const en of enrollments) insertDK.run(...en);

  // 15. DIEM & DIEMTHANHPHAN
  // Covers all 3 outcomes for SV20230145:
  // - Dat (DK_01): CC=9.0, GK=8.0, CK=8.5 -> TK=8.4
  // - Thi lai (DK_02, GK>=4 & TK<=4): CC=6.0, GK=5.0, CK=2.5 -> TK=3.6
  // - Hoc lai (DK_03, GK<4): CC=5.0, GK=3.0, CK=3.0 -> TK=3.2
  const insertDiem = db.prepare(
    'INSERT INTO DIEM (maDiem, maDangKy, diemTongKet, ngayCapNhat) VALUES (?, ?, ?, ?)'
  );
  const grades = [
    ['DIEM_01', 'DK_01', 8.4, '2026-06-10T10:00:00'],
    ['DIEM_02', 'DK_02', 3.6, '2026-06-10T10:05:00'],
    ['DIEM_03', 'DK_03', 3.2, '2026-06-10T10:10:00'],
    ['DIEM_04', 'DK_04', 8.6, '2026-06-10T10:15:00'],
    ['DIEM_05', 'DK_05', 7.9, '2026-06-10T10:20:00'],
    ['DIEM_06', 'DK_06', 8.6, '2026-06-10T10:25:00'],
    ['DIEM_07', 'DK_07', null, '2026-11-20T15:00:00'],
  ];
  for (const g of grades) insertDiem.run(...g);

  const insertDTP = db.prepare(
    'INSERT INTO DIEMTHANHPHAN (maDiemThanhPhan, maDiem, tenThanhPhan, giaTri) VALUES (?, ?, ?, ?)'
  );
  const compGrades = [
    ['DTP_01_CC', 'DIEM_01', 'Chuyên cần', 9.0],
    ['DTP_01_GK', 'DIEM_01', 'Giữa kỳ', 8.0],
    ['DTP_01_CK', 'DIEM_01', 'Cuối kỳ', 8.5],

    ['DTP_02_CC', 'DIEM_02', 'Chuyên cần', 6.0],
    ['DTP_02_GK', 'DIEM_02', 'Giữa kỳ', 5.0],
    ['DTP_02_CK', 'DIEM_02', 'Cuối kỳ', 2.5],

    ['DTP_03_CC', 'DIEM_03', 'Chuyên cần', 5.0],
    ['DTP_03_GK', 'DIEM_03', 'Giữa kỳ', 3.0],
    ['DTP_03_CK', 'DIEM_03', 'Cuối kỳ', 3.0],

    ['DTP_04_CC', 'DIEM_04', 'Chuyên cần', 8.5],
    ['DTP_04_GK', 'DIEM_04', 'Giữa kỳ', 8.0],
    ['DTP_04_CK', 'DIEM_04', 'Cuối kỳ', 9.0],

    ['DTP_05_CC', 'DIEM_05', 'Chuyên cần', 8.0],
    ['DTP_05_GK', 'DIEM_05', 'Giữa kỳ', 7.5],
    ['DTP_05_CK', 'DIEM_05', 'Cuối kỳ', 8.0],

    ['DTP_06_CC', 'DIEM_06', 'Chuyên cần', 9.0],
    ['DTP_06_GK', 'DIEM_06', 'Giữa kỳ', 8.5],
    ['DTP_06_CK', 'DIEM_06', 'Cuối kỳ', 8.5],

    ['DTP_07_CC', 'DIEM_07', 'Chuyên cần', 8.5],
    ['DTP_07_GK', 'DIEM_07', 'Giữa kỳ', 7.5],
  ];
  for (const cg of compGrades) insertDTP.run(...cg);

  // 16. HOCPHI, KHOANTHU, THANHTOAN
  const insertHPFee = db.prepare(
    'INSERT INTO HOCPHI (maHocPhi, tenHocPhi, donGiaTinChi, ngayApDung, hanNop) VALUES (?, ?, ?, ?, ?)'
  );
  insertHPFee.run('HP_FEE_252', 'Biểu học phí HK2 năm học 2025-2026', 650000, '2026-01-15', '2026-03-01');
  insertHPFee.run('HP_FEE_261', 'Biểu học phí HK1 năm học 2026-2027', 700000, '2026-09-01', '2026-12-30');

  const insertKT = db.prepare(
    'INSERT INTO KHOANTHU (maKhoanThu, maSinhVien, maHocPhi, noiDung, soTienPhaiThu, hanNop, trangThai) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  const invoices = [
    ['KT_01', 'SV20230145', 'HP_FEE_252', 'Học phí HK2 2025-2026 (9 tín chỉ)', 5850000, '2026-03-01', 'DaDong'],
    ['KT_02', 'SV20230145', 'HP_FEE_261', 'Học phí HK1 2026-2027 (7 tín chỉ)', 4900000, '2026-12-30', 'ChuaDong'],
    ['KT_03', 'SV20230145', null, 'Lệ phí thực hành & BHYT còn nợ (quá hạn)', 1200000, '2026-11-15', 'ConNo'],
    ['KT_04', 'SV20230146', 'HP_FEE_252', 'Học phí HK2 2025-2026 (10 tín chỉ)', 6500000, '2026-03-01', 'DaDong'],
    ['KT_05', 'SV20230146', 'HP_FEE_261', 'Học phí HK1 2026-2027 (6 tín chỉ)', 4200000, '2026-12-30', 'ChuaDong'],
  ];
  for (const inv of invoices) insertKT.run(...inv);

  const insertTT = db.prepare(
    'INSERT INTO THANHTOAN (maThanhToan, maKhoanThu, maChungTu, soTienNop, thoiDiem, maNhanVienCapNhat) VALUES (?, ?, ?, ?, ?, ?)'
  );
  insertTT.run('TT_01', 'KT_01', 'CT-2026-0001', 5850000, '2026-02-20T10:30:00', 'NV_PTC01');
  insertTT.run('TT_02', 'KT_04', 'CT-2026-0002', 6500000, '2026-02-22T14:15:00', 'NV_PTC01');

  // 17. THONGBAO
  const insertTB = db.prepare(
    'INSERT INTO THONGBAO (maThongBao, tieuDe, noiDung, linhVuc, ngayDang, maNhanVienDang, maTaiKhoanNhan) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  insertTB.run(
    'TB_01',
    'Mở cổng đăng ký học phần HK1 2026-2027',
    'Phòng Đào tạo thông báo mở cổng đăng ký và điều chỉnh học phần HK1 năm học 2026-2027 đến hết ngày 25/01/2027.',
    'DaoTao',
    '2026-08-20T08:00:00',
    'NV_PDT01',
    null
  );
  insertTB.run(
    'TB_02',
    'Thông báo thu học phí HK1 năm học 2026-2027',
    'Sinh viên kiểm tra công nợ học phí trên hệ thống UniPortal và hoàn tất nghĩa vụ tài chính trước ngày 30/12/2026.',
    'HocPhi',
    '2026-11-01T09:00:00',
    'NV_PTC01',
    null
  );
  insertTB.run(
    'TB_03',
    'Nhắc nhở khoản thu quá hạn cá nhân',
    'Sinh viên Nguyễn Văn An (SV20230145) còn khoản thu KT_03 (1.200.000 VNĐ) đã quá hạn ngày 15/11/2026. Vui lòng liên hệ Phòng Tài chính.',
    'CaNhan',
    '2026-11-20T10:00:00',
    'NV_PTC01',
    'TK_SV01'
  );

  // 18. CAUHINHHETHONG
  const insertCH = db.prepare(
    'INSERT INTO CAUHINHHETHONG (maCauHinh, tenThamSo, giaTri, moTa, ngayCapNhat) VALUES (?, ?, ?, ?, ?)'
  );
  const configs = [
    ['CH_01', 'SO_TIN_CHI_TOI_DA', '24', 'Số tín chỉ tối đa sinh viên được đăng ký trong một học kỳ', '2026-08-01T00:00:00'],
    ['CH_02', 'TY_TRONG_CC', '0.1', 'Trọng số điểm Chuyên cần khi tính điểm tổng kết', '2026-08-01T00:00:00'],
    ['CH_03', 'TY_TRONG_GK', '0.3', 'Trọng số điểm Giữa kỳ khi tính điểm tổng kết', '2026-08-01T00:00:00'],
    ['CH_04', 'TY_TRONG_CK', '0.6', 'Trọng số điểm Cuối kỳ khi tính điểm tổng kết', '2026-08-01T00:00:00'],
    ['CH_05', 'DIEM_DAT_TOI_THIEU', '4.0', 'Ngưỡng điểm tổng kết tối thiểu để đạt học phần', '2026-08-01T00:00:00'],
  ];
  for (const cfg of configs) insertCH.run(...cfg);

  // 19. NHATKYHETHONG
  const insertNK = db.prepare(
    'INSERT INTO NHATKYHETHONG (maNguoiThucHien, tenDangNhap, thoiDiem, hanhDong, doiTuong, noiDung) VALUES (?, ?, ?, ?, ?, ?)'
  );
  insertNK.run('TK_QTV01', 'sys.khoipm', '2026-08-15T08:00:00', 'SEED_SYSTEM', 'DATABASE', 'Khởi tạo dữ liệu mẫu hệ thống UniPortal');
  insertNK.run('TK_PDT01', 'pdt.huongnt', '2026-08-15T08:30:00', 'OPEN_REGISTRATION', 'THOIHANHOCKY', 'Mở thời hạn đăng ký học phần HK1_2026_2027');
  insertNK.run('TK_PTC01', 'ptc.quanpm', '2026-11-20T10:00:00', 'SEND_REMINDER', 'THONGBAO', 'Gửi thông báo nhắc nợ cá nhân cho SV20230145');
});

seedAll();
console.log('Seed UniPortal database thanh cong:', dbPath);
