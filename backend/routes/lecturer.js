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
  parseStrictNumber,
  generateUniqueId,
  checkDeadlineWindow,
  getSystemWeightsAndThresholds,
  normalizeComponentKey,
  extractNormalizedComponents,
  calculateFinalGrade,
  classifyCourseGrade,
} = require('../utils/academicHelpers');

const router = express.Router();

// All /api/lecturer/* endpoints require an active GIANG_VIEN account with a valid GIANGVIEN profile
router.use(authenticateToken, requireRole('GIANG_VIEN'), (req, res, next) => {
  try {
    const maHoSo =
      req.user && typeof req.user.maHoSo === 'string' ? req.user.maHoSo.trim() : '';

    if (!maHoSo || req.user.loaiHoSo !== 'GIANGVIEN') {
      return res.status(404).json({ message: 'Không tìm thấy hồ sơ giảng viên' });
    }

    const lecturer = db
      .prepare('SELECT * FROM GIANGVIEN WHERE maGiangVien = ?')
      .get(maHoSo);

    if (!lecturer) {
      return res.status(404).json({ message: 'Không tìm thấy hồ sơ giảng viên' });
    }

    req.lecturer = lecturer;
    return next();
  } catch (err) {
    return next(err);
  }
});

function getOwnedClassOrThrow(maLopHocPhan, maGiangVien) {
  const lhp = db
    .prepare(
      `SELECT lhp.maLopHocPhan,
              lhp.maHocPhan,
              lhp.maGiangVien,
              lhp.siSoToiDa,
              lhp.siSoHienTai,
              lhp.trangThai,
              hp.maMonHoc,
              hp.maHocKy,
              hp.soTinChi,
              hp.trangThai AS trangThaiHocPhan,
              mh.tenMonHoc,
              mh.moTa AS moTaMonHoc,
              hk.tenHocKy,
              hk.namHoc,
              hk.ngayBatDau AS hocKyNgayBatDau,
              hk.ngayKetThuc AS hocKyNgayKetThuc
       FROM LOPHOCPHAN lhp
       JOIN HOCPHAN hp ON lhp.maHocPhan = hp.maHocPhan
       JOIN MONHOC mh ON hp.maMonHoc = mh.maMonHoc
       JOIN HOCKY hk ON hp.maHocKy = hk.maHocKy
       WHERE lhp.maLopHocPhan = ?`
    )
    .get(maLopHocPhan);

  if (!lhp) {
    throw new HttpError(404, 'Không tìm thấy lớp học phần');
  }

  if (lhp.maGiangVien !== maGiangVien) {
    throw new HttpError(403, 'Bạn không phụ trách lớp học phần này');
  }

  return lhp;
}

function parseGradeEntryComponents(entry) {
  const componentMap = new Map();

  function addComponent(rawKey, rawValue) {
    if (typeof rawKey !== 'string' || rawKey.trim() === '') {
      throw new HttpError(400, 'Thành phần điểm không hợp lệ');
    }
    const norm = normalizeComponentKey(rawKey);
    if (!norm) {
      throw new HttpError(400, `Thành phần điểm không hợp lệ: ${rawKey}`);
    }
    if (componentMap.has(norm.code)) {
      throw new HttpError(400, 'Bị trùng thành phần điểm trong dữ liệu gửi lên');
    }
    const num = parseStrictNumber(rawValue);
    if (num === null || num < 0.0 || num > 10.0) {
      throw new HttpError(400, 'Điểm thành phần phải nằm trong khoảng 0.0 đến 10.0');
    }
    componentMap.set(norm.code, {
      code: norm.code,
      dbName: norm.dbName,
      giaTri: num,
    });
  }

  function parseContainer(container) {
    if (Array.isArray(container)) {
      for (const item of container) {
        if (!item || typeof item !== 'object' || Array.isArray(item)) {
          throw new HttpError(400, 'Mục thành phần điểm không hợp lệ');
        }
        const rawKey =
          item.tenThanhPhan !== undefined
            ? item.tenThanhPhan
            : item.thanhPhan !== undefined
              ? item.thanhPhan
              : item.code;
        addComponent(rawKey, item.giaTri);
      }
      return;
    }

    if (container && typeof container === 'object') {
      for (const [key, val] of Object.entries(container)) {
        if (val === undefined) {
          continue;
        }
        addComponent(key, val);
      }
      return;
    }

    throw new HttpError(400, 'Cấu trúc thành phần điểm không hợp lệ');
  }

  if (entry.thanhPhan !== undefined) {
    parseContainer(entry.thanhPhan);
  }

  if (entry.diem !== undefined) {
    parseContainer(entry.diem);
  }

  if (entry.tenThanhPhan !== undefined || entry.giaTri !== undefined) {
    addComponent(entry.tenThanhPhan, entry.giaTri);
  }

  const reservedKeys = new Set([
    'maSinhVien',
    'thanhPhan',
    'diem',
    'tenThanhPhan',
    'giaTri',
  ]);

  for (const [key, val] of Object.entries(entry)) {
    if (reservedKeys.has(key) || val === undefined) {
      continue;
    }
    addComponent(key, val);
  }

  if (componentMap.size === 0) {
    throw new HttpError(400, 'Vui lòng cung cấp ít nhất một thành phần điểm (CC, GK hoặc CK)');
  }

  return Array.from(componentMap.values());
}

