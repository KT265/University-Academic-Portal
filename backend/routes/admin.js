const crypto = require('crypto');
const express = require('express');
const fs = require('fs');
const os = require('os');
const path = require('path');
const bcrypt = require('bcryptjs');
const db = require('../database/db');
const {
  FIXED_ROLES,
  ROLE_PROFILE_MAP,
  findProfileByMaTaiKhoan,
  ghiNhatKy,
  authenticateToken,
  requireRole,
  requirePermission,
} = require('../middleware/auth');

const router = express.Router();

// All /api/admin/* endpoints require an active QUAN_TRI_VIEN account
router.use(authenticateToken, requireRole('QUAN_TRI_VIEN'));

const PROFILE_TABLES = {
  SINHVIEN: { table: 'SINHVIEN', pk: 'maSinhVien' },
  GIANGVIEN: { table: 'GIANGVIEN', pk: 'maGiangVien' },
  NHANVIEN: { table: 'NHANVIEN', pk: 'maNhanVien' },
};

const VALID_ACCOUNT_STATUSES = ['HoatDong', 'BiKhoa'];
const VALID_DEADLINE_TYPES = ['DangKyHocPhan', 'HuyDangKy', 'NhapDiem'];

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function getBody(req) {
  return req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
}

function isValidCalendarYMD(year, month, day) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return false;
  }
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

function parseStrictCalendarDate(value) {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!isValidCalendarYMD(year, month, day)) {
    return null;
  }
  return trimmed;
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function parseStrictDateTime(value) {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  // Date-only: YYYY-MM-DD
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);
    if (!isValidCalendarYMD(year, month, day)) {
      return null;
    }
    const utcMs = Date.UTC(year, month - 1, day, 0, 0, 0, 0);
    return {
      utcMs,
      hasTimezone: false,
      localIso: `${dateOnlyMatch[1]}-${dateOnlyMatch[2]}-${dateOnlyMatch[3]}T00:00:00`,
      utcIso: new Date(utcMs).toISOString(),
    };
  }

  // Datetime: YYYY-MM-DD[T ]HH:mm(:ss(.sss)?)?(Z|[+-]HH:MM)?
  const dtMatch =
    /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:\d{2})?$/.exec(
      trimmed
    );
  if (!dtMatch) {
    return null;
  }

  const year = Number(dtMatch[1]);
  const month = Number(dtMatch[2]);
  const day = Number(dtMatch[3]);
  const hour = Number(dtMatch[4]);
  const minute = Number(dtMatch[5]);
  const second = dtMatch[6] !== undefined ? Number(dtMatch[6]) : 0;
  const msStr = dtMatch[7] !== undefined ? dtMatch[7].padEnd(3, '0') : '000';
  const ms = Number(msStr);
  const tz = dtMatch[8] || '';

  if (!isValidCalendarYMD(year, month, day)) {
    return null;
  }
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59 || second < 0 || second > 59) {
    return null;
  }

  let offsetMinutes = 0;
  if (tz && tz !== 'Z') {
    const tzMatch = /^([+-])(\d{2}):(\d{2})$/.exec(tz);
    if (!tzMatch) {
      return null;
    }
    const tzHours = Number(tzMatch[2]);
    const tzMins = Number(tzMatch[3]);
    if (tzHours > 23 || tzMins > 59) {
      return null;
    }
    const sign = tzMatch[1] === '+' ? 1 : -1;
    offsetMinutes = sign * (tzHours * 60 + tzMins);
  }

  const utcMs = Date.UTC(year, month - 1, day, hour, minute, second, ms) - offsetMinutes * 60 * 1000;
  const parsedDate = new Date(utcMs);
  if (Number.isNaN(parsedDate.getTime())) {
    return null;
  }

  const baseIso = `${pad2(year).padStart(4, '0')}-${pad2(month)}-${pad2(day)}T${pad2(hour)}:${pad2(minute)}:${pad2(second)}${dtMatch[7] !== undefined ? `.${msStr}` : ''}`;

  return {
    utcMs,
    hasTimezone: Boolean(tz),
    localIso: baseIso,
    utcIso: parsedDate.toISOString(),
  };
}

function formatNormalizedDateTime(parsed, forceUtc) {
  return forceUtc || parsed.hasTimezone ? parsed.utcIso : parsed.localIso;
}

