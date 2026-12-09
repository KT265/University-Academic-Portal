const express = require('express');
const db = require('../database/db');
const {
  authenticateToken,
  requirePermission,
  findProfileByMaTaiKhoan,
} = require('../middleware/auth');

const router = express.Router();

const VALID_LINH_VUC = ['DaoTao', 'HocPhi', 'CaNhan'];

// GET /api/common/profile
router.get('/profile', authenticateToken, requirePermission('Q03'), (req, res) => {
  const account = db
    .prepare(
      `SELECT tk.maTaiKhoan, tk.tenDangNhap, tk.trangThai, tk.maVaiTro,
              vt.tenVaiTro, vt.moTa AS moTaVaiTro
       FROM TAIKHOAN tk
       JOIN VAITRO vt ON tk.maVaiTro = vt.maVaiTro
       WHERE tk.maTaiKhoan = ?`
    )
    .get(req.user.maTaiKhoan);

  if (!account) {
    return res.status(401).json({ message: 'Tài khoản không tồn tại' });
  }

  const profile = findProfileByMaTaiKhoan(db, req.user.maTaiKhoan);

  return res.status(200).json({
    user: {
      maTaiKhoan: account.maTaiKhoan,
      tenDangNhap: account.tenDangNhap,
      trangThai: account.trangThai,
      maVaiTro: account.maVaiTro,
      tenVaiTro: account.tenVaiTro,
      moTaVaiTro: account.moTaVaiTro,
      maHoSo: profile ? profile.maHoSo : null,
      loaiHoSo: profile ? profile.loaiHoSo : null,
    },
    hoSo: profile ? profile.hoSo : null,
  });
});

// GET /api/common/notifications
router.get('/notifications', authenticateToken, requirePermission('Q05'), (req, res) => {
  const rawLinhVuc = req.query && req.query.linhVuc;
  let linhVucFilter = null;

  if (rawLinhVuc !== undefined && rawLinhVuc !== '') {
    if (typeof rawLinhVuc !== 'string') {
      return res.status(400).json({ message: 'Lĩnh vực thông báo không hợp lệ' });
    }
    const trimmed = rawLinhVuc.trim();
    if (!VALID_LINH_VUC.includes(trimmed)) {
      return res.status(400).json({ message: 'Lĩnh vực thông báo không hợp lệ' });
    }
    linhVucFilter = trimmed;
  }

  let sql = `
    SELECT tb.maThongBao, tb.tieuDe, tb.noiDung, tb.linhVuc, tb.ngayDang,
           tb.maNhanVienDang, tb.maTaiKhoanNhan,
           nv.hoTen AS tenNguoiDang, nv.donViCongTac
    FROM THONGBAO tb
    JOIN NHANVIEN nv ON tb.maNhanVienDang = nv.maNhanVien
    WHERE (
      (tb.maTaiKhoanNhan IS NULL AND tb.linhVuc IN ('DaoTao', 'HocPhi'))
      OR tb.maTaiKhoanNhan = ?
    )
  `;
  const params = [req.user.maTaiKhoan];

  if (linhVucFilter) {
    sql += ' AND tb.linhVuc = ?';
    params.push(linhVucFilter);
  }

  sql += ' ORDER BY datetime(tb.ngayDang) DESC, tb.maThongBao DESC';

  const notifications = db.prepare(sql).all(...params);

  return res.status(200).json({ notifications });
});

module.exports = router;