// 1. PUT /api/lecturer/profile (Q04)
router.put('/profile', requirePermission('Q04'), (req, res, next) => {
  try {
    const body = getBody(req);
    const maGiangVien = req.user.maHoSo.trim();

    const updatableStringFields = ['soDienThoai', 'email', 'hocVi', 'boMon', 'gioiTinh'];
    const updates = {};

    for (const field of updatableStringFields) {
      if (body[field] !== undefined) {
        if (typeof body[field] !== 'string' || body[field].trim() === '') {
          return res.status(400).json({ message: `Trường ${field} không hợp lệ` });
        }
        updates[field] = body[field].trim();
      }
    }

    if (body.ngaySinh !== undefined) {
      const parsedDate = parseStrictCalendarDate(body.ngaySinh);
      if (!parsedDate) {
        return res
          .status(400)
          .json({ message: 'Ngày sinh không hợp lệ (định dạng YYYY-MM-DD)' });
      }
      updates.ngaySinh = parsedDate;
    }

    const keys = Object.keys(updates);
    if (keys.length === 0) {
      return res.status(400).json({ message: 'Vui lòng cung cấp thông tin cần cập nhật' });
    }

    const updateProfileTx = db.transaction(() => {
      const setClauses = keys.map((k) => `${k} = ?`).join(', ');
      const values = keys.map((k) => updates[k]);
      values.push(maGiangVien);

      const info = db
        .prepare(`UPDATE GIANGVIEN SET ${setClauses} WHERE maGiangVien = ?`)
        .run(...values);

      if (info.changes !== 1) {
        throw new HttpError(404, 'Không tìm thấy hồ sơ giảng viên');
      }

      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'CAP_NHAT_HO_SO',
        doiTuong: maGiangVien,
        noiDung: `Giảng viên ${maGiangVien} cập nhật hồ sơ (${keys.join(', ')})`,
      });

      return db
        .prepare('SELECT * FROM GIANGVIEN WHERE maGiangVien = ?')
        .get(maGiangVien);
    });

    const hoSo = updateProfileTx();
    return res.status(200).json({
      message: 'Cập nhật hồ sơ giảng viên thành công',
      hoSo,
    });
  } catch (err) {
    if (err instanceof HttpError) {
      return res.status(err.status).json({ message: err.message });
    }
    return next(err);
  }
});

