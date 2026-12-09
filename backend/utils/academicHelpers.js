const crypto = require('crypto');

class HttpError extends Error {
  constructor(status, message, extra = null) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.extra = extra;
  }
}

function getBody(req) {
  return req && req.body && typeof req.body === 'object' && !Array.isArray(req.body)
    ? req.body
    : {};
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function getNowDateYMD(now = new Date()) {
  const d = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(d.getTime())) {
    throw new Error('Invalid date passed to getNowDateYMD');
  }
  const year = String(d.getFullYear()).padStart(4, '0');
  const month = pad2(d.getMonth() + 1);
  const day = pad2(d.getDate());
  return `${year}-${month}-${day}`;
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

function parseStrictTimeHHMM(value) {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  const match = /^(\d{2}):(\d{2})$/.exec(trimmed);
  if (!match) {
    return null;
  }
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (
    !Number.isInteger(hour) ||
    !Number.isInteger(minute) ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return null;
  }
  return `${pad2(hour)}:${pad2(minute)}`;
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

  const baseIso = `${String(year).padStart(4, '0')}-${pad2(month)}-${pad2(day)}T${pad2(hour)}:${pad2(minute)}:${pad2(second)}${dtMatch[7] !== undefined ? `.${msStr}` : ''}`;

  return {
    utcMs,
    hasTimezone: Boolean(tz),
    localIso: baseIso,
    utcIso: parsedDate.toISOString(),
  };
}

function formatNormalizedDateTime(parsed, forceUtc = false) {
  if (!parsed) {
    return null;
  }
  return forceUtc || parsed.hasTimezone ? parsed.utcIso : parsed.localIso;
}

function parseStoredTimestampMs(value, isEnd = false) {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  // Date-only: YYYY-MM-DD -> local start/end of day (no UTC midnight shift)
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);
    if (!isValidCalendarYMD(year, month, day)) {
      return null;
    }
    const localDate = isEnd
      ? new Date(year, month - 1, day, 23, 59, 59, 999)
      : new Date(year, month - 1, day, 0, 0, 0, 0);
    return localDate.getTime();
  }

  // Datetime with or without timezone: YYYY-MM-DD[T ]HH:mm(:ss(.sss)?)?(Z|[+-]HH:MM)?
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
  const ms = dtMatch[7] !== undefined ? Number(dtMatch[7].padEnd(3, '0')) : 0;
  const tz = dtMatch[8] || '';

  if (!isValidCalendarYMD(year, month, day)) {
    return null;
  }
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59 || second < 0 || second > 59) {
    return null;
  }

  if (tz) {
    const parsed = parseStrictDateTime(trimmed);
    return parsed ? parsed.utcMs : null;
  }

  // Explicit local wall-clock time without UTC shift
  const localDate = new Date(year, month - 1, day, hour, minute, second, ms);
  return localDate.getTime();
}

function parseStrictNumber(value) {
  if (
    value === null ||
    value === undefined ||
    typeof value === 'boolean' ||
    typeof value === 'object'
  ) {
    return null;
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed === '') {
      return null;
    }
    const num = Number(trimmed);
    return Number.isFinite(num) ? num : null;
  }
  return null;
}

function requireStaffProfile(db, req) {
  const user = req && req.user;
  if (
    !user ||
    user.loaiHoSo !== 'NHANVIEN' ||
    typeof user.maHoSo !== 'string' ||
    user.maHoSo.trim() === ''
  ) {
    throw new HttpError(403, 'Tài khoản chưa được liên kết hồ sơ nhân viên hợp lệ');
  }

  const maNhanVien = user.maHoSo.trim();
  const staff = db
    .prepare('SELECT * FROM NHANVIEN WHERE maNhanVien = ?')
    .get(maNhanVien);

  if (!staff) {
    throw new HttpError(403, 'Tài khoản chưa được liên kết hồ sơ nhân viên hợp lệ');
  }

  return staff;
}