function generateUniqueMaTaiKhoan(database, maHoSo) {
  const base = `TK_${maHoSo}`;
  const checkStmt = database.prepare('SELECT 1 FROM TAIKHOAN WHERE maTaiKhoan = ?');
  if (!checkStmt.get(base)) {
    return base;
  }
  let counter = 2;
  while (checkStmt.get(`${base}_${counter}`)) {
    counter += 1;
  }
  return `${base}_${counter}`;
}

// 1. GET /api/admin/accounts-and-profiles (Q39)
router.get('/accounts-and-profiles', requirePermission('Q39'), (req, res, next) => {
  try {
    const rawAccounts = db
      .prepare(
        `SELECT tk.maTaiKhoan, tk.tenDangNhap, tk.trangThai, tk.maVaiTro, vt.tenVaiTro
         FROM TAIKHOAN tk
         JOIN VAITRO vt ON tk.maVaiTro = vt.maVaiTro
         ORDER BY tk.maTaiKhoan ASC`
      )
      .all();

    const accounts = rawAccounts.map((acc) => {
      const profile = findProfileByMaTaiKhoan(db, acc.maTaiKhoan);
      return {
        maTaiKhoan: acc.maTaiKhoan,
        tenDangNhap: acc.tenDangNhap,
        trangThai: acc.trangThai,
        maVaiTro: acc.maVaiTro,
        tenVaiTro: acc.tenVaiTro,
        loaiHoSo: profile ? profile.loaiHoSo : null,
        maHoSo: profile ? profile.maHoSo : null,
        hoTen: profile && profile.hoSo ? profile.hoSo.hoTen : null,
        email: profile && profile.hoSo ? profile.hoSo.email : null,
      };
    });

    const roles = db
      .prepare('SELECT maVaiTro, tenVaiTro, moTa FROM VAITRO ORDER BY maVaiTro ASC')
      .all();

    const sinhVien = db
      .prepare(
        `SELECT maSinhVien, hoTen, ngaySinh, gioiTinh, email, soDienThoai, diaChi, lopSinhHoat, maTaiKhoan
         FROM SINHVIEN
         WHERE maTaiKhoan IS NULL
         ORDER BY maSinhVien ASC`
      )
      .all();

    const giangVien = db
      .prepare(
        `SELECT maGiangVien, hoTen, ngaySinh, gioiTinh, email, soDienThoai, hocVi, boMon, maTaiKhoan
         FROM GIANGVIEN
         WHERE maTaiKhoan IS NULL
         ORDER BY maGiangVien ASC`
      )
      .all();

    const nhanVien = db
      .prepare(
        `SELECT maNhanVien, hoTen, ngaySinh, gioiTinh, email, soDienThoai, donViCongTac, chucVu, maTaiKhoan
         FROM NHANVIEN
         WHERE maTaiKhoan IS NULL
         ORDER BY maNhanVien ASC`
      )
      .all();

    return res.status(200).json({
      accounts,
      roles,
      unlinkedProfiles: {
        sinhVien,
        giangVien,
        nhanVien,
      },
    });
  } catch (err) {
    return next(err);
  }
});

