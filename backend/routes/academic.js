const express = require('express');
const db = require('../database/db');
const {
  ghiNhatKy,
  authenticateToken,
  requireRole,
  requirePermission,
} = require('../middleware/auth');
const {
  HttpError,
  getBody,
  parseStrictCalendarDate,
  parseStrictTimeHHMM,
  parseStrictDateTime,
  formatNormalizedDateTime,
  parseStrictNumber,
  requireStaffProfile,
  generateUniqueId,
  getCurrentSemester,
  checkDeadlineWindow,
  getSystemWeightsAndThresholds,
  checkPrerequisites,
  schedulesOverlap,
  checkStudentScheduleConflict,
  extractNormalizedComponents,
  classifyCourseGrade,
  getStudentGradeReport,
  createPersonalNotification,
} = require('../utils/academicHelpers');

const router = express.Router();

// All /api/academic/* endpoints require an active PHONG_DAO_TAO account
router.use(authenticateToken, requireRole('PHONG_DAO_TAO'));

const VALID_DEADLINE_TYPES = ['DangKyHocPhan', 'HuyDangKy', 'NhapDiem'];
const VALID_NOTIFICATION_SCOPES = ['DaoTao', 'HocPhi', 'CaNhan'];
const VALID_SPECIAL_ENROLL_TYPES = ['DangKyBoSung', 'EpCung'];

function handleRouteError(err, res, next) {
  if (err instanceof HttpError) {
    const payload = { message: err.message };
    if (err.extra && typeof err.extra === 'object' && !Array.isArray(err.extra)) {
      Object.assign(payload, err.extra);
    }
    return res.status(err.status).json(payload);
  }
  return next(err);
}

function getParam(req, name) {
  const raw = req && req.params ? req.params[name] : undefined;
  return typeof raw === 'string' ? raw.trim() : '';
}

function requireNonEmptyString(value, message) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new HttpError(400, message);
  }
  return value.trim();
}

function parseOptionalNullableString(value, fieldLabel) {
  if (value === undefined) {
    return { provided: false, value: undefined };
  }
  if (value === null) {
    return { provided: true, value: null };
  }
  if (typeof value !== 'string') {
    throw new HttpError(400, `${fieldLabel} phải là chuỗi hợp lệ`);
  }
  const trimmed = value.trim();
  return { provided: true, value: trimmed === '' ? null : trimmed };
}

function parseOptionalStrictDate(value, fieldLabel) {
  if (value === undefined) {
    return { provided: false, value: undefined };
  }
  if (value === null) {
    return { provided: true, value: null };
  }
  if (typeof value !== 'string') {
    throw new HttpError(400, `${fieldLabel} phải là chuỗi ngày YYYY-MM-DD`);
  }
  const trimmed = value.trim();
  if (trimmed === '') {
    return { provided: true, value: null };
  }
  const parsed = parseStrictCalendarDate(trimmed);
  if (!parsed) {
    throw new HttpError(400, `${fieldLabel} không hợp lệ (định dạng YYYY-MM-DD)`);
  }
  return { provided: true, value: parsed };
}

function parsePositiveInt(value, message) {
  const num = parseStrictNumber(value);
  if (num === null || !Number.isInteger(num) || num <= 0) {
    throw new HttpError(400, message);
  }
  return num;
}

function parseIntInRange(value, min, max, message) {
  const num = parseStrictNumber(value);
  if (num === null || !Number.isInteger(num) || num < min || num > max) {
    throw new HttpError(400, message);
  }
  return num;
}

function parseDaCongBo(value, defaultVal = 0) {
  if (value === undefined) {
    return defaultVal;
  }
  if (typeof value === 'boolean') {
    return value ? 1 : 0;
  }
  const num = parseStrictNumber(value);
  if (num === 0 || num === 1) {
    return num;
  }
  throw new HttpError(400, 'daCongBo chỉ nhận giá trị 0 hoặc 1');
}

function timeHHMMToMinutes(hhmm) {
  const normalized = parseStrictTimeHHMM(hhmm);
  if (!normalized) {
    return null;
  }
  const [hh, mm] = normalized.split(':').map(Number);
  return hh * 60 + mm;
}

function examsOverlap(a, b) {
  if (!a || !b || String(a.ngayThi) !== String(b.ngayThi)) {
    return false;
  }
  const startA = timeHHMMToMinutes(a.gioBatDau);
  const startB = timeHHMMToMinutes(b.gioBatDau);
  const durA = Number(a.thoiLuong);
  const durB = Number(b.thoiLuong);
  if (
    startA === null ||
    startB === null ||
    !Number.isFinite(durA) ||
    !Number.isFinite(durB) ||
    durA <= 0 ||
    durB <= 0
  ) {
    return false;
  }
  const endA = startA + durA;
  const endB = startB + durB;
  return startA < endB && startB < endA;
}

function getPassedSubjectsSet(database, maSinhVien) {
  const { minPassScore } = getSystemWeightsAndThresholds(database);
  const rows = database
    .prepare(
      `SELECT hp.maMonHoc, d.maDiem, d.diemTongKet
       FROM DANGKY dk
       JOIN LOPHOCPHAN lhp ON dk.maLopHocPhan = lhp.maLopHocPhan
       JOIN HOCPHAN hp ON lhp.maHocPhan = hp.maHocPhan
       JOIN DIEM d ON d.maDangKy = dk.maDangKy
       WHERE dk.maSinhVien = ?
         AND dk.trangThai = 'ConHieuLuc'
         AND d.diemTongKet IS NOT NULL`
    )
    .all(maSinhVien);

  const compStmt = database.prepare(
    'SELECT maDiemThanhPhan, maDiem, tenThanhPhan, giaTri FROM DIEMTHANHPHAN WHERE maDiem = ?'
  );

  const passed = new Set();
  for (const row of rows) {
    const compRows = compStmt.all(row.maDiem);
    const { GK } = extractNormalizedComponents(compRows);
    const outcome = classifyCourseGrade(GK, row.diemTongKet, minPassScore);
    if (outcome === 'Đạt') {
      passed.add(row.maMonHoc);
    }
  }
  return passed;
}

function hasPrerequisiteCycle(database, maMonHocSau, maMonTienQuyet) {
  if (maMonHocSau === maMonTienQuyet) {
    return true;
  }
  const nextStmt = database.prepare(
    'SELECT maMonTienQuyet FROM MONTIENQUYET WHERE maMonHocSau = ?'
  );
  const visited = new Set();
  const queue = [maMonTienQuyet];
  while (queue.length > 0) {
    const current = queue.shift();
    if (current === maMonHocSau) {
      return true;
    }
    if (visited.has(current)) {
      continue;
    }
    visited.add(current);
    const deps = nextStmt.all(current);
    for (const dep of deps) {
      if (dep.maMonTienQuyet === maMonHocSau) {
        return true;
      }
      if (!visited.has(dep.maMonTienQuyet)) {
        queue.push(dep.maMonTienQuyet);
      }
    }
  }
  return false;
}

function validateAndCheckScheduleConflicts(
  database,
  {
    maLichHocExclude = null,
    maLopHocPhan,
    maPhongHoc,
    thu,
    tietBatDau,
    tietKetThuc,
    ngayBatDau,
    ngayKetThuc,
  }
) {
  const section = database
    .prepare('SELECT * FROM LOPHOCPHAN WHERE maLopHocPhan = ?')
    .get(maLopHocPhan);
  if (!section) {
    throw new HttpError(404, 'Không tìm thấy lớp học phần');
  }

  const room = database
    .prepare('SELECT * FROM PHONGHOC WHERE maPhongHoc = ?')
    .get(maPhongHoc);
  if (!room) {
    throw new HttpError(404, 'Không tìm thấy phòng học');
  }

  const thuInt = parseIntInRange(thu, 2, 8, 'Thứ phải là số nguyên từ 2 đến 8');
  const tietStart = parsePositiveInt(tietBatDau, 'Tiết bắt đầu phải là số nguyên dương');
  const tietEnd = parsePositiveInt(tietKetThuc, 'Tiết kết thúc phải là số nguyên dương');
  if (tietStart > tietEnd) {
    throw new HttpError(400, 'Tiết bắt đầu không được lớn hơn tiết kết thúc');
  }

  const startDate = parseStrictCalendarDate(ngayBatDau);
  const endDate = parseStrictCalendarDate(ngayKetThuc);
  if (!startDate || !endDate) {
    throw new HttpError(400, 'Ngày bắt đầu và ngày kết thúc phải đúng định dạng YYYY-MM-DD');
  }
  if (startDate > endDate) {
    throw new HttpError(400, 'Ngày bắt đầu không được lớn hơn ngày kết thúc');
  }

  const candidate = {
    thu: thuInt,
    tietBatDau: tietStart,
    tietKetThuc: tietEnd,
    ngayBatDau: startDate,
    ngayKetThuc: endDate,
  };

  // 1. Room conflict
  const roomSchedules = maLichHocExclude
    ? database
        .prepare(
          'SELECT * FROM LICHHOC WHERE maPhongHoc = ? AND maLichHoc != ?'
        )
        .all(maPhongHoc, maLichHocExclude)
    : database
        .prepare('SELECT * FROM LICHHOC WHERE maPhongHoc = ?')
        .all(maPhongHoc);

  for (const existing of roomSchedules) {
    if (schedulesOverlap(candidate, existing)) {
      throw new HttpError(409, 'Phòng học bị trùng lịch học trong khung giờ này', {
        conflict: existing,
      });
    }
  }

  // 2. Section self-conflict
  const sectionSchedules = maLichHocExclude
    ? database
        .prepare(
          'SELECT * FROM LICHHOC WHERE maLopHocPhan = ? AND maLichHoc != ?'
        )
        .all(maLopHocPhan, maLichHocExclude)
    : database
        .prepare('SELECT * FROM LICHHOC WHERE maLopHocPhan = ?')
        .all(maLopHocPhan);

  for (const existing of sectionSchedules) {
    if (schedulesOverlap(candidate, existing)) {
      throw new HttpError(409, 'Lớp học phần bị trùng lịch học với lịch hiện có của lớp', {
        conflict: existing,
      });
    }
  }

  // 3. Lecturer conflict
  if (section.maGiangVien) {
    const lecturerSchedules = maLichHocExclude
      ? database
          .prepare(
            `SELECT lh.*
             FROM LICHHOC lh
             JOIN LOPHOCPHAN lhp ON lh.maLopHocPhan = lhp.maLopHocPhan
             WHERE lhp.maGiangVien = ?
               AND lh.maLopHocPhan != ?
               AND lh.maLichHoc != ?`
          )
          .all(section.maGiangVien, maLopHocPhan, maLichHocExclude)
      : database
          .prepare(
            `SELECT lh.*
             FROM LICHHOC lh
             JOIN LOPHOCPHAN lhp ON lh.maLopHocPhan = lhp.maLopHocPhan
             WHERE lhp.maGiangVien = ?
               AND lh.maLopHocPhan != ?`
          )
          .all(section.maGiangVien, maLopHocPhan);

    for (const existing of lecturerSchedules) {
      if (schedulesOverlap(candidate, existing)) {
        throw new HttpError(409, 'Giảng viên phụ trách lớp học phần bị trùng lịch giảng dạy', {
          conflict: existing,
        });
      }
    }
  }

  return {
    thu: thuInt,
    tietBatDau: tietStart,
    tietKetThuc: tietEnd,
    ngayBatDau: startDate,
    ngayKetThuc: endDate,
  };
}

// ============================================================================
// 1. Students CRUD (Q38 — profile only, NO TAIKHOAN creation)
// ============================================================================