function generateUniqueId(db, table, pkColumn, prefix) {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(table) || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(pkColumn)) {
    throw new Error('Invalid table or column identifier');
  }
  const checkStmt = db.prepare(`SELECT 1 FROM ${table} WHERE ${pkColumn} = ?`);
  for (let i = 0; i < 20; i += 1) {
    const candidate = `${prefix}_${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    if (!checkStmt.get(candidate)) {
      return candidate;
    }
  }
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()}`;
}

function getCurrentSemester(db, now = new Date()) {
  const todayYMD = getNowDateYMD(now);
  const row = db
    .prepare(
      `SELECT *
       FROM HOCKY
       WHERE date(ngayBatDau) <= date(?)
         AND date(?) <= date(ngayKetThuc)
       ORDER BY ngayBatDau DESC, maHocKy DESC
       LIMIT 1`
    )
    .get(todayYMD, todayYMD);
  return row || null;
}

function checkDeadlineWindow(db, maHocKy, loaiThoiHan, now = new Date()) {
  const deadline = db
    .prepare(
      `SELECT maHocKy, loaiThoiHan, batDau, ketThuc, maNguoiCapNhat, ngayCapNhat
       FROM THOIHANHOCKY
       WHERE maHocKy = ? AND loaiThoiHan = ?`
    )
    .get(maHocKy, loaiThoiHan);

  if (!deadline) {
    return {
      configured: false,
      isOpen: false,
      isBeforeStart: false,
      isExpired: false,
      deadline: null,
    };
  }

  const startMs = parseStoredTimestampMs(deadline.batDau, false);
  const endMs = parseStoredTimestampMs(deadline.ketThuc, true);
  const nowDate = now instanceof Date ? now : new Date(now);
  const nowMs = nowDate.getTime();

  if (startMs === null || endMs === null || Number.isNaN(nowMs)) {
    return {
      configured: false,
      isOpen: false,
      isBeforeStart: false,
      isExpired: false,
      deadline,
    };
  }

  const isBeforeStart = nowMs < startMs;
  const isExpired = nowMs > endMs;
  const isOpen = nowMs >= startMs && nowMs <= endMs;

  return {
    configured: true,
    isOpen,
    isBeforeStart,
    isExpired,
    deadline,
  };
}

function getSystemWeightsAndThresholds(db) {
  const rows = db
    .prepare(
      `SELECT tenThamSo, giaTri
       FROM CAUHINHHETHONG
       WHERE tenThamSo IN (
         'TY_TRONG_CC',
         'TY_TRONG_GK',
         'TY_TRONG_CK',
         'DIEM_DAT_TOI_THIEU',
         'SO_TIN_CHI_TOI_DA'
       )`
    )
    .all();

  const map = new Map();
  for (const row of rows) {
    map.set(row.tenThamSo, parseStrictNumber(row.giaTri));
  }

  const ccVal = map.get('TY_TRONG_CC');
  const gkVal = map.get('TY_TRONG_GK');
  const ckVal = map.get('TY_TRONG_CK');
  const minPassVal = map.get('DIEM_DAT_TOI_THIEU');
  const maxCreditsVal = map.get('SO_TIN_CHI_TOI_DA');

  return {
    cc: ccVal !== null && ccVal >= 0 ? ccVal : 0.1,
    gk: gkVal !== null && gkVal >= 0 ? gkVal : 0.3,
    ck: ckVal !== null && ckVal >= 0 ? ckVal : 0.6,
    minPassScore: minPassVal !== null && minPassVal >= 0 ? minPassVal : 4.0,
    maxCredits: maxCreditsVal !== null && maxCreditsVal > 0 ? maxCreditsVal : 24,
  };
}

function normalizeComponentKey(rawName) {
  if (typeof rawName !== 'string') {
    return null;
  }
  const normalized = rawName.trim().toLowerCase().replace(/\s+/g, ' ');
  if (normalized === 'cc' || normalized === 'chuyên cần' || normalized === 'chuyen can') {
    return { code: 'CC', dbName: 'Chuyên cần' };
  }
  if (normalized === 'gk' || normalized === 'giữa kỳ' || normalized === 'giua ky') {
    return { code: 'GK', dbName: 'Giữa kỳ' };
  }
  if (normalized === 'ck' || normalized === 'cuối kỳ' || normalized === 'cuoi ky') {
    return { code: 'CK', dbName: 'Cuối kỳ' };
  }
  return null;
}