// 2. POST /api/admin/accounts (Q39 - Sequence 05B)
router.post('/accounts', requirePermission('Q39'), (req, res, next) => {
  try {
    const body = getBody(req);
    const { loaiHoSo: rawLoai, maHoSo: rawMaHoSo, tenDangNhap: rawUsername, matKhau, maVaiTro: rawRole } = body;

    if (
      typeof rawLoai !== 'string' ||
      typeof rawMaHoSo !== 'string' ||
      typeof rawUsername !== 'string' ||
      typeof matKhau !== 'string' ||
      typeof rawRole !== 'string'
    ) {
      return res.status(400).json({ message: 'Vui lòng cung cấp đầy đủ thông tin tạo tài khoản hợp lệ' });
    }

    const loaiHoSo = rawLoai.trim();
    const maHoSo = rawMaHoSo.trim();
    const tenDangNhap = rawUsername.trim();
    const maVaiTro = rawRole.trim();

    if (!loaiHoSo || !maHoSo || !tenDangNhap || !maVaiTro || matKhau.length < 6 || matKhau.trim() === '') {
      return res.status(400).json({
        message: 'Thông tin không hợp lệ (tất cả trường bắt buộc, mật khẩu tối thiểu 6 ký tự)',
      });
    }

    if (!Object.hasOwn(PROFILE_TABLES, loaiHoSo)) {
      return res.status(400).json({ message: 'Loại hồ sơ không hợp lệ' });
    }
    const profileMeta = PROFILE_TABLES[loaiHoSo];

    if (!FIXED_ROLES.includes(maVaiTro)) {
      return res.status(400).json({ message: 'Vai trò không thuộc danh sách vai trò cố định' });
    }

    const roleExists = db
      .prepare('SELECT maVaiTro FROM VAITRO WHERE maVaiTro = ?')
      .get(maVaiTro);
    if (!roleExists) {
      return res.status(400).json({ message: 'Vai trò không tồn tại trong hệ thống' });
    }

    const allowedRoles = Object.hasOwn(ROLE_PROFILE_MAP, loaiHoSo)
      ? ROLE_PROFILE_MAP[loaiHoSo]
      : [];
    if (!allowedRoles.includes(maVaiTro)) {
      return res.status(400).json({ message: 'Vai trò không khớp với loại hồ sơ' });
    }

    const profile = db
      .prepare(`SELECT ${profileMeta.pk} AS maHoSo, maTaiKhoan FROM ${profileMeta.table} WHERE ${profileMeta.pk} = ?`)
      .get(maHoSo);
    if (!profile) {
      return res.status(404).json({ message: 'Không tìm thấy hồ sơ' });
    }
    if (profile.maTaiKhoan !== null) {
      return res.status(409).json({ message: 'Hồ sơ này đã có tài khoản' });
    }

    const existingUsername = db
      .prepare('SELECT maTaiKhoan FROM TAIKHOAN WHERE tenDangNhap = ?')
      .get(tenDangNhap);
    if (existingUsername) {
      return res.status(409).json({ message: 'Tên đăng nhập đã tồn tại' });
    }

    const matKhauMaHoa = bcrypt.hashSync(matKhau, 10);

    const createAccountTx = db.transaction(() => {
      const currentProfile = db
        .prepare(`SELECT ${profileMeta.pk} AS maHoSo, maTaiKhoan FROM ${profileMeta.table} WHERE ${profileMeta.pk} = ?`)
        .get(maHoSo);
      if (!currentProfile) {
        throw new HttpError(404, 'Không tìm thấy hồ sơ');
      }
      if (currentProfile.maTaiKhoan !== null) {
        throw new HttpError(409, 'Hồ sơ này đã có tài khoản');
      }

      const dupUser = db
        .prepare('SELECT maTaiKhoan FROM TAIKHOAN WHERE tenDangNhap = ?')
        .get(tenDangNhap);
      if (dupUser) {
        throw new HttpError(409, 'Tên đăng nhập đã tồn tại');
      }

      const maTaiKhoan = generateUniqueMaTaiKhoan(db, maHoSo);

      db.prepare(
        `INSERT INTO TAIKHOAN (maTaiKhoan, tenDangNhap, matKhauMaHoa, trangThai, maVaiTro)
         VALUES (?, ?, ?, 'HoatDong', ?)`
      ).run(maTaiKhoan, tenDangNhap, matKhauMaHoa, maVaiTro);

      const updateResult = db
        .prepare(
          `UPDATE ${profileMeta.table}
           SET maTaiKhoan = ?
           WHERE ${profileMeta.pk} = ? AND maTaiKhoan IS NULL`
        )
        .run(maTaiKhoan, maHoSo);

      if (updateResult.changes !== 1) {
        throw new HttpError(409, 'Hồ sơ này đã có tài khoản');
      }

      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'TAO_TAI_KHOAN',
        doiTuong: maTaiKhoan,
        noiDung: `Tạo tài khoản ${tenDangNhap} với vai trò ${maVaiTro} cho hồ sơ ${loaiHoSo} (${maHoSo})`,
      });

      return {
        maTaiKhoan,
        tenDangNhap,
        trangThai: 'HoatDong',
        maVaiTro,
        loaiHoSo,
        maHoSo,
      };
    });

    const account = createAccountTx();
    return res.status(201).json({
      message: 'Tạo tài khoản thành công',
      account,
    });
  } catch (err) {
    if (err instanceof HttpError) {
      return res.status(err.status).json({ message: err.message });
    }
    return next(err);
  }
});

