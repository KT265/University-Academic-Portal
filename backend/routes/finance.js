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
  getNowDateYMD,
  parseStrictCalendarDate,
  parseStrictNumber,
  requireStaffProfile,
  generateUniqueId,
  getCurrentSemester,
  syncAndSummarizeTuition,
} = require('../utils/academicHelpers');

const router = express.Router();

// All /api/finance/* endpoints require an active PHONG_TAI_CHINH account
router.use(authenticateToken, requireRole('PHONG_TAI_CHINH'));

const VALID_INVOICE_STATUSES = ['ChuaDong', 'ConNo', 'DaDong'];
const VALID_LINH_VUC = ['DaoTao', 'HocPhi', 'CaNhan'];

function handleRouteError(err, res, next) {
  if (err instanceof HttpError) {
    const payload = err.extra ? { message: err.message, ...err.extra } : { message: err.message };
    return res.status(err.status).json(payload);
  }
  return next(err);
}

function getInvoiceDetail(maKhoanThu, todayYMD = getNowDateYMD()) {
  const row = db
    .prepare(
      `SELECT kt.maKhoanThu,
              kt.maSinhVien,
              sv.hoTen AS tenSinhVien,
              sv.lopSinhHoat,
              sv.email AS emailSinhVien,
              kt.maHocPhi,
              hp.tenHocPhi,
              hp.donGiaTinChi,
              kt.noiDung,
              kt.soTienPhaiThu,
              kt.hanNop,
              kt.trangThai,
              tt.maThanhToan,
              tt.maChungTu,
              tt.soTienNop,
              tt.thoiDiem AS thoiDiemThanhToan,
              tt.maNhanVienCapNhat,
              nv.hoTen AS tenNhanVienCapNhat
       FROM KHOANTHU kt
       JOIN SINHVIEN sv ON kt.maSinhVien = sv.maSinhVien
       LEFT JOIN HOCPHI hp ON kt.maHocPhi = hp.maHocPhi
       LEFT JOIN THANHTOAN tt ON kt.maKhoanThu = tt.maKhoanThu
       LEFT JOIN NHANVIEN nv ON tt.maNhanVienCapNhat = nv.maNhanVien
       WHERE kt.maKhoanThu = ?`
    )
    .get(maKhoanThu);

  if (!row) {
    return null;
  }

  return {
    ...row,
    donGiaTinChi:
      row.donGiaTinChi !== null && row.donGiaTinChi !== undefined
        ? Number(row.donGiaTinChi)
        : null,
    soTienPhaiThu: Number(row.soTienPhaiThu),
    soTienNop:
      row.soTienNop !== null && row.soTienNop !== undefined
        ? Number(row.soTienNop)
        : null,
    quaHan: Boolean(row.trangThai !== 'DaDong' && String(row.hanNop) < todayYMD),
  };
}

// =============================================================================
// 1. Tuition Rates (HOCPHI) CRUD (Q33)
// =============================================================================