function extractNormalizedComponents(diemThanhPhanRows) {
  const rows = Array.isArray(diemThanhPhanRows) ? diemThanhPhanRows : [];
  const result = {
    CC: null,
    GK: null,
    CK: null,
    items: [],
  };

  for (const row of rows) {
    if (!row || typeof row !== 'object') {
      continue;
    }
    const norm = normalizeComponentKey(row.tenThanhPhan);
    const val = parseStrictNumber(row.giaTri);
    if (norm && val !== null) {
      // Canonical DB names take priority over legacy codes if both somehow appear
      if (result[norm.code] === null || row.tenThanhPhan === norm.dbName) {
        result[norm.code] = val;
      }
      result.items.push({
        maDiemThanhPhan: row.maDiemThanhPhan || null,
        code: norm.code,
        tenThanhPhan: norm.dbName,
        giaTri: val,
      });
    } else if (val !== null) {
      result.items.push({
        maDiemThanhPhan: row.maDiemThanhPhan || null,
        code: null,
        tenThanhPhan: row.tenThanhPhan,
        giaTri: val,
      });
    }
  }

  return result;
}

function calculateFinalGrade(cc, gk, ck, weights = { cc: 0.1, gk: 0.3, ck: 0.6 }) {
  if (
    cc === null ||
    cc === undefined ||
    gk === null ||
    gk === undefined ||
    ck === null ||
    ck === undefined
  ) {
    return null;
  }
  const nCc = parseStrictNumber(cc);
  const nGk = parseStrictNumber(gk);
  const nCk = parseStrictNumber(ck);
  if (nCc === null || nGk === null || nCk === null) {
    return null;
  }
  const wCc = weights && typeof weights.cc === 'number' ? weights.cc : 0.1;
  const wGk = weights && typeof weights.gk === 'number' ? weights.gk : 0.3;
  const wCk = weights && typeof weights.ck === 'number' ? weights.ck : 0.6;

  return Number((wCc * nCc + wGk * nGk + wCk * nCk).toFixed(2));
}

function classifyCourseGrade(gk, diemTongKet, minPassScore = 4.0) {
  if (diemTongKet === null || diemTongKet === undefined) {
    return 'Chưa tổng kết';
  }
  if (gk !== null && gk !== undefined && Number(gk) < 4.0) {
    return 'Học lại';
  }
  if (Number(diemTongKet) <= minPassScore) {
    return 'Thi lại';
  }
  return 'Đạt';
}

function checkPrerequisites(db, maSinhVien, maMonHoc) {
  const prerequisites = db
    .prepare(
      `SELECT mtq.maMonTienQuyet, mh.tenMonHoc
       FROM MONTIENQUYET mtq
       JOIN MONHOC mh ON mtq.maMonTienQuyet = mh.maMonHoc
       WHERE mtq.maMonHocSau = ?
       ORDER BY mtq.maMonTienQuyet ASC`
    )
    .all(maMonHoc);

  if (prerequisites.length === 0) {
    return {
      satisfied: true,
      prerequisites: [],
      missing: [],
    };
  }

  const { minPassScore } = getSystemWeightsAndThresholds(db);

  const gradedEnrollments = db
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

  const compStmt = db.prepare(
    `SELECT maDiemThanhPhan, maDiem, tenThanhPhan, giaTri
     FROM DIEMTHANHPHAN
     WHERE maDiem = ?`
  );

  const passedSubjects = new Set();
  for (const row of gradedEnrollments) {
    const compRows = compStmt.all(row.maDiem);
    const { GK } = extractNormalizedComponents(compRows);
    const outcome = classifyCourseGrade(GK, row.diemTongKet, minPassScore);
    if (outcome === 'Đạt') {
      passedSubjects.add(row.maMonHoc);
    }
  }

  const missing = prerequisites.filter((p) => !passedSubjects.has(p.maMonTienQuyet));

  return {
    satisfied: missing.length === 0,
    prerequisites,
    missing,
  };
}