// 3. PUT /api/admin/accounts/:maTaiKhoan/role (Q41)
router.put('/accounts/:maTaiKhoan/role', requirePermission('Q41'), (req, res, next) => {
  try {
    const maTaiKhoan = typeof req.params.maTaiKhoan === 'string' ? req.params.maTaiKhoan.trim() : '';
    const body = getBody(req);
    const rawRole = body.maVaiTroMoi !== undefined ? body.maVaiTroMoi : body.maVaiTro;

    if (typeof rawRole !== 'string' || rawRole.trim() === '') {
      return res.status(400).json({ message: 'Vai trò không hợp lệ' });
    }

    const maVaiTroMoi = rawRole.trim();
    if (!FIXED_ROLES.includes(maVaiTroMoi)) {
      return res.status(400).json({ message: 'Vai trò không hợp lệ' });
    }

    const roleExists = db
      .prepare('SELECT maVaiTro FROM VAITRO WHERE maVaiTro = ?')
      .get(maVaiTroMoi);
    if (!roleExists) {
      return res.status(400).json({ message: 'Vai trò không hợp lệ' });
    }

    const updateRoleTx = db.transaction(() => {
      const account = db
        .prepare('SELECT maTaiKhoan, tenDangNhap, trangThai, maVaiTro FROM TAIKHOAN WHERE maTaiKhoan = ?')
        .get(maTaiKhoan);

      if (!account) {
        throw new HttpError(404, 'Không tìm thấy tài khoản');
      }

      const profile = findProfileByMaTaiKhoan(db, maTaiKhoan);
      const allowedRoles =
        profile && Object.hasOwn(ROLE_PROFILE_MAP, profile.loaiHoSo)
          ? ROLE_PROFILE_MAP[profile.loaiHoSo]
          : [];
      if (!profile || !allowedRoles.includes(maVaiTroMoi)) {
        throw new HttpError(400, 'Vai trò mới không khớp với loại hồ sơ của tài khoản');
      }

      if (
        account.maVaiTro === 'QUAN_TRI_VIEN' &&
        account.trangThai === 'HoatDong' &&
        maVaiTroMoi !== 'QUAN_TRI_VIEN'
      ) {
        const activeAdmins = db
          .prepare(
            "SELECT COUNT(*) AS count FROM TAIKHOAN WHERE maVaiTro = 'QUAN_TRI_VIEN' AND trangThai = 'HoatDong'"
          )
          .get();
        if (!activeAdmins || activeAdmins.count <= 1) {
          throw new HttpError(400, 'Không thể thay đổi vai trò của Quản trị viên cuối cùng đang hoạt động');
        }
      }

      const giaTriCu = account.maVaiTro;
      const giaTriMoi = maVaiTroMoi;

      db.prepare('UPDATE TAIKHOAN SET maVaiTro = ? WHERE maTaiKhoan = ?').run(giaTriMoi, maTaiKhoan);

      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'DOI_VAI_TRO',
        doiTuong: maTaiKhoan,
        noiDung: `Đổi vai trò tài khoản ${account.tenDangNhap}: ${giaTriCu} -> ${giaTriMoi}`,
      });

      return {
        account: {
          maTaiKhoan: account.maTaiKhoan,
          tenDangNhap: account.tenDangNhap,
          trangThai: account.trangThai,
          maVaiTro: giaTriMoi,
        },
        giaTriCu,
        giaTriMoi,
      };
    });

    const result = updateRoleTx();
    return res.status(200).json({
      message: 'Cập nhật vai trò thành công',
      ...result,
    });
  } catch (err) {
    if (err instanceof HttpError) {
      return res.status(err.status).json({ message: err.message });
    }
    return next(err);
  }
});