// 2. GET /api/lecturer/classes (Q16)
router.get('/classes', requirePermission('Q16'), (req, res, next) => {
  try {
    const maGiangVien = req.user.maHoSo.trim();
    const rawMaHocKy = req.query ? req.query.maHocKy : undefined;

    let maHocKyFilter = null;
    if (rawMaHocKy !== undefined && rawMaHocKy !== '') {
      if (typeof rawMaHocKy !== 'string') {
        return res.status(400).json({ message: 'Tham số maHocKy không hợp lệ' });
      }
      maHocKyFilter = rawMaHocKy.trim();
    }

    let sql = `
      SELECT lhp.maLopHocPhan,
             lhp.maHocPhan,
             lhp.maGiangVien,
             lhp.siSoToiDa,
             lhp.siSoHienTai,
             lhp.trangThai,
             hp.maMonHoc,
             hp.maHocKy,
             hp.soTinChi,
             hp.trangThai AS trangThaiHocPhan,
             mh.tenMonHoc,
             mh.moTa AS moTaMonHoc,
             hk.tenHocKy,
             hk.namHoc,
             hk.ngayBatDau AS hocKyNgayBatDau,
             hk.ngayKetThuc AS hocKyNgayKetThuc
      FROM LOPHOCPHAN lhp
      JOIN HOCPHAN hp ON lhp.maHocPhan = hp.maHocPhan
      JOIN MONHOC mh ON hp.maMonHoc = mh.maMonHoc
      JOIN HOCKY hk ON hp.maHocKy = hk.maHocKy
      WHERE lhp.maGiangVien = ?
    `;
    const params = [maGiangVien];

    if (maHocKyFilter) {
      sql += ' AND hp.maHocKy = ?';
      params.push(maHocKyFilter);
    }

    sql += ' ORDER BY hk.ngayBatDau DESC, mh.maMonHoc ASC, lhp.maLopHocPhan ASC';

    const rows = db.prepare(sql).all(...params);

    const scheduleStmt = db.prepare(
      `SELECT lh.maLichHoc,
              lh.maLopHocPhan,
              lh.maPhongHoc,
              ph.tenPhong,
              lh.thu,
              lh.tietBatDau,
              lh.tietKetThuc,
              lh.ngayBatDau,
              lh.ngayKetThuc
       FROM LICHHOC lh
       JOIN PHONGHOC ph ON lh.maPhongHoc = ph.maPhongHoc
       WHERE lh.maLopHocPhan = ?
       ORDER BY lh.thu ASC, lh.tietBatDau ASC, lh.maLichHoc ASC`
    );

    const classes = rows.map((row) => ({
      ...row,
      lichHoc: scheduleStmt.all(row.maLopHocPhan),
    }));

    return res.status(200).json({ classes });
  } catch (err) {
    return next(err);
  }
});

// 3. GET /api/lecturer/classes/:maLopHocPhan/students (Q17)
router.get('/classes/:maLopHocPhan/students', requirePermission('Q17'), (req, res, next) => {
  try {
    const maGiangVien = req.user.maHoSo.trim();
    const maLopHocPhan =
      typeof req.params.maLopHocPhan === 'string' ? req.params.maLopHocPhan.trim() : '';

    if (!maLopHocPhan) {
      return res.status(400).json({ message: 'Mã lớp học phần không hợp lệ' });
    }

    const lopHocPhan = getOwnedClassOrThrow(maLopHocPhan, maGiangVien);

    const students = db
      .prepare(
        `SELECT dk.maDangKy,
                dk.maSinhVien,
                dk.ngayDangKy,
                dk.trangThai,
                dk.hinhThuc,
                sv.hoTen,
                sv.ngaySinh,
                sv.gioiTinh,
                sv.email,
                sv.soDienThoai,
                sv.lopSinhHoat
         FROM DANGKY dk
         JOIN SINHVIEN sv ON dk.maSinhVien = sv.maSinhVien
         WHERE dk.maLopHocPhan = ?
           AND dk.trangThai = 'ConHieuLuc'
         ORDER BY sv.maSinhVien ASC`
      )
      .all(maLopHocPhan);

    return res.status(200).json({
      lopHocPhan,
      students,
    });
  } catch (err) {
    if (err instanceof HttpError) {
      return res.status(err.status).json({ message: err.message });
    }
    return next(err);
  }
});