function schedulesOverlap(a, b) {
  if (!a || !b) {
    return false;
  }
  const thuA = Number(a.thu);
  const thuB = Number(b.thu);
  const startTietA = Number(a.tietBatDau);
  const endTietA = Number(a.tietKetThuc);
  const startTietB = Number(b.tietBatDau);
  const endTietB = Number(b.tietKetThuc);

  if (
    !Number.isFinite(thuA) ||
    !Number.isFinite(thuB) ||
    !Number.isFinite(startTietA) ||
    !Number.isFinite(endTietA) ||
    !Number.isFinite(startTietB) ||
    !Number.isFinite(endTietB)
  ) {
    return false;
  }

  if (
    a.ngayBatDau === null ||
    a.ngayBatDau === undefined ||
    a.ngayKetThuc === null ||
    a.ngayKetThuc === undefined ||
    b.ngayBatDau === null ||
    b.ngayBatDau === undefined ||
    b.ngayKetThuc === null ||
    b.ngayKetThuc === undefined
  ) {
    return false;
  }

  return (
    thuA === thuB &&
    startTietA <= endTietB &&
    startTietB <= endTietA &&
    String(a.ngayBatDau) <= String(b.ngayKetThuc) &&
    String(b.ngayBatDau) <= String(a.ngayKetThuc)
  );
}

function checkStudentScheduleConflict(db, maSinhVien, maLopHocPhan, maHocKy) {
  const targetSchedules = db
    .prepare(
      `SELECT lh.*, ph.tenPhong
       FROM LICHHOC lh
       LEFT JOIN PHONGHOC ph ON lh.maPhongHoc = ph.maPhongHoc
       WHERE lh.maLopHocPhan = ?`
    )
    .all(maLopHocPhan);

  if (targetSchedules.length === 0) {
    return { hasConflict: false, conflicts: [] };
  }

  const existingSchedules = db
    .prepare(
      `SELECT lh.*, ph.tenPhong, lhp.maLopHocPhan, hp.maHocPhan, mh.maMonHoc, mh.tenMonHoc
       FROM DANGKY dk
       JOIN LOPHOCPHAN lhp ON dk.maLopHocPhan = lhp.maLopHocPhan
       JOIN HOCPHAN hp ON lhp.maHocPhan = hp.maHocPhan
       JOIN MONHOC mh ON hp.maMonHoc = mh.maMonHoc
       JOIN LICHHOC lh ON lh.maLopHocPhan = lhp.maLopHocPhan
       LEFT JOIN PHONGHOC ph ON lh.maPhongHoc = ph.maPhongHoc
       WHERE dk.maSinhVien = ?
         AND dk.trangThai = 'ConHieuLuc'
         AND hp.maHocKy = ?
         AND lhp.maLopHocPhan != ?`
    )
    .all(maSinhVien, maHocKy, maLopHocPhan);

  const conflicts = [];
  for (const target of targetSchedules) {
    for (const existing of existingSchedules) {
      if (schedulesOverlap(target, existing)) {
        conflicts.push({
          maLopHocPhan: existing.maLopHocPhan,
          maMonHoc: existing.maMonHoc,
          tenMonHoc: existing.tenMonHoc,
          maLichHocHienTai: existing.maLichHoc,
          maLichHocMoi: target.maLichHoc,
          thu: existing.thu,
          tietBatDau: existing.tietBatDau,
          tietKetThuc: existing.tietKetThuc,
          ngayBatDau: existing.ngayBatDau,
          ngayKetThuc: existing.ngayKetThuc,
          maPhongHoc: existing.maPhongHoc,
          tenPhong: existing.tenPhong || null,
        });
      }
    }
  }

  return {
    hasConflict: conflicts.length > 0,
    conflicts,
  };
}

function convertToGpa4(diemTongKet, trangThai) {
  if (diemTongKet === null || diemTongKet === undefined || trangThai !== 'Đạt') {
    return 0.0;
  }
  const score = Number(diemTongKet);
  if (score >= 8.5) return 4.0;
  if (score >= 8.0) return 3.5;
  if (score >= 7.0) return 3.0;
  if (score >= 6.5) return 2.5;
  if (score >= 5.5) return 2.0;
  if (score >= 5.0) return 1.5;
  return 1.0;
}