// 4. PUT /api/admin/accounts/:maTaiKhoan/status (Q40)
router.put('/accounts/:maTaiKhoan/status', requirePermission('Q40'), (req, res, next) => {
  try {
    const maTaiKhoan = typeof req.params.maTaiKhoan === 'string' ? req.params.maTaiKhoan.trim() : '';
    const body = getBody(req);
    const rawStatus = body.trangThaiMoi !== undefined ? body.trangThaiMoi : body.trangThai;

    if (typeof rawStatus !== 'string' || !VALID_ACCOUNT_STATUSES.includes(rawStatus.trim())) {
      return res.status(400).json({ message: 'Trạng thái không hợp lệ' });
    }

    const trangThaiMoi = rawStatus.trim();

    const updateStatusTx = db.transaction(() => {
      const account = db
        .prepare('SELECT maTaiKhoan, tenDangNhap, trangThai, maVaiTro FROM TAIKHOAN WHERE maTaiKhoan = ?')
        .get(maTaiKhoan);

      if (!account) {
        throw new HttpError(404, 'Không tìm thấy tài khoản');
      }

      if (trangThaiMoi === 'BiKhoa') {
        if (maTaiKhoan === req.user.maTaiKhoan) {
          throw new HttpError(400, 'Không thể tự khóa tài khoản của chính mình');
        }

        if (account.maVaiTro === 'QUAN_TRI_VIEN' && account.trangThai === 'HoatDong') {
          const activeAdmins = db
            .prepare(
              "SELECT COUNT(*) AS count FROM TAIKHOAN WHERE maVaiTro = 'QUAN_TRI_VIEN' AND trangThai = 'HoatDong'"
            )
            .get();
          if (!activeAdmins || activeAdmins.count <= 1) {
            throw new HttpError(400, 'Không thể khóa Quản trị viên cuối cùng đang hoạt động');
          }
        }
      }

      const trangThaiCu = account.trangThai;
      db.prepare('UPDATE TAIKHOAN SET trangThai = ? WHERE maTaiKhoan = ?').run(trangThaiMoi, maTaiKhoan);

      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'CAP_NHAT_TRANG_THAI',
        doiTuong: maTaiKhoan,
        noiDung: `Đổi trạng thái tài khoản ${account.tenDangNhap}: ${trangThaiCu} -> ${trangThaiMoi}`,
      });

      return {
        account: {
          maTaiKhoan: account.maTaiKhoan,
          tenDangNhap: account.tenDangNhap,
          trangThai: trangThaiMoi,
          maVaiTro: account.maVaiTro,
        },
        trangThaiCu,
        trangThaiMoi,
      };
    });

    const result = updateStatusTx();
    return res.status(200).json({
      message: 'Cập nhật trạng thái thành công',
      ...result,
    });
  } catch (err) {
    if (err instanceof HttpError) {
      return res.status(err.status).json({ message: err.message });
    }
    return next(err);
  }
});

// 5A. GET /api/admin/semesters-deadlines (Q43)
router.get('/semesters-deadlines', requirePermission('Q43'), (req, res, next) => {
  try {
    const semestersRows = db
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

    const semesters = semestersRows.map((semester) => ({
      ...semester,
      thoiHan: deadlines.filter((d) => d.maHocKy === semester.maHocKy),
    }));

    return res.status(200).json({
      semesters,
      deadlines,
    });
  } catch (err) {
    return next(err);
  }
});

// 5B. PUT /api/admin/semesters-deadlines (Q43)
router.put('/semesters-deadlines', requirePermission('Q43'), (req, res, next) => {
  try {
    const body = getBody(req);
    if (typeof body.maHocKy !== 'string' || body.maHocKy.trim() === '') {
      return res.status(400).json({ message: 'Vui lòng cung cấp maHocKy hợp lệ' });
    }

    const maHocKy = body.maHocKy.trim();
    const semester = db
      .prepare('SELECT maHocKy FROM HOCKY WHERE maHocKy = ?')
      .get(maHocKy);
    if (!semester) {
      return res.status(404).json({ message: 'Không tìm thấy học kỳ' });
    }

    let rawItems;
    if (body.deadlines !== undefined) {
      if (!Array.isArray(body.deadlines) || body.deadlines.length === 0) {
        return res.status(400).json({ message: 'Danh sách thời hạn không được rỗng' });
      }
      rawItems = body.deadlines;
    } else {
      rawItems = [{ loaiThoiHan: body.loaiThoiHan, batDau: body.batDau, ketThuc: body.ketThuc }];
    }

    const seenTypes = new Set();
    const normalizedItems = [];

    for (const item of rawItems) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        return res.status(400).json({ message: 'Mục thời hạn không hợp lệ' });
      }
      if (
        typeof item.loaiThoiHan !== 'string' ||
        typeof item.batDau !== 'string' ||
        typeof item.ketThuc !== 'string'
      ) {
        return res.status(400).json({ message: 'Thông tin thời hạn không hợp lệ' });
      }

      const loaiThoiHan = item.loaiThoiHan.trim();
      if (!VALID_DEADLINE_TYPES.includes(loaiThoiHan)) {
        return res.status(400).json({ message: 'Loại thời hạn không hợp lệ' });
      }

      if (seenTypes.has(loaiThoiHan)) {
        return res.status(400).json({ message: 'Danh sách thời hạn bị trùng loại thời hạn' });
      }
      seenTypes.add(loaiThoiHan);

      const parsedStart = parseStrictDateTime(item.batDau);
      const parsedEnd = parseStrictDateTime(item.ketThuc);
      if (!parsedStart || !parsedEnd) {
        return res.status(400).json({ message: 'Định dạng thời gian bắt đầu hoặc kết thúc không hợp lệ' });
      }

      const forceUtc = parsedStart.hasTimezone || parsedEnd.hasTimezone;
      const batDauNorm = formatNormalizedDateTime(parsedStart, forceUtc);
      const ketThucNorm = formatNormalizedDateTime(parsedEnd, forceUtc);

      if (!(parsedStart.utcMs < parsedEnd.utcMs) || !(batDauNorm < ketThucNorm)) {
        return res.status(400).json({ message: 'Thời gian bắt đầu phải nhỏ hơn thời gian kết thúc' });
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
    return next(err);
  }
});