// 4. GET /api/lecturer/schedule (Q18)
router.get('/schedule', requirePermission('Q18'), (req, res, next) => {
  try {
    const maGiangVien = req.user.maHoSo.trim();
    const rawMaHocKy = req.query ? req.query.maHocKy : undefined;

    let maHocKyFilter = null;
    if (rawMaHocKy !== undefined && rawMaHocKy !== '') {
      if (typeof rawMaHocKy !== 'string') {
        return res.status(400).json({ message: 'Tham số maHocKy không hợp lệ' });
      }
      maHocKyFilter = rawMaHocKy.trim();
    }

    let sql = `
      SELECT lh.maLichHoc,
             lh.maLopHocPhan,
             lh.maPhongHoc,
             lh.thu,
             lh.tietBatDau,
             lh.tietKetThuc,
             lh.ngayBatDau,
             lh.ngayKetThuc,
             ph.tenPhong,
             ph.sucChua,
             ph.tinhTrang AS tinhTrangPhong,
             lhp.maHocPhan,
             lhp.siSoHienTai,
             lhp.siSoToiDa,
             lhp.trangThai AS trangThaiLop,
             hp.maMonHoc,
             hp.maHocKy,
             hp.soTinChi,
             mh.tenMonHoc,
             hk.tenHocKy,
             hk.namHoc
      FROM LICHHOC lh
      JOIN LOPHOCPHAN lhp ON lh.maLopHocPhan = lhp.maLopHocPhan
      JOIN HOCPHAN hp ON lhp.maHocPhan = hp.maHocPhan
      JOIN MONHOC mh ON hp.maMonHoc = mh.maMonHoc
      JOIN HOCKY hk ON hp.maHocKy = hk.maHocKy
      JOIN PHONGHOC ph ON lh.maPhongHoc = ph.maPhongHoc
      WHERE lhp.maGiangVien = ?
    `;
    const params = [maGiangVien];

    if (maHocKyFilter) {
      sql += ' AND hp.maHocKy = ?';
      params.push(maHocKyFilter);
    }

    sql += ' ORDER BY hk.ngayBatDau DESC, lh.thu ASC, lh.tietBatDau ASC, lh.maLichHoc ASC';

    const schedule = db.prepare(sql).all(...params);
    return res.status(200).json({ schedule });
  } catch (err) {
    return next(err);
  }
});

// 5. GET /api/lecturer/exam-supervision (Q21)
router.get('/exam-supervision', requirePermission('Q21'), (req, res, next) => {
  try {
    const maGiangVien = req.user.maHoSo.trim();
    const rawMaHocKy = req.query ? req.query.maHocKy : undefined;

    let maHocKyFilter = null;
    if (rawMaHocKy !== undefined && rawMaHocKy !== '') {
      if (typeof rawMaHocKy !== 'string') {
        return res.status(400).json({ message: 'Tham số maHocKy không hợp lệ' });
      }
      maHocKyFilter = rawMaHocKy.trim();
    }

    let sql = `
      SELECT pc.maPhanCong,
             pc.maLichThi,
             pc.maGiangVien,
             pc.nhiemVu,
             lt.maHocPhan,
             lt.maPhongHoc,
             lt.ngayThi,
             lt.gioBatDau,
             lt.thoiLuong,
             lt.hinhThucThi,
             lt.daCongBo,
             ph.tenPhong,
             ph.sucChua,
             hp.maMonHoc,
             hp.maHocKy,
             hp.soTinChi,
             mh.tenMonHoc,
             hk.tenHocKy,
             hk.namHoc
      FROM PHANCONGCOITHI pc
      JOIN LICHTHI lt ON pc.maLichThi = lt.maLichThi
      JOIN HOCPHAN hp ON lt.maHocPhan = hp.maHocPhan
      JOIN MONHOC mh ON hp.maMonHoc = mh.maMonHoc
      JOIN HOCKY hk ON hp.maHocKy = hk.maHocKy
      JOIN PHONGHOC ph ON lt.maPhongHoc = ph.maPhongHoc
      WHERE pc.maGiangVien = ?
    `;
    const params = [maGiangVien];

    if (maHocKyFilter) {
      sql += ' AND hp.maHocKy = ?';
      params.push(maHocKyFilter);
    }

    sql += ' ORDER BY lt.ngayThi ASC, lt.gioBatDau ASC, lt.maLichThi ASC';

    const supervisions = db.prepare(sql).all(...params);
    return res.status(200).json({ supervisions });
  } catch (err) {
    return next(err);
  }
});

