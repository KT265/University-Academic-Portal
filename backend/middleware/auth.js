const jwt = require('jsonwebtoken');
const db = require('../database/db');

const FIXED_ROLES = [
  'SINH_VIEN',
  'GIANG_VIEN',
  'PHONG_DAO_TAO',
  'PHONG_TAI_CHINH',
  'QUAN_TRI_VIEN',
];

const ROLE_PROFILE_MAP = {
  SINHVIEN: ['SINH_VIEN'],
  GIANGVIEN: ['GIANG_VIEN'],
  NHANVIEN: ['PHONG_DAO_TAO', 'PHONG_TAI_CHINH', 'QUAN_TRI_VIEN'],
};

function findProfileByMaTaiKhoan(database, maTaiKhoan) {
  if (!maTaiKhoan) {
    return null;
  }

  const sv = database
    .prepare('SELECT maSinhVien AS maHoSo, * FROM SINHVIEN WHERE maTaiKhoan = ?')
    .get(maTaiKhoan);
  if (sv) {
    return { loaiHoSo: 'SINHVIEN', maHoSo: sv.maHoSo, hoSo: sv };
  }

  const gv = database
    .prepare('SELECT maGiangVien AS maHoSo, * FROM GIANGVIEN WHERE maTaiKhoan = ?')
    .get(maTaiKhoan);
  if (gv) {
    return { loaiHoSo: 'GIANGVIEN', maHoSo: gv.maHoSo, hoSo: gv };
  }

  const nv = database
    .prepare('SELECT maNhanVien AS maHoSo, * FROM NHANVIEN WHERE maTaiKhoan = ?')
    .get(maTaiKhoan);
  if (nv) {
    return { loaiHoSo: 'NHANVIEN', maHoSo: nv.maHoSo, hoSo: nv };
  }

  return null;
}

function ghiNhatKy(
  database,
  { maNguoiThucHien = null, tenDangNhap = null, hanhDong, doiTuong, noiDung = null } = {}
) {
  let safeMaNguoiThucHien = null;
  if (typeof maNguoiThucHien === 'string' && maNguoiThucHien.trim() !== '') {
    const existingAccount = database
      .prepare('SELECT maTaiKhoan FROM TAIKHOAN WHERE maTaiKhoan = ?')
      .get(maNguoiThucHien.trim());
    if (existingAccount) {
      safeMaNguoiThucHien = existingAccount.maTaiKhoan;
    }
  }

  const safeTenDangNhap =
    typeof tenDangNhap === 'string' && tenDangNhap.trim() !== '' ? tenDangNhap.trim() : null;
  const safeHanhDong = typeof hanhDong === 'string' && hanhDong.trim() !== '' ? hanhDong.trim() : 'UNKNOWN';
  const safeDoiTuong = typeof doiTuong === 'string' && doiTuong.trim() !== '' ? doiTuong.trim() : 'UNKNOWN';
  const safeNoiDung = noiDung !== undefined && noiDung !== null ? String(noiDung) : null;

  return database
    .prepare(
      `INSERT INTO NHATKYHETHONG (maNguoiThucHien, tenDangNhap, hanhDong, doiTuong, noiDung)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(safeMaNguoiThucHien, safeTenDangNhap, safeHanhDong, safeDoiTuong, safeNoiDung);
}

function authenticateToken(req, res, next) {
  const authHeader = req.headers && req.headers.authorization;
  if (typeof authHeader !== 'string') {
    return res.status(401).json({ message: 'Chưa xác thực hoặc thiếu token' });
  }

  const parts = authHeader.trim().split(/\s+/);
  if (parts.length !== 2 || !/^Bearer$/i.test(parts[0]) || !parts[1]) {
    return res.status(401).json({ message: 'Chưa xác thực hoặc thiếu token' });
  }

  const token = parts[1];
  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    return res.status(401).json({ message: 'Token không hợp lệ hoặc đã hết hạn' });
  }

  if (!decoded || typeof decoded.maTaiKhoan !== 'string' || decoded.maTaiKhoan.trim() === '') {
    return res.status(401).json({ message: 'Token không hợp lệ hoặc đã hết hạn' });
  }

  try {
    const account = db
      .prepare(
        `SELECT maTaiKhoan, tenDangNhap, trangThai, maVaiTro
         FROM TAIKHOAN
         WHERE maTaiKhoan = ?`
      )
      .get(decoded.maTaiKhoan);

    if (!account) {
      return res.status(401).json({ message: 'Tài khoản không tồn tại' });
    }

    if (account.trangThai !== 'HoatDong') {
      return res.status(401).json({ message: 'Tài khoản đã bị khóa hoặc ngừng hoạt động' });
    }

    const profile = findProfileByMaTaiKhoan(db, account.maTaiKhoan);

    req.user = {
      maTaiKhoan: account.maTaiKhoan,
      tenDangNhap: account.tenDangNhap,
      maVaiTro: account.maVaiTro,
      trangThai: account.trangThai,
      maHoSo: profile ? profile.maHoSo : null,
      loaiHoSo: profile ? profile.loaiHoSo : null,
    };

    return next();
  } catch (err) {
    return next(err);
  }
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.maVaiTro)) {
      return res.status(403).json({ message: 'Bạn không có quyền thực hiện chức năng này' });
    }
    return next();
  };
}

function requirePermission(maQuyen) {
  return (req, res, next) => {
    if (!req.user || typeof req.user.maVaiTro !== 'string') {
      return res.status(403).json({ message: 'Bạn không có quyền thực hiện chức năng này' });
    }

    try {
      const hasPermission = db
        .prepare('SELECT 1 FROM VAITRO_QUYEN WHERE maVaiTro = ? AND maQuyen = ?')
        .get(req.user.maVaiTro, maQuyen);

      if (!hasPermission) {
        return res.status(403).json({ message: 'Bạn không có quyền thực hiện chức năng này' });
      }

      return next();
    } catch (err) {
      return next(err);
    }
  };
}

module.exports = {
  FIXED_ROLES,
  ROLE_PROFILE_MAP,
  findProfileByMaTaiKhoan,
  ghiNhatKy,
  authenticateToken,
  requireRole,
  requirePermission,
};