// GET /api/finance/tuition-rates
router.get('/tuition-rates', requirePermission('Q33'), (req, res, next) => {
  try {
    const rows = db
      .prepare(
        `SELECT hp.maHocPhi,
                hp.tenHocPhi,
                hp.donGiaTinChi,
                hp.ngayApDung,
                hp.hanNop,
                COUNT(kt.maKhoanThu) AS soKhoanThu
         FROM HOCPHI hp
         LEFT JOIN KHOANTHU kt ON hp.maHocPhi = kt.maHocPhi
         GROUP BY hp.maHocPhi
         ORDER BY hp.ngayApDung DESC, hp.maHocPhi ASC`
      )
      .all();

    const tuitionRates = rows.map((row) => ({
      maHocPhi: row.maHocPhi,
      tenHocPhi: row.tenHocPhi,
      donGiaTinChi: Number(row.donGiaTinChi),
      ngayApDung: row.ngayApDung,
      hanNop: row.hanNop,
      soKhoanThu: Number(row.soKhoanThu || 0),
    }));

    return res.status(200).json({ tuitionRates });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// POST /api/finance/tuition-rates
router.post('/tuition-rates', requirePermission('Q33'), (req, res, next) => {
  try {
    const body = getBody(req);

    let maHocPhi;
    if (body.maHocPhi !== undefined) {
      if (typeof body.maHocPhi !== 'string' || body.maHocPhi.trim() === '') {
        return res.status(400).json({ message: 'Mã biểu mức học phí không hợp lệ' });
      }
      maHocPhi = body.maHocPhi.trim();
      const dup = db.prepare('SELECT 1 FROM HOCPHI WHERE maHocPhi = ?').get(maHocPhi);
      if (dup) {
        return res.status(409).json({ message: 'Mã biểu mức học phí đã tồn tại' });
      }
    } else {
      maHocPhi = generateUniqueId(db, 'HOCPHI', 'maHocPhi', 'HP_FEE');
    }

    if (typeof body.tenHocPhi !== 'string' || body.tenHocPhi.trim() === '') {
      return res.status(400).json({ message: 'Tên biểu mức học phí không được để trống' });
    }
    const tenHocPhi = body.tenHocPhi.trim();

    const donGiaTinChi = parseStrictNumber(body.donGiaTinChi);
    if (donGiaTinChi === null || donGiaTinChi <= 0) {
      return res.status(400).json({ message: 'Đơn giá tín chỉ phải là số lớn hơn 0' });
    }

    const ngayApDung = parseStrictCalendarDate(body.ngayApDung);
    const hanNop = parseStrictCalendarDate(body.hanNop);
    if (!ngayApDung || !hanNop) {
      return res.status(400).json({ message: 'Ngày áp dụng và hạn nộp phải đúng định dạng YYYY-MM-DD' });
    }
    if (ngayApDung > hanNop) {
      return res.status(400).json({ message: 'Ngày áp dụng phải nhỏ hơn hoặc bằng hạn nộp' });
    }

    const createTx = db.transaction(() => {
      const dup = db.prepare('SELECT 1 FROM HOCPHI WHERE maHocPhi = ?').get(maHocPhi);
      if (dup) {
        throw new HttpError(409, 'Mã biểu mức học phí đã tồn tại');
      }

      db.prepare(
        `INSERT INTO HOCPHI (maHocPhi, tenHocPhi, donGiaTinChi, ngayApDung, hanNop)
         VALUES (?, ?, ?, ?, ?)`
      ).run(maHocPhi, tenHocPhi, donGiaTinChi, ngayApDung, hanNop);

      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'TAO_BIEU_HOC_PHI',
        doiTuong: maHocPhi,
        noiDung: `Tạo biểu mức học phí ${maHocPhi} (${tenHocPhi}), đơn giá ${donGiaTinChi}, áp dụng ${ngayApDung}, hạn nộp ${hanNop}`,
      });

      const created = db.prepare('SELECT * FROM HOCPHI WHERE maHocPhi = ?').get(maHocPhi);
      return {
        ...created,
        donGiaTinChi: Number(created.donGiaTinChi),
      };
    });

    const tuitionRate = createTx();
    return res.status(201).json({
      message: 'Tạo biểu mức học phí thành công',
      tuitionRate,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// PUT /api/finance/tuition-rates/:maHocPhi
router.put('/tuition-rates/:maHocPhi', requirePermission('Q33'), (req, res, next) => {
  try {
    const maHocPhi = typeof req.params.maHocPhi === 'string' ? req.params.maHocPhi.trim() : '';
    if (!maHocPhi) {
      return res.status(400).json({ message: 'Mã biểu mức học phí không hợp lệ' });
    }

    const existing = db.prepare('SELECT * FROM HOCPHI WHERE maHocPhi = ?').get(maHocPhi);
    if (!existing) {
      return res.status(404).json({ message: 'Không tìm thấy biểu mức học phí' });
    }

    const body = getBody(req);

    let tenHocPhi = existing.tenHocPhi;
    if (body.tenHocPhi !== undefined) {
      if (typeof body.tenHocPhi !== 'string' || body.tenHocPhi.trim() === '') {
        return res.status(400).json({ message: 'Tên biểu mức học phí không được để trống' });
      }
      tenHocPhi = body.tenHocPhi.trim();
    }

    let donGiaTinChi = Number(existing.donGiaTinChi);
    if (body.donGiaTinChi !== undefined) {
      const parsedRate = parseStrictNumber(body.donGiaTinChi);
      if (parsedRate === null || parsedRate <= 0) {
        return res.status(400).json({ message: 'Đơn giá tín chỉ phải là số lớn hơn 0' });
      }
      donGiaTinChi = parsedRate;
    }

    let ngayApDung = existing.ngayApDung;
    if (body.ngayApDung !== undefined) {
      const parsedStart = parseStrictCalendarDate(body.ngayApDung);
      if (!parsedStart) {
        return res.status(400).json({ message: 'Ngày áp dụng phải đúng định dạng YYYY-MM-DD' });
      }
      ngayApDung = parsedStart;
    }

    let hanNop = existing.hanNop;
    if (body.hanNop !== undefined) {
      const parsedEnd = parseStrictCalendarDate(body.hanNop);
      if (!parsedEnd) {
        return res.status(400).json({ message: 'Hạn nộp phải đúng định dạng YYYY-MM-DD' });
      }
      hanNop = parsedEnd;
    }

    if (ngayApDung > hanNop) {
      return res.status(400).json({ message: 'Ngày áp dụng phải nhỏ hơn hoặc bằng hạn nộp' });
    }

    const updateTx = db.transaction(() => {
      db.prepare(
        `UPDATE HOCPHI
         SET tenHocPhi = ?, donGiaTinChi = ?, ngayApDung = ?, hanNop = ?
         WHERE maHocPhi = ?`
      ).run(tenHocPhi, donGiaTinChi, ngayApDung, hanNop, maHocPhi);

      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'CAP_NHAT_BIEU_HOC_PHI',
        doiTuong: maHocPhi,
        noiDung: `Cập nhật biểu mức học phí ${maHocPhi}: đơn giá ${donGiaTinChi}, áp dụng ${ngayApDung}, hạn nộp ${hanNop}`,
      });

      const updated = db.prepare('SELECT * FROM HOCPHI WHERE maHocPhi = ?').get(maHocPhi);
      return {
        ...updated,
        donGiaTinChi: Number(updated.donGiaTinChi),
      };
    });

    const tuitionRate = updateTx();
    return res.status(200).json({
      message: 'Cập nhật biểu mức học phí thành công',
      tuitionRate,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// DELETE /api/finance/tuition-rates/:maHocPhi
router.delete('/tuition-rates/:maHocPhi', requirePermission('Q33'), (req, res, next) => {
  try {
    const maHocPhi = typeof req.params.maHocPhi === 'string' ? req.params.maHocPhi.trim() : '';
    if (!maHocPhi) {
      return res.status(400).json({ message: 'Mã biểu mức học phí không hợp lệ' });
    }

    const existing = db.prepare('SELECT * FROM HOCPHI WHERE maHocPhi = ?').get(maHocPhi);
    if (!existing) {
      return res.status(404).json({ message: 'Không tìm thấy biểu mức học phí' });
    }

    const refRow = db
      .prepare('SELECT COUNT(*) AS cnt FROM KHOANTHU WHERE maHocPhi = ?')
      .get(maHocPhi);
    if (refRow && refRow.cnt > 0) {
      return res.status(409).json({
        message: 'Không thể xóa biểu mức học phí đang được tham chiếu bởi khoản thu',
      });
    }

    const deleteTx = db.transaction(() => {
      const checkRef = db
        .prepare('SELECT COUNT(*) AS cnt FROM KHOANTHU WHERE maHocPhi = ?')
        .get(maHocPhi);
      if (checkRef && checkRef.cnt > 0) {
        throw new HttpError(409, 'Không thể xóa biểu mức học phí đang được tham chiếu bởi khoản thu');
      }

      db.prepare('DELETE FROM HOCPHI WHERE maHocPhi = ?').run(maHocPhi);

      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'XOA_BIEU_HOC_PHI',
        doiTuong: maHocPhi,
        noiDung: `Xóa biểu mức học phí ${maHocPhi} (${existing.tenHocPhi})`,
      });
    });

    deleteTx();
    return res.status(200).json({
      message: 'Xóa biểu mức học phí thành công',
      maHocPhi,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// =============================================================================
// 2. Invoices (KHOANTHU) CRUD (Q34)
// =============================================================================

// GET /api/finance/invoices
router.get('/invoices', requirePermission('Q34'), (req, res, next) => {
  try {
    const { todayYMD } = syncAndSummarizeTuition(db);
    const query = req.query && typeof req.query === 'object' ? req.query : {};
    const conditions = [];
    const params = [];

    if (query.maSinhVien !== undefined && query.maSinhVien !== '') {
      if (typeof query.maSinhVien !== 'string') {
        return res.status(400).json({ message: 'Tham số maSinhVien không hợp lệ' });
      }
      const maSinhVien = query.maSinhVien.trim();
      if (maSinhVien) {
        conditions.push('kt.maSinhVien = ?');
        params.push(maSinhVien);
      }
    }

    if (query.trangThai !== undefined && query.trangThai !== '') {
      if (typeof query.trangThai !== 'string') {
        return res.status(400).json({ message: 'Tham số trangThai không hợp lệ' });
      }
      const trangThai = query.trangThai.trim();
      if (!VALID_INVOICE_STATUSES.includes(trangThai)) {
        return res.status(400).json({ message: 'Trạng thái khoản thu không hợp lệ' });
      }
      conditions.push('kt.trangThai = ?');
      params.push(trangThai);
    }

    if (query.maHocPhi !== undefined && query.maHocPhi !== '') {
      if (typeof query.maHocPhi !== 'string') {
        return res.status(400).json({ message: 'Tham số maHocPhi không hợp lệ' });
      }
      const maHocPhi = query.maHocPhi.trim();
      if (maHocPhi) {
        conditions.push('kt.maHocPhi = ?');
        params.push(maHocPhi);
      }
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = db
      .prepare(
        `SELECT kt.maKhoanThu,
                kt.maSinhVien,
                sv.hoTen AS tenSinhVien,
                sv.lopSinhHoat,
                kt.maHocPhi,
                hp.tenHocPhi,
                hp.donGiaTinChi,
                kt.noiDung,
                kt.soTienPhaiThu,
                kt.hanNop,
                kt.trangThai,
                tt.maThanhToan,
                tt.maChungTu,
                tt.soTienNop,
                tt.thoiDiem AS thoiDiemThanhToan,
                tt.maNhanVienCapNhat
         FROM KHOANTHU kt
         JOIN SINHVIEN sv ON kt.maSinhVien = sv.maSinhVien
         LEFT JOIN HOCPHI hp ON kt.maHocPhi = hp.maHocPhi
         LEFT JOIN THANHTOAN tt ON kt.maKhoanThu = tt.maKhoanThu
         ${whereClause}
         ORDER BY kt.hanNop DESC, kt.maKhoanThu ASC`
      )
      .all(...params);

    const invoices = rows.map((row) => ({
      ...row,
      donGiaTinChi:
        row.donGiaTinChi !== null && row.donGiaTinChi !== undefined
          ? Number(row.donGiaTinChi)
          : null,
      soTienPhaiThu: Number(row.soTienPhaiThu),
      soTienNop:
        row.soTienNop !== null && row.soTienNop !== undefined
          ? Number(row.soTienNop)
          : null,
      quaHan: Boolean(row.trangThai !== 'DaDong' && String(row.hanNop) < todayYMD),
    }));

    return res.status(200).json({ invoices });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// POST /api/finance/invoices
router.post('/invoices', requirePermission('Q34'), (req, res, next) => {
  try {
    const body = getBody(req);

    if (typeof body.maSinhVien !== 'string' || body.maSinhVien.trim() === '') {
      return res.status(400).json({ message: 'Vui lòng cung cấp maSinhVien hợp lệ' });
    }
    const maSinhVien = body.maSinhVien.trim();
    const student = db
      .prepare('SELECT maSinhVien, hoTen FROM SINHVIEN WHERE maSinhVien = ?')
      .get(maSinhVien);
    if (!student) {
      return res.status(404).json({ message: 'Không tìm thấy sinh viên' });
    }

    let maKhoanThu;
    if (body.maKhoanThu !== undefined) {
      if (typeof body.maKhoanThu !== 'string' || body.maKhoanThu.trim() === '') {
        return res.status(400).json({ message: 'Mã khoản thu không hợp lệ' });
      }
      maKhoanThu = body.maKhoanThu.trim();
      const dupInvoice = db.prepare('SELECT 1 FROM KHOANTHU WHERE maKhoanThu = ?').get(maKhoanThu);
      if (dupInvoice) {
        return res.status(409).json({ message: 'Mã khoản thu đã tồn tại' });
      }
    } else {
      maKhoanThu = generateUniqueId(db, 'KHOANTHU', 'maKhoanThu', 'KT');
    }

    if (body.trangThai !== undefined) {
      if (typeof body.trangThai !== 'string') {
        return res.status(400).json({ message: 'Trạng thái khoản thu không hợp lệ' });
      }
      const requestedStatus = body.trangThai.trim();
      if (requestedStatus === 'DaDong') {
        return res.status(400).json({
          message: 'Không thể tạo khoản thu trực tiếp ở trạng thái Đã đóng',
        });
      }
      if (!['ChuaDong', 'ConNo'].includes(requestedStatus)) {
        return res.status(400).json({ message: 'Trạng thái khoản thu không hợp lệ' });
      }
    }

    let maHocPhi = null;
    if (body.maHocPhi !== undefined && body.maHocPhi !== null) {
      if (typeof body.maHocPhi !== 'string') {
        return res.status(400).json({ message: 'Mã biểu mức học phí không hợp lệ' });
      }
      const trimmedFeeId = body.maHocPhi.trim();
      if (trimmedFeeId !== '') {
        maHocPhi = trimmedFeeId;
      }
    }

    let noiDung;
    let soTienPhaiThu;
    let hanNop;

    if (maHocPhi !== null) {
      const hocPhi = db.prepare('SELECT * FROM HOCPHI WHERE maHocPhi = ?').get(maHocPhi);
      if (!hocPhi) {
        return res.status(404).json({ message: 'Không tìm thấy biểu mức học phí' });
      }

      if (body.hanNop !== undefined && body.hanNop !== null && body.hanNop !== '') {
        hanNop = parseStrictCalendarDate(body.hanNop);
        if (!hanNop) {
          return res.status(400).json({ message: 'Hạn nộp phải đúng định dạng YYYY-MM-DD' });
        }
      } else {
        hanNop = hocPhi.hanNop;
      }

      if (body.soTienPhaiThu !== undefined) {
        const parsedAmount = parseStrictNumber(body.soTienPhaiThu);
        if (parsedAmount === null || parsedAmount <= 0) {
          return res.status(400).json({ message: 'Số tiền phải thu phải là số lớn hơn 0' });
        }
        soTienPhaiThu = parsedAmount;
        if (body.noiDung !== undefined) {
          if (typeof body.noiDung !== 'string' || body.noiDung.trim() === '') {
            return res.status(400).json({ message: 'Nội dung khoản thu không được để trống' });
          }
          noiDung = body.noiDung.trim();
        } else {
          noiDung = hocPhi.tenHocPhi;
        }
      } else {
        let targetMaHocKy;
        if (body.maHocKy !== undefined && body.maHocKy !== null && body.maHocKy !== '') {
          if (typeof body.maHocKy !== 'string' || body.maHocKy.trim() === '') {
            return res.status(400).json({ message: 'Mã học kỳ không hợp lệ' });
          }
          targetMaHocKy = body.maHocKy.trim();
          const semester = db
            .prepare('SELECT maHocKy FROM HOCKY WHERE maHocKy = ?')
            .get(targetMaHocKy);
          if (!semester) {
            return res.status(404).json({ message: 'Không tìm thấy học kỳ' });
          }
        } else {
          const currentSemester = getCurrentSemester(db);
          if (!currentSemester) {
            return res.status(400).json({
              message: 'Không tìm thấy học kỳ hiện tại để tự tính học phí',
            });
          }
          targetMaHocKy = currentSemester.maHocKy;
        }

        const creditRow = db
          .prepare(
            `SELECT COALESCE(SUM(hp.soTinChi), 0) AS totalCredits
             FROM DANGKY dk
             JOIN LOPHOCPHAN lhp ON dk.maLopHocPhan = lhp.maLopHocPhan
             JOIN HOCPHAN hp ON lhp.maHocPhan = hp.maHocPhan
             WHERE dk.maSinhVien = ?
               AND dk.trangThai = 'ConHieuLuc'
               AND hp.maHocKy = ?`
          )
          .get(maSinhVien, targetMaHocKy);

        const totalCredits = creditRow ? Number(creditRow.totalCredits || 0) : 0;
        const computedAmount = totalCredits * Number(hocPhi.donGiaTinChi);
        if (!Number.isFinite(computedAmount) || computedAmount <= 0) {
          return res.status(400).json({
            message: 'Số tiền phải thu tự tính phải lớn hơn 0',
          });
        }

        soTienPhaiThu = computedAmount;
        if (body.noiDung !== undefined) {
          if (typeof body.noiDung !== 'string' || body.noiDung.trim() === '') {
            return res.status(400).json({ message: 'Nội dung khoản thu không được để trống' });
          }
          noiDung = body.noiDung.trim();
        } else {
          noiDung = `${hocPhi.tenHocPhi} (${totalCredits} tín chỉ)`;
        }
      }
    } else {
      if (typeof body.noiDung !== 'string' || body.noiDung.trim() === '') {
        return res.status(400).json({ message: 'Nội dung khoản thu không được để trống' });
      }
      noiDung = body.noiDung.trim();

      const parsedAmount = parseStrictNumber(body.soTienPhaiThu);
      if (parsedAmount === null || parsedAmount <= 0) {
        return res.status(400).json({ message: 'Số tiền phải thu phải là số lớn hơn 0' });
      }
      soTienPhaiThu = parsedAmount;

      hanNop = parseStrictCalendarDate(body.hanNop);
      if (!hanNop) {
        return res.status(400).json({ message: 'Hạn nộp phải đúng định dạng YYYY-MM-DD' });
      }
    }

    const todayYMD = getNowDateYMD();
    const trangThai = hanNop < todayYMD ? 'ConNo' : 'ChuaDong';

    const createInvoiceTx = db.transaction(() => {
      const dup = db.prepare('SELECT 1 FROM KHOANTHU WHERE maKhoanThu = ?').get(maKhoanThu);
      if (dup) {
        throw new HttpError(409, 'Mã khoản thu đã tồn tại');
      }

      db.prepare(
        `INSERT INTO KHOANTHU (maKhoanThu, maSinhVien, maHocPhi, noiDung, soTienPhaiThu, hanNop, trangThai)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(maKhoanThu, maSinhVien, maHocPhi, noiDung, soTienPhaiThu, hanNop, trangThai);

      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'TAO_KHOAN_THU',
        doiTuong: maKhoanThu,
        noiDung: `Tạo khoản thu ${maKhoanThu} cho ${maSinhVien}: ${soTienPhaiThu}, hạn nộp ${hanNop}, trạng thái ${trangThai}`,
      });

      return getInvoiceDetail(maKhoanThu, todayYMD);
    });

    const invoice = createInvoiceTx();
    return res.status(201).json({
      message: 'Tạo khoản thu thành công',
      invoice,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// PUT /api/finance/invoices/:maKhoanThu
router.put('/invoices/:maKhoanThu', requirePermission('Q34'), (req, res, next) => {
  try {
    const maKhoanThu = typeof req.params.maKhoanThu === 'string' ? req.params.maKhoanThu.trim() : '';
    if (!maKhoanThu) {
      return res.status(400).json({ message: 'Mã khoản thu không hợp lệ' });
    }

    const existing = db.prepare('SELECT * FROM KHOANTHU WHERE maKhoanThu = ?').get(maKhoanThu);
    if (!existing) {
      return res.status(404).json({ message: 'Không tìm thấy khoản thu' });
    }

    const existingPayment = db
      .prepare('SELECT maThanhToan FROM THANHTOAN WHERE maKhoanThu = ?')
      .get(maKhoanThu);
    if (existing.trangThai === 'DaDong' || existingPayment) {
      return res.status(409).json({ message: 'Không thể chỉnh sửa khoản thu đã thanh toán' });
    }

    const body = getBody(req);

    if (body.trangThai !== undefined) {
      if (typeof body.trangThai !== 'string') {
        return res.status(400).json({ message: 'Trạng thái khoản thu không hợp lệ' });
      }
      const reqStatus = body.trangThai.trim();
      if (reqStatus === 'DaDong') {
        return res.status(400).json({
          message: 'Không thể đặt trạng thái Đã đóng trực tiếp, vui lòng sử dụng chức năng ghi nhận thanh toán',
        });
      }
      if (!['ChuaDong', 'ConNo'].includes(reqStatus)) {
        return res.status(400).json({ message: 'Trạng thái khoản thu không hợp lệ' });
      }
    }

    let maSinhVien = existing.maSinhVien;
    if (body.maSinhVien !== undefined) {
      if (typeof body.maSinhVien !== 'string' || body.maSinhVien.trim() === '') {
        return res.status(400).json({ message: 'Mã sinh viên không hợp lệ' });
      }
      maSinhVien = body.maSinhVien.trim();
      const sv = db.prepare('SELECT maSinhVien FROM SINHVIEN WHERE maSinhVien = ?').get(maSinhVien);
      if (!sv) {
        return res.status(404).json({ message: 'Không tìm thấy sinh viên' });
      }
    }

    let maHocPhi = existing.maHocPhi;
    if (body.maHocPhi !== undefined) {
      if (body.maHocPhi === null || (typeof body.maHocPhi === 'string' && body.maHocPhi.trim() === '')) {
        maHocPhi = null;
      } else if (typeof body.maHocPhi !== 'string') {
        return res.status(400).json({ message: 'Mã biểu mức học phí không hợp lệ' });
      } else {
        maHocPhi = body.maHocPhi.trim();
        const hp = db.prepare('SELECT maHocPhi FROM HOCPHI WHERE maHocPhi = ?').get(maHocPhi);
        if (!hp) {
          return res.status(404).json({ message: 'Không tìm thấy biểu mức học phí' });
        }
      }
    }

    let noiDung = existing.noiDung;
    if (body.noiDung !== undefined) {
      if (typeof body.noiDung !== 'string' || body.noiDung.trim() === '') {
        return res.status(400).json({ message: 'Nội dung khoản thu không được để trống' });
      }
      noiDung = body.noiDung.trim();
    }

    let soTienPhaiThu = Number(existing.soTienPhaiThu);
    if (body.soTienPhaiThu !== undefined) {
      const parsedAmount = parseStrictNumber(body.soTienPhaiThu);
      if (parsedAmount === null || parsedAmount <= 0) {
        return res.status(400).json({ message: 'Số tiền phải thu phải là số lớn hơn 0' });
      }
      soTienPhaiThu = parsedAmount;
    }

    let hanNop = existing.hanNop;
    if (body.hanNop !== undefined) {
      const parsedHanNop = parseStrictCalendarDate(body.hanNop);
      if (!parsedHanNop) {
        return res.status(400).json({ message: 'Hạn nộp phải đúng định dạng YYYY-MM-DD' });
      }
      hanNop = parsedHanNop;
    }

    const todayYMD = getNowDateYMD();
    let trangThai;
    if (body.trangThai !== undefined) {
      const reqStatus = body.trangThai.trim();
      trangThai = hanNop < todayYMD && reqStatus === 'ChuaDong' ? 'ConNo' : reqStatus;
    } else {
      trangThai = hanNop < todayYMD ? 'ConNo' : 'ChuaDong';
    }

    const updateTx = db.transaction(() => {
      const current = db.prepare('SELECT trangThai FROM KHOANTHU WHERE maKhoanThu = ?').get(maKhoanThu);
      if (!current) {
        throw new HttpError(404, 'Không tìm thấy khoản thu');
      }
      const payCheck = db
        .prepare('SELECT maThanhToan FROM THANHTOAN WHERE maKhoanThu = ?')
        .get(maKhoanThu);
      if (current.trangThai === 'DaDong' || payCheck) {
        throw new HttpError(409, 'Không thể chỉnh sửa khoản thu đã thanh toán');
      }

      db.prepare(
        `UPDATE KHOANTHU
         SET maSinhVien = ?, maHocPhi = ?, noiDung = ?, soTienPhaiThu = ?, hanNop = ?, trangThai = ?
         WHERE maKhoanThu = ?`
      ).run(maSinhVien, maHocPhi, noiDung, soTienPhaiThu, hanNop, trangThai, maKhoanThu);

      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'CAP_NHAT_KHOAN_THU',
        doiTuong: maKhoanThu,
        noiDung: `Cập nhật khoản thu ${maKhoanThu}: số tiền ${soTienPhaiThu}, hạn nộp ${hanNop}, trạng thái ${trangThai}`,
      });

      return getInvoiceDetail(maKhoanThu, todayYMD);
    });

    const invoice = updateTx();
    return res.status(200).json({
      message: 'Cập nhật khoản thu thành công',
      invoice,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// DELETE /api/finance/invoices/:maKhoanThu
router.delete('/invoices/:maKhoanThu', requirePermission('Q34'), (req, res, next) => {
  try {
    const maKhoanThu = typeof req.params.maKhoanThu === 'string' ? req.params.maKhoanThu.trim() : '';
    if (!maKhoanThu) {
      return res.status(400).json({ message: 'Mã khoản thu không hợp lệ' });
    }

    const existing = db.prepare('SELECT * FROM KHOANTHU WHERE maKhoanThu = ?').get(maKhoanThu);
    if (!existing) {
      return res.status(404).json({ message: 'Không tìm thấy khoản thu' });
    }

    const existingPayment = db
      .prepare('SELECT maThanhToan FROM THANHTOAN WHERE maKhoanThu = ?')
      .get(maKhoanThu);
    if (existing.trangThai === 'DaDong' || existingPayment) {
      return res.status(409).json({
        message: 'Không thể xóa khoản thu đã thanh toán hoặc đã có chứng từ thanh toán',
      });
    }

    const deleteTx = db.transaction(() => {
      const current = db.prepare('SELECT trangThai FROM KHOANTHU WHERE maKhoanThu = ?').get(maKhoanThu);
      if (!current) {
        throw new HttpError(404, 'Không tìm thấy khoản thu');
      }
      const payCheck = db
        .prepare('SELECT maThanhToan FROM THANHTOAN WHERE maKhoanThu = ?')
        .get(maKhoanThu);
      if (current.trangThai === 'DaDong' || payCheck) {
        throw new HttpError(
          409,
          'Không thể xóa khoản thu đã thanh toán hoặc đã có chứng từ thanh toán'
        );
      }

      db.prepare('DELETE FROM KHOANTHU WHERE maKhoanThu = ?').run(maKhoanThu);

      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'XOA_KHOAN_THU',
        doiTuong: maKhoanThu,
        noiDung: `Xóa khoản thu ${maKhoanThu} (${existing.maSinhVien})`,
      });
    });

    deleteTx();
    return res.status(200).json({
      message: 'Xóa khoản thu thành công',
      maKhoanThu,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// =============================================================================
// 3. Payments & Debt Tracking (Q35, Q36, Q15)
// =============================================================================

// GET /api/finance/payments/student/:maSinhVien (Q35/Q36 - Sequence 04A lookup)
router.get('/payments/student/:maSinhVien', requirePermission('Q35'), (req, res, next) => {
  try {
    const maSinhVien = typeof req.params.maSinhVien === 'string' ? req.params.maSinhVien.trim() : '';
    if (!maSinhVien) {
      return res.status(400).json({ message: 'Mã sinh viên không hợp lệ' });
    }

    const sinhVien = db
      .prepare(
        `SELECT maSinhVien, hoTen, ngaySinh, gioiTinh, email, soDienThoai, diaChi, lopSinhHoat, maTaiKhoan
         FROM SINHVIEN
         WHERE maSinhVien = ?`
      )
      .get(maSinhVien);
    if (!sinhVien) {
      return res.status(404).json({ message: 'Không tìm thấy sinh viên' });
    }

    const summary = syncAndSummarizeTuition(db, maSinhVien);
    return res.status(200).json({
      sinhVien,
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

// GET /api/finance/payments (Q15/Q35)
router.get('/payments', requirePermission('Q35'), (req, res, next) => {
  try {
    const query = req.query && typeof req.query === 'object' ? req.query : {};
    const conditions = [];
    const params = [];

    if (query.maSinhVien !== undefined && query.maSinhVien !== '') {
      if (typeof query.maSinhVien !== 'string') {
        return res.status(400).json({ message: 'Tham số maSinhVien không hợp lệ' });
      }
      const maSinhVien = query.maSinhVien.trim();
      if (maSinhVien) {
        conditions.push('kt.maSinhVien = ?');
        params.push(maSinhVien);
      }
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = db
      .prepare(
        `SELECT tt.maThanhToan,
                tt.maKhoanThu,
                tt.maChungTu,
                tt.soTienNop,
                tt.thoiDiem,
                tt.maNhanVienCapNhat,
                nv.hoTen AS tenNhanVienCapNhat,
                kt.maSinhVien,
                sv.hoTen AS tenSinhVien,
                sv.lopSinhHoat,
                kt.maHocPhi,
                hp.tenHocPhi,
                kt.noiDung,
                kt.soTienPhaiThu,
                kt.hanNop,
                kt.trangThai
         FROM THANHTOAN tt
         JOIN KHOANTHU kt ON tt.maKhoanThu = kt.maKhoanThu
         JOIN SINHVIEN sv ON kt.maSinhVien = sv.maSinhVien
         LEFT JOIN HOCPHI hp ON kt.maHocPhi = hp.maHocPhi
         LEFT JOIN NHANVIEN nv ON tt.maNhanVienCapNhat = nv.maNhanVien
         ${whereClause}
         ORDER BY datetime(tt.thoiDiem) DESC, tt.maThanhToan DESC`
      )
      .all(...params);

    const payments = rows.map((row) => ({
      ...row,
      soTienNop: Number(row.soTienNop),
      soTienPhaiThu: Number(row.soTienPhaiThu),
    }));

    return res.status(200).json({ payments });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// POST /api/finance/payments (Q35 - Sequence 04A)
router.post('/payments', requirePermission('Q35'), (req, res, next) => {
  try {
    const staff = requireStaffProfile(db, req);
    const body = getBody(req);

    if (typeof body.maKhoanThu !== 'string' || body.maKhoanThu.trim() === '') {
      return res.status(400).json({ message: 'Vui lòng cung cấp maKhoanThu hợp lệ' });
    }
    const maKhoanThu = body.maKhoanThu.trim();

    if (typeof body.maChungTu !== 'string' || body.maChungTu.trim() === '') {
      return res.status(400).json({ message: 'Vui lòng cung cấp maChungTu hợp lệ' });
    }
    const maChungTu = body.maChungTu.trim();

    const soTienNop = parseStrictNumber(body.soTienNop);
    if (soTienNop === null || soTienNop <= 0) {
      return res.status(400).json({
        message: 'Số tiền nộp phải lớn hơn 0 và bằng đúng số tiền phải thu',
      });
    }

    let filterMaSinhVien = null;
    if (body.maSinhVien !== undefined && body.maSinhVien !== null && body.maSinhVien !== '') {
      if (typeof body.maSinhVien !== 'string') {
        return res.status(400).json({ message: 'Mã sinh viên không hợp lệ' });
      }
      filterMaSinhVien = body.maSinhVien.trim();
    }

    const existingInvoice = db
      .prepare('SELECT * FROM KHOANTHU WHERE maKhoanThu = ?')
      .get(maKhoanThu);
    if (!existingInvoice) {
      return res.status(404).json({ message: 'Không tìm thấy khoản thu' });
    }

    if (filterMaSinhVien && existingInvoice.maSinhVien !== filterMaSinhVien) {
      return res.status(400).json({ message: 'Khoản thu không thuộc sinh viên đã chọn' });
    }

    const todayYMD = getNowDateYMD();
    if (existingInvoice.trangThai === 'ChuaDong' && String(existingInvoice.hanNop) < todayYMD) {
      db.prepare(
        `UPDATE KHOANTHU
         SET trangThai = 'ConNo'
         WHERE maKhoanThu = ? AND trangThai = 'ChuaDong'`
      ).run(maKhoanThu);
      existingInvoice.trangThai = 'ConNo';
    }

    if (existingInvoice.trangThai === 'DaDong') {
      return res.status(409).json({ message: 'Khoản thu này đã được thanh toán' });
    }

    const existingPaymentForInvoice = db
      .prepare('SELECT maThanhToan FROM THANHTOAN WHERE maKhoanThu = ?')
      .get(maKhoanThu);
    if (existingPaymentForInvoice) {
      return res.status(409).json({ message: 'Khoản thu này đã được thanh toán' });
    }

    const dupReceipt = db
      .prepare('SELECT maThanhToan FROM THANHTOAN WHERE maChungTu = ?')
      .get(maChungTu);
    if (dupReceipt) {
      return res.status(409).json({ message: 'Mã chứng từ đã tồn tại' });
    }

    if (!(Number(soTienNop) > 0 && Number(soTienNop) === Number(existingInvoice.soTienPhaiThu))) {
      return res.status(400).json({
        message: 'Số tiền nộp phải lớn hơn 0 và bằng đúng số tiền phải thu',
      });
    }

    const recordPaymentTx = db.transaction(() => {
      const currentInvoice = db
        .prepare('SELECT * FROM KHOANTHU WHERE maKhoanThu = ?')
        .get(maKhoanThu);
      if (!currentInvoice) {
        throw new HttpError(404, 'Không tìm thấy khoản thu');
      }

      if (currentInvoice.trangThai === 'ChuaDong' && String(currentInvoice.hanNop) < todayYMD) {
        db.prepare(
          `UPDATE KHOANTHU
           SET trangThai = 'ConNo'
           WHERE maKhoanThu = ? AND trangThai = 'ChuaDong'`
        ).run(maKhoanThu);
        currentInvoice.trangThai = 'ConNo';
      }

      if (currentInvoice.trangThai === 'DaDong') {
        throw new HttpError(409, 'Khoản thu này đã được thanh toán');
      }

      const dupPay = db
        .prepare('SELECT maThanhToan FROM THANHTOAN WHERE maKhoanThu = ?')
        .get(maKhoanThu);
      if (dupPay) {
        throw new HttpError(409, 'Khoản thu này đã được thanh toán');
      }

      const dupChungTu = db
        .prepare('SELECT maThanhToan FROM THANHTOAN WHERE maChungTu = ?')
        .get(maChungTu);
      if (dupChungTu) {
        throw new HttpError(409, 'Mã chứng từ đã tồn tại');
      }

      if (!(Number(soTienNop) > 0 && Number(soTienNop) === Number(currentInvoice.soTienPhaiThu))) {
        throw new HttpError(400, 'Số tiền nộp phải lớn hơn 0 và bằng đúng số tiền phải thu');
      }

      const maThanhToan = generateUniqueId(db, 'THANHTOAN', 'maThanhToan', 'TT');

      db.prepare(
        `INSERT INTO THANHTOAN (maThanhToan, maKhoanThu, maChungTu, soTienNop, thoiDiem, maNhanVienCapNhat)
         VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP, ?)`
      ).run(maThanhToan, maKhoanThu, maChungTu, soTienNop, staff.maNhanVien);

      const updateResult = db
        .prepare(
          `UPDATE KHOANTHU
           SET trangThai = 'DaDong'
           WHERE maKhoanThu = ? AND trangThai != 'DaDong'`
        )
        .run(maKhoanThu);

      if (updateResult.changes !== 1) {
        throw new HttpError(409, 'Khoản thu này đã được thanh toán');
      }

      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'GHI_NHAN_THANH_TOAN',
        doiTuong: maKhoanThu,
        noiDung: `Ghi nhận thanh toán ${maThanhToan} cho khoản thu ${maKhoanThu} (${currentInvoice.maSinhVien}), chứng từ ${maChungTu}, số tiền ${soTienNop}`,
      });

      const thanhToan = db
        .prepare(
          `SELECT tt.maThanhToan,
                  tt.maKhoanThu,
                  tt.maChungTu,
                  tt.soTienNop,
                  tt.thoiDiem,
                  tt.maNhanVienCapNhat,
                  nv.hoTen AS tenNhanVienCapNhat
           FROM THANHTOAN tt
           LEFT JOIN NHANVIEN nv ON tt.maNhanVienCapNhat = nv.maNhanVien
           WHERE tt.maThanhToan = ?`
        )
        .get(maThanhToan);

      const khoanThu = getInvoiceDetail(maKhoanThu, todayYMD);

      return {
        thanhToan: {
          ...thanhToan,
          soTienNop: Number(thanhToan.soTienNop),
        },
        khoanThu,
      };
    });

    const result = recordPaymentTx();
    return res.status(201).json({
      message: 'Ghi nhận thanh toán thành công',
      thanhToan: result.thanhToan,
      khoanThu: result.khoanThu,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// GET /api/finance/debts (Q36)
router.get('/debts', requirePermission('Q36'), (req, res, next) => {
  try {
    const { todayYMD } = syncAndSummarizeTuition(db);
    const query = req.query && typeof req.query === 'object' ? req.query : {};
    const conditions = ["kt.trangThai IN ('ChuaDong', 'ConNo')"];
    const params = [];

    if (query.lopSinhHoat !== undefined && query.lopSinhHoat !== '') {
      if (typeof query.lopSinhHoat !== 'string') {
        return res.status(400).json({ message: 'Tham số lopSinhHoat không hợp lệ' });
      }
      const lopSinhHoat = query.lopSinhHoat.trim();
      if (lopSinhHoat) {
        conditions.push('sv.lopSinhHoat = ?');
        params.push(lopSinhHoat);
      }
    }

    if (query.maSinhVien !== undefined && query.maSinhVien !== '') {
      if (typeof query.maSinhVien !== 'string') {
        return res.status(400).json({ message: 'Tham số maSinhVien không hợp lệ' });
      }
      const maSinhVien = query.maSinhVien.trim();
      if (maSinhVien) {
        conditions.push('kt.maSinhVien = ?');
        params.push(maSinhVien);
      }
    }

    if (query.quaHan !== undefined && query.quaHan !== '') {
      const val = String(query.quaHan).trim().toLowerCase();
      if (!['true', 'false', '1', '0'].includes(val)) {
        return res.status(400).json({ message: 'Tham số quaHan không hợp lệ' });
      }
      if (val === 'true' || val === '1') {
        conditions.push("(kt.trangThai = 'ConNo' OR date(kt.hanNop) < date(?))");
        params.push(todayYMD);
      } else {
        conditions.push("kt.trangThai = 'ChuaDong' AND date(kt.hanNop) >= date(?)");
        params.push(todayYMD);
      }
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;
    const rows = db
      .prepare(
        `SELECT kt.maKhoanThu,
                kt.maSinhVien,
                sv.hoTen AS tenSinhVien,
                sv.lopSinhHoat,
                sv.email,
                sv.soDienThoai,
                kt.maHocPhi,
                hp.tenHocPhi,
                kt.noiDung,
                kt.soTienPhaiThu,
                kt.hanNop,
                kt.trangThai
         FROM KHOANTHU kt
         JOIN SINHVIEN sv ON kt.maSinhVien = sv.maSinhVien
         LEFT JOIN HOCPHI hp ON kt.maHocPhi = hp.maHocPhi
         ${whereClause}
         ORDER BY kt.hanNop ASC, kt.maSinhVien ASC, kt.maKhoanThu ASC`
      )
      .all(...params);

    const debts = rows.map((row) => ({
      ...row,
      soTienPhaiThu: Number(row.soTienPhaiThu),
      quaHan: Boolean(String(row.hanNop) < todayYMD || row.trangThai === 'ConNo'),
    }));

    const tongNo = debts.reduce((sum, item) => sum + item.soTienPhaiThu, 0);
    const soKhoanQuaHan = debts.filter((item) => item.quaHan).length;

    return res.status(200).json({
      todayYMD,
      tongNo,
      soKhoanNo: debts.length,
      soKhoanQuaHan,
      debts,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// =============================================================================
// 4. Finance Statistics (Q37)
// =============================================================================

// GET /api/finance/stats
router.get('/stats', requirePermission('Q37'), (req, res, next) => {
  try {
    const { todayYMD } = syncAndSummarizeTuition(db);

    const rows = db
      .prepare(
        `SELECT kt.maKhoanThu,
                kt.maSinhVien,
                sv.lopSinhHoat,
                kt.soTienPhaiThu,
                kt.hanNop,
                kt.trangThai,
                COALESCE(tt.soTienNop, 0) AS soTienNop
         FROM KHOANTHU kt
         JOIN SINHVIEN sv ON kt.maSinhVien = sv.maSinhVien
         LEFT JOIN THANHTOAN tt ON kt.maKhoanThu = tt.maKhoanThu`
      )
      .all();

    let phaiThu = 0;
    let daThu = 0;
    let soKhoanQuaHan = 0;

    const statusBuckets = new Map();
    for (const status of VALID_INVOICE_STATUSES) {
      statusBuckets.set(status, {
        trangThai: status,
        soKhoan: 0,
        phaiThu: 0,
        daThu: 0,
        conNo: 0,
      });
    }

    const classBuckets = new Map();
    const khoaBuckets = new Map();

    for (const row of rows) {
      const amountDue = Number(row.soTienPhaiThu || 0);
      const amountPaid = Number(row.soTienNop || 0);
      const debt = amountDue - amountPaid;
      const isOverdue = row.trangThai !== 'DaDong' && String(row.hanNop) < todayYMD;

      phaiThu += amountDue;
      daThu += amountPaid;
      if (isOverdue) {
        soKhoanQuaHan += 1;
      }

      const stBucket = statusBuckets.get(row.trangThai) || {
        trangThai: row.trangThai,
        soKhoan: 0,
        phaiThu: 0,
        daThu: 0,
        conNo: 0,
      };
      stBucket.soKhoan += 1;
      stBucket.phaiThu += amountDue;
      stBucket.daThu += amountPaid;
      stBucket.conNo += debt;
      statusBuckets.set(row.trangThai, stBucket);

      const lop = row.lopSinhHoat && String(row.lopSinhHoat).trim() !== ''
        ? String(row.lopSinhHoat).trim()
        : 'Chưa phân lớp';
      if (!classBuckets.has(lop)) {
        classBuckets.set(lop, {
          lopSinhHoat: lop,
          _students: new Set(),
          soKhoan: 0,
          phaiThu: 0,
          daThu: 0,
          conNo: 0,
        });
      }
      const clBucket = classBuckets.get(lop);
      clBucket._students.add(row.maSinhVien);
      clBucket.soKhoan += 1;
      clBucket.phaiThu += amountDue;
      clBucket.daThu += amountPaid;
      clBucket.conNo += debt;

      const khoa = lop !== 'Chưa phân lớp' && lop.includes('-') ? lop.split('-')[0] : lop;
      if (!khoaBuckets.has(khoa)) {
        khoaBuckets.set(khoa, {
          khoa,
          _students: new Set(),
          soKhoan: 0,
          phaiThu: 0,
          daThu: 0,
          conNo: 0,
        });
      }
      const khBucket = khoaBuckets.get(khoa);
      khBucket._students.add(row.maSinhVien);
      khBucket.soKhoan += 1;
      khBucket.phaiThu += amountDue;
      khBucket.daThu += amountPaid;
      khBucket.conNo += debt;
    }

    const byTrangThai = Array.from(statusBuckets.values());
    const byLopSinhHoat = Array.from(classBuckets.values())
      .map((item) => ({
        lopSinhHoat: item.lopSinhHoat,
        soSinhVien: item._students.size,
        soKhoan: item.soKhoan,
        phaiThu: item.phaiThu,
        daThu: item.daThu,
        conNo: item.conNo,
      }))
      .sort((a, b) => a.lopSinhHoat.localeCompare(b.lopSinhHoat));

    const byKhoa = Array.from(khoaBuckets.values())
      .map((item) => ({
        khoa: item.khoa,
        soSinhVien: item._students.size,
        soKhoan: item.soKhoan,
        phaiThu: item.phaiThu,
        daThu: item.daThu,
        conNo: item.conNo,
      }))
      .sort((a, b) => a.khoa.localeCompare(b.khoa));

    return res.status(200).json({
      todayYMD,
      phaiThu,
      daThu,
      conNo: phaiThu - daThu,
      tongKhoanThu: rows.length,
      soKhoanQuaHan,
      byTrangThai,
      byLopSinhHoat,
      byKhoa,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// =============================================================================
// 5. Finance Notifications (THONGBAO strictly 'HocPhi') (Q07)
// =============================================================================

// GET /api/finance/notifications
router.get('/notifications', requirePermission('Q07'), (req, res, next) => {
  try {
    const notifications = db
      .prepare(
        `SELECT tb.maThongBao,
                tb.tieuDe,
                tb.noiDung,
                tb.linhVuc,
                tb.ngayDang,
                tb.maNhanVienDang,
                tb.maTaiKhoanNhan,
                nv.hoTen AS tenNguoiDang,
                nv.donViCongTac
         FROM THONGBAO tb
         JOIN NHANVIEN nv ON tb.maNhanVienDang = nv.maNhanVien
         WHERE tb.linhVuc = 'HocPhi'
         ORDER BY datetime(tb.ngayDang) DESC, tb.maThongBao DESC`
      )
      .all();

    return res.status(200).json({ notifications });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// POST /api/finance/notifications
router.post('/notifications', requirePermission('Q07'), (req, res, next) => {
  try {
    const staff = requireStaffProfile(db, req);
    const body = getBody(req);

    if (body.linhVuc !== undefined) {
      if (typeof body.linhVuc !== 'string') {
        return res.status(400).json({ message: 'Lĩnh vực thông báo không hợp lệ' });
      }
      const requestedLinhVuc = body.linhVuc.trim();
      if (!VALID_LINH_VUC.includes(requestedLinhVuc)) {
        return res.status(400).json({ message: 'Lĩnh vực thông báo không hợp lệ' });
      }
      if (requestedLinhVuc !== 'HocPhi') {
        return res.status(403).json({
          message: 'Phòng Tài chính chỉ được quản lý thông báo lĩnh vực Học phí',
        });
      }
    }

    if (typeof body.tieuDe !== 'string' || body.tieuDe.trim() === '') {
      return res.status(400).json({ message: 'Tiêu đề thông báo không được để trống' });
    }
    if (typeof body.noiDung !== 'string' || body.noiDung.trim() === '') {
      return res.status(400).json({ message: 'Nội dung thông báo không được để trống' });
    }

    const tieuDe = body.tieuDe.trim();
    const noiDung = body.noiDung.trim();

    const createNotifTx = db.transaction(() => {
      const maThongBao = generateUniqueId(db, 'THONGBAO', 'maThongBao', 'TB');

      db.prepare(
        `INSERT INTO THONGBAO (maThongBao, tieuDe, noiDung, linhVuc, ngayDang, maNhanVienDang, maTaiKhoanNhan)
         VALUES (?, ?, ?, 'HocPhi', CURRENT_TIMESTAMP, ?, NULL)`
      ).run(maThongBao, tieuDe, noiDung, staff.maNhanVien);

      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'DANG_THONG_BAO_HOC_PHI',
        doiTuong: maThongBao,
        noiDung: `Đăng thông báo học phí ${maThongBao}: ${tieuDe}`,
      });

      return db
        .prepare(
          `SELECT tb.maThongBao,
                  tb.tieuDe,
                  tb.noiDung,
                  tb.linhVuc,
                  tb.ngayDang,
                  tb.maNhanVienDang,
                  tb.maTaiKhoanNhan,
                  nv.hoTen AS tenNguoiDang,
                  nv.donViCongTac
           FROM THONGBAO tb
           JOIN NHANVIEN nv ON tb.maNhanVienDang = nv.maNhanVien
           WHERE tb.maThongBao = ?`
        )
        .get(maThongBao);
    });

    const notification = createNotifTx();
    return res.status(201).json({
      message: 'Đăng thông báo học phí thành công',
      notification,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// PUT /api/finance/notifications/:maThongBao
router.put('/notifications/:maThongBao', requirePermission('Q07'), (req, res, next) => {
  try {
    requireStaffProfile(db, req);
    const maThongBao =
      typeof req.params.maThongBao === 'string' ? req.params.maThongBao.trim() : '';
    if (!maThongBao) {
      return res.status(400).json({ message: 'Mã thông báo không hợp lệ' });
    }

    const existing = db.prepare('SELECT * FROM THONGBAO WHERE maThongBao = ?').get(maThongBao);
    if (!existing) {
      return res.status(404).json({ message: 'Không tìm thấy thông báo' });
    }

    if (existing.linhVuc !== 'HocPhi') {
      return res.status(403).json({
        message: 'Phòng Tài chính chỉ được sửa thông báo lĩnh vực Học phí',
      });
    }

    const body = getBody(req);
    if (body.linhVuc !== undefined) {
      if (typeof body.linhVuc !== 'string') {
        return res.status(400).json({ message: 'Lĩnh vực thông báo không hợp lệ' });
      }
      const requestedLinhVuc = body.linhVuc.trim();
      if (!VALID_LINH_VUC.includes(requestedLinhVuc)) {
        return res.status(400).json({ message: 'Lĩnh vực thông báo không hợp lệ' });
      }
      if (requestedLinhVuc !== 'HocPhi') {
        return res.status(403).json({
          message: 'Phòng Tài chính chỉ được quản lý thông báo lĩnh vực Học phí',
        });
      }
    }

    let tieuDe = existing.tieuDe;
    if (body.tieuDe !== undefined) {
      if (typeof body.tieuDe !== 'string' || body.tieuDe.trim() === '') {
        return res.status(400).json({ message: 'Tiêu đề thông báo không được để trống' });
      }
      tieuDe = body.tieuDe.trim();
    }

    let noiDung = existing.noiDung;
    if (body.noiDung !== undefined) {
      if (typeof body.noiDung !== 'string' || body.noiDung.trim() === '') {
        return res.status(400).json({ message: 'Nội dung thông báo không được để trống' });
      }
      noiDung = body.noiDung.trim();
    }

    const updateNotifTx = db.transaction(() => {
      const current = db.prepare('SELECT linhVuc FROM THONGBAO WHERE maThongBao = ?').get(maThongBao);
      if (!current) {
        throw new HttpError(404, 'Không tìm thấy thông báo');
      }
      if (current.linhVuc !== 'HocPhi') {
        throw new HttpError(403, 'Phòng Tài chính chỉ được sửa thông báo lĩnh vực Học phí');
      }

      db.prepare(
        `UPDATE THONGBAO
         SET tieuDe = ?, noiDung = ?
         WHERE maThongBao = ? AND linhVuc = 'HocPhi'`
      ).run(tieuDe, noiDung, maThongBao);

      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'CAP_NHAT_THONG_BAO_HOC_PHI',
        doiTuong: maThongBao,
        noiDung: `Cập nhật thông báo học phí ${maThongBao}: ${tieuDe}`,
      });

      return db
        .prepare(
          `SELECT tb.maThongBao,
                  tb.tieuDe,
                  tb.noiDung,
                  tb.linhVuc,
                  tb.ngayDang,
                  tb.maNhanVienDang,
                  tb.maTaiKhoanNhan,
                  nv.hoTen AS tenNguoiDang,
                  nv.donViCongTac
           FROM THONGBAO tb
           JOIN NHANVIEN nv ON tb.maNhanVienDang = nv.maNhanVien
           WHERE tb.maThongBao = ?`
        )
        .get(maThongBao);
    });

    const notification = updateNotifTx();
    return res.status(200).json({
      message: 'Cập nhật thông báo học phí thành công',
      notification,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

// DELETE /api/finance/notifications/:maThongBao
router.delete('/notifications/:maThongBao', requirePermission('Q07'), (req, res, next) => {
  try {
    requireStaffProfile(db, req);
    const maThongBao =
      typeof req.params.maThongBao === 'string' ? req.params.maThongBao.trim() : '';
    if (!maThongBao) {
      return res.status(400).json({ message: 'Mã thông báo không hợp lệ' });
    }

    const existing = db.prepare('SELECT * FROM THONGBAO WHERE maThongBao = ?').get(maThongBao);
    if (!existing) {
      return res.status(404).json({ message: 'Không tìm thấy thông báo' });
    }

    if (existing.linhVuc !== 'HocPhi') {
      return res.status(403).json({
        message: 'Phòng Tài chính chỉ được xóa thông báo lĩnh vực Học phí',
      });
    }

    const deleteNotifTx = db.transaction(() => {
      const current = db.prepare('SELECT linhVuc FROM THONGBAO WHERE maThongBao = ?').get(maThongBao);
      if (!current) {
        throw new HttpError(404, 'Không tìm thấy thông báo');
      }
      if (current.linhVuc !== 'HocPhi') {
        throw new HttpError(403, 'Phòng Tài chính chỉ được xóa thông báo lĩnh vực Học phí');
      }

      db.prepare("DELETE FROM THONGBAO WHERE maThongBao = ? AND linhVuc = 'HocPhi'").run(maThongBao);

      ghiNhatKy(db, {
        maNguoiThucHien: req.user.maTaiKhoan,
        tenDangNhap: req.user.tenDangNhap,
        hanhDong: 'XOA_THONG_BAO_HOC_PHI',
        doiTuong: maThongBao,
        noiDung: `Xóa thông báo học phí ${maThongBao}: ${existing.tieuDe}`,
      });
    });

    deleteNotifTx();
    return res.status(200).json({
      message: 'Xóa thông báo học phí thành công',
      maThongBao,
    });
  } catch (err) {
    return handleRouteError(err, res, next);
  }
});

module.exports = router;