// 6. GET /api/lecturer/classes/:maLopHocPhan/grades (Q19)
router.get('/classes/:maLopHocPhan/grades', requirePermission('Q19'), (req, res, next) => {
  try {
    const maGiangVien = req.user.maHoSo.trim();
    const maLopHocPhan =
      typeof req.params.maLopHocPhan === 'string' ? req.params.maLopHocPhan.trim() : '';

    if (!maLopHocPhan) {
      return res.status(400).json({ message: 'Mã lớp học phần không hợp lệ' });
    }

    const lopHocPhan = getOwnedClassOrThrow(maLopHocPhan, maGiangVien);
    const nhapDiemWindow = checkDeadlineWindow(db, lopHocPhan.maHocKy, 'NhapDiem');
    const { minPassScore } = getSystemWeightsAndThresholds(db);

    const rows = db
      .prepare(
        `SELECT dk.maDangKy,
                dk.maSinhVien,
                sv.hoTen,
                sv.lopSinhHoat,
                d.maDiem,
                d.diemTongKet,
                d.ngayCapNhat
         FROM DANGKY dk
         JOIN SINHVIEN sv ON dk.maSinhVien = sv.maSinhVien
         LEFT JOIN DIEM d ON d.maDangKy = dk.maDangKy
         WHERE dk.maLopHocPhan = ?
           AND dk.trangThai = 'ConHieuLuc'
         ORDER BY sv.maSinhVien ASC`
      )
      .all(maLopHocPhan);

    const compStmt = db.prepare(
      `SELECT maDiemThanhPhan, maDiem, tenThanhPhan, giaTri
       FROM DIEMTHANHPHAN
       WHERE maDiem = ?
       ORDER BY maDiemThanhPhan ASC`
    );

    const grades = rows.map((row) => {
      const compRows = row.maDiem ? compStmt.all(row.maDiem) : [];
      const { CC, GK, CK, items } = extractNormalizedComponents(compRows);
      const diemTongKet =
        row.diemTongKet !== null && row.diemTongKet !== undefined
          ? Number(row.diemTongKet)
          : null;
      const trangThai = classifyCourseGrade(GK, diemTongKet, minPassScore);

      return {
        maDangKy: row.maDangKy,
        maSinhVien: row.maSinhVien,
        hoTen: row.hoTen,
        lopSinhHoat: row.lopSinhHoat,
        maDiem: row.maDiem || null,
        thanhPhan: { CC, GK, CK },
        chiTietThanhPhan: items,
        diemTongKet,
        trangThai,
        ngayCapNhat: row.ngayCapNhat || null,
      };
    });

    return res.status(200).json({
      lopHocPhan,
      nhapDiemWindow,
      grades,
    });
  } catch (err) {
    if (err instanceof HttpError) {
      return res.status(err.status).json({ message: err.message });
    }
    return next(err);
  }
});