function getStudentGradeReport(db, maSinhVien) {
  const { minPassScore } = getSystemWeightsAndThresholds(db);

  const enrollmentRows = db
    .prepare(
      `SELECT dk.maDangKy,
              dk.maLopHocPhan,
              hp.maHocPhan,
              hp.maMonHoc,
              mh.tenMonHoc,
              hk.maHocKy,
              hk.tenHocKy,
              hk.namHoc,
              hk.ngayBatDau AS hocKyNgayBatDau,
              hk.ngayKetThuc AS hocKyNgayKetThuc,
              hp.soTinChi,
              d.maDiem,
              d.diemTongKet,
              d.ngayCapNhat
       FROM DANGKY dk
       JOIN LOPHOCPHAN lhp ON dk.maLopHocPhan = lhp.maLopHocPhan
       JOIN HOCPHAN hp ON lhp.maHocPhan = hp.maHocPhan
       JOIN MONHOC mh ON hp.maMonHoc = mh.maMonHoc
       JOIN HOCKY hk ON hp.maHocKy = hk.maHocKy
       LEFT JOIN DIEM d ON d.maDangKy = dk.maDangKy
       WHERE dk.maSinhVien = ?
         AND dk.trangThai = 'ConHieuLuc'
       ORDER BY hk.ngayBatDau ASC, mh.maMonHoc ASC, dk.maDangKy ASC`
    )
    .all(maSinhVien);

  const compStmt = db.prepare(
    `SELECT maDiemThanhPhan, maDiem, tenThanhPhan, giaTri
     FROM DIEMTHANHPHAN
     WHERE maDiem = ?
     ORDER BY maDiemThanhPhan ASC`
  );

  const danhSachDiem = [];
  const semesterMap = new Map();
  const passedSubjectCredits = new Map();

  let totalWeightedScore = 0;
  let totalWeightedScore4 = 0;
  let totalGradedCredits = 0;

  for (const row of enrollmentRows) {
    const compRows = row.maDiem ? compStmt.all(row.maDiem) : [];
    const { CC, GK, CK, items } = extractNormalizedComponents(compRows);
    const diemTongKet =
      row.diemTongKet !== null && row.diemTongKet !== undefined
        ? Number(row.diemTongKet)
        : null;
    const trangThai = classifyCourseGrade(GK, diemTongKet, minPassScore);

    const courseItem = {
      maDangKy: row.maDangKy,
      maLopHocPhan: row.maLopHocPhan,
      maHocPhan: row.maHocPhan,
      maMonHoc: row.maMonHoc,
      tenMonHoc: row.tenMonHoc,
      maHocKy: row.maHocKy,
      tenHocKy: row.tenHocKy,
      namHoc: row.namHoc,
      soTinChi: Number(row.soTinChi),
      thanhPhan: { CC, GK, CK },
      chiTietThanhPhan: items,
      diemTongKet,
      trangThai,
      ngayCapNhat: row.ngayCapNhat || null,
    };

    danhSachDiem.push(courseItem);

    if (trangThai === 'Đạt' && !passedSubjectCredits.has(row.maMonHoc)) {
      passedSubjectCredits.set(row.maMonHoc, Number(row.soTinChi));
    }

    if (diemTongKet !== null) {
      const credits = Number(row.soTinChi);
      totalWeightedScore += diemTongKet * credits;
      totalWeightedScore4 += convertToGpa4(diemTongKet, trangThai) * credits;
      totalGradedCredits += credits;
    }

    if (!semesterMap.has(row.maHocKy)) {
      semesterMap.set(row.maHocKy, {
        maHocKy: row.maHocKy,
        tenHocKy: row.tenHocKy,
        namHoc: row.namHoc,
        ngayBatDau: row.hocKyNgayBatDau,
        ngayKetThuc: row.hocKyNgayKetThuc,
        _weighted10: 0,
        _weighted4: 0,
        _gradedCredits: 0,
        soTinChiDangKy: 0,
        soTinChiDat: 0,
        monHoc: [],
      });
    }

    const sem = semesterMap.get(row.maHocKy);
    const credits = Number(row.soTinChi);
    sem.soTinChiDangKy += credits;
    if (trangThai === 'Đạt') {
      sem.soTinChiDat += credits;
    }
    if (diemTongKet !== null) {
      sem._weighted10 += diemTongKet * credits;
      sem._weighted4 += convertToGpa4(diemTongKet, trangThai) * credits;
      sem._gradedCredits += credits;
    }
    sem.monHoc.push(courseItem);
  }

  const hocKy = Array.from(semesterMap.values()).map((sem) => ({
    maHocKy: sem.maHocKy,
    tenHocKy: sem.tenHocKy,
    namHoc: sem.namHoc,
    ngayBatDau: sem.ngayBatDau,
    ngayKetThuc: sem.ngayKetThuc,
    gpa:
      sem._gradedCredits > 0
        ? Number((sem._weighted10 / sem._gradedCredits).toFixed(2))
        : 0,
    gpaHe4:
      sem._gradedCredits > 0
        ? Number((sem._weighted4 / sem._gradedCredits).toFixed(2))
        : 0,
    soTinChiDangKy: sem.soTinChiDangKy,
    soTinChiDat: sem.soTinChiDat,
    monHoc: sem.monHoc,
  }));

  let soTinChiTichLuy = 0;
  for (const credits of passedSubjectCredits.values()) {
    soTinChiTichLuy += credits;
  }

  const gpa =
    totalGradedCredits > 0
      ? Number((totalWeightedScore / totalGradedCredits).toFixed(2))
      : 0;
  const gpaHe4 =
    totalGradedCredits > 0
      ? Number((totalWeightedScore4 / totalGradedCredits).toFixed(2))
      : 0;

  return {
    maSinhVien,
    soTinChiTichLuy,
    gpa,
    gpaHe4,
    hocKy,
    danhSachDiem,
  };
}

