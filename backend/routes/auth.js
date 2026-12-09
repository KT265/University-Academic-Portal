const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../database/db');
const {
  authenticateToken,
  requirePermission,
  findProfileByMaTaiKhoan,
  ghiNhatKy,
} = require('../middleware/auth');

const router = express.Router();

// POST /api/auth/login (Sequence 05A)
router.post('/login', (req, res) => {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const hasValidUsername = typeof body.tenDangNhap === 'string';
  const hasValidPassword = typeof body.matKhau === 'string' && body.matKhau.length > 0;
  const tenDangNhap = hasValidUsername ? body.tenDangNhap.trim() : '';

  if (!hasValidUsername || !hasValidPassword || tenDangNhap === '') {
    const logTarget = tenDangNhap !== '' ? tenDangNhap : 'UNKNOWN';
    ghiNhatKy(db, {
      maNguoiThucHien: null,
      tenDangNhap: logTarget,
      hanhDong: 'DangNhap',
      doiTuong: logTarget,
      noiDung: 'Đăng nhập thất bại: Thiếu hoặc sai định dạng thông tin đăng nhập',
    });
    return res.status(401).json({ message: 'Đăng nhập không thành công' });
  }

  const account = db
    .prepare(
      `SELECT tk.maTaiKhoan, tk.tenDangNhap, tk.matKhauMaHoa, tk.trangThai, tk.maVaiTro,
              vt.tenVaiTro, vt.moTa AS moTaVaiTro
       FROM TAIKHOAN tk
       JOIN VAITRO vt ON tk.maVaiTro = vt.maVaiTro
       WHERE tk.tenDangNhap = ?`
    )
    .get(tenDangNhap);

  if (!account) {
    ghiNhatKy(db, {
      maNguoiThucHien: null,
      tenDangNhap,
      hanhDong: 'DangNhap',
      doiTuong: tenDangNhap,
      noiDung: 'Đăng nhập thất bại: Tài khoản không tồn tại',
    });
    return res.status(401).json({ message: 'Đăng nhập không thành công' });
  }

  if (account.trangThai === 'BiKhoa' || account.trangThai !== 'HoatDong') {
    ghiNhatKy(db, {
      maNguoiThucHien: account.maTaiKhoan,
      tenDangNhap: account.tenDangNhap,
      hanhDong: 'DangNhap',
      doiTuong: account.tenDangNhap,
      noiDung: 'Đăng nhập thất bại: Tài khoản đang bị khóa',
    });
    return res.status(401).json({ message: 'Đăng nhập không thành công' });
  }

  const isPasswordMatch = bcrypt.compareSync(body.matKhau, account.matKhauMaHoa);
  if (!isPasswordMatch) {
    ghiNhatKy(db, {
      maNguoiThucHien: account.maTaiKhoan,
      tenDangNhap: account.tenDangNhap,
      hanhDong: 'DangNhap',
      doiTuong: account.tenDangNhap,
      noiDung: 'Đăng nhập thất bại: Sai mật khẩu',
    });
    return res.status(401).json({ message: 'Đăng nhập không thành công' });
  }

  const chiTietQuyen = db
    .prepare(
      `SELECT q.maQuyen, q.tenChucNang, q.moTa
       FROM QUYEN q
       JOIN VAITRO_QUYEN vq ON q.maQuyen = vq.maQuyen
       WHERE vq.maVaiTro = ?
       ORDER BY q.maQuyen`
    )
    .all(account.maVaiTro);

  const quyen = chiTietQuyen.map((item) => item.maQuyen);
  const profile = findProfileByMaTaiKhoan(db, account.maTaiKhoan);

  ghiNhatKy(db, {
    maNguoiThucHien: account.maTaiKhoan,
    tenDangNhap: account.tenDangNhap,
    hanhDong: 'DangNhap',
    doiTuong: account.tenDangNhap,
    noiDung: 'Đăng nhập thành công',
  });

  const token = jwt.sign(
    {
      maTaiKhoan: account.maTaiKhoan,
      tenDangNhap: account.tenDangNhap,
      maVaiTro: account.maVaiTro,
    },
    process.env.JWT_SECRET,
    { expiresIn: '8h' }
  );

  return res.status(200).json({
    message: 'Đăng nhập thành công',
    token,
    user: {
      maTaiKhoan: account.maTaiKhoan,
      tenDangNhap: account.tenDangNhap,
      trangThai: account.trangThai,
      maVaiTro: account.maVaiTro,
      tenVaiTro: account.tenVaiTro,
      maHoSo: profile ? profile.maHoSo : null,
      loaiHoSo: profile ? profile.loaiHoSo : null,
      hoSo: profile ? profile.hoSo : null,
    },
    quyen,
    chiTietQuyen,
  });
});

// POST /api/auth/change-password
router.post('/change-password', authenticateToken, requirePermission('Q02'), (req, res) => {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const { matKhauCu, matKhauMoi } = body;

  if (
    typeof matKhauCu !== 'string' ||
    typeof matKhauMoi !== 'string' ||
    matKhauCu.length === 0 ||
    matKhauMoi.length === 0
  ) {
    return res.status(400).json({ message: 'Vui lòng cung cấp đầy đủ mật khẩu cũ và mật khẩu mới' });
  }

  if (matKhauMoi.length < 6) {
    return res.status(400).json({ message: 'Mật khẩu mới phải có ít nhất 6 ký tự' });
  }

  const account = db
    .prepare('SELECT matKhauMaHoa FROM TAIKHOAN WHERE maTaiKhoan = ?')
    .get(req.user.maTaiKhoan);

  if (!account) {
    return res.status(401).json({ message: 'Tài khoản không tồn tại' });
  }

  if (!bcrypt.compareSync(matKhauCu, account.matKhauMaHoa)) {
    return res.status(400).json({ message: 'Mật khẩu cũ không chính xác' });
  }

  if (matKhauMoi === matKhauCu) {
    return res.status(400).json({ message: 'Mật khẩu mới không được trùng mật khẩu cũ' });
  }

  const hashedNewPassword = bcrypt.hashSync(matKhauMoi, 10);

  const changePasswordTx = db.transaction(() => {
    db.prepare('UPDATE TAIKHOAN SET matKhauMaHoa = ? WHERE maTaiKhoan = ?').run(
      hashedNewPassword,
      req.user.maTaiKhoan
    );

    ghiNhatKy(db, {
      maNguoiThucHien: req.user.maTaiKhoan,
      tenDangNhap: req.user.tenDangNhap,
      hanhDong: 'DoiMatKhau',
      doiTuong: req.user.tenDangNhap,
      noiDung: 'Đổi mật khẩu cá nhân thành công',
    });
  });

  changePasswordTx();

  return res.status(200).json({ message: 'Đổi mật khẩu thành công' });
});

module.exports = router;