// 7. POST /api/lecturer/classes/:maLopHocPhan/grades (Q19 - Sequence 03)
router.post('/classes/:maLopHocPhan/grades', requirePermission('Q19'), (req, res, next) => {
  try {
    const maGiangVien = req.user.maHoSo.trim();
    const maLopHocPhan =
      typeof req.params.maLopHocPhan === 'string' ? req.params.maLopHocPhan.trim() : '';

    if (!maLopHocPhan) {
      return res.status(400).json({ message: 'Mã lớp học phần không hợp lệ' });
    }

    // Step 1 & 2: Lookup LOPHOCPHAN + HOCPHAN (404) & verify ownership (403)
    const lhp = getOwnedClassOrThrow(maLopHocPhan, maGiangVien);

    // Step 3: Check THOIHANHOCKY(lhp.maHocKy, 'NhapDiem')
    const nhapDiemWindow = checkDeadlineWindow(db, lhp.maHocKy, 'NhapDiem');
    if (!nhapDiemWindow.configured || !nhapDiemWindow.isOpen) {
      return res.status(400).json({ message: 'Đã hết hoặc chưa đến thời hạn nhập điểm' });
    }

    // Step 4: Parse single entry or batch { grades: [...] }
    const body = getBody(req);
    let rawEntries;

    if (body.grades !== undefined) {
      if (!Array.isArray(body.grades) || body.grades.length === 0) {
        return res.status(400).json({ message: 'Danh sách điểm gửi lên không được rỗng' });
      }
      rawEntries = body.grades;
    } else {
      if (Object.keys(body).length === 0) {
        return res.status(400).json({ message: 'Dữ liệu điểm gửi lên không được rỗng' });
      }
      rawEntries = [body];
    }

    // Step 5: Validate every entry
    const selectRegistrationStmt = db.prepare(
      `SELECT maDangKy, maSinhVien, maLopHocPhan, trangThai
       FROM DANGKY
       WHERE maSinhVien = ?
         AND maLopHocPhan = ?
         AND trangThai = 'ConHieuLuc'`
    );

    const validatedEntries = [];
    const seenStudents = new Set();

    for (const rawEntry of rawEntries) {
      if (!rawEntry || typeof rawEntry !== 'object' || Array.isArray(rawEntry)) {
        return res.status(400).json({ message: 'Mục điểm sinh viên không hợp lệ' });
      }

      if (typeof rawEntry.maSinhVien !== 'string' || rawEntry.maSinhVien.trim() === '') {
        return res.status(400).json({ message: 'Vui lòng cung cấp maSinhVien hợp lệ' });
      }

      const maSinhVien = rawEntry.maSinhVien.trim();
      if (seenStudents.has(maSinhVien)) {
        return res.status(400).json({
          message: `Bị trùng mã sinh viên ${maSinhVien} trong danh sách gửi lên`,
        });
      }
      seenStudents.add(maSinhVien);

      const registration = selectRegistrationStmt.get(maSinhVien, maLopHocPhan);
      if (!registration) {
        return res.status(404).json({
          message: 'Sinh viên không có đăng ký còn hiệu lực trong lớp',
        });
      }

      const components = parseGradeEntryComponents(rawEntry);

      validatedEntries.push({
        maSinhVien,
        maDangKy: registration.maDangKy,
        components,
      });
    }

    // Step 6: Execute all upserts, final grade calculations, and audit logs in 1 SQLite transaction
    const selectDiemByDangKyStmt = db.prepare(
      'SELECT maDiem, maDangKy, diemTongKet, ngayCapNhat FROM DIEM WHERE maDangKy = ?'
    );
    const selectDiemByIdStmt = db.prepare(
      'SELECT maDiem, maDangKy, diemTongKet, ngayCapNhat FROM DIEM WHERE maDiem = ?'
    );
    const insertDiemStmt = db.prepare(
      `INSERT INTO DIEM (maDiem, maDangKy, diemTongKet, ngayCapNhat)
       VALUES (?, ?, NULL, CURRENT_TIMESTAMP)`
    );
    const updateDiemTongKetStmt = db.prepare(
      `UPDATE DIEM
       SET diemTongKet = ?,
           ngayCapNhat = CURRENT_TIMESTAMP
       WHERE maDiem = ?`
    );
    const selectComponentsStmt = db.prepare(
      `SELECT maDiemThanhPhan, maDiem, tenThanhPhan, giaTri
       FROM DIEMTHANHPHAN
       WHERE maDiem = ?
       ORDER BY maDiemThanhPhan ASC`
    );
    const insertComponentStmt = db.prepare(
      `INSERT INTO DIEMTHANHPHAN (maDiemThanhPhan, maDiem, tenThanhPhan, giaTri)
       VALUES (?, ?, ?, ?)`
    );
    const updateComponentValueStmt = db.prepare(
      `UPDATE DIEMTHANHPHAN
       SET giaTri = ?
       WHERE maDiemThanhPhan = ?`
    );
    const normalizeAndUpdateComponentStmt = db.prepare(
      `UPDATE DIEMTHANHPHAN
       SET tenThanhPhan = ?,
           giaTri = ?
       WHERE maDiemThanhPhan = ?`
    );
    const deleteComponentStmt = db.prepare(
      'DELETE FROM DIEMTHANHPHAN WHERE maDiemThanhPhan = ?'
    );

    const saveGradesTx = db.transaction(() => {
      const weights = getSystemWeightsAndThresholds(db);
      const results = [];

      for (const entry of validatedEntries) {
        const activeReg = selectRegistrationStmt.get(entry.maSinhVien, maLopHocPhan);
        if (!activeReg) {
          throw new HttpError(404, 'Sinh viên không có đăng ký còn hiệu lực trong lớp');
        }

        const existingDiem = selectDiemByDangKyStmt.get(activeReg.maDangKy);
        let isNew = false;
        let diemCu = null;
        let maDiem;

        if (!existingDiem) {
          isNew = true;
          diemCu = null;
          maDiem = generateUniqueId(db, 'DIEM', 'maDiem', 'DIEM');
          insertDiemStmt.run(maDiem, activeReg.maDangKy);
        } else {
          isNew = false;
          maDiem = existingDiem.maDiem;
          diemCu =
            existingDiem.diemTongKet !== null && existingDiem.diemTongKet !== undefined
              ? Number(existingDiem.diemTongKet)
              : null;
        }

        const existingCompRows = selectComponentsStmt.all(maDiem);

        for (const comp of entry.components) {
          const matchingRows = existingCompRows.filter((row) => {
            const norm = normalizeComponentKey(row.tenThanhPhan);
            return norm && norm.code === comp.code;
          });

          if (matchingRows.length === 0) {
            const maDiemThanhPhan = generateUniqueId(
              db,
              'DIEMTHANHPHAN',
              'maDiemThanhPhan',
              'DTP'
            );
            insertComponentStmt.run(maDiemThanhPhan, maDiem, comp.dbName, comp.giaTri);
          } else {
            const canonicalRow = matchingRows.find((r) => r.tenThanhPhan === comp.dbName);
            const targetRow = canonicalRow || matchingRows[0];

            if (targetRow.tenThanhPhan === comp.dbName) {
              updateComponentValueStmt.run(comp.giaTri, targetRow.maDiemThanhPhan);
            } else {
              normalizeAndUpdateComponentStmt.run(
                comp.dbName,
                comp.giaTri,
                targetRow.maDiemThanhPhan
              );
            }

            // Clean up any duplicate legacy rows for the same component code
            for (const row of matchingRows) {
              if (row.maDiemThanhPhan !== targetRow.maDiemThanhPhan) {
                deleteComponentStmt.run(row.maDiemThanhPhan);
              }
            }
          }
        }

        const updatedCompRows = selectComponentsStmt.all(maDiem);
        const { CC, GK, CK, items } = extractNormalizedComponents(updatedCompRows);
        const diemMoi = calculateFinalGrade(CC, GK, CK, weights);

        updateDiemTongKetStmt.run(diemMoi, maDiem);
        const savedDiem = selectDiemByIdStmt.get(maDiem);
        const trangThai = classifyCourseGrade(GK, diemMoi, weights.minPassScore);

        ghiNhatKy(db, {
          maNguoiThucHien: req.user.maTaiKhoan,
          tenDangNhap: req.user.tenDangNhap,
          hanhDong: isNew ? 'NhapDiem' : 'CapNhatDiem',
          doiTuong: `${maLopHocPhan}:${entry.maSinhVien}`,
          noiDung: `${isNew ? 'NhapDiem' : 'CapNhatDiem'} cho ${entry.maSinhVien} lớp ${maLopHocPhan}: diemCu=${diemCu ?? 'null'} -> diemMoi=${diemMoi ?? 'null'} (CC=${CC ?? 'null'}, GK=${GK ?? 'null'}, CK=${CK ?? 'null'})`,
        });

        results.push({
          maSinhVien: entry.maSinhVien,
          maDangKy: activeReg.maDangKy,
          maDiem,
          hanhDong: isNew ? 'NhapDiem' : 'CapNhatDiem',
          diemCu,
          diemMoi,
          thanhPhan: { CC, GK, CK },
          chiTietThanhPhan: items,
          diemTongKet: diemMoi,
          trangThai,
          ngayCapNhat: savedDiem ? savedDiem.ngayCapNhat : null,
        });
      }

      return results;
    });

    const results = saveGradesTx();
    return res.status(200).json({
      message: 'Lưu điểm thành công',
      results,
    });
  } catch (err) {
    if (err instanceof HttpError) {
      return res.status(err.status).json({ message: err.message });
    }
    return next(err);
  }
});

module.exports = router;
