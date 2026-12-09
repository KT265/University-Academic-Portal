const express = require('express');
const db = require('../database/db');
const {
  authenticateToken,
  requireRole,
  requirePermission,
  ghiNhatKy,
} = require('../middleware/auth');
const {
  HttpError,
  getBody,
  parseStrictCalendarDate,
  generateUniqueId,
  getCurrentSemester,
  checkDeadlineWindow,
  checkPrerequisites,
  checkStudentScheduleConflict,
  getStudentGradeReport,
  syncAndSummarizeTuition,
} = require('../utils/academicHelpers');

const router = express.Router();

// All /api/student/* endpoints require an active SINH_VIEN account with a linked SINHVIEN profile
router.use(authenticateToken, requireRole('SINH_VIEN'), (req, res, next) => {
  try {
    if (
      !req.user ||
      req.user.loaiHoSo !== 'SINHVIEN' ||
      typeof req.user.maHoSo !== 'string' ||
      req.user.maHoSo.trim() === ''
    ) {
      return res.status(404).json({ message: 'Không tìm thấy hồ sơ sinh viên' });
    }

    const maSinhVien = req.user.maHoSo.trim();
    const student = db
      .prepare('SELECT * FROM SINHVIEN WHERE maSinhVien = ?')
      .get(maSinhVien);

    if (!student) {
      return res.status(404).json({ message: 'Không tìm thấy hồ sơ sinh viên' });
    }

    req.studentProfile = student;
    return next();
  } catch (err) {
    return next(err);
  }
});

function handleRouteError(err, res, next) {
  if (err instanceof HttpError) {
    const payload = { message: err.message };
    if (err.extra && typeof err.extra === 'object') {
      Object.assign(payload, err.extra);
    }
    return res.status(err.status).json(payload);
  }
  return next(err);
}