function syncAndSummarizeTuition(db, maSinhVien = null) {
  const todayYMD = getNowDateYMD();

  let updateInfo;
  if (maSinhVien !== null && maSinhVien !== undefined) {
    updateInfo = db
      .prepare(
        `UPDATE KHOANTHU
         SET trangThai = 'ConNo'
         WHERE maSinhVien = ?
           AND trangThai = 'ChuaDong'
           AND date(hanNop) < date(?)`
      )
      .run(maSinhVien, todayYMD);
  } else {
    updateInfo = db
      .prepare(
        `UPDATE KHOANTHU
         SET trangThai = 'ConNo'
         WHERE trangThai = 'ChuaDong'
           AND date(hanNop) < date(?)`
      )
      .run(todayYMD);

    return {
      todayYMD,
      updatedCount: updateInfo.changes,
    };
  }

  const rawInvoices = db
    .prepare(
      `SELECT kt.maKhoanThu,
              kt.maSinhVien,
              kt.maHocPhi,
              kt.noiDung,
              kt.soTienPhaiThu,
              kt.hanNop,
              kt.trangThai,
              hp.tenHocPhi,
              hp.donGiaTinChi,
              hp.ngayApDung,
              hp.hanNop AS hocPhiHanNop,
              tt.maThanhToan,
              tt.maChungTu,
              tt.soTienNop,
              tt.thoiDiem,
              tt.maNhanVienCapNhat,
              nv.hoTen AS tenNhanVienCapNhat
       FROM KHOANTHU kt
       LEFT JOIN HOCPHI hp ON kt.maHocPhi = hp.maHocPhi
       LEFT JOIN THANHTOAN tt ON kt.maKhoanThu = tt.maKhoanThu
       LEFT JOIN NHANVIEN nv ON tt.maNhanVienCapNhat = nv.maNhanVien
       WHERE kt.maSinhVien = ?
       ORDER BY kt.hanNop DESC, kt.maKhoanThu ASC`
    )
    .all(maSinhVien);

  const khoanThu = rawInvoices.map((row) => ({
    maKhoanThu: row.maKhoanThu,
    maSinhVien: row.maSinhVien,
    maHocPhi: row.maHocPhi,
    tenHocPhi: row.tenHocPhi || null,
    donGiaTinChi: row.donGiaTinChi !== null && row.donGiaTinChi !== undefined ? Number(row.donGiaTinChi) : null,
    noiDung: row.noiDung,
    soTienPhaiThu: Number(row.soTienPhaiThu),
    hanNop: row.hanNop,
    trangThai: row.trangThai,
    quaHan: Boolean(row.trangThai !== 'DaDong' && String(row.hanNop) < todayYMD),
    maThanhToan: row.maThanhToan || null,
    maChungTu: row.maChungTu || null,
    soTienNop: row.soTienNop !== null && row.soTienNop !== undefined ? Number(row.soTienNop) : null,
    thoiDiemThanhToan: row.thoiDiem || null,
    maNhanVienCapNhat: row.maNhanVienCapNhat || null,
    tenNhanVienCapNhat: row.tenNhanVienCapNhat || null,
  }));

  const thanhToan = db
    .prepare(
      `SELECT tt.maThanhToan,
              tt.maKhoanThu,
              tt.maChungTu,
              tt.soTienNop,
              tt.thoiDiem,
              tt.maNhanVienCapNhat,
              nv.hoTen AS tenNhanVienCapNhat,
              kt.noiDung,
              kt.soTienPhaiThu,
              kt.hanNop,
              kt.maHocPhi
       FROM THANHTOAN tt
       JOIN KHOANTHU kt ON tt.maKhoanThu = kt.maKhoanThu
       LEFT JOIN NHANVIEN nv ON tt.maNhanVienCapNhat = nv.maNhanVien
       WHERE kt.maSinhVien = ?
       ORDER BY tt.thoiDiem DESC, tt.maThanhToan DESC`
    )
    .all(maSinhVien)
    .map((row) => ({
      ...row,
      soTienNop: Number(row.soTienNop),
      soTienPhaiThu: Number(row.soTienPhaiThu),
    }));

  const phaiDong = khoanThu.reduce((sum, item) => sum + Number(item.soTienPhaiThu || 0), 0);
  const daDong = thanhToan.reduce((sum, item) => sum + Number(item.soTienNop || 0), 0);
  const conNo = phaiDong - daDong;

  return {
    maSinhVien,
    todayYMD,
    updatedCount: updateInfo.changes,
    phaiDong,
    daDong,
    conNo,
    khoanThu,
    thanhToan,
  };
}