// 6A. GET /api/admin/configs (Q43)
router.get('/configs', requirePermission('Q43'), (req, res, next) => {
  try {
    const configs = db
      .prepare(
        `SELECT maCauHinh, tenThamSo, giaTri, moTa, ngayCapNhat
         FROM CAUHINHHETHONG
         ORDER BY maCauHinh ASC`
      )
      .all();

    return res.status(200).json({ configs });
  } catch (err) {
    return next(err);
  }
});

// 6B. PUT /api/admin/configs (Q43)
router.put('/configs', requirePermission('Q43'), (req, res, next) => {
  try {
    const body = getBody(req);
    let rawItems;
    if (body.configs !== undefined) {
      if (!Array.isArray(body.configs) || body.configs.length === 0) {
        return res.status(400).json({ message: 'Danh sách cấu hình không hợp lệ' });
      }
      rawItems = body.configs;
    } else {
      rawItems = [body];
    }

    const validatedItems = [];
    for (const item of rawItems) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        return res.status(400).json({ message: 'Mục cấu hình không hợp lệ' });
      }

      const hasMaCauHinh = item.maCauHinh !== undefined && item.maCauHinh !== null;
      const hasTenThamSo = item.tenThamSo !== undefined && item.tenThamSo !== null;

      if (hasMaCauHinh && typeof item.maCauHinh !== 'string') {
        return res.status(400).json({ message: 'maCauHinh phải là chuỗi' });
      }
      if (hasTenThamSo && typeof item.tenThamSo !== 'string') {
        return res.status(400).json({ message: 'tenThamSo phải là chuỗi' });
      }

      const maCauHinh = hasMaCauHinh ? item.maCauHinh.trim() : '';
      const tenThamSo = hasTenThamSo ? item.tenThamSo.trim() : '';
      if (!maCauHinh && !tenThamSo) {
        return res.status(400).json({ message: 'Vui lòng cung cấp maCauHinh hoặc tenThamSo' });
      }

      let newGiaTri = '';
      if (typeof item.giaTri === 'string') {
        newGiaTri = item.giaTri.trim();
      } else if (typeof item.giaTri === 'number' && Number.isFinite(item.giaTri)) {
        newGiaTri = String(item.giaTri);
      } else {
        return res.status(400).json({ message: 'Giá trị cấu hình không hợp lệ' });
      }

      if (!newGiaTri) {
        return res.status(400).json({ message: 'Giá trị cấu hình không được để trống' });
      }

      let hasMoTa = false;
      let newMoTa = null;
      if (item.moTa !== undefined) {
        if (item.moTa !== null && typeof item.moTa !== 'string') {
          return res.status(400).json({ message: 'Mô tả cấu hình phải là chuỗi' });
        }
        hasMoTa = true;
        newMoTa = item.moTa !== null ? item.moTa.trim() : null;
      }

      validatedItems.push({
        maCauHinh,
        tenThamSo,
        newGiaTri,
        hasMoTa,
        newMoTa,
      });
    }

    const updateConfigsTx = db.transaction(() => {
      const updatedMaCauHinhs = [];

      for (const item of validatedItems) {
        let existing;
        if (item.maCauHinh && item.tenThamSo) {
          existing = db
            .prepare(
              'SELECT maCauHinh, tenThamSo, giaTri, moTa FROM CAUHINHHETHONG WHERE maCauHinh = ? AND tenThamSo = ?'
            )
            .get(item.maCauHinh, item.tenThamSo);
        } else if (item.maCauHinh) {
          existing = db
            .prepare('SELECT maCauHinh, tenThamSo, giaTri, moTa FROM CAUHINHHETHONG WHERE maCauHinh = ?')
            .get(item.maCauHinh);
        } else {
          existing = db
            .prepare('SELECT maCauHinh, tenThamSo, giaTri, moTa FROM CAUHINHHETHONG WHERE tenThamSo = ?')
            .get(item.tenThamSo);
        }

        if (!existing) {
          throw new HttpError(404, 'Không tìm thấy tham số cấu hình');
        }

        const finalMoTa = item.hasMoTa ? item.newMoTa : existing.moTa;

        db.prepare(
          `UPDATE CAUHINHHETHONG
           SET giaTri = ?, moTa = ?, ngayCapNhat = CURRENT_TIMESTAMP
           WHERE maCauHinh = ?`
        ).run(item.newGiaTri, finalMoTa, existing.maCauHinh);

        ghiNhatKy(db, {
          maNguoiThucHien: req.user.maTaiKhoan,
          tenDangNhap: req.user.tenDangNhap,
          hanhDong: 'CAP_NHAT_CAU_HINH',
          doiTuong: existing.tenThamSo,
          noiDung: `Cập nhật cấu hình ${existing.tenThamSo}: ${existing.giaTri} -> ${item.newGiaTri}`,
        });

        updatedMaCauHinhs.push(existing.maCauHinh);
      }

      const uniqueIds = [...new Set(updatedMaCauHinhs)];
      const placeholders = uniqueIds.map(() => '?').join(', ');
      return db
        .prepare(
          `SELECT maCauHinh, tenThamSo, giaTri, moTa, ngayCapNhat
           FROM CAUHINHHETHONG
           WHERE maCauHinh IN (${placeholders})
           ORDER BY maCauHinh ASC`
        )
        .all(...uniqueIds);
    });

    const configs = updateConfigsTx();
    return res.status(200).json({
      message: 'Cập nhật cấu hình hệ thống thành công',
      configs,
    });
  } catch (err) {
    if (err instanceof HttpError) {
      return res.status(err.status).json({ message: err.message });
    }
    return next(err);
  }
});