// 1. PUT /api/student/profile (Q04)
router.put('/profile', requirePermission('Q04'), (req, res, next) => {
  try {
    const body = getBody(req);
    const maSinhVien = req.studentProfile.maSinhVien;

    const updates = [];
    const params = [];

    const stringFields = [
      { key: 'soDienThoai', label: 'Số điện thoại' },
      { key: 'email', label: 'Email' },
      { key: 'diaChi', label: 'Địa chỉ' },
      { key: 'gioiTinh', label: 'Giới tính' },
    ];

    for (const field of stringFields) {
      if (Object.hasOwn(body, field.key) && body[field.key] !== undefined) {
        const val = body[field.key];
        if (typeof val !== 'string' || val.trim() === '') {
          return res.status(400).json({ message: `${field.label} không hợp lệ` });
        }
        updates.push(`${field.key} = ?`);
        params.push(val.trim());
      }
    }

    if (Object.hasOwn(body, 'ngaySinh') && body.ngaySinh !== undefined) {
      const parsedDate = parseStrictCalendarDate(body.ngaySinh);
      if (!parsedDate) {
        return res.status(400).json({ message: 'Ngày sinh không hợp lệ (định dạng YYYY-MM-DD)' });
      }
      updates.push('ngaySinh = ?');
      params.push(parsedDate);
    }

    if (updates.length === 0) {
      return res.status(400).json({ message: 'Vui lòng cung cấp thông tin hợp lệ cần cập nhật' });
    }

    const updateProfileTx = db.transaction(() => {
      db.prepare(
        `UPDATE SINHVIEN
         SET ${updates.join(', ')}
         WHERE maSinhVien = ?`
      ).run(...params, maSinhVien);

      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'CAP_NHAT_HO_SO',
        doiTuong: maSinhVien,
        noiDung: `Sinh viên ${maSinhVien} cập nhật thông tin hồ sơ cá nhân`,
      });

      return db.prepare('SELECT * FROM SINHVIEN WHERE maSinhVien = ?').get(maSinhVien);
    });

    const hoSo = updateProfileTx();
    return res.status(200).json({
      message: 'Cập nhật hồ sơ sinh viên thành công',
      hoSo,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// 2. GET /api/student/courses (Q08)
router.get('/courses', requirePermission('Q08'), (req, res, next) => {
  try {
    const maSinhVien = req.studentProfile.maSinhVien;
    const rawMaHocKy = req.query && req.query.maHocKy;
    const rawSearch = req.query && req.query.search;

    let hocKy = null;
    if (typeof rawMaHocKy === 'string' && rawMaHocKy.trim() !== '') {
      hocKy = db
        .prepare('SELECT * FROM HOCKY WHERE maHocKy = ?')
        .get(rawMaHocKy.trim());
      if (!hocKy) {
        return res.status(404).json({ message: 'Không tìm thấy học kỳ' });
      }
    } else {
      hocKy = getCurrentSemester(db);
      if (!hocKy) {
        return res.status(404).json({ message: 'Không tìm thấy học kỳ hiện tại' });
      }
    }

    const thoiHanDangKy = checkDeadlineWindow(db, hocKy.maHocKy, 'DangKyHocPhan');

    let sections = db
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
                gv.hoTen AS tenGiangVien,
                gv.hocVi AS hocViGiangVien
         FROM LOPHOCPHAN lhp
         JOIN HOCPHAN hp ON lhp.maHocPhan = hp.maHocPhan
         JOIN MONHOC mh ON hp.maMonHoc = mh.maMonHoc
         LEFT JOIN GIANGVIEN gv ON lhp.maGiangVien = gv.maGiangVien
         WHERE hp.maHocKy = ?
           AND hp.trangThai != 'DaKetThuc'
           AND lhp.trangThai != 'DaKetThuc'
         ORDER BY mh.maMonHoc ASC, lhp.maLopHocPhan ASC`
      )
      .all(hocKy.maHocKy);

    if (typeof rawSearch === 'string' && rawSearch.trim() !== '') {
      const keyword = rawSearch.trim().toLowerCase();
      sections = sections.filter(
        (sec) =>
          String(sec.maMonHoc || '').toLowerCase().includes(keyword) ||
          String(sec.tenMonHoc || '').toLowerCase().includes(keyword)
      );
    }

    const activeEnrollments = db
      .prepare(
        `SELECT maLopHocPhan
         FROM DANGKY
         WHERE maSinhVien = ? AND trangThai = 'ConHieuLuc'`
      )
      .all(maSinhVien);
    const activeSectionSet = new Set(activeEnrollments.map((r) => r.maLopHocPhan));

    const scheduleStmt = db.prepare(
      `SELECT lh.maLichHoc,
              lh.maLopHocPhan,
              lh.maPhongHoc,
              lh.thu,
              lh.tietBatDau,
              lh.tietKetThuc,
              lh.ngayBatDau,
              lh.ngayKetThuc,
              ph.tenPhong,
              ph.sucChua,
              ph.tinhTrang AS tinhTrangPhong
       FROM LICHHOC lh
       JOIN PHONGHOC ph ON lh.maPhongHoc = ph.maPhongHoc
       WHERE lh.maLopHocPhan = ?
       ORDER BY lh.thu ASC, lh.tietBatDau ASC`
    );

    const prereqCache = new Map();

    const courses = sections.map((sec) => {
      const lichHoc = scheduleStmt.all(sec.maLopHocPhan);
      const daDangKy = activeSectionSet.has(sec.maLopHocPhan);

      let prereqInfo = prereqCache.get(sec.maMonHoc);
      if (!prereqInfo) {
        prereqInfo = checkPrerequisites(db, maSinhVien, sec.maMonHoc);
        prereqCache.set(sec.maMonHoc, prereqInfo);
      }

      const datTienQuyet = prereqInfo.satisfied;
      const monTienQuyetConThieu = prereqInfo.missing;
      const conCho = Number(sec.siSoHienTai) < Number(sec.siSoToiDa);

      const conflictInfo = checkStudentScheduleConflict(
        db,
        maSinhVien,
        sec.maLopHocPhan,
        hocKy.maHocKy
      );
      const trungLich = conflictInfo.hasConflict;
      const lichTrung = conflictInfo.conflicts;

      const coTheDangKy = !daDangKy && datTienQuyet && conCho && !trungLich;

      return {
        maLopHocPhan: sec.maLopHocPhan,
        maHocPhan: sec.maHocPhan,
        maMonHoc: sec.maMonHoc,
        tenMonHoc: sec.tenMonHoc,
        moTaMonHoc: sec.moTaMonHoc,
        maHocKy: sec.maHocKy,
        soTinChi: Number(sec.soTinChi),
        maGiangVien: sec.maGiangVien,
        tenGiangVien: sec.tenGiangVien || null,
        hocViGiangVien: sec.hocViGiangVien || null,
        siSoToiDa: Number(sec.siSoToiDa),
        siSoHienTai: Number(sec.siSoHienTai),
        trangThai: sec.trangThai,
        lichHoc,
        daDangKy,
        datTienQuyet,
        monTienQuyetConThieu,
        conCho,
        trungLich,
        lichTrung,
        coTheDangKy,
      };
    });

    return res.status(200).json({
      hocKy,
      thoiHanDangKy,
      courses,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// 3. POST /api/student/registrations (Q09 - Sequence 01A)
router.post('/registrations', requirePermission('Q09'), (req, res, next) => {
  try {
    const body = getBody(req);
    const maSinhVien = req.studentProfile.maSinhVien;

    if (typeof body.maLopHocPhan !== 'string' || body.maLopHocPhan.trim() === '') {
      return res.status(400).json({ message: 'Vui lòng cung cấp maLopHocPhan hợp lệ' });
    }
    const maLopHocPhan = body.maLopHocPhan.trim();

    // Step 1: Current semester, DangKyHocPhan deadline window, section existence & semester match
    const currentSemester = getCurrentSemester(db);
    if (!currentSemester) {
      return res.status(400).json({ message: 'Hiện tại không có học kỳ đang diễn ra' });
    }

    const deadlineCheck = checkDeadlineWindow(db, currentSemester.maHocKy, 'DangKyHocPhan');
    if (!deadlineCheck.configured || !deadlineCheck.isOpen) {
      return res.status(400).json({ message: 'Ngoài thời hạn đăng ký học phần' });
    }

    const section = db
      .prepare(
        `SELECT lhp.*, hp.maMonHoc, hp.maHocKy, hp.soTinChi, hp.trangThai AS trangThaiHocPhan, mh.tenMonHoc
         FROM LOPHOCPHAN lhp
         JOIN HOCPHAN hp ON lhp.maHocPhan = hp.maHocPhan
         JOIN MONHOC mh ON hp.maMonHoc = mh.maMonHoc
         WHERE lhp.maLopHocPhan = ?`
      )
      .get(maLopHocPhan);

    if (!section) {
      return res.status(404).json({ message: 'Không tìm thấy lớp học phần' });
    }

    if (section.maHocKy !== currentSemester.maHocKy) {
      return res.status(400).json({ message: 'Lớp học phần không thuộc học kỳ hiện tại' });
    }

    // Step 2: Check duplicate active registration
    const existingReg = db
      .prepare(
        `SELECT *
         FROM DANGKY
         WHERE maSinhVien = ? AND maLopHocPhan = ?`
      )
      .get(maSinhVien, maLopHocPhan);

    if (existingReg && existingReg.trangThai === 'ConHieuLuc') {
      return res.status(409).json({ message: 'Bạn đã đăng ký lớp học phần này' });
    }

    // Step 3: Check prerequisites
    const prereqCheck = checkPrerequisites(db, maSinhVien, section.maMonHoc);
    if (!prereqCheck.satisfied) {
      const missingText = prereqCheck.missing
        .map((m) => `${m.maMonTienQuyet} (${m.tenMonHoc})`)
        .join(', ');
      return res.status(400).json({
        message: `Sinh viên chưa đạt môn học tiên quyết: ${missingText}`,
        missingPrerequisites: prereqCheck.missing,
      });
    }

    // Step 4: Check capacity
    if (Number(section.siSoHienTai) >= Number(section.siSoToiDa)) {
      return res.status(409).json({ message: 'Lớp học phần đã đủ sĩ số' });
    }

    // Step 5: Check schedule conflict in current semester
    const conflictCheck = checkStudentScheduleConflict(
      db,
      maSinhVien,
      maLopHocPhan,
      currentSemester.maHocKy
    );
    if (conflictCheck.hasConflict) {
      return res.status(409).json({
        message: 'Trùng lịch học với lớp học phần đã đăng ký',
        conflicts: conflictCheck.conflicts,
      });
    }

    // Step 6: Atomic SQLite transaction
    const registerTx = db.transaction(() => {
      const freshSection = db
        .prepare('SELECT * FROM LOPHOCPHAN WHERE maLopHocPhan = ?')
        .get(maLopHocPhan);
      if (!freshSection) {
        throw new HttpError(404, 'Không tìm thấy lớp học phần');
      }
      if (Number(freshSection.siSoHienTai) >= Number(freshSection.siSoToiDa)) {
        throw new HttpError(409, 'Lớp học phần đã đủ sĩ số');
      }

      const freshReg = db
        .prepare('SELECT * FROM DANGKY WHERE maSinhVien = ? AND maLopHocPhan = ?')
        .get(maSinhVien, maLopHocPhan);

      if (freshReg && freshReg.trangThai === 'ConHieuLuc') {
        throw new HttpError(409, 'Bạn đã đăng ký lớp học phần này');
      }

      let maDangKy;
      if (!freshReg) {
        maDangKy = generateUniqueId(db, 'DANGKY', 'maDangKy', 'DK');
        db.prepare(
          `INSERT INTO DANGKY (
             maDangKy, maSinhVien, maLopHocPhan, trangThai, hinhThuc, lyDoXuLy, maNhanVienXuLy
           ) VALUES (?, ?, ?, 'ConHieuLuc', 'TuDangKy', NULL, NULL)`
        ).run(maDangKy, maSinhVien, maLopHocPhan);
      } else {
        maDangKy = freshReg.maDangKy;
        const reactivateResult = db
          .prepare(
            `UPDATE DANGKY
             SET trangThai = 'ConHieuLuc',
                 hinhThuc = 'TuDangKy',
                 lyDoXuLy = NULL,
                 maNhanVienXuLy = NULL,
                 ngayDangKy = CURRENT_TIMESTAMP
             WHERE maDangKy = ? AND trangThai = 'DaHuy'`
          )
          .run(maDangKy);
        if (reactivateResult.changes !== 1) {
          throw new HttpError(409, 'Bạn đã đăng ký lớp học phần này');
        }
      }

      const capUpdate = db
        .prepare(
          `UPDATE LOPHOCPHAN
           SET siSoHienTai = siSoHienTai + 1,
               trangThai = CASE
                 WHEN siSoHienTai + 1 >= siSoToiDa THEN 'DaDay'
                 ELSE trangThai
               END
           WHERE maLopHocPhan = ? AND siSoHienTai < siSoToiDa`
        )
        .run(maLopHocPhan);

      if (capUpdate.changes !== 1) {
        throw new HttpError(409, 'Lớp học phần đã đủ sĩ số');
      }

      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'DANG_KY_HOC_PHAN',
        doiTuong: maLopHocPhan,
        noiDung: `Sinh viên ${maSinhVien} đăng ký lớp học phần ${maLopHocPhan} (${section.maMonHoc} - ${section.tenMonHoc})`,
      });

      return db
        .prepare(
          `SELECT dk.*,
                  lhp.maHocPhan,
                  lhp.siSoHienTai,
                  lhp.siSoToiDa,
                  lhp.trangThai AS trangThaiLop,
                  hp.maMonHoc,
                  hp.maHocKy,
                  hp.soTinChi,
                  mh.tenMonHoc
           FROM DANGKY dk
           JOIN LOPHOCPHAN lhp ON dk.maLopHocPhan = lhp.maLopHocPhan
           JOIN HOCPHAN hp ON lhp.maHocPhan = hp.maHocPhan
           JOIN MONHOC mh ON hp.maMonHoc = mh.maMonHoc
           WHERE dk.maDangKy = ?`
        )
        .get(maDangKy);
    });

    const registration = registerTx();
    return res.status(201).json({
      message: 'Đăng ký học phần thành công',
      registration,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// 4. GET /api/student/registrations (Q08)
router.get('/registrations', requirePermission('Q08'), (req, res, next) => {
  try {
    const maSinhVien = req.studentProfile.maSinhVien;
    const rawMaHocKy = req.query && req.query.maHocKy;

    let sql = `
      SELECT dk.maDangKy,
             dk.maSinhVien,
             dk.maLopHocPhan,
             dk.ngayDangKy,
             dk.trangThai,
             dk.hinhThuc,
             dk.lyDoXuLy,
             dk.maNhanVienXuLy,
             lhp.maHocPhan,
             lhp.maGiangVien,
             lhp.siSoToiDa,
             lhp.siSoHienTai,
             lhp.trangThai AS trangThaiLop,
             hp.maMonHoc,
             hp.maHocKy,
             hp.soTinChi,
             mh.tenMonHoc,
             hk.tenHocKy,
             hk.namHoc,
             gv.hoTen AS tenGiangVien
      FROM DANGKY dk
      JOIN LOPHOCPHAN lhp ON dk.maLopHocPhan = lhp.maLopHocPhan
      JOIN HOCPHAN hp ON lhp.maHocPhan = hp.maHocPhan
      JOIN MONHOC mh ON hp.maMonHoc = mh.maMonHoc
      JOIN HOCKY hk ON hp.maHocKy = hk.maHocKy
      LEFT JOIN GIANGVIEN gv ON lhp.maGiangVien = gv.maGiangVien
      WHERE dk.maSinhVien = ?
        AND dk.trangThai = 'ConHieuLuc'
    `;
    const params = [maSinhVien];

    if (typeof rawMaHocKy === 'string' && rawMaHocKy.trim() !== '') {
      sql += ' AND hp.maHocKy = ?';
      params.push(rawMaHocKy.trim());
    }

    sql += ' ORDER BY hk.ngayBatDau DESC, mh.maMonHoc ASC, dk.maLopHocPhan ASC';

    const rows = db.prepare(sql).all(...params);

    const scheduleStmt = db.prepare(
      `SELECT lh.maLichHoc,
              lh.maLopHocPhan,
              lh.maPhongHoc,
              lh.thu,
              lh.tietBatDau,
              lh.tietKetThuc,
              lh.ngayBatDau,
              lh.ngayKetThuc,
              ph.tenPhong
       FROM LICHHOC lh
       JOIN PHONGHOC ph ON lh.maPhongHoc = ph.maPhongHoc
       WHERE lh.maLopHocPhan = ?
       ORDER BY lh.thu ASC, lh.tietBatDau ASC`
    );

    const registrations = rows.map((row) => ({
      ...row,
      soTinChi: Number(row.soTinChi),
      siSoToiDa: Number(row.siSoToiDa),
      siSoHienTai: Number(row.siSoHienTai),
      lichHoc: scheduleStmt.all(row.maLopHocPhan),
    }));

    return res.status(200).json({ registrations });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// 5. DELETE /api/student/registrations/:maLopHocPhan (Q10 - Sequence 01B)
router.delete('/registrations/:maLopHocPhan', requirePermission('Q10'), (req, res, next) => {
  try {
    const maSinhVien = req.studentProfile.maSinhVien;
    const maLopHocPhan =
      typeof req.params.maLopHocPhan === 'string' ? req.params.maLopHocPhan.trim() : '';

    if (!maLopHocPhan) {
      return res.status(400).json({ message: 'Vui lòng cung cấp maLopHocPhan hợp lệ' });
    }

    // Step 1: Get current semester
    const currentSemester = getCurrentSemester(db);
    if (!currentSemester) {
      return res.status(400).json({ message: 'Hiện tại không có học kỳ đang diễn ra' });
    }

    // Step 2: Check HuyDangKy deadline window
    const deadlineCheck = checkDeadlineWindow(db, currentSemester.maHocKy, 'HuyDangKy');
    if (!deadlineCheck.configured || !deadlineCheck.isOpen) {
      return res.status(400).json({
        message: 'Đã hết thời hạn hủy, liên hệ Phòng đào tạo để được xem xét',
      });
    }

    // Step 3: Verify LOPHOCPHAN exists & belongs to current semester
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
      return res.status(404).json({ message: 'Không tìm thấy lớp học phần' });
    }

    if (section.maHocKy !== currentSemester.maHocKy) {
      return res.status(400).json({ message: 'Lớp học phần không thuộc học kỳ hiện tại' });
    }

    // Step 4: Check active DANGKY
    const existingReg = db
      .prepare(
        `SELECT *
         FROM DANGKY
         WHERE maSinhVien = ? AND maLopHocPhan = ? AND trangThai = 'ConHieuLuc'`
      )
      .get(maSinhVien, maLopHocPhan);

    if (!existingReg) {
      return res.status(404).json({ message: 'Không tìm thấy đăng ký học phần còn hiệu lực' });
    }

    // Step 5: Atomic SQLite transaction
    const cancelTx = db.transaction(() => {
      const updateDk = db
        .prepare(
          `UPDATE DANGKY
           SET trangThai = 'DaHuy'
           WHERE maDangKy = ? AND trangThai = 'ConHieuLuc'`
        )
        .run(existingReg.maDangKy);

      if (updateDk.changes !== 1) {
        throw new HttpError(409, 'Đăng ký học phần đã được hủy trước đó');
      }

      const updateLhp = db
        .prepare(
          `UPDATE LOPHOCPHAN
           SET siSoHienTai = siSoHienTai - 1,
               trangThai = CASE
                 WHEN trangThai = 'DaDay' AND siSoHienTai - 1 < siSoToiDa THEN 'DangMo'
                 ELSE trangThai
               END
           WHERE maLopHocPhan = ? AND siSoHienTai > 0`
        )
        .run(maLopHocPhan);

      if (updateLhp.changes !== 1) {
        throw new HttpError(409, 'Không thể cập nhật sĩ số lớp học phần');
      }

      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'HUY_DANG_KY_HOC_PHAN',
        doiTuong: maLopHocPhan,
        noiDung: `Sinh viên ${maSinhVien} hủy đăng ký lớp học phần ${maLopHocPhan} (${section.maMonHoc} - ${section.tenMonHoc})`,
      });
    });

    cancelTx();
    return res.status(200).json({
      message: 'Hủy đăng ký học phần thành công',
      maLopHocPhan,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// 6. GET /api/student/schedule (Q11)
router.get('/schedule', requirePermission('Q11'), (req, res, next) => {
  try {
    const maSinhVien = req.studentProfile.maSinhVien;
    const rawMaHocKy = req.query && req.query.maHocKy;

    let targetMaHocKy = null;
    if (typeof rawMaHocKy === 'string' && rawMaHocKy.trim() !== '') {
      targetMaHocKy = rawMaHocKy.trim();
    } else {
      const currentSemester = getCurrentSemester(db);
      if (currentSemester) {
        targetMaHocKy = currentSemester.maHocKy;
      }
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
             lhp.maHocPhan,
             lhp.maGiangVien,
             hp.maMonHoc,
             hp.maHocKy,
             hp.soTinChi,
             mh.tenMonHoc,
             hk.tenHocKy,
             hk.namHoc,
             gv.hoTen AS tenGiangVien
      FROM DANGKY dk
      JOIN LOPHOCPHAN lhp ON dk.maLopHocPhan = lhp.maLopHocPhan
      JOIN HOCPHAN hp ON lhp.maHocPhan = hp.maHocPhan
      JOIN MONHOC mh ON hp.maMonHoc = mh.maMonHoc
      JOIN HOCKY hk ON hp.maHocKy = hk.maHocKy
      JOIN LICHHOC lh ON lh.maLopHocPhan = lhp.maLopHocPhan
      JOIN PHONGHOC ph ON lh.maPhongHoc = ph.maPhongHoc
      LEFT JOIN GIANGVIEN gv ON lhp.maGiangVien = gv.maGiangVien
      WHERE dk.maSinhVien = ?
        AND dk.trangThai = 'ConHieuLuc'
    `;
    const params = [maSinhVien];

    if (targetMaHocKy) {
      sql += ' AND hp.maHocKy = ?';
      params.push(targetMaHocKy);
    }

    sql += ' ORDER BY lh.thu ASC, lh.tietBatDau ASC, lh.ngayBatDau ASC, mh.maMonHoc ASC';

    const schedule = db.prepare(sql).all(...params);
    return res.status(200).json({ schedule });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// 7. GET /api/student/exam-schedule (Q12)
router.get('/exam-schedule', requirePermission('Q12'), (req, res, next) => {
  try {
    const maSinhVien = req.studentProfile.maSinhVien;
    const rawMaHocKy = req.query && req.query.maHocKy;

    let sql = `
      SELECT lt.maLichThi,
             lt.maHocPhan,
             lt.maPhongHoc,
             lt.ngayThi,
             lt.gioBatDau,
             lt.thoiLuong,
             lt.hinhThucThi,
             lt.daCongBo,
             hp.maMonHoc,
             hp.maHocKy,
             hp.soTinChi,
             mh.tenMonHoc,
             hk.tenHocKy,
             hk.namHoc,
             ph.tenPhong,
             ph.sucChua
      FROM LICHTHI lt
      JOIN HOCPHAN hp ON lt.maHocPhan = hp.maHocPhan
      JOIN MONHOC mh ON hp.maMonHoc = mh.maMonHoc
      JOIN HOCKY hk ON hp.maHocKy = hk.maHocKy
      JOIN PHONGHOC ph ON lt.maPhongHoc = ph.maPhongHoc
      WHERE lt.daCongBo = 1
        AND EXISTS (
          SELECT 1
          FROM DANGKY dk
          JOIN LOPHOCPHAN lhp ON dk.maLopHocPhan = lhp.maLopHocPhan
          WHERE dk.maSinhVien = ?
            AND dk.trangThai = 'ConHieuLuc'
            AND lhp.maHocPhan = hp.maHocPhan
        )
    `;
    const params = [maSinhVien];

    if (typeof rawMaHocKy === 'string' && rawMaHocKy.trim() !== '') {
      sql += ' AND hp.maHocKy = ?';
      params.push(rawMaHocKy.trim());
    }

    sql += ' ORDER BY lt.ngayThi ASC, lt.gioBatDau ASC, mh.maMonHoc ASC';

    const examSchedule = db.prepare(sql).all(...params);
    return res.status(200).json({ examSchedule });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// 8. GET /api/student/grades (Q13)
router.get('/grades', requirePermission('Q13'), (req, res, next) => {
  try {
    const report = getStudentGradeReport(db, req.studentProfile.maSinhVien);
    return res.status(200).json(report);
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// 9. GET /api/student/tuition (Q14 - Sequence 04B)
router.get('/tuition', requirePermission('Q14'), (req, res, next) => {
  try {
    const summary = syncAndSummarizeTuition(db, req.studentProfile.maSinhVien);
    return res.status(200).json({
      maSinhVien: summary.maSinhVien,
      phaiDong: summary.phaiDong,
      daDong: summary.daDong,
      conNo: summary.conNo,
      khoanThu: summary.khoanThu,
      thanhToan: summary.thanhToan,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

module.exports = router;