// GET /api/academic/students
router.get('/students', requirePermission('Q38'), (req, res, next) => {
  try {
    const query = req.query && typeof req.query === 'object' ? req.query : {};
    const conditions = [];
    const params = [];

    if (query.search !== undefined) {
      if (typeof query.search !== 'string') {
        throw new HttpError(400, 'Tham số search không hợp lệ');
      }
      const search = query.search.trim();
      if (search) {
        const pattern = `%${search}%`;
        conditions.push(
          "(sv.maSinhVien LIKE ? OR sv.hoTen LIKE ? OR COALESCE(sv.email, '') LIKE ? OR COALESCE(sv.lopSinhHoat, '') LIKE ?)"
        );
        params.push(pattern, pattern, pattern, pattern);
      }
    }

    if (query.lopSinhHoat !== undefined) {
      if (typeof query.lopSinhHoat !== 'string') {
        throw new HttpError(400, 'Tham số lopSinhHoat không hợp lệ');
      }
      const lop = query.lopSinhHoat.trim();
      if (lop) {
        conditions.push('sv.lopSinhHoat = ?');
        params.push(lop);
      }
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const students = db
      .prepare(
        `SELECT sv.maSinhVien, sv.hoTen, sv.ngaySinh, sv.gioiTinh, sv.email,
                sv.soDienThoai, sv.diaChi, sv.lopSinhHoat, sv.maTaiKhoan,
                tk.tenDangNhap, tk.trangThai AS trangThaiTaiKhoan
         FROM SINHVIEN sv
         LEFT JOIN TAIKHOAN tk ON sv.maTaiKhoan = tk.maTaiKhoan
         ${whereClause}
         ORDER BY sv.maSinhVien ASC`
      )
      .all(...params);

    return res.status(200).json({ students });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// POST /api/academic/students
router.post('/students', requirePermission('Q38'), (req, res, next) => {
  try {
    const body = getBody(req);
    const maSinhVien = requireNonEmptyString(body.maSinhVien, 'Vui lòng cung cấp maSinhVien hợp lệ');
    const hoTen = requireNonEmptyString(body.hoTen, 'Vui lòng cung cấp hoTen hợp lệ');
    const ngaySinh = parseOptionalStrictDate(body.ngaySinh, 'ngaySinh');
    const gioiTinh = parseOptionalNullableString(body.gioiTinh, 'gioiTinh');
    const email = parseOptionalNullableString(body.email, 'email');
    const soDienThoai = parseOptionalNullableString(body.soDienThoai, 'soDienThoai');
    const diaChi = parseOptionalNullableString(body.diaChi, 'diaChi');
    const lopSinhHoat = parseOptionalNullableString(body.lopSinhHoat, 'lopSinhHoat');

    const existing = db
      .prepare('SELECT maSinhVien FROM SINHVIEN WHERE maSinhVien = ?')
      .get(maSinhVien);
    if (existing) {
      throw new HttpError(409, 'Mã sinh viên đã tồn tại');
    }

    const createTx = db.transaction(() => {
      const dup = db
        .prepare('SELECT maSinhVien FROM SINHVIEN WHERE maSinhVien = ?')
        .get(maSinhVien);
      if (dup) {
        throw new HttpError(409, 'Mã sinh viên đã tồn tại');
      }

      db.prepare(
        `INSERT INTO SINHVIEN (maSinhVien, hoTen, ngaySinh, gioiTinh, email, soDienThoai, diaChi, lopSinhHoat, maTaiKhoan)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)`
      ).run(
        maSinhVien,
        hoTen,
        ngaySinh.provided ? ngaySinh.value : null,
        gioiTinh.provided ? gioiTinh.value : null,
        email.provided ? email.value : null,
        soDienThoai.provided ? soDienThoai.value : null,
        diaChi.provided ? diaChi.value : null,
        lopSinhHoat.provided ? lopSinhHoat.value : null
      );

      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'TAO_HO_SO_SINH_VIEN',
        doiTuong: maSinhVien,
        noiDung: `Tạo hồ sơ sinh viên ${maSinhVien} - ${hoTen}`,
      });

      return db.prepare('SELECT * FROM SINHVIEN WHERE maSinhVien = ?').get(maSinhVien);
    });

    const student = createTx();
    return res.status(201).json({
      message: 'Tạo hồ sơ sinh viên thành công',
      student,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// PUT /api/academic/students/:maSinhVien
router.put('/students/:maSinhVien', requirePermission('Q38'), (req, res, next) => {
  try {
    const maSinhVien = getParam(req, 'maSinhVien');
    const existing = db
      .prepare('SELECT * FROM SINHVIEN WHERE maSinhVien = ?')
      .get(maSinhVien);
    if (!existing) {
      throw new HttpError(404, 'Không tìm thấy sinh viên');
    }

    const body = getBody(req);
    const hoTen =
      body.hoTen !== undefined
        ? requireNonEmptyString(body.hoTen, 'Họ tên sinh viên không được để trống')
        : existing.hoTen;
    const ngaySinh = parseOptionalStrictDate(body.ngaySinh, 'ngaySinh');
    const gioiTinh = parseOptionalNullableString(body.gioiTinh, 'gioiTinh');
    const email = parseOptionalNullableString(body.email, 'email');
    const soDienThoai = parseOptionalNullableString(body.soDienThoai, 'soDienThoai');
    const diaChi = parseOptionalNullableString(body.diaChi, 'diaChi');
    const lopSinhHoat = parseOptionalNullableString(body.lopSinhHoat, 'lopSinhHoat');

    const updateTx = db.transaction(() => {
      db.prepare(
        `UPDATE SINHVIEN
         SET hoTen = ?, ngaySinh = ?, gioiTinh = ?, email = ?, soDienThoai = ?, diaChi = ?, lopSinhHoat = ?
         WHERE maSinhVien = ?`
      ).run(
        hoTen,
        ngaySinh.provided ? ngaySinh.value : existing.ngaySinh,
        gioiTinh.provided ? gioiTinh.value : existing.gioiTinh,
        email.provided ? email.value : existing.email,
        soDienThoai.provided ? soDienThoai.value : existing.soDienThoai,
        diaChi.provided ? diaChi.value : existing.diaChi,
        lopSinhHoat.provided ? lopSinhHoat.value : existing.lopSinhHoat,
        maSinhVien
      );

      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'CAP_NHAT_HO_SO_SINH_VIEN',
        doiTuong: maSinhVien,
        noiDung: `Cập nhật hồ sơ sinh viên ${maSinhVien}`,
      });

      return db.prepare('SELECT * FROM SINHVIEN WHERE maSinhVien = ?').get(maSinhVien);
    });

    const student = updateTx();
    return res.status(200).json({
      message: 'Cập nhật hồ sơ sinh viên thành công',
      student,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// DELETE /api/academic/students/:maSinhVien
router.delete('/students/:maSinhVien', requirePermission('Q38'), (req, res, next) => {
  try {
    const maSinhVien = getParam(req, 'maSinhVien');
    const existing = db
      .prepare('SELECT * FROM SINHVIEN WHERE maSinhVien = ?')
      .get(maSinhVien);
    if (!existing) {
      throw new HttpError(404, 'Không tìm thấy sinh viên');
    }

    if (existing.maTaiKhoan !== null) {
      throw new HttpError(409, 'Không thể xóa sinh viên đã được liên kết tài khoản');
    }

    const hasEnrollments = db
      .prepare('SELECT 1 FROM DANGKY WHERE maSinhVien = ? LIMIT 1')
      .get(maSinhVien);
    if (hasEnrollments) {
      throw new HttpError(409, 'Không thể xóa sinh viên đã có dữ liệu đăng ký học phần');
    }

    const hasInvoices = db
      .prepare('SELECT 1 FROM KHOANTHU WHERE maSinhVien = ? LIMIT 1')
      .get(maSinhVien);
    if (hasInvoices) {
      throw new HttpError(409, 'Không thể xóa sinh viên đã có dữ liệu khoản thu học phí');
    }

    db.transaction(() => {
      db.prepare('DELETE FROM SINHVIEN WHERE maSinhVien = ?').run(maSinhVien);
      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'XOA_HO_SO_SINH_VIEN',
        doiTuong: maSinhVien,
        noiDung: `Xóa hồ sơ sinh viên ${maSinhVien}`,
      });
    })();

    return res.status(200).json({
      message: 'Xóa hồ sơ sinh viên thành công',
      maSinhVien,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// ============================================================================
// 2. Lecturers CRUD (Q38)
// ============================================================================

// GET /api/academic/lecturers
router.get('/lecturers', requirePermission('Q38'), (req, res, next) => {
  try {
    const query = req.query && typeof req.query === 'object' ? req.query : {};
    const conditions = [];
    const params = [];

    if (query.search !== undefined) {
      if (typeof query.search !== 'string') {
        throw new HttpError(400, 'Tham số search không hợp lệ');
      }
      const search = query.search.trim();
      if (search) {
        const pattern = `%${search}%`;
        conditions.push(
          "(gv.maGiangVien LIKE ? OR gv.hoTen LIKE ? OR COALESCE(gv.email, '') LIKE ? OR COALESCE(gv.boMon, '') LIKE ?)"
        );
        params.push(pattern, pattern, pattern, pattern);
      }
    }

    if (query.boMon !== undefined) {
      if (typeof query.boMon !== 'string') {
        throw new HttpError(400, 'Tham số boMon không hợp lệ');
      }
      const boMon = query.boMon.trim();
      if (boMon) {
        conditions.push('gv.boMon = ?');
        params.push(boMon);
      }
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const lecturers = db
      .prepare(
        `SELECT gv.maGiangVien, gv.hoTen, gv.ngaySinh, gv.gioiTinh, gv.email,
                gv.soDienThoai, gv.hocVi, gv.boMon, gv.maTaiKhoan,
                tk.tenDangNhap, tk.trangThai AS trangThaiTaiKhoan
         FROM GIANGVIEN gv
         LEFT JOIN TAIKHOAN tk ON gv.maTaiKhoan = tk.maTaiKhoan
         ${whereClause}
         ORDER BY gv.maGiangVien ASC`
      )
      .all(...params);

    return res.status(200).json({ lecturers });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// POST /api/academic/lecturers
router.post('/lecturers', requirePermission('Q38'), (req, res, next) => {
  try {
    const body = getBody(req);
    const maGiangVien = requireNonEmptyString(body.maGiangVien, 'Vui lòng cung cấp maGiangVien hợp lệ');
    const hoTen = requireNonEmptyString(body.hoTen, 'Vui lòng cung cấp hoTen hợp lệ');
    const ngaySinh = parseOptionalStrictDate(body.ngaySinh, 'ngaySinh');
    const gioiTinh = parseOptionalNullableString(body.gioiTinh, 'gioiTinh');
    const email = parseOptionalNullableString(body.email, 'email');
    const soDienThoai = parseOptionalNullableString(body.soDienThoai, 'soDienThoai');
    const hocVi = parseOptionalNullableString(body.hocVi, 'hocVi');
    const boMon = parseOptionalNullableString(body.boMon, 'boMon');

    const existing = db
      .prepare('SELECT maGiangVien FROM GIANGVIEN WHERE maGiangVien = ?')
      .get(maGiangVien);
    if (existing) {
      throw new HttpError(409, 'Mã giảng viên đã tồn tại');
    }

    const createTx = db.transaction(() => {
      const dup = db
        .prepare('SELECT maGiangVien FROM GIANGVIEN WHERE maGiangVien = ?')
        .get(maGiangVien);
      if (dup) {
        throw new HttpError(409, 'Mã giảng viên đã tồn tại');
      }

      db.prepare(
        `INSERT INTO GIANGVIEN (maGiangVien, hoTen, ngaySinh, gioiTinh, email, soDienThoai, hocVi, boMon, maTaiKhoan)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)`
      ).run(
        maGiangVien,
        hoTen,
        ngaySinh.provided ? ngaySinh.value : null,
        gioiTinh.provided ? gioiTinh.value : null,
        email.provided ? email.value : null,
        soDienThoai.provided ? soDienThoai.value : null,
        hocVi.provided ? hocVi.value : null,
        boMon.provided ? boMon.value : null
      );

      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'TAO_HO_SO_GIANG_VIEN',
        doiTuong: maGiangVien,
        noiDung: `Tạo hồ sơ giảng viên ${maGiangVien} - ${hoTen}`,
      });

      return db.prepare('SELECT * FROM GIANGVIEN WHERE maGiangVien = ?').get(maGiangVien);
    });

    const lecturer = createTx();
    return res.status(201).json({
      message: 'Tạo hồ sơ giảng viên thành công',
      lecturer,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// PUT /api/academic/lecturers/:maGiangVien
router.put('/lecturers/:maGiangVien', requirePermission('Q38'), (req, res, next) => {
  try {
    const maGiangVien = getParam(req, 'maGiangVien');
    const existing = db
      .prepare('SELECT * FROM GIANGVIEN WHERE maGiangVien = ?')
      .get(maGiangVien);
    if (!existing) {
      throw new HttpError(404, 'Không tìm thấy giảng viên');
    }

    const body = getBody(req);
    const hoTen =
      body.hoTen !== undefined
        ? requireNonEmptyString(body.hoTen, 'Họ tên giảng viên không được để trống')
        : existing.hoTen;
    const ngaySinh = parseOptionalStrictDate(body.ngaySinh, 'ngaySinh');
    const gioiTinh = parseOptionalNullableString(body.gioiTinh, 'gioiTinh');
    const email = parseOptionalNullableString(body.email, 'email');
    const soDienThoai = parseOptionalNullableString(body.soDienThoai, 'soDienThoai');
    const hocVi = parseOptionalNullableString(body.hocVi, 'hocVi');
    const boMon = parseOptionalNullableString(body.boMon, 'boMon');

    const updateTx = db.transaction(() => {
      db.prepare(
        `UPDATE GIANGVIEN
         SET hoTen = ?, ngaySinh = ?, gioiTinh = ?, email = ?, soDienThoai = ?, hocVi = ?, boMon = ?
         WHERE maGiangVien = ?`
      ).run(
        hoTen,
        ngaySinh.provided ? ngaySinh.value : existing.ngaySinh,
        gioiTinh.provided ? gioiTinh.value : existing.gioiTinh,
        email.provided ? email.value : existing.email,
        soDienThoai.provided ? soDienThoai.value : existing.soDienThoai,
        hocVi.provided ? hocVi.value : existing.hocVi,
        boMon.provided ? boMon.value : existing.boMon,
        maGiangVien
      );

      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'CAP_NHAT_HO_SO_GIANG_VIEN',
        doiTuong: maGiangVien,
        noiDung: `Cập nhật hồ sơ giảng viên ${maGiangVien}`,
      });

      return db.prepare('SELECT * FROM GIANGVIEN WHERE maGiangVien = ?').get(maGiangVien);
    });

    const lecturer = updateTx();
    return res.status(200).json({
      message: 'Cập nhật hồ sơ giảng viên thành công',
      lecturer,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// DELETE /api/academic/lecturers/:maGiangVien
router.delete('/lecturers/:maGiangVien', requirePermission('Q38'), (req, res, next) => {
  try {
    const maGiangVien = getParam(req, 'maGiangVien');
    const existing = db
      .prepare('SELECT * FROM GIANGVIEN WHERE maGiangVien = ?')
      .get(maGiangVien);
    if (!existing) {
      throw new HttpError(404, 'Không tìm thấy giảng viên');
    }

    if (existing.maTaiKhoan !== null) {
      throw new HttpError(409, 'Không thể xóa giảng viên đã được liên kết tài khoản');
    }

    const hasSections = db
      .prepare('SELECT 1 FROM LOPHOCPHAN WHERE maGiangVien = ? LIMIT 1')
      .get(maGiangVien);
    if (hasSections) {
      throw new HttpError(409, 'Không thể xóa giảng viên đang được phân công lớp học phần');
    }

    const hasProctoring = db
      .prepare('SELECT 1 FROM PHANCONGCOITHI WHERE maGiangVien = ? LIMIT 1')
      .get(maGiangVien);
    if (hasProctoring) {
      throw new HttpError(409, 'Không thể xóa giảng viên đã được phân công coi thi');
    }

    db.transaction(() => {
      db.prepare('DELETE FROM GIANGVIEN WHERE maGiangVien = ?').run(maGiangVien);
      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'XOA_HO_SO_GIANG_VIEN',
        doiTuong: maGiangVien,
        noiDung: `Xóa hồ sơ giảng viên ${maGiangVien}`,
      });
    })();

    return res.status(200).json({
      message: 'Xóa hồ sơ giảng viên thành công',
      maGiangVien,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// ============================================================================
// 3. Semesters & Deadlines (Q22, Q23)
// ============================================================================

// GET /api/academic/semesters
router.get('/semesters', requirePermission('Q22'), (req, res, next) => {
  try {
    const semesterRows = db
      .prepare(
        `SELECT maHocKy, tenHocKy, namHoc, ngayBatDau, ngayKetThuc
         FROM HOCKY
         ORDER BY ngayBatDau ASC, maHocKy ASC`
      )
      .all();
    const deadlines = db
      .prepare(
        `SELECT maHocKy, loaiThoiHan, batDau, ketThuc, maNguoiCapNhat, ngayCapNhat
         FROM THOIHANHOCKY
         ORDER BY maHocKy ASC, loaiThoiHan ASC`
      )
      .all();
    const currentSemester = getCurrentSemester(db);

    const semesters = semesterRows.map((s) => ({
      ...s,
      laHocKyHienTai: Boolean(currentSemester && currentSemester.maHocKy === s.maHocKy),
      thoiHan: deadlines.filter((d) => d.maHocKy === s.maHocKy),
    }));

    return res.status(200).json({ semesters, currentSemester });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// POST /api/academic/semesters
router.post('/semesters', requirePermission('Q22'), (req, res, next) => {
  try {
    const body = getBody(req);
    const maHocKy = requireNonEmptyString(body.maHocKy, 'Vui lòng cung cấp maHocKy hợp lệ');
    const tenHocKy = requireNonEmptyString(body.tenHocKy, 'Vui lòng cung cấp tenHocKy hợp lệ');
    const namHoc = requireNonEmptyString(body.namHoc, 'Vui lòng cung cấp namHoc hợp lệ');
    const ngayBatDau = parseStrictCalendarDate(body.ngayBatDau);
    const ngayKetThuc = parseStrictCalendarDate(body.ngayKetThuc);

    if (!ngayBatDau || !ngayKetThuc) {
      throw new HttpError(400, 'Ngày bắt đầu và ngày kết thúc phải đúng định dạng YYYY-MM-DD');
    }
    if (ngayBatDau >= ngayKetThuc) {
      throw new HttpError(400, 'Ngày bắt đầu phải nhỏ hơn ngày kết thúc');
    }

    const existing = db
      .prepare('SELECT maHocKy FROM HOCKY WHERE maHocKy = ?')
      .get(maHocKy);
    if (existing) {
      throw new HttpError(409, 'Mã học kỳ đã tồn tại');
    }

    const createTx = db.transaction(() => {
      const dup = db
        .prepare('SELECT maHocKy FROM HOCKY WHERE maHocKy = ?')
        .get(maHocKy);
      if (dup) {
        throw new HttpError(409, 'Mã học kỳ đã tồn tại');
      }

      db.prepare(
        `INSERT INTO HOCKY (maHocKy, tenHocKy, namHoc, ngayBatDau, ngayKetThuc)
         VALUES (?, ?, ?, ?, ?)`
      ).run(maHocKy, tenHocKy, namHoc, ngayBatDau, ngayKetThuc);

      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'TAO_HOC_KY',
        doiTuong: maHocKy,
        noiDung: `Tạo học kỳ ${maHocKy} (${tenHocKy} - ${namHoc})`,
      });

      return db.prepare('SELECT * FROM HOCKY WHERE maHocKy = ?').get(maHocKy);
    });

    const semester = createTx();
    return res.status(201).json({
      message: 'Tạo học kỳ thành công',
      semester,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// PUT /api/academic/semesters/:maHocKy
router.put('/semesters/:maHocKy', requirePermission('Q22'), (req, res, next) => {
  try {
    const maHocKy = getParam(req, 'maHocKy');
    const existing = db
      .prepare('SELECT * FROM HOCKY WHERE maHocKy = ?')
      .get(maHocKy);
    if (!existing) {
      throw new HttpError(404, 'Không tìm thấy học kỳ');
    }

    const body = getBody(req);
    const tenHocKy =
      body.tenHocKy !== undefined
        ? requireNonEmptyString(body.tenHocKy, 'tenHocKy không được để trống')
        : existing.tenHocKy;
    const namHoc =
      body.namHoc !== undefined
        ? requireNonEmptyString(body.namHoc, 'namHoc không được để trống')
        : existing.namHoc;

    let ngayBatDau = existing.ngayBatDau;
    if (body.ngayBatDau !== undefined) {
      const parsed = parseStrictCalendarDate(body.ngayBatDau);
      if (!parsed) {
        throw new HttpError(400, 'ngayBatDau không hợp lệ (YYYY-MM-DD)');
      }
      ngayBatDau = parsed;
    }

    let ngayKetThuc = existing.ngayKetThuc;
    if (body.ngayKetThuc !== undefined) {
      const parsed = parseStrictCalendarDate(body.ngayKetThuc);
      if (!parsed) {
        throw new HttpError(400, 'ngayKetThuc không hợp lệ (YYYY-MM-DD)');
      }
      ngayKetThuc = parsed;
    }

    if (ngayBatDau >= ngayKetThuc) {
      throw new HttpError(400, 'Ngày bắt đầu phải nhỏ hơn ngày kết thúc');
    }

    const updateTx = db.transaction(() => {
      db.prepare(
        `UPDATE HOCKY
         SET tenHocKy = ?, namHoc = ?, ngayBatDau = ?, ngayKetThuc = ?
         WHERE maHocKy = ?`
      ).run(tenHocKy, namHoc, ngayBatDau, ngayKetThuc, maHocKy);

      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'CAP_NHAT_HOC_KY',
        doiTuong: maHocKy,
        noiDung: `Cập nhật học kỳ ${maHocKy} (${tenHocKy} - ${namHoc})`,
      });

      return db.prepare('SELECT * FROM HOCKY WHERE maHocKy = ?').get(maHocKy);
    });

    const semester = updateTx();
    return res.status(200).json({
      message: 'Cập nhật học kỳ thành công',
      semester,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// GET /api/academic/deadlines
router.get('/deadlines', requirePermission('Q23'), (req, res, next) => {
  try {
    const query = req.query && typeof req.query === 'object' ? req.query : {};
    const conditions = [];
    const params = [];

    if (query.maHocKy !== undefined) {
      if (typeof query.maHocKy !== 'string') {
        throw new HttpError(400, 'Tham số maHocKy không hợp lệ');
      }
      const maHocKy = query.maHocKy.trim();
      if (maHocKy) {
        conditions.push('th.maHocKy = ?');
        params.push(maHocKy);
      }
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const deadlines = db
      .prepare(
        `SELECT th.maHocKy, hk.tenHocKy, hk.namHoc, th.loaiThoiHan,
                th.batDau, th.ketThuc, th.maNguoiCapNhat, th.ngayCapNhat
         FROM THOIHANHOCKY th
         JOIN HOCKY hk ON th.maHocKy = hk.maHocKy
         ${whereClause}
         ORDER BY th.maHocKy ASC, th.loaiThoiHan ASC`
      )
      .all(...params);

    return res.status(200).json({ deadlines });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// PUT /api/academic/deadlines
router.put('/deadlines', requirePermission('Q23'), (req, res, next) => {
  try {
    const body = getBody(req);
    const maHocKy = requireNonEmptyString(body.maHocKy, 'Vui lòng cung cấp maHocKy hợp lệ');

    const semester = db
      .prepare('SELECT maHocKy FROM HOCKY WHERE maHocKy = ?')
      .get(maHocKy);
    if (!semester) {
      throw new HttpError(404, 'Không tìm thấy học kỳ');
    }

    let rawItems;
    if (body.deadlines !== undefined) {
      if (!Array.isArray(body.deadlines) || body.deadlines.length === 0) {
        throw new HttpError(400, 'Danh sách thời hạn không được rỗng');
      }
      rawItems = body.deadlines;
    } else {
      rawItems = [{ loaiThoiHan: body.loaiThoiHan, batDau: body.batDau, ketThuc: body.ketThuc }];
    }

    const seenTypes = new Set();
    const normalizedItems = [];

    for (const item of rawItems) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        throw new HttpError(400, 'Mục thời hạn không hợp lệ');
      }
      if (
        typeof item.loaiThoiHan !== 'string' ||
        typeof item.batDau !== 'string' ||
        typeof item.ketThuc !== 'string'
      ) {
        throw new HttpError(400, 'Thông tin thời hạn không hợp lệ');
      }

      const loaiThoiHan = item.loaiThoiHan.trim();
      if (!VALID_DEADLINE_TYPES.includes(loaiThoiHan)) {
        throw new HttpError(400, 'Loại thời hạn không hợp lệ');
      }

      if (seenTypes.has(loaiThoiHan)) {
        throw new HttpError(400, 'Danh sách thời hạn bị trùng loại thời hạn');
      }
      seenTypes.add(loaiThoiHan);

      const parsedStart = parseStrictDateTime(item.batDau);
      const parsedEnd = parseStrictDateTime(item.ketThuc);
      if (!parsedStart || !parsedEnd) {
        throw new HttpError(400, 'Định dạng thời gian bắt đầu hoặc kết thúc không hợp lệ');
      }

      const forceUtc = parsedStart.hasTimezone || parsedEnd.hasTimezone;
      const batDauNorm = formatNormalizedDateTime(parsedStart, forceUtc);
      const ketThucNorm = formatNormalizedDateTime(parsedEnd, forceUtc);

      if (!(parsedStart.utcMs < parsedEnd.utcMs) || !(batDauNorm < ketThucNorm)) {
        throw new HttpError(400, 'Thời gian bắt đầu phải nhỏ hơn thời gian kết thúc');
      }

      normalizedItems.push({
        loaiThoiHan,
        batDau: batDauNorm,
        ketThuc: ketThucNorm,
      });
    }

    const upsertStmt = db.prepare(
      `INSERT INTO THOIHANHOCKY (maHocKy, loaiThoiHan, batDau, ketThuc, maNguoiCapNhat, ngayCapNhat)
       VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT(maHocKy, loaiThoiHan) DO UPDATE SET
         batDau = excluded.batDau,
         ketThuc = excluded.ketThuc,
         maNguoiCapNhat = excluded.maNguoiCapNhat,
         ngayCapNhat = CURRENT_TIMESTAMP`
    );

    const selectExistingStmt = db.prepare(
      'SELECT batDau, ketThuc FROM THOIHANHOCKY WHERE maHocKy = ? AND loaiThoiHan = ?'
    );

    const updateDeadlinesTx = db.transaction(() => {
      for (const item of normalizedItems) {
        const existing = selectExistingStmt.get(maHocKy, item.loaiThoiHan);
        const oldRange = existing ? `${existing.batDau} - ${existing.ketThuc}` : 'Chưa thiết lập';

        upsertStmt.run(maHocKy, item.loaiThoiHan, item.batDau, item.ketThuc, req.user.maTaiKhoan);

        ghiNhatKy(db, {
          maNguoiThucHien: req.user.maTaiKhoan,
          tenDangNhap: req.user.tenDangNhap,
          hanhDong: 'CAP_NHAT_THOI_HAN',
          doiTuong: `${maHocKy}:${item.loaiThoiHan}`,
          noiDung: `Cập nhật thời hạn ${item.loaiThoiHan} (${maHocKy}): [${oldRange}] -> [${item.batDau} - ${item.ketThuc}]`,
        });
      }

      return db
        .prepare(
          `SELECT maHocKy, loaiThoiHan, batDau, ketThuc, maNguoiCapNhat, ngayCapNhat
           FROM THOIHANHOCKY
           WHERE maHocKy = ?
           ORDER BY loaiThoiHan ASC`
        )
        .all(maHocKy);
    });

    const deadlines = updateDeadlinesTx();
    return res.status(200).json({
      message: 'Cập nhật thời hạn học kỳ thành công',
      maHocKy,
      deadlines,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// ============================================================================
// 4. Courses & Prerequisites (Q24)
// ============================================================================

// GET /api/academic/courses
router.get('/courses', requirePermission('Q24'), (req, res, next) => {
  try {
    const courseRows = db
      .prepare(
        `SELECT maMonHoc, tenMonHoc, moTa
         FROM MONHOC
         ORDER BY maMonHoc ASC`
      )
      .all();

    const prereqRows = db
      .prepare(
        `SELECT mtq.maMonHocSau, mtq.maMonTienQuyet, mh.tenMonHoc
         FROM MONTIENQUYET mtq
         JOIN MONHOC mh ON mtq.maMonTienQuyet = mh.maMonHoc
         ORDER BY mtq.maMonHocSau ASC, mtq.maMonTienQuyet ASC`
      )
      .all();

    const prereqMap = new Map();
    for (const pr of prereqRows) {
      if (!prereqMap.has(pr.maMonHocSau)) {
        prereqMap.set(pr.maMonHocSau, []);
      }
      prereqMap.get(pr.maMonHocSau).push({
        maMonTienQuyet: pr.maMonTienQuyet,
        tenMonHoc: pr.tenMonHoc,
      });
    }

    const courses = courseRows.map((c) => ({
      ...c,
      tienQuyet: prereqMap.get(c.maMonHoc) || [],
    }));

    return res.status(200).json({ courses });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// POST /api/academic/courses
router.post('/courses', requirePermission('Q24'), (req, res, next) => {
  try {
    const body = getBody(req);
    const maMonHoc = requireNonEmptyString(body.maMonHoc, 'Vui lòng cung cấp maMonHoc hợp lệ');
    const tenMonHoc = requireNonEmptyString(body.tenMonHoc, 'Vui lòng cung cấp tenMonHoc hợp lệ');
    const moTa = parseOptionalNullableString(body.moTa, 'moTa');

    const existing = db
      .prepare('SELECT maMonHoc FROM MONHOC WHERE maMonHoc = ?')
      .get(maMonHoc);
    if (existing) {
      throw new HttpError(409, 'Mã môn học đã tồn tại');
    }

    const createTx = db.transaction(() => {
      const dup = db
        .prepare('SELECT maMonHoc FROM MONHOC WHERE maMonHoc = ?')
        .get(maMonHoc);
      if (dup) {
        throw new HttpError(409, 'Mã môn học đã tồn tại');
      }

      db.prepare(
        'INSERT INTO MONHOC (maMonHoc, tenMonHoc, moTa) VALUES (?, ?, ?)'
      ).run(maMonHoc, tenMonHoc, moTa.provided ? moTa.value : null);

      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'TAO_MON_HOC',
        doiTuong: maMonHoc,
        noiDung: `Tạo môn học ${maMonHoc} - ${tenMonHoc}`,
      });

      const created = db.prepare('SELECT * FROM MONHOC WHERE maMonHoc = ?').get(maMonHoc);
      return { ...created, tienQuyet: [] };
    });

    const course = createTx();
    return res.status(201).json({
      message: 'Tạo môn học thành công',
      course,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// PUT /api/academic/courses/:maMonHoc
router.put('/courses/:maMonHoc', requirePermission('Q24'), (req, res, next) => {
  try {
    const maMonHoc = getParam(req, 'maMonHoc');
    const existing = db
      .prepare('SELECT * FROM MONHOC WHERE maMonHoc = ?')
      .get(maMonHoc);
    if (!existing) {
      throw new HttpError(404, 'Không tìm thấy môn học');
    }

    const body = getBody(req);
    const tenMonHoc =
      body.tenMonHoc !== undefined
        ? requireNonEmptyString(body.tenMonHoc, 'tenMonHoc không được để trống')
        : existing.tenMonHoc;
    const moTa = parseOptionalNullableString(body.moTa, 'moTa');

    const updateTx = db.transaction(() => {
      db.prepare(
        'UPDATE MONHOC SET tenMonHoc = ?, moTa = ? WHERE maMonHoc = ?'
      ).run(tenMonHoc, moTa.provided ? moTa.value : existing.moTa, maMonHoc);

      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'CAP_NHAT_MON_HOC',
        doiTuong: maMonHoc,
        noiDung: `Cập nhật môn học ${maMonHoc}`,
      });

      const updated = db.prepare('SELECT * FROM MONHOC WHERE maMonHoc = ?').get(maMonHoc);
      const tienQuyet = db
        .prepare(
          `SELECT mtq.maMonTienQuyet, mh.tenMonHoc
           FROM MONTIENQUYET mtq
           JOIN MONHOC mh ON mtq.maMonTienQuyet = mh.maMonHoc
           WHERE mtq.maMonHocSau = ?
           ORDER BY mtq.maMonTienQuyet ASC`
        )
        .all(maMonHoc);
      return { ...updated, tienQuyet };
    });

    const course = updateTx();
    return res.status(200).json({
      message: 'Cập nhật môn học thành công',
      course,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// DELETE /api/academic/courses/:maMonHoc
router.delete('/courses/:maMonHoc', requirePermission('Q24'), (req, res, next) => {
  try {
    const maMonHoc = getParam(req, 'maMonHoc');
    const existing = db
      .prepare('SELECT maMonHoc FROM MONHOC WHERE maMonHoc = ?')
      .get(maMonHoc);
    if (!existing) {
      throw new HttpError(404, 'Không tìm thấy môn học');
    }

    const hasOfferings = db
      .prepare('SELECT 1 FROM HOCPHAN WHERE maMonHoc = ? LIMIT 1')
      .get(maMonHoc);
    if (hasOfferings) {
      throw new HttpError(409, 'Không thể xóa môn học đang có học phần tham chiếu');
    }

    const hasPrereqs = db
      .prepare('SELECT 1 FROM MONTIENQUYET WHERE maMonHocSau = ? OR maMonTienQuyet = ? LIMIT 1')
      .get(maMonHoc, maMonHoc);
    if (hasPrereqs) {
      throw new HttpError(409, 'Không thể xóa môn học đang có ràng buộc môn tiên quyết');
    }

    db.transaction(() => {
      db.prepare('DELETE FROM MONHOC WHERE maMonHoc = ?').run(maMonHoc);
      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'XOA_MON_HOC',
        doiTuong: maMonHoc,
        noiDung: `Xóa môn học ${maMonHoc}`,
      });
    })();

    return res.status(200).json({
      message: 'Xóa môn học thành công',
      maMonHoc,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// POST /api/academic/courses/:maMonHoc/prerequisites
router.post('/courses/:maMonHoc/prerequisites', requirePermission('Q24'), (req, res, next) => {
  try {
    const maMonHoc = getParam(req, 'maMonHoc');
    const body = getBody(req);
    const maMonTienQuyet = requireNonEmptyString(
      body.maMonTienQuyet,
      'Vui lòng cung cấp maMonTienQuyet hợp lệ'
    );

    if (maMonHoc === maMonTienQuyet) {
      throw new HttpError(400, 'Môn học không thể là môn tiên quyết của chính nó');
    }

    const course = db
      .prepare('SELECT maMonHoc, tenMonHoc FROM MONHOC WHERE maMonHoc = ?')
      .get(maMonHoc);
    if (!course) {
      throw new HttpError(404, 'Không tìm thấy môn học');
    }

    const prereqCourse = db
      .prepare('SELECT maMonHoc, tenMonHoc FROM MONHOC WHERE maMonHoc = ?')
      .get(maMonTienQuyet);
    if (!prereqCourse) {
      throw new HttpError(404, 'Không tìm thấy môn tiên quyết');
    }

    const existing = db
      .prepare(
        'SELECT 1 FROM MONTIENQUYET WHERE maMonHocSau = ? AND maMonTienQuyet = ?'
      )
      .get(maMonHoc, maMonTienQuyet);
    if (existing) {
      throw new HttpError(409, 'Điều kiện tiên quyết này đã tồn tại');
    }

    if (hasPrerequisiteCycle(db, maMonHoc, maMonTienQuyet)) {
      throw new HttpError(400, 'Không thể thêm môn tiên quyết vì tạo thành chu trình phụ thuộc');
    }

    const addTx = db.transaction(() => {
      const dup = db
        .prepare(
          'SELECT 1 FROM MONTIENQUYET WHERE maMonHocSau = ? AND maMonTienQuyet = ?'
        )
        .get(maMonHoc, maMonTienQuyet);
      if (dup) {
        throw new HttpError(409, 'Điều kiện tiên quyết này đã tồn tại');
      }

      if (hasPrerequisiteCycle(db, maMonHoc, maMonTienQuyet)) {
        throw new HttpError(400, 'Không thể thêm môn tiên quyết vì tạo thành chu trình phụ thuộc');
      }

      db.prepare(
        'INSERT INTO MONTIENQUYET (maMonHocSau, maMonTienQuyet) VALUES (?, ?)'
      ).run(maMonHoc, maMonTienQuyet);

      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'THEM_MON_TIEN_QUYET',
        doiTuong: `${maMonHoc}:${maMonTienQuyet}`,
        noiDung: `Thêm môn tiên quyết ${maMonTienQuyet} cho môn ${maMonHoc}`,
      });

      return {
        maMonHocSau: maMonHoc,
        maMonTienQuyet,
        tenMonHoc: prereqCourse.tenMonHoc,
      };
    });

    const prerequisite = addTx();
    return res.status(201).json({
      message: 'Thêm môn tiên quyết thành công',
      prerequisite,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// DELETE /api/academic/courses/:maMonHoc/prerequisites/:maMonTienQuyet
router.delete(
  '/courses/:maMonHoc/prerequisites/:maMonTienQuyet',
  requirePermission('Q24'),
  (req, res, next) => {
    try {
      const maMonHoc = getParam(req, 'maMonHoc');
      const maMonTienQuyet = getParam(req, 'maMonTienQuyet');

      const existing = db
        .prepare(
          'SELECT 1 FROM MONTIENQUYET WHERE maMonHocSau = ? AND maMonTienQuyet = ?'
        )
        .get(maMonHoc, maMonTienQuyet);
      if (!existing) {
        throw new HttpError(404, 'Không tìm thấy điều kiện tiên quyết');
      }

      db.transaction(() => {
        db.prepare(
          'DELETE FROM MONTIENQUYET WHERE maMonHocSau = ? AND maMonTienQuyet = ?'
        ).run(maMonHoc, maMonTienQuyet);

        ghiNhatKy(db, {
          maNguoiThucHien: req.user.maTaiKhoan,
          tenDangNhap: req.user.tenDangNhap,
          hanhDong: 'XOA_MON_TIEN_QUYET',
          doiTuong: `${maMonHoc}:${maMonTienQuyet}`,
          noiDung: `Xóa môn tiên quyết ${maMonTienQuyet} khỏi môn ${maMonHoc}`,
        });
      })();

      return res.status(200).json({
        message: 'Xóa môn tiên quyết thành công',
        maMonHocSau: maMonHoc,
        maMonTienQuyet,
      });
    } catch (err) {
      return handleRouteError(err, res, next);
    }
  }
);

// ============================================================================
// 5. Course Offerings (HOCPHAN - Q25)
// ============================================================================

// GET /api/academic/offerings
router.get('/offerings', requirePermission('Q25'), (req, res, next) => {
  try {
    const query = req.query && typeof req.query === 'object' ? req.query : {};
    const conditions = [];
    const params = [];

    if (query.maHocKy !== undefined) {
      if (typeof query.maHocKy !== 'string') {
        throw new HttpError(400, 'Tham số maHocKy không hợp lệ');
      }
      const maHocKy = query.maHocKy.trim();
      if (maHocKy) {
        conditions.push('hp.maHocKy = ?');
        params.push(maHocKy);
      }
    }

    if (query.maMonHoc !== undefined) {
      if (typeof query.maMonHoc !== 'string') {
        throw new HttpError(400, 'Tham số maMonHoc không hợp lệ');
      }
      const maMonHoc = query.maMonHoc.trim();
      if (maMonHoc) {
        conditions.push('hp.maMonHoc = ?');
        params.push(maMonHoc);
      }
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const offerings = db
      .prepare(
        `SELECT hp.maHocPhan, hp.maMonHoc, mh.tenMonHoc, hp.maHocKy, hk.tenHocKy, hk.namHoc,
                hp.soTinChi, hp.trangThai
         FROM HOCPHAN hp
         JOIN MONHOC mh ON hp.maMonHoc = mh.maMonHoc
         JOIN HOCKY hk ON hp.maHocKy = hk.maHocKy
         ${whereClause}
         ORDER BY hk.ngayBatDau DESC, hp.maHocPhan ASC`
      )
      .all(...params);

    return res.status(200).json({ offerings });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// POST /api/academic/offerings
router.post('/offerings', requirePermission('Q25'), (req, res, next) => {
  try {
    const body = getBody(req);
    const maHocPhan = requireNonEmptyString(body.maHocPhan, 'Vui lòng cung cấp maHocPhan hợp lệ');
    const maMonHoc = requireNonEmptyString(body.maMonHoc, 'Vui lòng cung cấp maMonHoc hợp lệ');
    const maHocKy = requireNonEmptyString(body.maHocKy, 'Vui lòng cung cấp maHocKy hợp lệ');
    const soTinChi = parsePositiveInt(body.soTinChi, 'Số tín chỉ phải là số nguyên dương');
    const trangThai =
      body.trangThai !== undefined
        ? requireNonEmptyString(body.trangThai, 'Trạng thái học phần không hợp lệ')
        : 'DangMo';

    const existing = db
      .prepare('SELECT maHocPhan FROM HOCPHAN WHERE maHocPhan = ?')
      .get(maHocPhan);
    if (existing) {
      throw new HttpError(409, 'Mã học phần đã tồn tại');
    }

    const course = db
      .prepare('SELECT maMonHoc FROM MONHOC WHERE maMonHoc = ?')
      .get(maMonHoc);
    if (!course) {
      throw new HttpError(404, 'Không tìm thấy môn học');
    }

    const semester = db
      .prepare('SELECT maHocKy FROM HOCKY WHERE maHocKy = ?')
      .get(maHocKy);
    if (!semester) {
      throw new HttpError(404, 'Không tìm thấy học kỳ');
    }

    const createTx = db.transaction(() => {
      const dup = db
        .prepare('SELECT maHocPhan FROM HOCPHAN WHERE maHocPhan = ?')
        .get(maHocPhan);
      if (dup) {
        throw new HttpError(409, 'Mã học phần đã tồn tại');
      }

      db.prepare(
        `INSERT INTO HOCPHAN (maHocPhan, maMonHoc, maHocKy, soTinChi, trangThai)
         VALUES (?, ?, ?, ?, ?)`
      ).run(maHocPhan, maMonHoc, maHocKy, soTinChi, trangThai);

      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'MO_HOC_PHAN',
        doiTuong: maHocPhan,
        noiDung: `Mở học phần ${maHocPhan} (${maMonHoc}, ${maHocKy}, ${soTinChi} TC)`,
      });

      return db
        .prepare(
          `SELECT hp.*, mh.tenMonHoc, hk.tenHocKy, hk.namHoc
           FROM HOCPHAN hp
           JOIN MONHOC mh ON hp.maMonHoc = mh.maMonHoc
           JOIN HOCKY hk ON hp.maHocKy = hk.maHocKy
           WHERE hp.maHocPhan = ?`
        )
        .get(maHocPhan);
    });

    const offering = createTx();
    return res.status(201).json({
      message: 'Tạo học phần thành công',
      offering,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// PUT /api/academic/offerings/:maHocPhan
router.put('/offerings/:maHocPhan', requirePermission('Q25'), (req, res, next) => {
  try {
    const maHocPhan = getParam(req, 'maHocPhan');
    const existing = db
      .prepare('SELECT * FROM HOCPHAN WHERE maHocPhan = ?')
      .get(maHocPhan);
    if (!existing) {
      throw new HttpError(404, 'Không tìm thấy học phần');
    }

    const body = getBody(req);
    const maMonHoc =
      body.maMonHoc !== undefined
        ? requireNonEmptyString(body.maMonHoc, 'maMonHoc không hợp lệ')
        : existing.maMonHoc;
    const maHocKy =
      body.maHocKy !== undefined
        ? requireNonEmptyString(body.maHocKy, 'maHocKy không hợp lệ')
        : existing.maHocKy;
    const soTinChi =
      body.soTinChi !== undefined
        ? parsePositiveInt(body.soTinChi, 'Số tín chỉ phải là số nguyên dương')
        : existing.soTinChi;
    const trangThai =
      body.trangThai !== undefined
        ? requireNonEmptyString(body.trangThai, 'Trạng thái học phần không hợp lệ')
        : existing.trangThai;

    if (!db.prepare('SELECT maMonHoc FROM MONHOC WHERE maMonHoc = ?').get(maMonHoc)) {
      throw new HttpError(404, 'Không tìm thấy môn học');
    }
    if (!db.prepare('SELECT maHocKy FROM HOCKY WHERE maHocKy = ?').get(maHocKy)) {
      throw new HttpError(404, 'Không tìm thấy học kỳ');
    }

    const updateTx = db.transaction(() => {
      db.prepare(
        `UPDATE HOCPHAN
         SET maMonHoc = ?, maHocKy = ?, soTinChi = ?, trangThai = ?
         WHERE maHocPhan = ?`
      ).run(maMonHoc, maHocKy, soTinChi, trangThai, maHocPhan);

      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'CAP_NHAT_HOC_PHAN',
        doiTuong: maHocPhan,
        noiDung: `Cập nhật học phần ${maHocPhan}`,
      });

      return db
        .prepare(
          `SELECT hp.*, mh.tenMonHoc, hk.tenHocKy, hk.namHoc
           FROM HOCPHAN hp
           JOIN MONHOC mh ON hp.maMonHoc = mh.maMonHoc
           JOIN HOCKY hk ON hp.maHocKy = hk.maHocKy
           WHERE hp.maHocPhan = ?`
        )
        .get(maHocPhan);
    });

    const offering = updateTx();
    return res.status(200).json({
      message: 'Cập nhật học phần thành công',
      offering,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// DELETE /api/academic/offerings/:maHocPhan
router.delete('/offerings/:maHocPhan', requirePermission('Q25'), (req, res, next) => {
  try {
    const maHocPhan = getParam(req, 'maHocPhan');
    const existing = db
      .prepare('SELECT maHocPhan FROM HOCPHAN WHERE maHocPhan = ?')
      .get(maHocPhan);
    if (!existing) {
      throw new HttpError(404, 'Không tìm thấy học phần');
    }

    const hasSections = db
      .prepare('SELECT 1 FROM LOPHOCPHAN WHERE maHocPhan = ? LIMIT 1')
      .get(maHocPhan);
    if (hasSections) {
      throw new HttpError(409, 'Không thể xóa học phần đang có lớp học phần');
    }

    const hasExams = db
      .prepare('SELECT 1 FROM LICHTHI WHERE maHocPhan = ? LIMIT 1')
      .get(maHocPhan);
    if (hasExams) {
      throw new HttpError(409, 'Không thể xóa học phần đã có lịch thi');
    }

    db.transaction(() => {
      db.prepare('DELETE FROM HOCPHAN WHERE maHocPhan = ?').run(maHocPhan);
      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'XOA_HOC_PHAN',
        doiTuong: maHocPhan,
        noiDung: `Xóa học phần ${maHocPhan}`,
      });
    })();

    return res.status(200).json({
      message: 'Xóa học phần thành công',
      maHocPhan,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// ============================================================================
// 6. Class Sections (LOPHOCPHAN - Q26)
// ============================================================================

// GET /api/academic/sections
router.get('/sections', requirePermission('Q26'), (req, res, next) => {
  try {
    const query = req.query && typeof req.query === 'object' ? req.query : {};
    const conditions = [];
    const params = [];

    if (query.maHocKy !== undefined) {
      if (typeof query.maHocKy !== 'string') {
        throw new HttpError(400, 'Tham số maHocKy không hợp lệ');
      }
      const maHocKy = query.maHocKy.trim();
      if (maHocKy) {
        conditions.push('hp.maHocKy = ?');
        params.push(maHocKy);
      }
    }

    if (query.maHocPhan !== undefined) {
      if (typeof query.maHocPhan !== 'string') {
        throw new HttpError(400, 'Tham số maHocPhan không hợp lệ');
      }
      const maHocPhan = query.maHocPhan.trim();
      if (maHocPhan) {
        conditions.push('lhp.maHocPhan = ?');
        params.push(maHocPhan);
      }
    }

    if (query.maGiangVien !== undefined) {
      if (typeof query.maGiangVien !== 'string') {
        throw new HttpError(400, 'Tham số maGiangVien không hợp lệ');
      }
      const maGiangVien = query.maGiangVien.trim();
      if (maGiangVien) {
        conditions.push('lhp.maGiangVien = ?');
        params.push(maGiangVien);
      }
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const sections = db
      .prepare(
        `SELECT lhp.maLopHocPhan, lhp.maHocPhan, lhp.maGiangVien,
                gv.hoTen AS tenGiangVien,
                lhp.siSoToiDa, lhp.siSoHienTai, lhp.trangThai,
                hp.maMonHoc, mh.tenMonHoc, hp.maHocKy, hk.tenHocKy, hk.namHoc, hp.soTinChi
         FROM LOPHOCPHAN lhp
         JOIN HOCPHAN hp ON lhp.maHocPhan = hp.maHocPhan
         JOIN MONHOC mh ON hp.maMonHoc = mh.maMonHoc
         JOIN HOCKY hk ON hp.maHocKy = hk.maHocKy
         LEFT JOIN GIANGVIEN gv ON lhp.maGiangVien = gv.maGiangVien
         ${whereClause}
         ORDER BY hk.ngayBatDau DESC, lhp.maLopHocPhan ASC`
      )
      .all(...params);

    return res.status(200).json({ sections });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// POST /api/academic/sections
router.post('/sections', requirePermission('Q26'), (req, res, next) => {
  try {
    const body = getBody(req);
    const maLopHocPhan = requireNonEmptyString(
      body.maLopHocPhan,
      'Vui lòng cung cấp maLopHocPhan hợp lệ'
    );
    const maHocPhan = requireNonEmptyString(body.maHocPhan, 'Vui lòng cung cấp maHocPhan hợp lệ');
    const maGiangVienOpt = parseOptionalNullableString(body.maGiangVien, 'maGiangVien');
    const maGiangVien = maGiangVienOpt.provided ? maGiangVienOpt.value : null;
    const siSoToiDa = parsePositiveInt(body.siSoToiDa, 'Sĩ số tối đa phải là số nguyên dương');
    const trangThai =
      body.trangThai !== undefined
        ? requireNonEmptyString(body.trangThai, 'Trạng thái lớp học phần không hợp lệ')
        : 'DangMo';

    const existing = db
      .prepare('SELECT maLopHocPhan FROM LOPHOCPHAN WHERE maLopHocPhan = ?')
      .get(maLopHocPhan);
    if (existing) {
      throw new HttpError(409, 'Mã lớp học phần đã tồn tại');
    }

    const offering = db
      .prepare('SELECT maHocPhan FROM HOCPHAN WHERE maHocPhan = ?')
      .get(maHocPhan);
    if (!offering) {
      throw new HttpError(404, 'Không tìm thấy học phần');
    }

    if (maGiangVien !== null) {
      const lecturer = db
        .prepare('SELECT maGiangVien FROM GIANGVIEN WHERE maGiangVien = ?')
        .get(maGiangVien);
      if (!lecturer) {
        throw new HttpError(404, 'Không tìm thấy giảng viên');
      }
    }

    const createTx = db.transaction(() => {
      const dup = db
        .prepare('SELECT maLopHocPhan FROM LOPHOCPHAN WHERE maLopHocPhan = ?')
        .get(maLopHocPhan);
      if (dup) {
        throw new HttpError(409, 'Mã lớp học phần đã tồn tại');
      }

      db.prepare(
        `INSERT INTO LOPHOCPHAN (maLopHocPhan, maHocPhan, maGiangVien, siSoToiDa, siSoHienTai, trangThai)
         VALUES (?, ?, ?, ?, 0, ?)`
      ).run(maLopHocPhan, maHocPhan, maGiangVien, siSoToiDa, trangThai);

      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'TAO_LOP_HOC_PHAN',
        doiTuong: maLopHocPhan,
        noiDung: `Tạo lớp học phần ${maLopHocPhan} (học phần ${maHocPhan}, sĩ số tối đa ${siSoToiDa})`,
      });

      return db
        .prepare(
          `SELECT lhp.*, gv.hoTen AS tenGiangVien, hp.maMonHoc, mh.tenMonHoc, hp.maHocKy
           FROM LOPHOCPHAN lhp
           JOIN HOCPHAN hp ON lhp.maHocPhan = hp.maHocPhan
           JOIN MONHOC mh ON hp.maMonHoc = mh.maMonHoc
           LEFT JOIN GIANGVIEN gv ON lhp.maGiangVien = gv.maGiangVien
           WHERE lhp.maLopHocPhan = ?`
        )
        .get(maLopHocPhan);
    });

    const section = createTx();
    return res.status(201).json({
      message: 'Tạo lớp học phần thành công',
      section,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// PUT /api/academic/sections/:maLopHocPhan
router.put('/sections/:maLopHocPhan', requirePermission('Q26'), (req, res, next) => {
  try {
    const maLopHocPhan = getParam(req, 'maLopHocPhan');
    const existing = db
      .prepare('SELECT * FROM LOPHOCPHAN WHERE maLopHocPhan = ?')
      .get(maLopHocPhan);
    if (!existing) {
      throw new HttpError(404, 'Không tìm thấy lớp học phần');
    }

    const body = getBody(req);
    const maHocPhan =
      body.maHocPhan !== undefined
        ? requireNonEmptyString(body.maHocPhan, 'maHocPhan không hợp lệ')
        : existing.maHocPhan;

    if (!db.prepare('SELECT maHocPhan FROM HOCPHAN WHERE maHocPhan = ?').get(maHocPhan)) {
      throw new HttpError(404, 'Không tìm thấy học phần');
    }

    const maGiangVienOpt = parseOptionalNullableString(body.maGiangVien, 'maGiangVien');
    const maGiangVien = maGiangVienOpt.provided ? maGiangVienOpt.value : existing.maGiangVien;

    if (maGiangVien !== null) {
      const lecturer = db
        .prepare('SELECT maGiangVien FROM GIANGVIEN WHERE maGiangVien = ?')
        .get(maGiangVien);
      if (!lecturer) {
        throw new HttpError(404, 'Không tìm thấy giảng viên');
      }

      if (maGiangVien !== existing.maGiangVien) {
        const ownSchedules = db
          .prepare('SELECT * FROM LICHHOC WHERE maLopHocPhan = ?')
          .all(maLopHocPhan);
        if (ownSchedules.length > 0) {
          const lecturerSchedules = db
            .prepare(
              `SELECT lh.*
               FROM LICHHOC lh
               JOIN LOPHOCPHAN lhp ON lh.maLopHocPhan = lhp.maLopHocPhan
               WHERE lhp.maGiangVien = ? AND lh.maLopHocPhan != ?`
            )
            .all(maGiangVien, maLopHocPhan);

          for (const s1 of ownSchedules) {
            for (const s2 of lecturerSchedules) {
              if (schedulesOverlap(s1, s2)) {
                throw new HttpError(409, 'Giảng viên bị trùng lịch giảng dạy với lớp học phần này', {
                  conflict: s2,
                });
              }
            }
          }
        }
      }
    }

    const siSoToiDa =
      body.siSoToiDa !== undefined
        ? parsePositiveInt(body.siSoToiDa, 'Sĩ số tối đa phải là số nguyên dương')
        : existing.siSoToiDa;

    if (siSoToiDa < existing.siSoHienTai) {
      throw new HttpError(400, 'Sĩ số tối đa không được nhỏ hơn sĩ số hiện tại');
    }

    const requestedStatus =
      body.trangThai !== undefined
        ? requireNonEmptyString(body.trangThai, 'Trạng thái lớp học phần không hợp lệ')
        : undefined;

    let nextStatus = requestedStatus !== undefined ? requestedStatus : existing.trangThai;
    if (nextStatus !== 'DaKetThuc') {
      if (siSoToiDa > existing.siSoHienTai && nextStatus === 'DaDay') {
        nextStatus = 'DangMo';
      } else if (siSoToiDa === existing.siSoHienTai && nextStatus === 'DangMo') {
        nextStatus = 'DaDay';
      }
    }

    const updateTx = db.transaction(() => {
      db.prepare(
        `UPDATE LOPHOCPHAN
         SET maHocPhan = ?, maGiangVien = ?, siSoToiDa = ?, trangThai = ?
         WHERE maLopHocPhan = ?`
      ).run(maHocPhan, maGiangVien, siSoToiDa, nextStatus, maLopHocPhan);

      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'CAP_NHAT_LOP_HOC_PHAN',
        doiTuong: maLopHocPhan,
        noiDung: `Cập nhật lớp học phần ${maLopHocPhan} (GV=${maGiangVien || 'null'}, siSoToiDa=${siSoToiDa}, trangThai=${nextStatus})`,
      });

      return db
        .prepare(
          `SELECT lhp.*, gv.hoTen AS tenGiangVien, hp.maMonHoc, mh.tenMonHoc, hp.maHocKy
           FROM LOPHOCPHAN lhp
           JOIN HOCPHAN hp ON lhp.maHocPhan = hp.maHocPhan
           JOIN MONHOC mh ON hp.maMonHoc = mh.maMonHoc
           LEFT JOIN GIANGVIEN gv ON lhp.maGiangVien = gv.maGiangVien
           WHERE lhp.maLopHocPhan = ?`
        )
        .get(maLopHocPhan);
    });

    const section = updateTx();
    return res.status(200).json({
      message: 'Cập nhật lớp học phần thành công',
      section,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// DELETE /api/academic/sections/:maLopHocPhan
router.delete('/sections/:maLopHocPhan', requirePermission('Q26'), (req, res, next) => {
  try {
    const maLopHocPhan = getParam(req, 'maLopHocPhan');
    const existing = db
      .prepare('SELECT maLopHocPhan FROM LOPHOCPHAN WHERE maLopHocPhan = ?')
      .get(maLopHocPhan);
    if (!existing) {
      throw new HttpError(404, 'Không tìm thấy lớp học phần');
    }

    const hasEnrollments = db
      .prepare('SELECT 1 FROM DANGKY WHERE maLopHocPhan = ? LIMIT 1')
      .get(maLopHocPhan);
    if (hasEnrollments) {
      throw new HttpError(409, 'Không thể xóa lớp học phần đã có sinh viên đăng ký');
    }

    const hasSchedules = db
      .prepare('SELECT 1 FROM LICHHOC WHERE maLopHocPhan = ? LIMIT 1')
      .get(maLopHocPhan);
    if (hasSchedules) {
      throw new HttpError(409, 'Không thể xóa lớp học phần đang có lịch học');
    }

    db.transaction(() => {
      db.prepare('DELETE FROM LOPHOCPHAN WHERE maLopHocPhan = ?').run(maLopHocPhan);
      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'XOA_LOP_HOC_PHAN',
        doiTuong: maLopHocPhan,
        noiDung: `Xóa lớp học phần ${maLopHocPhan}`,
      });
    })();

    return res.status(200).json({
      message: 'Xóa lớp học phần thành công',
      maLopHocPhan,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// ============================================================================
// 7. Rooms (PHONGHOC - Q27)
// ============================================================================

// GET /api/academic/rooms
router.get('/rooms', requirePermission('Q27'), (req, res, next) => {
  try {
    const rooms = db
      .prepare(
        `SELECT maPhongHoc, tenPhong, sucChua, tinhTrang
         FROM PHONGHOC
         ORDER BY maPhongHoc ASC`
      )
      .all();

    return res.status(200).json({ rooms });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// POST /api/academic/rooms
router.post('/rooms', requirePermission('Q27'), (req, res, next) => {
  try {
    const body = getBody(req);
    const maPhongHoc = requireNonEmptyString(
      body.maPhongHoc,
      'Vui lòng cung cấp maPhongHoc hợp lệ'
    );
    const tenPhong = requireNonEmptyString(body.tenPhong, 'Vui lòng cung cấp tenPhong hợp lệ');
    const sucChua = parsePositiveInt(body.sucChua, 'Sức chứa phòng học phải là số nguyên dương');
    const tinhTrang =
      body.tinhTrang !== undefined
        ? requireNonEmptyString(body.tinhTrang, 'Tình trạng phòng học không hợp lệ')
        : 'SanSang';

    const existing = db
      .prepare('SELECT maPhongHoc FROM PHONGHOC WHERE maPhongHoc = ?')
      .get(maPhongHoc);
    if (existing) {
      throw new HttpError(409, 'Mã phòng học đã tồn tại');
    }

    const createTx = db.transaction(() => {
      const dup = db
        .prepare('SELECT maPhongHoc FROM PHONGHOC WHERE maPhongHoc = ?')
        .get(maPhongHoc);
      if (dup) {
        throw new HttpError(409, 'Mã phòng học đã tồn tại');
      }

      db.prepare(
        `INSERT INTO PHONGHOC (maPhongHoc, tenPhong, sucChua, tinhTrang)
         VALUES (?, ?, ?, ?)`
      ).run(maPhongHoc, tenPhong, sucChua, tinhTrang);

      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'TAO_PHONG_HOC',
        doiTuong: maPhongHoc,
        noiDung: `Tạo phòng học ${maPhongHoc} - ${tenPhong} (sức chứa ${sucChua})`,
      });

      return db.prepare('SELECT * FROM PHONGHOC WHERE maPhongHoc = ?').get(maPhongHoc);
    });

    const room = createTx();
    return res.status(201).json({
      message: 'Tạo phòng học thành công',
      room,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// PUT /api/academic/rooms/:maPhongHoc
router.put('/rooms/:maPhongHoc', requirePermission('Q27'), (req, res, next) => {
  try {
    const maPhongHoc = getParam(req, 'maPhongHoc');
    const existing = db
      .prepare('SELECT * FROM PHONGHOC WHERE maPhongHoc = ?')
      .get(maPhongHoc);
    if (!existing) {
      throw new HttpError(404, 'Không tìm thấy phòng học');
    }

    const body = getBody(req);
    const tenPhong =
      body.tenPhong !== undefined
        ? requireNonEmptyString(body.tenPhong, 'tenPhong không được để trống')
        : existing.tenPhong;
    const sucChua =
      body.sucChua !== undefined
        ? parsePositiveInt(body.sucChua, 'Sức chứa phòng học phải là số nguyên dương')
        : existing.sucChua;
    const tinhTrang =
      body.tinhTrang !== undefined
        ? requireNonEmptyString(body.tinhTrang, 'Tình trạng phòng học không hợp lệ')
        : existing.tinhTrang;

    const updateTx = db.transaction(() => {
      db.prepare(
        `UPDATE PHONGHOC
         SET tenPhong = ?, sucChua = ?, tinhTrang = ?
         WHERE maPhongHoc = ?`
      ).run(tenPhong, sucChua, tinhTrang, maPhongHoc);

      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'CAP_NHAT_PHONG_HOC',
        doiTuong: maPhongHoc,
        noiDung: `Cập nhật phòng học ${maPhongHoc}`,
      });

      return db.prepare('SELECT * FROM PHONGHOC WHERE maPhongHoc = ?').get(maPhongHoc);
    });

    const room = updateTx();
    return res.status(200).json({
      message: 'Cập nhật phòng học thành công',
      room,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// DELETE /api/academic/rooms/:maPhongHoc
router.delete('/rooms/:maPhongHoc', requirePermission('Q27'), (req, res, next) => {
  try {
    const maPhongHoc = getParam(req, 'maPhongHoc');
    const existing = db
      .prepare('SELECT maPhongHoc FROM PHONGHOC WHERE maPhongHoc = ?')
      .get(maPhongHoc);
    if (!existing) {
      throw new HttpError(404, 'Không tìm thấy phòng học');
    }

    const hasSchedules = db
      .prepare('SELECT 1 FROM LICHHOC WHERE maPhongHoc = ? LIMIT 1')
      .get(maPhongHoc);
    if (hasSchedules) {
      throw new HttpError(409, 'Không thể xóa phòng học đang có lịch học');
    }

    const hasExams = db
      .prepare('SELECT 1 FROM LICHTHI WHERE maPhongHoc = ? LIMIT 1')
      .get(maPhongHoc);
    if (hasExams) {
      throw new HttpError(409, 'Không thể xóa phòng học đang có lịch thi');
    }

    db.transaction(() => {
      db.prepare('DELETE FROM PHONGHOC WHERE maPhongHoc = ?').run(maPhongHoc);
      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'XOA_PHONG_HOC',
        doiTuong: maPhongHoc,
        noiDung: `Xóa phòng học ${maPhongHoc}`,
      });
    })();

    return res.status(200).json({
      message: 'Xóa phòng học thành công',
      maPhongHoc,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// ============================================================================
// 8. Class Schedules (LICHHOC - Q28)
// ============================================================================

// GET /api/academic/schedules
router.get('/schedules', requirePermission('Q28'), (req, res, next) => {
  try {
    const query = req.query && typeof req.query === 'object' ? req.query : {};
    const conditions = [];
    const params = [];

    if (query.maLopHocPhan !== undefined) {
      if (typeof query.maLopHocPhan !== 'string') {
        throw new HttpError(400, 'Tham số maLopHocPhan không hợp lệ');
      }
      const val = query.maLopHocPhan.trim();
      if (val) {
        conditions.push('lh.maLopHocPhan = ?');
        params.push(val);
      }
    }

    if (query.maHocKy !== undefined) {
      if (typeof query.maHocKy !== 'string') {
        throw new HttpError(400, 'Tham số maHocKy không hợp lệ');
      }
      const val = query.maHocKy.trim();
      if (val) {
        conditions.push('hp.maHocKy = ?');
        params.push(val);
      }
    }

    if (query.maPhongHoc !== undefined) {
      if (typeof query.maPhongHoc !== 'string') {
        throw new HttpError(400, 'Tham số maPhongHoc không hợp lệ');
      }
      const val = query.maPhongHoc.trim();
      if (val) {
        conditions.push('lh.maPhongHoc = ?');
        params.push(val);
      }
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const schedules = db
      .prepare(
        `SELECT lh.maLichHoc, lh.maLopHocPhan, lh.maPhongHoc, ph.tenPhong,
                lh.thu, lh.tietBatDau, lh.tietKetThuc, lh.ngayBatDau, lh.ngayKetThuc,
                lhp.maHocPhan, lhp.maGiangVien, gv.hoTen AS tenGiangVien,
                hp.maMonHoc, mh.tenMonHoc, hp.maHocKy
         FROM LICHHOC lh
         JOIN LOPHOCPHAN lhp ON lh.maLopHocPhan = lhp.maLopHocPhan
         JOIN HOCPHAN hp ON lhp.maHocPhan = hp.maHocPhan
         JOIN MONHOC mh ON hp.maMonHoc = mh.maMonHoc
         JOIN PHONGHOC ph ON lh.maPhongHoc = ph.maPhongHoc
         LEFT JOIN GIANGVIEN gv ON lhp.maGiangVien = gv.maGiangVien
         ${whereClause}
         ORDER BY lh.thu ASC, lh.tietBatDau ASC, lh.maLichHoc ASC`
      )
      .all(...params);

    return res.status(200).json({ schedules });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// POST /api/academic/schedules
router.post('/schedules', requirePermission('Q28'), (req, res, next) => {
  try {
    const body = getBody(req);
    const maLichHoc =
      body.maLichHoc !== undefined
        ? requireNonEmptyString(body.maLichHoc, 'maLichHoc không hợp lệ')
        : generateUniqueId(db, 'LICHHOC', 'maLichHoc', 'LH');
    const maLopHocPhan = requireNonEmptyString(
      body.maLopHocPhan,
      'Vui lòng cung cấp maLopHocPhan hợp lệ'
    );
    const maPhongHoc = requireNonEmptyString(
      body.maPhongHoc,
      'Vui lòng cung cấp maPhongHoc hợp lệ'
    );

    if (
      db.prepare('SELECT maLichHoc FROM LICHHOC WHERE maLichHoc = ?').get(maLichHoc)
    ) {
      throw new HttpError(409, 'Mã lịch học đã tồn tại');
    }

    const createTx = db.transaction(() => {
      if (
        db.prepare('SELECT maLichHoc FROM LICHHOC WHERE maLichHoc = ?').get(maLichHoc)
      ) {
        throw new HttpError(409, 'Mã lịch học đã tồn tại');
      }

      const validated = validateAndCheckScheduleConflicts(db, {
        maLichHocExclude: null,
        maLopHocPhan,
        maPhongHoc,
        thu: body.thu,
        tietBatDau: body.tietBatDau,
        tietKetThuc: body.tietKetThuc,
        ngayBatDau: body.ngayBatDau,
        ngayKetThuc: body.ngayKetThuc,
      });

      db.prepare(
        `INSERT INTO LICHHOC (maLichHoc, maLopHocPhan, maPhongHoc, thu, tietBatDau, tietKetThuc, ngayBatDau, ngayKetThuc)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        maLichHoc,
        maLopHocPhan,
        maPhongHoc,
        validated.thu,
        validated.tietBatDau,
        validated.tietKetThuc,
        validated.ngayBatDau,
        validated.ngayKetThuc
      );

      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'TAO_LICH_HOC',
        doiTuong: maLichHoc,
        noiDung: `Xếp lịch học ${maLichHoc} cho lớp ${maLopHocPhan} tại phòng ${maPhongHoc}`,
      });

      return db
        .prepare(
          `SELECT lh.*, ph.tenPhong, lhp.maHocPhan, lhp.maGiangVien, hp.maHocKy
           FROM LICHHOC lh
           JOIN PHONGHOC ph ON lh.maPhongHoc = ph.maPhongHoc
           JOIN LOPHOCPHAN lhp ON lh.maLopHocPhan = lhp.maLopHocPhan
           JOIN HOCPHAN hp ON lhp.maHocPhan = hp.maHocPhan
           WHERE lh.maLichHoc = ?`
        )
        .get(maLichHoc);
    });

    const schedule = createTx();
    return res.status(201).json({
      message: 'Tạo lịch học thành công',
      schedule,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// PUT /api/academic/schedules/:maLichHoc
router.put('/schedules/:maLichHoc', requirePermission('Q28'), (req, res, next) => {
  try {
    const maLichHoc = getParam(req, 'maLichHoc');
    const existing = db
      .prepare('SELECT * FROM LICHHOC WHERE maLichHoc = ?')
      .get(maLichHoc);
    if (!existing) {
      throw new HttpError(404, 'Không tìm thấy lịch học');
    }

    const body = getBody(req);
    const maLopHocPhan =
      body.maLopHocPhan !== undefined
        ? requireNonEmptyString(body.maLopHocPhan, 'maLopHocPhan không hợp lệ')
        : existing.maLopHocPhan;
    const maPhongHoc =
      body.maPhongHoc !== undefined
        ? requireNonEmptyString(body.maPhongHoc, 'maPhongHoc không hợp lệ')
        : existing.maPhongHoc;

    const updateTx = db.transaction(() => {
      const validated = validateAndCheckScheduleConflicts(db, {
        maLichHocExclude: maLichHoc,
        maLopHocPhan,
        maPhongHoc,
        thu: body.thu !== undefined ? body.thu : existing.thu,
        tietBatDau: body.tietBatDau !== undefined ? body.tietBatDau : existing.tietBatDau,
        tietKetThuc: body.tietKetThuc !== undefined ? body.tietKetThuc : existing.tietKetThuc,
        ngayBatDau: body.ngayBatDau !== undefined ? body.ngayBatDau : existing.ngayBatDau,
        ngayKetThuc: body.ngayKetThuc !== undefined ? body.ngayKetThuc : existing.ngayKetThuc,
      });

      db.prepare(
        `UPDATE LICHHOC
         SET maLopHocPhan = ?, maPhongHoc = ?, thu = ?, tietBatDau = ?, tietKetThuc = ?, ngayBatDau = ?, ngayKetThuc = ?
         WHERE maLichHoc = ?`
      ).run(
        maLopHocPhan,
        maPhongHoc,
        validated.thu,
        validated.tietBatDau,
        validated.tietKetThuc,
        validated.ngayBatDau,
        validated.ngayKetThuc,
        maLichHoc
      );

      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'CAP_NHAT_LICH_HOC',
        doiTuong: maLichHoc,
        noiDung: `Cập nhật lịch học ${maLichHoc} cho lớp ${maLopHocPhan}`,
      });

      return db
        .prepare(
          `SELECT lh.*, ph.tenPhong, lhp.maHocPhan, lhp.maGiangVien, hp.maHocKy
           FROM LICHHOC lh
           JOIN PHONGHOC ph ON lh.maPhongHoc = ph.maPhongHoc
           JOIN LOPHOCPHAN lhp ON lh.maLopHocPhan = lhp.maLopHocPhan
           JOIN HOCPHAN hp ON lhp.maHocPhan = hp.maHocPhan
           WHERE lh.maLichHoc = ?`
        )
        .get(maLichHoc);
    });

    const schedule = updateTx();
    return res.status(200).json({
      message: 'Cập nhật lịch học thành công',
      schedule,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// DELETE /api/academic/schedules/:maLichHoc
router.delete('/schedules/:maLichHoc', requirePermission('Q28'), (req, res, next) => {
  try {
    const maLichHoc = getParam(req, 'maLichHoc');
    const existing = db
      .prepare('SELECT maLichHoc FROM LICHHOC WHERE maLichHoc = ?')
      .get(maLichHoc);
    if (!existing) {
      throw new HttpError(404, 'Không tìm thấy lịch học');
    }

    db.transaction(() => {
      db.prepare('DELETE FROM LICHHOC WHERE maLichHoc = ?').run(maLichHoc);
      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'XOA_LICH_HOC',
        doiTuong: maLichHoc,
        noiDung: `Xóa lịch học ${maLichHoc}`,
      });
    })();

    return res.status(200).json({
      message: 'Xóa lịch học thành công',
      maLichHoc,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// ============================================================================
// 9. Exams (LICHTHI - Q29) & Proctors (PHANCONGCOITHI - Q30)
// ============================================================================

// GET /api/academic/exams
router.get('/exams', requirePermission('Q29'), (req, res, next) => {
  try {
    const query = req.query && typeof req.query === 'object' ? req.query : {};
    const conditions = [];
    const params = [];

    if (query.maHocKy !== undefined) {
      if (typeof query.maHocKy !== 'string') {
        throw new HttpError(400, 'Tham số maHocKy không hợp lệ');
      }
      const val = query.maHocKy.trim();
      if (val) {
        conditions.push('hp.maHocKy = ?');
        params.push(val);
      }
    }

    if (query.maHocPhan !== undefined) {
      if (typeof query.maHocPhan !== 'string') {
        throw new HttpError(400, 'Tham số maHocPhan không hợp lệ');
      }
      const val = query.maHocPhan.trim();
      if (val) {
        conditions.push('lt.maHocPhan = ?');
        params.push(val);
      }
    }

    if (query.daCongBo !== undefined && query.daCongBo !== '') {
      const val = parseDaCongBo(query.daCongBo);
      conditions.push('lt.daCongBo = ?');
      params.push(val);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const examRows = db
      .prepare(
        `SELECT lt.maLichThi, lt.maHocPhan, lt.maPhongHoc, ph.tenPhong,
                lt.ngayThi, lt.gioBatDau, lt.thoiLuong, lt.hinhThucThi, lt.daCongBo,
                hp.maMonHoc, mh.tenMonHoc, hp.maHocKy, hk.tenHocKy, hk.namHoc
         FROM LICHTHI lt
         JOIN HOCPHAN hp ON lt.maHocPhan = hp.maHocPhan
         JOIN MONHOC mh ON hp.maMonHoc = mh.maMonHoc
         JOIN HOCKY hk ON hp.maHocKy = hk.maHocKy
         JOIN PHONGHOC ph ON lt.maPhongHoc = ph.maPhongHoc
         ${whereClause}
         ORDER BY lt.ngayThi ASC, lt.gioBatDau ASC, lt.maLichThi ASC`
      )
      .all(...params);

    const proctorStmt = db.prepare(
      `SELECT pc.maPhanCong, pc.maLichThi, pc.maGiangVien, gv.hoTen AS tenGiangVien, pc.nhiemVu
       FROM PHANCONGCOITHI pc
       JOIN GIANGVIEN gv ON pc.maGiangVien = gv.maGiangVien
       WHERE pc.maLichThi = ?
       ORDER BY pc.maPhanCong ASC`
    );

    const exams = examRows.map((ex) => ({
      ...ex,
      daCongBo: Number(ex.daCongBo),
      giamThi: proctorStmt.all(ex.maLichThi),
    }));

    return res.status(200).json({ exams });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// POST /api/academic/exams
router.post('/exams', requirePermission('Q29'), (req, res, next) => {
  try {
    const body = getBody(req);
    const maLichThi =
      body.maLichThi !== undefined
        ? requireNonEmptyString(body.maLichThi, 'maLichThi không hợp lệ')
        : generateUniqueId(db, 'LICHTHI', 'maLichThi', 'LT');
    const maHocPhan = requireNonEmptyString(body.maHocPhan, 'Vui lòng cung cấp maHocPhan hợp lệ');
    const maPhongHoc = requireNonEmptyString(body.maPhongHoc, 'Vui lòng cung cấp maPhongHoc hợp lệ');
    const ngayThi = parseStrictCalendarDate(body.ngayThi);
    if (!ngayThi) {
      throw new HttpError(400, 'Ngày thi không hợp lệ (định dạng YYYY-MM-DD)');
    }
    const gioBatDau = parseStrictTimeHHMM(body.gioBatDau);
    if (!gioBatDau) {
      throw new HttpError(400, 'Giờ bắt đầu thi phải đúng định dạng HH:MM (00:00 - 23:59)');
    }
    const thoiLuong = parsePositiveInt(body.thoiLuong, 'Thời lượng thi phải là số nguyên dương (phút)');
    const hinhThucThi = requireNonEmptyString(
      body.hinhThucThi,
      'Vui lòng cung cấp hinhThucThi hợp lệ'
    );
    const daCongBo = parseDaCongBo(body.daCongBo, 0);

    if (db.prepare('SELECT maLichThi FROM LICHTHI WHERE maLichThi = ?').get(maLichThi)) {
      throw new HttpError(409, 'Mã lịch thi đã tồn tại');
    }
    if (!db.prepare('SELECT maHocPhan FROM HOCPHAN WHERE maHocPhan = ?').get(maHocPhan)) {
      throw new HttpError(404, 'Không tìm thấy học phần');
    }
    if (!db.prepare('SELECT maPhongHoc FROM PHONGHOC WHERE maPhongHoc = ?').get(maPhongHoc)) {
      throw new HttpError(404, 'Không tìm thấy phòng học');
    }

    const createTx = db.transaction(() => {
      if (db.prepare('SELECT maLichThi FROM LICHTHI WHERE maLichThi = ?').get(maLichThi)) {
        throw new HttpError(409, 'Mã lịch thi đã tồn tại');
      }

      const roomExams = db
        .prepare('SELECT * FROM LICHTHI WHERE maPhongHoc = ? AND ngayThi = ?')
        .all(maPhongHoc, ngayThi);

      const candidate = { ngayThi, gioBatDau, thoiLuong };
      for (const existing of roomExams) {
        if (examsOverlap(candidate, existing)) {
          throw new HttpError(409, 'Phòng thi bị trùng lịch thi trong khung giờ này', {
            conflict: existing,
          });
        }
      }

      db.prepare(
        `INSERT INTO LICHTHI (maLichThi, maHocPhan, maPhongHoc, ngayThi, gioBatDau, thoiLuong, hinhThucThi, daCongBo)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(maLichThi, maHocPhan, maPhongHoc, ngayThi, gioBatDau, thoiLuong, hinhThucThi, daCongBo);

      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'TAO_LICH_THI',
        doiTuong: maLichThi,
        noiDung: `Tạo lịch thi ${maLichThi} cho học phần ${maHocPhan} (${ngayThi} ${gioBatDau})`,
      });

      return db
        .prepare(
          `SELECT lt.*, ph.tenPhong, hp.maMonHoc, mh.tenMonHoc, hp.maHocKy
           FROM LICHTHI lt
           JOIN PHONGHOC ph ON lt.maPhongHoc = ph.maPhongHoc
           JOIN HOCPHAN hp ON lt.maHocPhan = hp.maHocPhan
           JOIN MONHOC mh ON hp.maMonHoc = mh.maMonHoc
           WHERE lt.maLichThi = ?`
        )
        .get(maLichThi);
    });

    const exam = createTx();
    return res.status(201).json({
      message: 'Tạo lịch thi thành công',
      exam,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// PUT /api/academic/exams/:maLichThi
router.put('/exams/:maLichThi', requirePermission('Q29'), (req, res, next) => {
  try {
    const maLichThi = getParam(req, 'maLichThi');
    const existing = db
      .prepare('SELECT * FROM LICHTHI WHERE maLichThi = ?')
      .get(maLichThi);
    if (!existing) {
      throw new HttpError(404, 'Không tìm thấy lịch thi');
    }

    const body = getBody(req);
    const maHocPhan =
      body.maHocPhan !== undefined
        ? requireNonEmptyString(body.maHocPhan, 'maHocPhan không hợp lệ')
        : existing.maHocPhan;
    const maPhongHoc =
      body.maPhongHoc !== undefined
        ? requireNonEmptyString(body.maPhongHoc, 'maPhongHoc không hợp lệ')
        : existing.maPhongHoc;

    let ngayThi = existing.ngayThi;
    if (body.ngayThi !== undefined) {
      const parsed = parseStrictCalendarDate(body.ngayThi);
      if (!parsed) {
        throw new HttpError(400, 'Ngày thi không hợp lệ (định dạng YYYY-MM-DD)');
      }
      ngayThi = parsed;
    }

    let gioBatDau = existing.gioBatDau;
    if (body.gioBatDau !== undefined) {
      const parsed = parseStrictTimeHHMM(body.gioBatDau);
      if (!parsed) {
        throw new HttpError(400, 'Giờ bắt đầu thi phải đúng định dạng HH:MM (00:00 - 23:59)');
      }
      gioBatDau = parsed;
    }

    const thoiLuong =
      body.thoiLuong !== undefined
        ? parsePositiveInt(body.thoiLuong, 'Thời lượng thi phải là số nguyên dương (phút)')
        : existing.thoiLuong;

    const hinhThucThi =
      body.hinhThucThi !== undefined
        ? requireNonEmptyString(body.hinhThucThi, 'hinhThucThi không hợp lệ')
        : existing.hinhThucThi;

    const daCongBo =
      body.daCongBo !== undefined ? parseDaCongBo(body.daCongBo) : existing.daCongBo;

    if (!db.prepare('SELECT maHocPhan FROM HOCPHAN WHERE maHocPhan = ?').get(maHocPhan)) {
      throw new HttpError(404, 'Không tìm thấy học phần');
    }
    if (!db.prepare('SELECT maPhongHoc FROM PHONGHOC WHERE maPhongHoc = ?').get(maPhongHoc)) {
      throw new HttpError(404, 'Không tìm thấy phòng học');
    }

    const scheduleChanged =
      ngayThi !== existing.ngayThi ||
      gioBatDau !== existing.gioBatDau ||
      Number(thoiLuong) !== Number(existing.thoiLuong) ||
      maPhongHoc !== existing.maPhongHoc;

    const timeChanged =
      ngayThi !== existing.ngayThi ||
      gioBatDau !== existing.gioBatDau ||
      Number(thoiLuong) !== Number(existing.thoiLuong);

    const updateTx = db.transaction(() => {
      const candidate = { ngayThi, gioBatDau, thoiLuong };

      if (scheduleChanged) {
        const roomExams = db
          .prepare(
            'SELECT * FROM LICHTHI WHERE maPhongHoc = ? AND ngayThi = ? AND maLichThi != ?'
          )
          .all(maPhongHoc, ngayThi, maLichThi);

        for (const other of roomExams) {
          if (examsOverlap(candidate, other)) {
            throw new HttpError(409, 'Phòng thi bị trùng lịch thi trong khung giờ này', {
              conflict: other,
            });
          }
        }
      }

      if (timeChanged) {
        const assignedProctors = db
          .prepare('SELECT maGiangVien FROM PHANCONGCOITHI WHERE maLichThi = ?')
          .all(maLichThi);

        const otherProctorExamsStmt = db.prepare(
          `SELECT lt.*
           FROM PHANCONGCOITHI pc
           JOIN LICHTHI lt ON pc.maLichThi = lt.maLichThi
           WHERE pc.maGiangVien = ?
             AND lt.ngayThi = ?
             AND lt.maLichThi != ?`
        );

        for (const pr of assignedProctors) {
          const otherExams = otherProctorExamsStmt.all(pr.maGiangVien, ngayThi, maLichThi);
          for (const other of otherExams) {
            if (examsOverlap(candidate, other)) {
              throw new HttpError(
                409,
                'Thay đổi lịch thi gây trùng lịch coi thi của giảng viên đã phân công',
                { maGiangVien: pr.maGiangVien, conflict: other }
              );
            }
          }
        }
      }

      db.prepare(
        `UPDATE LICHTHI
         SET maHocPhan = ?, maPhongHoc = ?, ngayThi = ?, gioBatDau = ?, thoiLuong = ?, hinhThucThi = ?, daCongBo = ?
         WHERE maLichThi = ?`
      ).run(
        maHocPhan,
        maPhongHoc,
        ngayThi,
        gioBatDau,
        thoiLuong,
        hinhThucThi,
        daCongBo,
        maLichThi
      );

      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'CAP_NHAT_LICH_THI',
        doiTuong: maLichThi,
        noiDung: `Cập nhật lịch thi ${maLichThi} (${ngayThi} ${gioBatDau}, phòng ${maPhongHoc})`,
      });

      return db
        .prepare(
          `SELECT lt.*, ph.tenPhong, hp.maMonHoc, mh.tenMonHoc, hp.maHocKy
           FROM LICHTHI lt
           JOIN PHONGHOC ph ON lt.maPhongHoc = ph.maPhongHoc
           JOIN HOCPHAN hp ON lt.maHocPhan = hp.maHocPhan
           JOIN MONHOC mh ON hp.maMonHoc = mh.maMonHoc
           WHERE lt.maLichThi = ?`
        )
        .get(maLichThi);
    });

    const exam = updateTx();
    return res.status(200).json({
      message: 'Cập nhật lịch thi thành công',
      exam,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// PATCH /api/academic/exams/:maLichThi/publish
router.patch('/exams/:maLichThi/publish', requirePermission('Q29'), (req, res, next) => {
  try {
    const maLichThi = getParam(req, 'maLichThi');
    const existing = db
      .prepare('SELECT * FROM LICHTHI WHERE maLichThi = ?')
      .get(maLichThi);
    if (!existing) {
      throw new HttpError(404, 'Không tìm thấy lịch thi');
    }

    const body = getBody(req);
    const daCongBo = parseDaCongBo(body.daCongBo, 1);

    const publishTx = db.transaction(() => {
      db.prepare('UPDATE LICHTHI SET daCongBo = ? WHERE maLichThi = ?').run(daCongBo, maLichThi);

      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: daCongBo === 1 ? 'CONG_BO_LICH_THI' : 'HUY_CONG_BO_LICH_THI',
        doiTuong: maLichThi,
        noiDung: `${daCongBo === 1 ? 'Công bố' : 'Ẩn công bố'} lịch thi ${maLichThi}`,
      });

      return db.prepare('SELECT * FROM LICHTHI WHERE maLichThi = ?').get(maLichThi);
    });

    const exam = publishTx();
    return res.status(200).json({
      message: 'Cập nhật trạng thái công bố lịch thi thành công',
      exam,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// DELETE /api/academic/exams/:maLichThi
router.delete('/exams/:maLichThi', requirePermission('Q29'), (req, res, next) => {
  try {
    const maLichThi = getParam(req, 'maLichThi');
    const existing = db
      .prepare('SELECT maLichThi FROM LICHTHI WHERE maLichThi = ?')
      .get(maLichThi);
    if (!existing) {
      throw new HttpError(404, 'Không tìm thấy lịch thi');
    }

    const hasProctors = db
      .prepare('SELECT 1 FROM PHANCONGCOITHI WHERE maLichThi = ? LIMIT 1')
      .get(maLichThi);
    if (hasProctors) {
      throw new HttpError(409, 'Không thể xóa lịch thi đã có phân công coi thi');
    }

    db.transaction(() => {
      db.prepare('DELETE FROM LICHTHI WHERE maLichThi = ?').run(maLichThi);
      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'XOA_LICH_THI',
        doiTuong: maLichThi,
        noiDung: `Xóa lịch thi ${maLichThi}`,
      });
    })();

    return res.status(200).json({
      message: 'Xóa lịch thi thành công',
      maLichThi,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// GET /api/academic/exam-proctors
router.get('/exam-proctors', requirePermission('Q30'), (req, res, next) => {
  try {
    const query = req.query && typeof req.query === 'object' ? req.query : {};
    const conditions = [];
    const params = [];

    if (query.maLichThi !== undefined) {
      if (typeof query.maLichThi !== 'string') {
        throw new HttpError(400, 'Tham số maLichThi không hợp lệ');
      }
      const val = query.maLichThi.trim();
      if (val) {
        conditions.push('pc.maLichThi = ?');
        params.push(val);
      }
    }

    if (query.maGiangVien !== undefined) {
      if (typeof query.maGiangVien !== 'string') {
        throw new HttpError(400, 'Tham số maGiangVien không hợp lệ');
      }
      const val = query.maGiangVien.trim();
      if (val) {
        conditions.push('pc.maGiangVien = ?');
        params.push(val);
      }
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const proctors = db
      .prepare(
        `SELECT pc.maPhanCong, pc.maLichThi, pc.maGiangVien, gv.hoTen AS tenGiangVien,
                pc.nhiemVu, lt.maHocPhan, lt.maPhongHoc, ph.tenPhong,
                lt.ngayThi, lt.gioBatDau, lt.thoiLuong, lt.hinhThucThi, lt.daCongBo,
                hp.maMonHoc, mh.tenMonHoc, hp.maHocKy
         FROM PHANCONGCOITHI pc
         JOIN LICHTHI lt ON pc.maLichThi = lt.maLichThi
         JOIN HOCPHAN hp ON lt.maHocPhan = hp.maHocPhan
         JOIN MONHOC mh ON hp.maMonHoc = mh.maMonHoc
         JOIN PHONGHOC ph ON lt.maPhongHoc = ph.maPhongHoc
         JOIN GIANGVIEN gv ON pc.maGiangVien = gv.maGiangVien
         ${whereClause}
         ORDER BY lt.ngayThi ASC, lt.gioBatDau ASC, pc.maPhanCong ASC`
      )
      .all(...params);

    return res.status(200).json({ proctors });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// POST /api/academic/exam-proctors
router.post('/exam-proctors', requirePermission('Q30'), (req, res, next) => {
  try {
    const body = getBody(req);
    const maPhanCong =
      body.maPhanCong !== undefined
        ? requireNonEmptyString(body.maPhanCong, 'maPhanCong không hợp lệ')
        : generateUniqueId(db, 'PHANCONGCOITHI', 'maPhanCong', 'PC');
    const maLichThi = requireNonEmptyString(body.maLichThi, 'Vui lòng cung cấp maLichThi hợp lệ');
    const maGiangVien = requireNonEmptyString(
      body.maGiangVien,
      'Vui lòng cung cấp maGiangVien hợp lệ'
    );
    const nhiemVu = requireNonEmptyString(body.nhiemVu, 'Vui lòng cung cấp nhiemVu hợp lệ');

    if (
      db.prepare('SELECT maPhanCong FROM PHANCONGCOITHI WHERE maPhanCong = ?').get(maPhanCong)
    ) {
      throw new HttpError(409, 'Mã phân công coi thi đã tồn tại');
    }

    const exam = db
      .prepare('SELECT * FROM LICHTHI WHERE maLichThi = ?')
      .get(maLichThi);
    if (!exam) {
      throw new HttpError(404, 'Không tìm thấy lịch thi');
    }

    const lecturer = db
      .prepare('SELECT * FROM GIANGVIEN WHERE maGiangVien = ?')
      .get(maGiangVien);
    if (!lecturer) {
      throw new HttpError(404, 'Không tìm thấy giảng viên');
    }

    const dupPair = db
      .prepare(
        'SELECT maPhanCong FROM PHANCONGCOITHI WHERE maLichThi = ? AND maGiangVien = ?'
      )
      .get(maLichThi, maGiangVien);
    if (dupPair) {
      throw new HttpError(409, 'Giảng viên đã được phân công coi ca thi này');
    }

    const createTx = db.transaction(() => {
      const txDupPair = db
        .prepare(
          'SELECT maPhanCong FROM PHANCONGCOITHI WHERE maLichThi = ? AND maGiangVien = ?'
        )
        .get(maLichThi, maGiangVien);
      if (txDupPair) {
        throw new HttpError(409, 'Giảng viên đã được phân công coi ca thi này');
      }

      const sameDayAssigned = db
        .prepare(
          `SELECT lt.*
           FROM PHANCONGCOITHI pc
           JOIN LICHTHI lt ON pc.maLichThi = lt.maLichThi
           WHERE pc.maGiangVien = ? AND lt.ngayThi = ?`
        )
        .all(maGiangVien, exam.ngayThi);

      for (const other of sameDayAssigned) {
        if (examsOverlap(exam, other)) {
          throw new HttpError(409, 'Giảng viên bị trùng lịch coi thi', {
            conflict: other,
          });
        }
      }

      db.prepare(
        `INSERT INTO PHANCONGCOITHI (maPhanCong, maLichThi, maGiangVien, nhiemVu)
         VALUES (?, ?, ?, ?)`
      ).run(maPhanCong, maLichThi, maGiangVien, nhiemVu);

      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'PHAN_CONG_COI_THI',
        doiTuong: maPhanCong,
        noiDung: `Phân công giảng viên ${maGiangVien} coi thi ${maLichThi} (${nhiemVu})`,
      });

      return db
        .prepare(
          `SELECT pc.*, gv.hoTen AS tenGiangVien, lt.ngayThi, lt.gioBatDau, lt.thoiLuong
           FROM PHANCONGCOITHI pc
           JOIN GIANGVIEN gv ON pc.maGiangVien = gv.maGiangVien
           JOIN LICHTHI lt ON pc.maLichThi = lt.maLichThi
           WHERE pc.maPhanCong = ?`
        )
        .get(maPhanCong);
    });

    const proctor = createTx();
    return res.status(201).json({
      message: 'Phân công coi thi thành công',
      proctor,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// DELETE /api/academic/exam-proctors/:maPhanCong
router.delete('/exam-proctors/:maPhanCong', requirePermission('Q30'), (req, res, next) => {
  try {
    const maPhanCong = getParam(req, 'maPhanCong');
    const existing = db
      .prepare('SELECT maPhanCong FROM PHANCONGCOITHI WHERE maPhanCong = ?')
      .get(maPhanCong);
    if (!existing) {
      throw new HttpError(404, 'Không tìm thấy phân công coi thi');
    }

    db.transaction(() => {
      db.prepare('DELETE FROM PHANCONGCOITHI WHERE maPhanCong = ?').run(maPhanCong);
      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'XOA_PHAN_CONG_COI_THI',
        doiTuong: maPhanCong,
        noiDung: `Xóa phân công coi thi ${maPhanCong}`,
      });
    })();

    return res.status(200).json({
      message: 'Hủy phân công coi thi thành công',
      maPhanCong,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// ============================================================================
// 10. Read-only Student Grades & Academic Reports (Q32)
//     NOTE: NO POST/PUT/PATCH/DELETE grade routes exist on /api/academic!
// ============================================================================

// GET /api/academic/students/:maSinhVien/grades
router.get('/students/:maSinhVien/grades', requirePermission('Q32'), (req, res, next) => {
  try {
    const maSinhVien = getParam(req, 'maSinhVien');
    const student = db
      .prepare('SELECT * FROM SINHVIEN WHERE maSinhVien = ?')
      .get(maSinhVien);
    if (!student) {
      throw new HttpError(404, 'Không tìm thấy sinh viên');
    }

    const report = getStudentGradeReport(db, maSinhVien);
    return res.status(200).json({
      sinhVien: student,
      ...report,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// GET /api/academic/reports
router.get('/reports', requirePermission('Q32'), (req, res, next) => {
  try {
    const query = req.query && typeof req.query === 'object' ? req.query : {};
    let maHocKyFilter = null;
    if (query.maHocKy !== undefined) {
      if (typeof query.maHocKy !== 'string') {
        throw new HttpError(400, 'Tham số maHocKy không hợp lệ');
      }
      const trimmed = query.maHocKy.trim();
      if (trimmed) {
        maHocKyFilter = trimmed;
      }
    }

    const semesterWhere = maHocKyFilter ? 'WHERE hp.maHocKy = ?' : '';
    const semesterParams = maHocKyFilter ? [maHocKyFilter] : [];

    const enrollmentBySection = db
      .prepare(
        `SELECT lhp.maLopHocPhan, lhp.maHocPhan, hp.maMonHoc, mh.tenMonHoc,
                hp.maHocKy, hk.tenHocKy, hk.namHoc, lhp.maGiangVien, gv.hoTen AS tenGiangVien,
                lhp.siSoHienTai, lhp.siSoToiDa, lhp.trangThai
         FROM LOPHOCPHAN lhp
         JOIN HOCPHAN hp ON lhp.maHocPhan = hp.maHocPhan
         JOIN MONHOC mh ON hp.maMonHoc = mh.maMonHoc
         JOIN HOCKY hk ON hp.maHocKy = hk.maHocKy
         LEFT JOIN GIANGVIEN gv ON lhp.maGiangVien = gv.maGiangVien
         ${semesterWhere}
         ORDER BY hk.ngayBatDau DESC, lhp.maLopHocPhan ASC`
      )
      .all(...semesterParams)
      .map((s) => ({
        ...s,
        tyLeLapDay:
          s.siSoToiDa > 0 ? Number(((s.siSoHienTai / s.siSoToiDa) * 100).toFixed(2)) : 0,
      }));

    const enrollmentByOffering = db
      .prepare(
        `SELECT hp.maHocPhan, hp.maMonHoc, mh.tenMonHoc, hp.maHocKy, hk.tenHocKy, hk.namHoc,
                hp.soTinChi, hp.trangThai,
                COUNT(lhp.maLopHocPhan) AS soLop,
                COALESCE(SUM(lhp.siSoHienTai), 0) AS tongSiSoHienTai,
                COALESCE(SUM(lhp.siSoToiDa), 0) AS tongSiSoToiDa
         FROM HOCPHAN hp
         JOIN MONHOC mh ON hp.maMonHoc = mh.maMonHoc
         JOIN HOCKY hk ON hp.maHocKy = hk.maHocKy
         LEFT JOIN LOPHOCPHAN lhp ON hp.maHocPhan = lhp.maHocPhan
         ${semesterWhere}
         GROUP BY hp.maHocPhan, hp.maMonHoc, mh.tenMonHoc, hp.maHocKy, hk.tenHocKy, hk.namHoc, hp.soTinChi, hp.trangThai
         ORDER BY hk.ngayBatDau DESC, hp.maHocPhan ASC`
      )
      .all(...semesterParams);

    const { minPassScore } = getSystemWeightsAndThresholds(db);
    const activeEnrollments = db
      .prepare(
        `SELECT dk.maDangKy, d.maDiem, d.diemTongKet
         FROM DANGKY dk
         JOIN LOPHOCPHAN lhp ON dk.maLopHocPhan = lhp.maLopHocPhan
         JOIN HOCPHAN hp ON lhp.maHocPhan = hp.maHocPhan
         LEFT JOIN DIEM d ON d.maDangKy = dk.maDangKy
         WHERE dk.trangThai = 'ConHieuLuc'
         ${maHocKyFilter ? 'AND hp.maHocKy = ?' : ''}`
      )
      .all(...semesterParams);

    const compStmt = db.prepare(
      'SELECT maDiemThanhPhan, maDiem, tenThanhPhan, giaTri FROM DIEMTHANHPHAN WHERE maDiem = ?'
    );

    const gradeSummary = {
      totalEnrollments: activeEnrollments.length,
      dat: 0,
      thiLai: 0,
      hocLai: 0,
      chuaTongKet: 0,
    };

    for (const row of activeEnrollments) {
      const compRows = row.maDiem ? compStmt.all(row.maDiem) : [];
      const { GK } = extractNormalizedComponents(compRows);
      const outcome = classifyCourseGrade(GK, row.diemTongKet, minPassScore);
      if (outcome === 'Đạt') gradeSummary.dat += 1;
      else if (outcome === 'Thi lại') gradeSummary.thiLai += 1;
      else if (outcome === 'Học lại') gradeSummary.hocLai += 1;
      else gradeSummary.chuaTongKet += 1;
    }

    const roomUtilization = db
      .prepare(
        `SELECT ph.maPhongHoc, ph.tenPhong, ph.sucChua, ph.tinhTrang,
                (
                  SELECT COUNT(*)
                  FROM LICHHOC lh
                  JOIN LOPHOCPHAN lhp ON lh.maLopHocPhan = lhp.maLopHocPhan
                  JOIN HOCPHAN hp ON lhp.maHocPhan = hp.maHocPhan
                  WHERE lh.maPhongHoc = ph.maPhongHoc
                  ${maHocKyFilter ? 'AND hp.maHocKy = ?' : ''}
                ) AS soLichHoc,
                (
                  SELECT COUNT(*)
                  FROM LICHTHI lt
                  JOIN HOCPHAN hp ON lt.maHocPhan = hp.maHocPhan
                  WHERE lt.maPhongHoc = ph.maPhongHoc
                  ${maHocKyFilter ? 'AND hp.maHocKy = ?' : ''}
                ) AS soLichThi
         FROM PHONGHOC ph
         ORDER BY ph.maPhongHoc ASC`
      )
      .all(...semesterParams, ...semesterParams);

    return res.status(200).json({
      maHocKy: maHocKyFilter,
      enrollmentByOffering,
      enrollmentBySection,
      gradeSummary,
      roomUtilization,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// ============================================================================
// 11. Academic Notifications (THONGBAO strictly 'DaoTao' - Q06)
// ============================================================================

// GET /api/academic/notifications
router.get('/notifications', requirePermission('Q06'), (req, res, next) => {
  try {
    const notifications = db
      .prepare(
        `SELECT tb.maThongBao, tb.tieuDe, tb.noiDung, tb.linhVuc, tb.ngayDang,
                tb.maNhanVienDang, tb.maTaiKhoanNhan,
                nv.hoTen AS tenNguoiDang, nv.donViCongTac
         FROM THONGBAO tb
         JOIN NHANVIEN nv ON tb.maNhanVienDang = nv.maNhanVien
         WHERE tb.linhVuc = 'DaoTao'
         ORDER BY datetime(tb.ngayDang) DESC, tb.maThongBao DESC`
      )
      .all();

    return res.status(200).json({ notifications });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// POST /api/academic/notifications
router.post('/notifications', requirePermission('Q06'), (req, res, next) => {
  try {
    const staff = requireStaffProfile(db, req);
    const body = getBody(req);

    if (body.linhVuc !== undefined) {
      if (typeof body.linhVuc !== 'string') {
        throw new HttpError(400, 'Lĩnh vực thông báo không hợp lệ');
      }
      const lv = body.linhVuc.trim();
      if (!VALID_NOTIFICATION_SCOPES.includes(lv)) {
        throw new HttpError(400, 'Lĩnh vực thông báo không hợp lệ');
      }
      if (lv !== 'DaoTao') {
        throw new HttpError(403, 'Phòng Đào tạo chỉ được quản lý thông báo lĩnh vực Đào tạo');
      }
    }

    if (
      body.maTaiKhoanNhan !== undefined &&
      body.maTaiKhoanNhan !== null &&
      String(body.maTaiKhoanNhan).trim() !== ''
    ) {
      throw new HttpError(403, 'Phòng Đào tạo chỉ được đăng thông báo chung lĩnh vực Đào tạo');
    }

    const tieuDe = requireNonEmptyString(body.tieuDe, 'Vui lòng cung cấp tiêu đề thông báo');
    const noiDung = requireNonEmptyString(body.noiDung, 'Vui lòng cung cấp nội dung thông báo');
    const maThongBao =
      body.maThongBao !== undefined
        ? requireNonEmptyString(body.maThongBao, 'maThongBao không hợp lệ')
        : generateUniqueId(db, 'THONGBAO', 'maThongBao', 'TB');

    if (db.prepare('SELECT maThongBao FROM THONGBAO WHERE maThongBao = ?').get(maThongBao)) {
      throw new HttpError(409, 'Mã thông báo đã tồn tại');
    }

    const createTx = db.transaction(() => {
      if (db.prepare('SELECT maThongBao FROM THONGBAO WHERE maThongBao = ?').get(maThongBao)) {
        throw new HttpError(409, 'Mã thông báo đã tồn tại');
      }

      db.prepare(
        `INSERT INTO THONGBAO (maThongBao, tieuDe, noiDung, linhVuc, ngayDang, maNhanVienDang, maTaiKhoanNhan)
         VALUES (?, ?, ?, 'DaoTao', CURRENT_TIMESTAMP, ?, NULL)`
      ).run(maThongBao, tieuDe, noiDung, staff.maNhanVien);

      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'DANG_THONG_BAO',
        doiTuong: maThongBao,
        noiDung: `Đăng thông báo Đào tạo ${maThongBao}: ${tieuDe}`,
      });

      return db
        .prepare(
          `SELECT tb.*, nv.hoTen AS tenNguoiDang, nv.donViCongTac
           FROM THONGBAO tb
           JOIN NHANVIEN nv ON tb.maNhanVienDang = nv.maNhanVien
           WHERE tb.maThongBao = ?`
        )
        .get(maThongBao);
    });

    const notification = createTx();
    return res.status(201).json({
      message: 'Đăng thông báo đào tạo thành công',
      notification,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// PUT /api/academic/notifications/:maThongBao
router.put('/notifications/:maThongBao', requirePermission('Q06'), (req, res, next) => {
  try {
    requireStaffProfile(db, req);
    const maThongBao = getParam(req, 'maThongBao');
    const existing = db
      .prepare('SELECT * FROM THONGBAO WHERE maThongBao = ?')
      .get(maThongBao);
    if (!existing) {
      throw new HttpError(404, 'Không tìm thấy thông báo');
    }

    if (existing.linhVuc !== 'DaoTao') {
      throw new HttpError(403, 'Phòng Đào tạo chỉ được sửa thông báo lĩnh vực Đào tạo');
    }

    const body = getBody(req);
    if (body.linhVuc !== undefined) {
      if (typeof body.linhVuc !== 'string') {
        throw new HttpError(400, 'Lĩnh vực thông báo không hợp lệ');
      }
      const lv = body.linhVuc.trim();
      if (!VALID_NOTIFICATION_SCOPES.includes(lv)) {
        throw new HttpError(400, 'Lĩnh vực thông báo không hợp lệ');
      }
      if (lv !== 'DaoTao') {
        throw new HttpError(403, 'Phòng Đào tạo chỉ được quản lý thông báo lĩnh vực Đào tạo');
      }
    }

    const tieuDe =
      body.tieuDe !== undefined
        ? requireNonEmptyString(body.tieuDe, 'Tiêu đề thông báo không được để trống')
        : existing.tieuDe;
    const noiDung =
      body.noiDung !== undefined
        ? requireNonEmptyString(body.noiDung, 'Nội dung thông báo không được để trống')
        : existing.noiDung;

    const updateTx = db.transaction(() => {
      db.prepare(
        `UPDATE THONGBAO
         SET tieuDe = ?, noiDung = ?
         WHERE maThongBao = ? AND linhVuc = 'DaoTao'`
      ).run(tieuDe, noiDung, maThongBao);

      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'CAP_NHAT_THONG_BAO',
        doiTuong: maThongBao,
        noiDung: `Cập nhật thông báo Đào tạo ${maThongBao}`,
      });

      return db
        .prepare(
          `SELECT tb.*, nv.hoTen AS tenNguoiDang, nv.donViCongTac
           FROM THONGBAO tb
           JOIN NHANVIEN nv ON tb.maNhanVienDang = nv.maNhanVien
           WHERE tb.maThongBao = ?`
        )
        .get(maThongBao);
    });

    const notification = updateTx();
    return res.status(200).json({
      message: 'Cập nhật thông báo thành công',
      notification,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// DELETE /api/academic/notifications/:maThongBao
router.delete('/notifications/:maThongBao', requirePermission('Q06'), (req, res, next) => {
  try {
    requireStaffProfile(db, req);
    const maThongBao = getParam(req, 'maThongBao');
    const existing = db
      .prepare('SELECT * FROM THONGBAO WHERE maThongBao = ?')
      .get(maThongBao);
    if (!existing) {
      throw new HttpError(404, 'Không tìm thấy thông báo');
    }

    if (existing.linhVuc !== 'DaoTao') {
      throw new HttpError(403, 'Phòng Đào tạo chỉ được xóa thông báo lĩnh vực Đào tạo');
    }

    db.transaction(() => {
      db.prepare("DELETE FROM THONGBAO WHERE maThongBao = ? AND linhVuc = 'DaoTao'").run(maThongBao);
      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'XOA_THONG_BAO',
        doiTuong: maThongBao,
        noiDung: `Xóa thông báo Đào tạo ${maThongBao}`,
      });
    })();

    return res.status(200).json({
      message: 'Xóa thông báo thành công',
      maThongBao,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// ============================================================================
// 12. Special Registrations (Q31, Q32 — Sequences 02A & 02B)
// ============================================================================

// GET /api/academic/special-registrations/student/:maSinhVien (Q32)
router.get(
  '/special-registrations/student/:maSinhVien',
  requirePermission('Q32'),
  (req, res, next) => {
    try {
      const maSinhVien = getParam(req, 'maSinhVien');
      const student = db
        .prepare('SELECT * FROM SINHVIEN WHERE maSinhVien = ?')
        .get(maSinhVien);
      if (!student) {
        throw new HttpError(404, 'Không tìm thấy sinh viên');
      }

      const currentSemester = getCurrentSemester(db);

      const allRegistrations = db
        .prepare(
          `SELECT dk.maDangKy, dk.maSinhVien, dk.maLopHocPhan, dk.ngayDangKy,
                  dk.trangThai, dk.hinhThuc, dk.lyDoXuLy, dk.maNhanVienXuLy,
                  lhp.maHocPhan, lhp.maGiangVien, gv.hoTen AS tenGiangVien,
                  lhp.siSoToiDa, lhp.siSoHienTai, lhp.trangThai AS trangThaiLop,
                  hp.maMonHoc, mh.tenMonHoc, hp.soTinChi, hp.maHocKy, hk.tenHocKy, hk.namHoc
           FROM DANGKY dk
           JOIN LOPHOCPHAN lhp ON dk.maLopHocPhan = lhp.maLopHocPhan
           JOIN HOCPHAN hp ON lhp.maHocPhan = hp.maHocPhan
           JOIN MONHOC mh ON hp.maMonHoc = mh.maMonHoc
           JOIN HOCKY hk ON hp.maHocKy = hk.maHocKy
           LEFT JOIN GIANGVIEN gv ON lhp.maGiangVien = gv.maGiangVien
           WHERE dk.maSinhVien = ?
           ORDER BY hk.ngayBatDau DESC, dk.ngayDangKy DESC, dk.maDangKy ASC`
        )
        .all(maSinhVien);

      const registrations = allRegistrations.filter((r) => r.trangThai === 'ConHieuLuc');
      const cancelledRegistrations = allRegistrations.filter((r) => r.trangThai === 'DaHuy');
      const passedSubjects = Array.from(getPassedSubjectsSet(db, maSinhVien)).sort();

      let availableSections = [];
      let deadlines = null;
      if (currentSemester) {
        deadlines = {
          dangKyHocPhan: checkDeadlineWindow(db, currentSemester.maHocKy, 'DangKyHocPhan'),
          huyDangKy: checkDeadlineWindow(db, currentSemester.maHocKy, 'HuyDangKy'),
        };

        const sectionRows = db
          .prepare(
            `SELECT lhp.maLopHocPhan, lhp.maHocPhan, lhp.maGiangVien,
                    gv.hoTen AS tenGiangVien,
                    lhp.siSoToiDa, lhp.siSoHienTai, lhp.trangThai,
                    hp.maMonHoc, mh.tenMonHoc, hp.soTinChi, hp.maHocKy
             FROM LOPHOCPHAN lhp
             JOIN HOCPHAN hp ON lhp.maHocPhan = hp.maHocPhan
             JOIN MONHOC mh ON hp.maMonHoc = mh.maMonHoc
             LEFT JOIN GIANGVIEN gv ON lhp.maGiangVien = gv.maGiangVien
             WHERE hp.maHocKy = ?
             ORDER BY hp.maMonHoc ASC, lhp.maLopHocPhan ASC`
          )
          .all(currentSemester.maHocKy);

        const activeSet = new Set(registrations.map((r) => r.maLopHocPhan));
        const schedStmt = db.prepare(
          `SELECT lh.*, ph.tenPhong
           FROM LICHHOC lh
           LEFT JOIN PHONGHOC ph ON lh.maPhongHoc = ph.maPhongHoc
           WHERE lh.maLopHocPhan = ?
           ORDER BY lh.thu ASC, lh.tietBatDau ASC`
        );

        availableSections = sectionRows.map((sec) => {
          const daDangKy = activeSet.has(sec.maLopHocPhan);
          const prereq = checkPrerequisites(db, maSinhVien, sec.maMonHoc);
          const conCho = Number(sec.siSoHienTai) < Number(sec.siSoToiDa);
          const conflict = checkStudentScheduleConflict(
            db,
            maSinhVien,
            sec.maLopHocPhan,
            sec.maHocKy
          );
          return {
            ...sec,
            lichHoc: schedStmt.all(sec.maLopHocPhan),
            daDangKy,
            datTienQuyet: prereq.satisfied,
            monTienQuyetConThieu: prereq.missing,
            conCho,
            trungLich: conflict.hasConflict,
            lichTrung: conflict.conflicts,
          };
        });
      }

      return res.status(200).json({
        student,
        currentSemester,
        deadlines,
        registrations,
        cancelledRegistrations,
        passedSubjects,
        availableSections,
      });
    } catch (err) {
      return handleRouteError(err, res, next);
    }
  }
);

// POST /api/academic/special-registrations/enroll (Q31 — Sequence 02A)
router.post('/special-registrations/enroll', requirePermission('Q31'), (req, res, next) => {
  try {
    const staff = requireStaffProfile(db, req);
    const body = getBody(req);

    const maSinhVien = requireNonEmptyString(
      body.maSinhVien,
      'Vui lòng cung cấp maSinhVien hợp lệ'
    );
    const maLopHocPhan = requireNonEmptyString(
      body.maLopHocPhan,
      'Vui lòng cung cấp maLopHocPhan hợp lệ'
    );

    const sv = db
      .prepare('SELECT * FROM SINHVIEN WHERE maSinhVien = ?')
      .get(maSinhVien);
    if (!sv) {
      throw new HttpError(404, 'Không tìm thấy sinh viên');
    }

    const section = db
      .prepare(
        `SELECT lhp.*, hp.maMonHoc, hp.maHocKy, mh.tenMonHoc
         FROM LOPHOCPHAN lhp
         JOIN HOCPHAN hp ON lhp.maHocPhan = hp.maHocPhan
         JOIN MONHOC mh ON hp.maMonHoc = mh.maMonHoc
         WHERE lhp.maLopHocPhan = ?`
      )
      .get(maLopHocPhan);
    if (!section) {
      throw new HttpError(404, 'Không tìm thấy lớp học phần');
    }

    const lyDoXuLy = requireNonEmptyString(
      body.lyDoXuLy,
      'Vui lòng nhập lý do xử lý (lyDoXuLy)'
    );

    if (
      body.tuChoiNguyenVong !== undefined &&
      typeof body.tuChoiNguyenVong !== 'boolean'
    ) {
      throw new HttpError(400, 'tuChoiNguyenVong phải là giá trị boolean');
    }
    const tuChoiNguyenVong = body.tuChoiNguyenVong === true;

    function recordDecisionAndNotify(hanhDong, noiDung, tieuDe) {
      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong,
        doiTuong: `${maSinhVien}:${maLopHocPhan}`,
        noiDung,
      });

      createPersonalNotification(db, {
        tieuDe,
        noiDung,
        maNhanVienDang: staff.maNhanVien,
        maTaiKhoanNhan: sv.maTaiKhoan,
      });
    }

    if (tuChoiNguyenVong) {
      db.transaction(() => {
        recordDecisionAndNotify(
          'TU_CHOI_DANG_KY_DAC_BIET',
          `Từ chối nguyện vọng đăng ký lớp ${maLopHocPhan} (${section.tenMonHoc}) cho sinh viên ${maSinhVien}. Lý do: ${lyDoXuLy}`,
          `Thông báo từ chối đăng ký lớp ${maLopHocPhan}`
        );
      })();

      return res.status(200).json({
        rejected: true,
        message: 'Đã từ chối nguyện vọng đăng ký',
      });
    }

    const hinhThuc = requireNonEmptyString(
      body.hinhThuc,
      'Hình thức xử lý phải là DangKyBoSung hoặc EpCung'
    );
    if (!VALID_SPECIAL_ENROLL_TYPES.includes(hinhThuc)) {
      throw new HttpError(400, 'Hình thức xử lý phải là DangKyBoSung hoặc EpCung');
    }

    const existingReg = db
      .prepare('SELECT * FROM DANGKY WHERE maSinhVien = ? AND maLopHocPhan = ?')
      .get(maSinhVien, maLopHocPhan);
    if (existingReg && existingReg.trangThai === 'ConHieuLuc') {
      db.transaction(() => {
        recordDecisionAndNotify(
          'TU_CHOI_DANG_KY_DAC_BIET',
          `Không thể xử lý ${hinhThuc} lớp ${maLopHocPhan} cho sinh viên ${maSinhVien}: Sinh viên đã đăng ký lớp học phần này. Lý do: ${lyDoXuLy}`,
          `Từ chối xử lý đăng ký lớp ${maLopHocPhan}`
        );
      })();
      throw new HttpError(409, 'Sinh viên đã đăng ký lớp học phần này');
    }

    if (hinhThuc === 'DangKyBoSung') {
      const deadlineCheck = checkDeadlineWindow(db, section.maHocKy, 'DangKyHocPhan');
      if (!deadlineCheck.configured || !deadlineCheck.isOpen) {
        db.transaction(() => {
          recordDecisionAndNotify(
            'TU_CHOI_DANG_KY_DAC_BIET',
            `Từ chối đăng ký bổ sung lớp ${maLopHocPhan} cho sinh viên ${maSinhVien}: Ngoài thời hạn đăng ký bổ sung. Lý do: ${lyDoXuLy}`,
            `Từ chối đăng ký bổ sung lớp ${maLopHocPhan}`
          );
        })();
        throw new HttpError(400, 'Ngoài thời hạn đăng ký bổ sung');
      }
    }
    // Note: When hinhThuc === 'EpCung', THOIHANHOCKY check is intentionally skipped.

    const prereq = checkPrerequisites(db, maSinhVien, section.maMonHoc);
    if (!prereq.satisfied) {
      const missingStr = prereq.missing
        .map((m) => `${m.maMonTienQuyet} (${m.tenMonHoc})`)
        .join(', ');
      db.transaction(() => {
        recordDecisionAndNotify(
          'TU_CHOI_DANG_KY_DAC_BIET',
          `Từ chối ${hinhThuc} lớp ${maLopHocPhan} cho sinh viên ${maSinhVien}: Chưa đạt môn tiên quyết (${missingStr}). Lý do: ${lyDoXuLy}`,
          `Từ chối xử lý đăng ký lớp ${maLopHocPhan}`
        );
      })();
      throw new HttpError(400, `Sinh viên chưa đạt môn tiên quyết: ${missingStr}`, {
        missingPrerequisites: prereq.missing,
      });
    }

    if (Number(section.siSoHienTai) >= Number(section.siSoToiDa)) {
      db.transaction(() => {
        recordDecisionAndNotify(
          'TU_CHOI_DANG_KY_DAC_BIET',
          `Từ chối ${hinhThuc} lớp ${maLopHocPhan} cho sinh viên ${maSinhVien}: Lớp học phần đã đủ sĩ số tối đa (${section.siSoHienTai}/${section.siSoToiDa}). Lý do: ${lyDoXuLy}`,
          `Từ chối xử lý đăng ký lớp ${maLopHocPhan}`
        );
      })();
      throw new HttpError(409, 'Lớp học phần đã đủ sĩ số tối đa');
    }

    const scheduleCheck = checkStudentScheduleConflict(
      db,
      maSinhVien,
      maLopHocPhan,
      section.maHocKy
    );
    if (scheduleCheck.hasConflict) {
      db.transaction(() => {
        recordDecisionAndNotify(
          'TU_CHOI_DANG_KY_DAC_BIET',
          `Từ chối ${hinhThuc} lớp ${maLopHocPhan} cho sinh viên ${maSinhVien}: Sinh viên bị trùng lịch học. Lý do: ${lyDoXuLy}`,
          `Từ chối xử lý đăng ký lớp ${maLopHocPhan}`
        );
      })();
      throw new HttpError(409, 'Sinh viên bị trùng lịch học', {
        conflicts: scheduleCheck.conflicts,
      });
    }

    const enrollTx = db.transaction(() => {
      const txExisting = db
        .prepare('SELECT * FROM DANGKY WHERE maSinhVien = ? AND maLopHocPhan = ?')
        .get(maSinhVien, maLopHocPhan);

      if (txExisting && txExisting.trangThai === 'ConHieuLuc') {
        throw new HttpError(409, 'Sinh viên đã đăng ký lớp học phần này');
      }

      let maDangKy;
      if (!txExisting) {
        maDangKy = generateUniqueId(db, 'DANGKY', 'maDangKy', 'DK');
        db.prepare(
          `INSERT INTO DANGKY (maDangKy, maSinhVien, maLopHocPhan, ngayDangKy, trangThai, hinhThuc, lyDoXuLy, maNhanVienXuLy)
           VALUES (?, ?, ?, CURRENT_TIMESTAMP, 'ConHieuLuc', ?, ?, ?)`
        ).run(maDangKy, maSinhVien, maLopHocPhan, hinhThuc, lyDoXuLy, staff.maNhanVien);
      } else {
        maDangKy = txExisting.maDangKy;
        const reactivateRes = db
          .prepare(
            `UPDATE DANGKY
             SET trangThai = 'ConHieuLuc',
                 hinhThuc = ?,
                 lyDoXuLy = ?,
                 maNhanVienXuLy = ?,
                 ngayDangKy = CURRENT_TIMESTAMP
             WHERE maDangKy = ? AND trangThai = 'DaHuy'`
          )
          .run(hinhThuc, lyDoXuLy, staff.maNhanVien, maDangKy);
        if (reactivateRes.changes !== 1) {
          throw new HttpError(409, 'Sinh viên đã đăng ký lớp học phần này');
        }
      }

      const capRes = db
        .prepare(
          `UPDATE LOPHOCPHAN
           SET siSoHienTai = siSoHienTai + 1,
               trangThai = CASE WHEN siSoHienTai + 1 >= siSoToiDa THEN 'DaDay' ELSE trangThai END
           WHERE maLopHocPhan = ? AND siSoHienTai < siSoToiDa`
        )
        .run(maLopHocPhan);

      if (capRes.changes !== 1) {
        throw new HttpError(409, 'Lớp học phần đã đủ sĩ số tối đa');
      }

      const actionName = hinhThuc === 'EpCung' ? 'XU_LY_EP_CUNG' : 'XU_LY_DANG_KY_BO_SUNG';
      const actionLabel = hinhThuc === 'EpCung' ? 'ép cứng' : 'đăng ký bổ sung';
      recordDecisionAndNotify(
        actionName,
        `Phòng Đào tạo đã xử lý ${actionLabel} lớp ${maLopHocPhan} (${section.tenMonHoc}) cho sinh viên ${maSinhVien}. Lý do: ${lyDoXuLy}`,
        `Xác nhận ${actionLabel} lớp ${maLopHocPhan}`
      );

      return db.prepare('SELECT * FROM DANGKY WHERE maDangKy = ?').get(maDangKy);
    });

    const registration = enrollTx();
    return res.status(200).json({
      message: 'Xử lý đăng ký thành công',
      registration,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// POST /api/academic/special-registrations/cancel (Q31 — Sequence 02B)
router.post('/special-registrations/cancel', requirePermission('Q31'), (req, res, next) => {
  try {
    const staff = requireStaffProfile(db, req);
    const body = getBody(req);

    const maSinhVien = requireNonEmptyString(
      body.maSinhVien,
      'Vui lòng cung cấp maSinhVien hợp lệ'
    );
    const maLopHocPhan = requireNonEmptyString(
      body.maLopHocPhan,
      'Vui lòng cung cấp maLopHocPhan hợp lệ'
    );
    const lyDoXuLy = requireNonEmptyString(
      body.lyDoXuLy,
      'Vui lòng nhập lý do xử lý (lyDoXuLy)'
    );

    if (
      body.tuChoiNguyenVong !== undefined &&
      typeof body.tuChoiNguyenVong !== 'boolean'
    ) {
      throw new HttpError(400, 'tuChoiNguyenVong phải là giá trị boolean');
    }
    const tuChoiNguyenVong = body.tuChoiNguyenVong === true;

    const sv = db
      .prepare('SELECT * FROM SINHVIEN WHERE maSinhVien = ?')
      .get(maSinhVien);
    if (!sv) {
      throw new HttpError(404, 'Không tìm thấy sinh viên');
    }

    const section = db
      .prepare(
        `SELECT lhp.*, hp.maMonHoc, hp.maHocKy, mh.tenMonHoc
         FROM LOPHOCPHAN lhp
         JOIN HOCPHAN hp ON lhp.maHocPhan = hp.maHocPhan
         JOIN MONHOC mh ON hp.maMonHoc = mh.maMonHoc
         WHERE lhp.maLopHocPhan = ?`
      )
      .get(maLopHocPhan);
    if (!section) {
      throw new HttpError(404, 'Không tìm thấy lớp học phần');
    }

    function recordDecisionAndNotify(hanhDong, noiDung, tieuDe) {
      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong,
        doiTuong: `${maSinhVien}:${maLopHocPhan}`,
        noiDung,
      });

      createPersonalNotification(db, {
        tieuDe,
        noiDung,
        maNhanVienDang: staff.maNhanVien,
        maTaiKhoanNhan: sv.maTaiKhoan,
      });
    }

    if (tuChoiNguyenVong) {
      db.transaction(() => {
        recordDecisionAndNotify(
          'TU_CHOI_HUY_DANG_KY_NGOAI_HAN',
          `Từ chối yêu cầu hủy đăng ký lớp ${maLopHocPhan} (${section.tenMonHoc}) cho sinh viên ${maSinhVien}. Lý do: ${lyDoXuLy}`,
          `Từ chối yêu cầu hủy đăng ký lớp ${maLopHocPhan}`
        );
      })();

      return res.status(200).json({
        rejected: true,
        message: 'Đã từ chối yêu cầu hủy đăng ký',
      });
    }

    const existingReg = db
      .prepare(
        "SELECT * FROM DANGKY WHERE maSinhVien = ? AND maLopHocPhan = ? AND trangThai = 'ConHieuLuc'"
      )
      .get(maSinhVien, maLopHocPhan);

    if (!existingReg) {
      db.transaction(() => {
        recordDecisionAndNotify(
          'TU_CHOI_HUY_DANG_KY_NGOAI_HAN',
          `Không thể hủy ngoài hạn lớp ${maLopHocPhan} cho sinh viên ${maSinhVien}: Không tìm thấy đăng ký còn hiệu lực. Lý do: ${lyDoXuLy}`,
          `Từ chối yêu cầu hủy đăng ký lớp ${maLopHocPhan}`
        );
      })();
      throw new HttpError(404, 'Không tìm thấy đăng ký còn hiệu lực');
    }

    const deadlineCheck = checkDeadlineWindow(db, section.maHocKy, 'HuyDangKy');
    if (deadlineCheck.isOpen) {
      db.transaction(() => {
        recordDecisionAndNotify(
          'TU_CHOI_HUY_DANG_KY_NGOAI_HAN',
          `Từ chối hủy ngoài hạn lớp ${maLopHocPhan} cho sinh viên ${maSinhVien}: Còn trong thời hạn tự hủy đăng ký. Lý do: ${lyDoXuLy}`,
          `Hướng dẫn tự hủy đăng ký lớp ${maLopHocPhan}`
        );
      })();
      throw new HttpError(400, 'Còn trong thời hạn, hướng dẫn sinh viên tự hủy');
    }

    if (!deadlineCheck.configured || deadlineCheck.isBeforeStart) {
      db.transaction(() => {
        recordDecisionAndNotify(
          'TU_CHOI_HUY_DANG_KY_NGOAI_HAN',
          `Từ chối hủy ngoài hạn lớp ${maLopHocPhan} cho sinh viên ${maSinhVien}: Chưa mở hoặc chưa cấu hình thời hạn hủy đăng ký. Lý do: ${lyDoXuLy}`,
          `Từ chối yêu cầu hủy đăng ký lớp ${maLopHocPhan}`
        );
      })();
      throw new HttpError(400, 'Chưa mở hoặc chưa cấu hình thời hạn hủy đăng ký');
    }

    const cancelTx = db.transaction(() => {
      const updateReg = db
        .prepare(
          `UPDATE DANGKY
           SET trangThai = 'DaHuy', lyDoXuLy = ?, maNhanVienXuLy = ?
           WHERE maDangKy = ? AND trangThai = 'ConHieuLuc'`
        )
        .run(lyDoXuLy, staff.maNhanVien, existingReg.maDangKy);

      if (updateReg.changes !== 1) {
        throw new HttpError(404, 'Không tìm thấy đăng ký còn hiệu lực');
      }

      db.prepare(
        `UPDATE LOPHOCPHAN
         SET siSoHienTai = siSoHienTai - 1,
             trangThai = CASE WHEN trangThai = 'DaDay' AND siSoHienTai - 1 < siSoToiDa THEN 'DangMo' ELSE trangThai END
         WHERE maLopHocPhan = ? AND siSoHienTai > 0`
      ).run(maLopHocPhan);

      recordDecisionAndNotify(
        'HUY_DANG_KY_NGOAI_HAN',
        `Phòng Đào tạo đã hủy đăng ký ngoài thời hạn lớp ${maLopHocPhan} (${section.tenMonHoc}) cho sinh viên ${maSinhVien}. Lý do: ${lyDoXuLy}`,
        `Xác nhận hủy đăng ký lớp ${maLopHocPhan}`
      );

      return {
        maDangKy: existingReg.maDangKy,
        maLopHocPhan,
      };
    });

    const result = cancelTx();
    return res.status(200).json({
      message: 'Hủy đăng ký ngoài thời hạn thành công',
      ...result,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

module.exports = router;