function createPersonalNotification(db, { tieuDe, noiDung, maNhanVienDang, maTaiKhoanNhan } = {}) {
  if (typeof maTaiKhoanNhan !== 'string' || maTaiKhoanNhan.trim() === '') {
    return null;
  }
  const targetAccountId = maTaiKhoanNhan.trim();
  const accountExists = db
    .prepare('SELECT maTaiKhoan FROM TAIKHOAN WHERE maTaiKhoan = ?')
    .get(targetAccountId);
  if (!accountExists) {
    return null;
  }

  const maThongBao = generateUniqueId(db, 'THONGBAO', 'maThongBao', 'TB');
  db.prepare(
    `INSERT INTO THONGBAO (maThongBao, tieuDe, noiDung, linhVuc, ngayDang, maNhanVienDang, maTaiKhoanNhan)
     VALUES (?, ?, ?, 'CaNhan', CURRENT_TIMESTAMP, ?, ?)`
  ).run(maThongBao, tieuDe, noiDung, maNhanVienDang, targetAccountId);

  return db.prepare('SELECT * FROM THONGBAO WHERE maThongBao = ?').get(maThongBao);
}

module.exports = {
  HttpError,
  getBody,
  getNowDateYMD,
  parseStrictCalendarDate,
  parseStrictTimeHHMM,
  parseStrictDateTime,
  formatNormalizedDateTime,
  parseStoredTimestampMs,
  parseStrictNumber,
  requireStaffProfile,
  generateUniqueId,
  getCurrentSemester,
  checkDeadlineWindow,
  getSystemWeightsAndThresholds,
  checkPrerequisites,
  schedulesOverlap,
  checkStudentScheduleConflict,
  normalizeComponentKey,
  extractNormalizedComponents,
  calculateFinalGrade,
  classifyCourseGrade,
  getStudentGradeReport,
  syncAndSummarizeTuition,
  createPersonalNotification,
};