// 7. GET /api/admin/logs (Q42)
router.get('/logs', requirePermission('Q42'), (req, res, next) => {
  try {
    const query = req.query && typeof req.query === 'object' ? req.query : {};
    const conditions = [];
    const params = [];

    if (query.hanhDong !== undefined) {
      if (typeof query.hanhDong !== 'string') {
        return res.status(400).json({ message: 'Tham số hanhDong không hợp lệ' });
      }
      const hanhDong = query.hanhDong.trim();
      if (hanhDong) {
        conditions.push('nh.hanhDong = ?');
        params.push(hanhDong);
      }
    }

    if (query.nguoiThucHien !== undefined) {
      if (typeof query.nguoiThucHien !== 'string') {
        return res.status(400).json({ message: 'Tham số nguoiThucHien không hợp lệ' });
      }
      const actor = query.nguoiThucHien.trim();
      if (actor) {
        conditions.push('(nh.maNguoiThucHien = ? OR nh.tenDangNhap LIKE ?)');
        params.push(actor, `%${actor}%`);
      }
    }

    if (query.maNguoiThucHien !== undefined) {
      if (typeof query.maNguoiThucHien !== 'string') {
        return res.status(400).json({ message: 'Tham số maNguoiThucHien không hợp lệ' });
      }
      const maNguoi = query.maNguoiThucHien.trim();
      if (maNguoi) {
        conditions.push('nh.maNguoiThucHien = ?');
        params.push(maNguoi);
      }
    }

    if (query.tenDangNhap !== undefined) {
      if (typeof query.tenDangNhap !== 'string') {
        return res.status(400).json({ message: 'Tham số tenDangNhap không hợp lệ' });
      }
      const username = query.tenDangNhap.trim();
      if (username) {
        conditions.push('nh.tenDangNhap LIKE ?');
        params.push(`%${username}%`);
      }
    }

    if (query.tuNgay !== undefined && query.tuNgay !== '') {
      const tuNgay = parseStrictCalendarDate(query.tuNgay);
      if (!tuNgay) {
        return res.status(400).json({ message: 'Định dạng tuNgay không hợp lệ (YYYY-MM-DD)' });
      }
      conditions.push('date(nh.thoiDiem) >= date(?)');
      params.push(tuNgay);
    }

    if (query.denNgay !== undefined && query.denNgay !== '') {
      const denNgay = parseStrictCalendarDate(query.denNgay);
      if (!denNgay) {
        return res.status(400).json({ message: 'Định dạng denNgay không hợp lệ (YYYY-MM-DD)' });
      }
      conditions.push('date(nh.thoiDiem) <= date(?)');
      params.push(denNgay);
    }

    let limit = 100;
    if (query.limit !== undefined && query.limit !== '') {
      if (typeof query.limit !== 'string' || !/^-?\d+$/.test(query.limit.trim())) {
        return res.status(400).json({ message: 'Tham số limit không hợp lệ' });
      }
      const parsedLimit = Number(query.limit.trim());
      if (!Number.isSafeInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 500) {
        return res.status(400).json({ message: 'Tham số limit không hợp lệ' });
      }
      limit = parsedLimit;
    }

    let offset = 0;
    if (query.offset !== undefined && query.offset !== '') {
      if (typeof query.offset !== 'string' || !/^-?\d+$/.test(query.offset.trim())) {
        return res.status(400).json({ message: 'Tham số offset không hợp lệ' });
      }
      const parsedOffset = Number(query.offset.trim());
      if (!Number.isSafeInteger(parsedOffset) || parsedOffset < 0) {
        return res.status(400).json({ message: 'Tham số offset không hợp lệ' });
      }
      offset = parsedOffset;
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const countRow = db
      .prepare(`SELECT COUNT(*) AS total FROM NHATKYHETHONG nh ${whereClause}`)
      .get(...params);

    const logs = db
      .prepare(
        `SELECT nh.maNhatKy, nh.maNguoiThucHien, nh.tenDangNhap, nh.thoiDiem,
                nh.hanhDong, nh.doiTuong, nh.noiDung
         FROM NHATKYHETHONG nh
         ${whereClause}
         ORDER BY nh.maNhatKy DESC
         LIMIT ? OFFSET ?`
      )
      .all(...params, limit, offset);

    return res.status(200).json({
      logs,
      total: countRow ? countRow.total : 0,
    });
  } catch (err) {
    return next(err);
  }
});

// 8. GET /api/admin/backup (Q43)
router.get('/backup', requirePermission('Q43'), async (req, res, next) => {
  const tempBackupPath = path.join(
    os.tmpdir(),
    `uniportal-backup-${Date.now()}-${crypto.randomUUID()}.db`
  );

  function safeUnlink() {
    try {
      fs.unlinkSync(tempBackupPath);
    } catch (_err) {
      // Ignore ENOENT or transient unlink errors
    }
  }

  let clientAborted = Boolean(req.aborted || res.destroyed || res.closed);
  const onClose = () => {
    if (!res.writableFinished) {
      clientAborted = true;
    }
    safeUnlink();
  };
  res.on('close', onClose);

  try {
    await db.backup(tempBackupPath);

    if (clientAborted || req.aborted || res.destroyed || res.closed) {
      safeUnlink();
      return undefined;
    }

    ghiNhatKy(db, {
      maNguoiThucHien: req.user.maTaiKhoan,
      tenDangNhap: req.user.tenDangNhap,
      hanhDong: 'SAO_LUU_DU_LIEU',
      doiTuong: 'DATABASE',
      noiDung: 'Tải xuống bản sao lưu cơ sở dữ liệu uniportal.db',
    });

    return res.download(tempBackupPath, 'uniportal-backup.db', (err) => {
      safeUnlink();
      if (!err) {
        return;
      }
      const isAbort =
        clientAborted ||
        req.aborted ||
        res.destroyed ||
        res.closed ||
        err.code === 'ECONNABORTED' ||
        err.message === 'Request aborted';
      if (!isAbort && !res.headersSent) {
        next(err);
      }
    });
  } catch (err) {
    safeUnlink();
    if (clientAborted || req.aborted || res.destroyed || res.closed) {
      return undefined;
    }
    return next(err);
  }
});

module.exports = router;
