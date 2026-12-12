/* eslint-disable no-console */
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Database = require('better-sqlite3');

const BACKEND_DIR = path.resolve(__dirname, '..');
const DB_PATH = path.resolve(BACKEND_DIR, 'database', 'uniportal.db');
const BASE_URL = process.env.BASE_URL || 'http://localhost:5000';

const results = [];
let spawnedServer = null;
let dbRead = null;
let dbWrite = null;

function decodeJwtPayload(token) {
  const parts = String(token || '').split('.');
  assert.equal(parts.length, 3, 'JWT must contain 3 segments');
  const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  return JSON.parse(Buffer.from(padded, 'base64').toString('utf8'));
}

async function api(method, endpoint, { token = null, body = undefined, raw = false } = {}) {
  const headers = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(`${BASE_URL}${endpoint}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (raw) {
    const buf = Buffer.from(await res.arrayBuffer());
    return { status: res.status, headers: res.headers, buffer: buf };
  }

  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { rawText: text };
  }
  return { status: res.status, headers: res.headers, data: json };
}

async function login(tenDangNhap, matKhau = '123456') {
  return api('POST', '/api/auth/login', { body: { tenDangNhap, matKhau } });
}

async function runCase(id, role, name, input, expected, fn) {
  try {
    await fn();
    results.push({ id, role, name, input, expected, status: 'PASS', error: null });
    console.log(`[PASS] ${id} | ${role} | ${name}`);
  } catch (err) {
    const msg = err && err.stack ? err.stack : String(err);
    results.push({ id, role, name, input, expected, status: 'FAIL', error: msg });
    console.error(`[FAIL] ${id} | ${role} | ${name}\n  -> ${msg}`);
  }
}

async function ensureServerRunning() {
  try {
    const probe = await fetch(`${BASE_URL}/api/health`);
    if (probe.ok) {
      return false;
    }
  } catch {
    // Server not running yet
  }

  spawnedServer = spawn(process.execPath, ['server.js'], {
    cwd: BACKEND_DIR,
    env: { ...process.env, PORT: '5000' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${BASE_URL}/api/health`);
      if (res.ok) {
        return true;
      }
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('Timed out waiting for spawned server.js on port 5000');
}

function getLatestLogId() {
  const row = dbRead.prepare('SELECT COALESCE(MAX(maNhatKy), 0) AS maxId FROM NHATKYHETHONG').get();
  return Number(row.maxId);
}

function getLogsSince(minId, hanhDong = null) {
  if (hanhDong) {
    return dbRead
      .prepare(
        'SELECT * FROM NHATKYHETHONG WHERE maNhatKy > ? AND hanhDong = ? ORDER BY maNhatKy ASC'
      )
      .all(minId, hanhDong);
  }
  return dbRead
    .prepare('SELECT * FROM NHATKYHETHONG WHERE maNhatKy > ? ORDER BY maNhatKy ASC')
    .all(minId);
}

async function main() {
  await ensureServerRunning();
  dbRead = new Database(DB_PATH, { readonly: true });
  dbWrite = new Database(DB_PATH);
  dbWrite.pragma('foreign_keys = ON');

  // Helper tokens obtained fresh when needed
  let sv01Token;
  let sv02Token;
  let gv01Token;
  let pdtToken;
  let ptcToken;
  let qtvToken;

  // =========================================================================
  // SECTION 1: Common Flow — Auth, RBAC & Security (Sequence 05A)
  // =========================================================================
  await runCase(
    'S1-01',
    'Chung (5 vai trò)',
    'Đăng nhập thành công cả 5 vai trò, trả về JWT, đúng maVaiTro, VAITRO_QUYEN và ghi NHATKYHETHONG không chứa mật khẩu',
    'sv20230145, gv.hunglv, pdt.huongnt, ptc.quanpm, sys.khoipm / 123456',
    'HTTP 200, JWT hợp lệ, quyen khớp VAITRO_QUYEN, log DangNhap thành công',
    async () => {
      const roleAccounts = [
        { user: 'sv20230145', role: 'SINH_VIEN', maTaiKhoan: 'TK_SV01' },
        { user: 'gv.hunglv', role: 'GIANG_VIEN', maTaiKhoan: 'TK_GV01' },
        { user: 'pdt.huongnt', role: 'PHONG_DAO_TAO', maTaiKhoan: 'TK_PDT01' },
        { user: 'ptc.quanpm', role: 'PHONG_TAI_CHINH', maTaiKhoan: 'TK_PTC01' },
        { user: 'sys.khoipm', role: 'QUAN_TRI_VIEN', maTaiKhoan: 'TK_QTV01' },
      ];

      for (const acc of roleAccounts) {
        const beforeLogId = getLatestLogId();
        const res = await login(acc.user, '123456');
        assert.equal(res.status, 200, `Login failed for ${acc.user}`);
        assert.ok(res.data.token, `Missing token for ${acc.user}`);

        const payload = decodeJwtPayload(res.data.token);
        assert.equal(payload.maTaiKhoan, acc.maTaiKhoan);
        assert.equal(payload.maVaiTro, acc.role);
        assert.equal(res.data.user.maVaiTro, acc.role);

        const expectedPerms = dbRead
          .prepare('SELECT maQuyen FROM VAITRO_QUYEN WHERE maVaiTro = ? ORDER BY maQuyen ASC')
          .all(acc.role)
          .map((r) => r.maQuyen);
        assert.deepEqual(res.data.quyen, expectedPerms, `Permissions mismatch for ${acc.role}`);

        const logs = getLogsSince(beforeLogId, 'DangNhap');
        const matched = logs.find(
          (l) => l.maNguoiThucHien === acc.maTaiKhoan && l.noiDung === 'Đăng nhập thành công'
        );
        assert.ok(matched, `Missing DangNhap success log for ${acc.user}`);
        assert.ok(!String(matched.noiDung).includes('123456'), 'Log must not contain plaintext password');
        assert.ok(!String(matched.noiDung).includes('$2'), 'Log must not contain password hash');

        if (acc.role === 'SINH_VIEN') sv01Token = res.data.token;
        if (acc.role === 'GIANG_VIEN') gv01Token = res.data.token;
        if (acc.role === 'PHONG_DAO_TAO') pdtToken = res.data.token;
        if (acc.role === 'PHONG_TAI_CHINH') ptcToken = res.data.token;
        if (acc.role === 'QUAN_TRI_VIEN') qtvToken = res.data.token;
      }

      const sv02Res = await login('sv20230146', '123456');
      assert.equal(sv02Res.status, 200);
      sv02Token = sv02Res.data.token;
    }
  );

  await runCase(
    'S1-02',
    'Chung',
    'Đăng nhập thất bại (a): sai mật khẩu -> thông báo chung & ghi log thất bại không chứa mật khẩu',
    'sv20230145 / WrongPass!',
    'HTTP 401 "Đăng nhập không thành công", log DangNhap thất bại không lưu mật khẩu',
    async () => {
      const beforeLogId = getLatestLogId();
      const res = await login('sv20230145', 'WrongPass!');
      assert.equal(res.status, 401);
      assert.equal(res.data.message, 'Đăng nhập không thành công');

      const logs = getLogsSince(beforeLogId, 'DangNhap');
      const matched = logs.find((l) => l.tenDangNhap === 'sv20230145');
      assert.ok(matched, 'Missing failed login log for wrong password');
      assert.match(matched.noiDung, /thất bại/i);
      assert.ok(!matched.noiDung.includes('WrongPass!'));
      assert.ok(!matched.noiDung.includes('123456'));
    }
  );

  await runCase(
    'S1-03',
    'Chung',
    'Đăng nhập thất bại (b): tên đăng nhập không tồn tại -> thông báo chung & ghi log thất bại',
    'no_user_xyz / 123456',
    'HTTP 401 "Đăng nhập không thành công", log DangNhap maNguoiThucHien=NULL',
    async () => {
      const beforeLogId = getLatestLogId();
      const res = await login('no_user_xyz', '123456');
      assert.equal(res.status, 401);
      assert.equal(res.data.message, 'Đăng nhập không thành công');

      const logs = getLogsSince(beforeLogId, 'DangNhap');
      const matched = logs.find((l) => l.tenDangNhap === 'no_user_xyz');
      assert.ok(matched, 'Missing failed login log for non-existent user');
      assert.equal(matched.maNguoiThucHien, null);
      assert.match(matched.noiDung, /không tồn tại/i);
      assert.ok(!matched.noiDung.includes('123456'));
    }
  );

  await runCase(
    'S1-04',
    'Chung',
    'Đăng nhập thất bại (c): tài khoản trạng thái BiKhoa -> thông báo chung & ghi log thất bại',
    'sv20230199 / 123456 (BiKhoa)',
    'HTTP 401 "Đăng nhập không thành công", log DangNhap bị khóa',
    async () => {
      const beforeLogId = getLatestLogId();
      const res = await login('sv20230199', '123456');
      assert.equal(res.status, 401);
      assert.equal(res.data.message, 'Đăng nhập không thành công');

      const logs = getLogsSince(beforeLogId, 'DangNhap');
      const matched = logs.find((l) => l.tenDangNhap === 'sv20230199');
      assert.ok(matched, 'Missing failed login log for locked account');
      assert.equal(matched.maNguoiThucHien, 'TK_SV03');
      assert.match(matched.noiDung, /khóa/i);
      assert.ok(!matched.noiDung.includes('123456'));
    }
  );

  await runCase(
    'S1-05',
    'Chung',
    'Đổi mật khẩu: nhập sai mật khẩu cũ bị từ chối',
    'POST /api/auth/change-password { matKhauCu: "wrong_old", matKhauMoi: "NewPass123" }',
    'HTTP 400 "Mật khẩu cũ không chính xác"',
    async () => {
      const res = await api('POST', '/api/auth/change-password', {
        token: sv01Token,
        body: { matKhauCu: 'wrong_old', matKhauMoi: 'NewPass123' },
      });
      assert.equal(res.status, 400);
      assert.equal(res.data.message, 'Mật khẩu cũ không chính xác');
    }
  );

  await runCase(
    'S1-06',
    'Chung',
    'Đổi mật khẩu đúng mật khẩu cũ thành công, đăng nhập được bằng mật khẩu mới và khôi phục mật khẩu',
    'POST /api/auth/change-password { matKhauCu: "123456", matKhauMoi: "NewPass123" }',
    'HTTP 200, mật khẩu cũ bị từ chối (401), mật khẩu mới đăng nhập 200',
    async () => {
      const beforeLogId = getLatestLogId();
      const res = await api('POST', '/api/auth/change-password', {
        token: sv01Token,
        body: { matKhauCu: '123456', matKhauMoi: 'NewPass123' },
      });
      assert.equal(res.status, 200);

      try {
        const oldLogin = await login('sv20230145', '123456');
        assert.equal(oldLogin.status, 401);

        const newLogin = await login('sv20230145', 'NewPass123');
        assert.equal(newLogin.status, 200);
        sv01Token = newLogin.data.token;

        const logs = getLogsSince(beforeLogId, 'DoiMatKhau');
        assert.ok(logs.length >= 1);
        assert.ok(!logs[0].noiDung.includes('NewPass123'));
        assert.ok(!logs[0].noiDung.includes('123456'));
      } finally {
        const restoreRes = await api('POST', '/api/auth/change-password', {
          token: sv01Token,
          body: { matKhauCu: 'NewPass123', matKhauMoi: '123456' },
        });
        assert.equal(restoreRes.status, 200);
        const reLogin = await login('sv20230145', '123456');
        assert.equal(reLogin.status, 200);
        sv01Token = reLogin.data.token;
      }
    }
  );

  await runCase(
    'S1-07',
    'SINH_VIEN',
    'RBAC 403: Sinh viên gọi API của Giảng viên, Phòng Đào tạo, Phòng Tài chính, Quản trị viên',
    'GET /api/lecturer/classes, /api/academic/students, /api/finance/invoices, /api/admin/accounts-and-profiles',
    'Tất cả trả về HTTP 403',
    async () => {
      const endpoints = [
        '/api/lecturer/classes',
        '/api/academic/students',
        '/api/finance/invoices',
        '/api/admin/accounts-and-profiles',
      ];
      for (const ep of endpoints) {
        const res = await api('GET', ep, { token: sv01Token });
        assert.equal(res.status, 403, `Expected 403 for SINH_VIEN on ${ep}, got ${res.status}`);
      }
    }
  );

  await runCase(
    'S1-08',
    'PHONG_DAO_TAO',
    'RBAC 403: Phòng Đào tạo gọi API nhập/sửa điểm',
    'POST /api/lecturer/classes/LHP_261_CS201_01/grades',
    'HTTP 403 (và không có endpoint ghi điểm trên /api/academic)',
    async () => {
      const res = await api('POST', '/api/lecturer/classes/LHP_261_CS201_01/grades', {
        token: pdtToken,
        body: { maSinhVien: 'SV20230145', CC: 10 },
      });
      assert.equal(res.status, 403);

      const noAcademicMutate = await api('POST', '/api/academic/students/SV20230145/grades', {
        token: pdtToken,
        body: { diem: 10 },
      });
      assert.equal(noAcademicMutate.status, 404);
    }
  );

  await runCase(
    'S1-09',
    'QUAN_TRI_VIEN',
    'RBAC 403: Quản trị viên gọi API nhập điểm và API thu tiền học phí',
    'POST /api/lecturer/classes/LHP_261_CS201_01/grades & POST /api/finance/payments',
    'Cả 2 trả về HTTP 403',
    async () => {
      const resGrade = await api('POST', '/api/lecturer/classes/LHP_261_CS201_01/grades', {
        token: qtvToken,
        body: { maSinhVien: 'SV20230145', CC: 10 },
      });
      assert.equal(resGrade.status, 403);

      const resPay = await api('POST', '/api/finance/payments', {
        token: qtvToken,
        body: { maKhoanThu: 'KT_03', maChungTu: 'CT-QTV-BLOCK', soTienNop: 1200000 },
      });
      assert.equal(resPay.status, 403);
    }
  );

  // =========================================================================
  // SECTION 2: Role 1 — Sinh viên (Sequence 01A, 01B, 04B)
  // =========================================================================
  await runCase(
    'S2-01',
    'SINH_VIEN',
    'Cập nhật thông tin cá nhân (soDienThoai, diaChi, email) thành công & lưu DB',
    'PUT /api/student/profile',
    'HTTP 200, SINHVIEN trong SQLite được cập nhật',
    async () => {
      const orig = dbRead.prepare('SELECT soDienThoai, diaChi, email FROM SINHVIEN WHERE maSinhVien = ?').get('SV20230145');
      try {
        const res = await api('PUT', '/api/student/profile', {
          token: sv01Token,
          body: {
            soDienThoai: '0999888777',
            diaChi: 'Số 1 Đại Cồ Việt, Hà Nội',
            email: 'an.e2e@uniportal.edu.vn',
          },
        });
        assert.equal(res.status, 200);
        const after = dbRead.prepare('SELECT soDienThoai, diaChi, email FROM SINHVIEN WHERE maSinhVien = ?').get('SV20230145');
        assert.equal(after.soDienThoai, '0999888777');
        assert.equal(after.diaChi, 'Số 1 Đại Cồ Việt, Hà Nội');
        assert.equal(after.email, 'an.e2e@uniportal.edu.vn');
      } finally {
        await api('PUT', '/api/student/profile', {
          token: sv01Token,
          body: {
            soDienThoai: orig.soDienThoai,
            diaChi: orig.diaChi,
            email: orig.email,
          },
        });
      }
    }
  );

  await runCase(
    'S2-02',
    'SINH_VIEN',
    'Sinh viên không thể sửa hồ sơ sinh viên khác',
    'PUT /api/student/profile { maSinhVien: "SV20230146" } & PUT /api/academic/students/SV20230146',
    'SV20230146 không bị thay đổi; endpoint học vụ trả về 403',
    async () => {
      const sv01Before = dbRead.prepare('SELECT soDienThoai FROM SINHVIEN WHERE maSinhVien = ?').get('SV20230145');
      const sv02Before = dbRead.prepare('SELECT soDienThoai FROM SINHVIEN WHERE maSinhVien = ?').get('SV20230146');
      try {
        const resSelf = await api('PUT', '/api/student/profile', {
          token: sv01Token,
          body: { maSinhVien: 'SV20230146', soDienThoai: '0900000111' },
        });
        assert.equal(resSelf.status, 200);
        const sv02After = dbRead.prepare('SELECT soDienThoai FROM SINHVIEN WHERE maSinhVien = ?').get('SV20230146');
        assert.equal(sv02After.soDienThoai, sv02Before.soDienThoai);

        const resAcademic = await api('PUT', '/api/academic/students/SV20230146', {
          token: sv01Token,
          body: { soDienThoai: '0900000111' },
        });
        assert.equal(resAcademic.status, 403);
      } finally {
        await api('PUT', '/api/student/profile', {
          token: sv01Token,
          body: { soDienThoai: sv01Before.soDienThoai },
        });
      }
    }
  );

  await runCase(
    'S2-03',
    'SINH_VIEN',
    'soTinChiTichLuy được tính chính xác từ các môn Đạt',
    'GET /api/student/grades (SV20230145)',
    'soTinChiTichLuy === 3 (chỉ tính CS101 Đạt)',
    async () => {
      const res = await api('GET', '/api/student/grades', { token: sv01Token });
      assert.equal(res.status, 200);
      assert.equal(res.data.soTinChiTichLuy, 3);
    }
  );

  await runCase(
    'S2-04',
    'SINH_VIEN',
    'Đăng ký học phần (01A-B1a): Học kỳ chưa cấu hình THOIHANHOCKY bị chặn',
    'Tạm tạo HOCKY HK_TMP_NODL (2026-12-01..2027-02-01) không có THOIHANHOCKY -> POST /api/student/registrations',
    'HTTP 400 "Ngoài thời hạn đăng ký học phần", sĩ số không đổi',
    async () => {
      try {
        dbWrite
          .prepare(
            `INSERT INTO HOCKY (maHocKy, tenHocKy, namHoc, ngayBatDau, ngayKetThuc)
             VALUES ('HK_TMP_NODL', 'Học kỳ tạm', '2026-2027', '2026-12-01', '2027-02-01')`
          )
          .run();
        const res = await api('POST', '/api/student/registrations', {
          token: sv01Token,
          body: { maLopHocPhan: 'LHP_261_CS102_01' },
        });
        assert.equal(res.status, 400);
        assert.equal(res.data.message, 'Ngoài thời hạn đăng ký học phần');
      } finally {
        dbWrite.prepare("DELETE FROM HOCKY WHERE maHocKy = 'HK_TMP_NODL'").run();
      }
      const hkCount = dbRead.prepare('SELECT COUNT(*) AS c FROM HOCKY').get().c;
      assert.equal(hkCount, 2);
    }
  );

  await runCase(
    'S2-05',
    'SINH_VIEN',
    'Đăng ký học phần (01A-B1b): Ngoài thời hạn THOIHANHOCKY(DangKyHocPhan) bị chặn',
    'Đóng DangKyHocPhan HK1_2026_2027 -> POST /api/student/registrations',
    'HTTP 400 "Ngoài thời hạn đăng ký học phần"',
    async () => {
      const origDl = dbRead
        .prepare("SELECT batDau, ketThuc FROM THOIHANHOCKY WHERE maHocKy = 'HK1_2026_2027' AND loaiThoiHan = 'DangKyHocPhan'")
        .get();
      try {
        const closeRes = await api('PUT', '/api/admin/semesters-deadlines', {
          token: qtvToken,
          body: {
            maHocKy: 'HK1_2026_2027',
            loaiThoiHan: 'DangKyHocPhan',
            batDau: '2026-08-20T00:00:00',
            ketThuc: '2026-08-30T23:59:59',
          },
        });
        assert.equal(closeRes.status, 200);

        const res = await api('POST', '/api/student/registrations', {
          token: sv01Token,
          body: { maLopHocPhan: 'LHP_261_CS102_01' },
        });
        assert.equal(res.status, 400);
        assert.equal(res.data.message, 'Ngoài thời hạn đăng ký học phần');
      } finally {
        await api('PUT', '/api/admin/semesters-deadlines', {
          token: qtvToken,
          body: {
            maHocKy: 'HK1_2026_2027',
            loaiThoiHan: 'DangKyHocPhan',
            batDau: origDl.batDau,
            ketThuc: origDl.ketThuc,
          },
        });
      }
    }
  );

  await runCase(
    'S2-06',
    'SINH_VIEN',
    'Đăng ký học phần (01A-B2): Đã đăng ký lớp này (ConHieuLuc) bị chặn trước kiểm tra sĩ số, siSoHienTai không tăng',
    'SV20230145 đăng ký lại LHP_261_CS201_01 (đang 50/50 và đã ConHieuLuc)',
    'HTTP 409 "Bạn đã đăng ký lớp học phần này", siSoHienTai vẫn = 50',
    async () => {
      const res = await api('POST', '/api/student/registrations', {
        token: sv01Token,
        body: { maLopHocPhan: 'LHP_261_CS201_01' },
      });
      assert.equal(res.status, 409);
      assert.equal(res.data.message, 'Bạn đã đăng ký lớp học phần này');
      const sec = dbRead.prepare('SELECT siSoHienTai FROM LOPHOCPHAN WHERE maLopHocPhan = ?').get('LHP_261_CS201_01');
      assert.equal(sec.siSoHienTai, 50);
    }
  );

  await runCase(
    'S2-07',
    'SINH_VIEN',
    'Đăng ký học phần (01A-B3): Thiếu môn tiên quyết (MONTIENQUYET) bị chặn',
    'SV20230145 đăng ký LHP_261_CS301_01 (thiếu CS202)',
    'HTTP 400 thông báo thiếu tiên quyết CS202, siSoHienTai giữ nguyên 15',
    async () => {
      const res = await api('POST', '/api/student/registrations', {
        token: sv01Token,
        body: { maLopHocPhan: 'LHP_261_CS301_01' },
      });
      assert.equal(res.status, 400);
      assert.match(res.data.message, /tiên quyết/i);
      assert.ok(res.data.missingPrerequisites.some((m) => m.maMonTienQuyet === 'CS202'));
      const sec = dbRead.prepare('SELECT siSoHienTai FROM LOPHOCPHAN WHERE maLopHocPhan = ?').get('LHP_261_CS301_01');
      assert.equal(sec.siSoHienTai, 15);
    }
  );

  await runCase(
    'S2-08',
    'SINH_VIEN',
    'Đăng ký học phần (01A-B4): Lớp đủ sĩ số (siSoHienTai == siSoToiDa) bị chặn',
    'SV20230146 (đủ tiên quyết, chưa đăng ký, không trùng lịch) đăng ký LHP_261_CS201_01 (50/50)',
    'HTTP 409 "Lớp học phần đã đủ sĩ số", siSoHienTai vẫn = 50',
    async () => {
      const res = await api('POST', '/api/student/registrations', {
        token: sv02Token,
        body: { maLopHocPhan: 'LHP_261_CS201_01' },
      });
      assert.equal(res.status, 409);
      assert.equal(res.data.message, 'Lớp học phần đã đủ sĩ số');
      const sec = dbRead.prepare('SELECT siSoHienTai FROM LOPHOCPHAN WHERE maLopHocPhan = ?').get('LHP_261_CS201_01');
      assert.equal(sec.siSoHienTai, 50);
    }
  );

  await runCase(
    'S2-09',
    'SINH_VIEN',
    'Đăng ký học phần (01A-B5): Trùng lịch học (LICHHOC) bị chặn',
    'Tạo lớp tạm LHP_TMP_CONF trùng Thứ 2 tiết 2-3 với LHP_261_CS201_01 -> SV20230145 đăng ký',
    'HTTP 409 "Trùng lịch học với lớp học phần đã đăng ký"',
    async () => {
      const secRes = await api('POST', '/api/academic/sections', {
        token: pdtToken,
        body: {
          maLopHocPhan: 'LHP_TMP_CONF',
          maHocPhan: 'HP_261_MA101',
          maGiangVien: 'GV002',
          siSoToiDa: 20,
        },
      });
      assert.equal(secRes.status, 201);

      try {
        const schRes = await api('POST', '/api/academic/schedules', {
          token: pdtToken,
          body: {
            maLichHoc: 'LH_TMP_CONF',
            maLopHocPhan: 'LHP_TMP_CONF',
            maPhongHoc: 'P_B201',
            thu: 2,
            tietBatDau: 2,
            tietKetThuc: 3,
            ngayBatDau: '2026-09-07',
            ngayKetThuc: '2026-12-28',
          },
        });
        assert.equal(schRes.status, 201);

        const regRes = await api('POST', '/api/student/registrations', {
          token: sv01Token,
          body: { maLopHocPhan: 'LHP_TMP_CONF' },
        });
        assert.equal(regRes.status, 409);
        assert.equal(regRes.data.message, 'Trùng lịch học với lớp học phần đã đăng ký');
        assert.ok(Array.isArray(regRes.data.conflicts) && regRes.data.conflicts.length > 0);
      } finally {
        await api('DELETE', '/api/academic/schedules/LH_TMP_CONF', { token: pdtToken });
        await api('DELETE', '/api/academic/sections/LHP_TMP_CONF', { token: pdtToken });
      }
    }
  );

  await runCase(
    'S2-10',
    'SINH_VIEN',
    'Đăng ký học phần (01A-B6): Hợp lệ -> tạo DANGKY(TuDangKy, ConHieuLuc), tăng siSoHienTai +1, ghi NHATKYHETHONG',
    'SV20230145 đăng ký LHP_261_CS102_01',
    'HTTP 201, DANGKY(TuDangKy, ConHieuLuc), siSoHienTai 12->13, log DANG_KY_HOC_PHAN',
    async () => {
      const beforeLogId = getLatestLogId();
      const res = await api('POST', '/api/student/registrations', {
        token: sv01Token,
        body: { maLopHocPhan: 'LHP_261_CS102_01' },
      });
      assert.equal(res.status, 201);
      assert.equal(res.data.registration.hinhThuc, 'TuDangKy');
      assert.equal(res.data.registration.trangThai, 'ConHieuLuc');

      const dk = dbRead
        .prepare("SELECT * FROM DANGKY WHERE maSinhVien = 'SV20230145' AND maLopHocPhan = 'LHP_261_CS102_01'")
        .get();
      assert.equal(dk.hinhThuc, 'TuDangKy');
      assert.equal(dk.trangThai, 'ConHieuLuc');

      const sec = dbRead.prepare('SELECT siSoHienTai FROM LOPHOCPHAN WHERE maLopHocPhan = ?').get('LHP_261_CS102_01');
      assert.equal(sec.siSoHienTai, 13);

      const logs = getLogsSince(beforeLogId, 'DANG_KY_HOC_PHAN');
      assert.ok(logs.some((l) => l.doiTuong === 'LHP_261_CS102_01' && l.maNguoiThucHien === 'TK_SV01'));
    }
  );

  await runCase(
    'S2-11',
    'SINH_VIEN',
    'Hủy đăng ký (01B): Ngoài hạn THOIHANHOCKY(HuyDangKy) bị chặn',
    'Đóng HuyDangKy -> DELETE /api/student/registrations/LHP_261_CS102_01',
    'HTTP 400 "Đã hết thời hạn hủy, liên hệ Phòng đào tạo để được xem xét"',
    async () => {
      const origDl = dbRead
        .prepare("SELECT batDau, ketThuc FROM THOIHANHOCKY WHERE maHocKy = 'HK1_2026_2027' AND loaiThoiHan = 'HuyDangKy'")
        .get();
      try {
        const closeRes = await api('PUT', '/api/admin/semesters-deadlines', {
          token: qtvToken,
          body: {
            maHocKy: 'HK1_2026_2027',
            loaiThoiHan: 'HuyDangKy',
            batDau: '2026-08-25T00:00:00',
            ketThuc: '2026-08-30T23:59:59',
          },
        });
        assert.equal(closeRes.status, 200);

        const res = await api('DELETE', '/api/student/registrations/LHP_261_CS102_01', { token: sv01Token });
        assert.equal(res.status, 400);
        assert.equal(res.data.message, 'Đã hết thời hạn hủy, liên hệ Phòng đào tạo để được xem xét');
        const sec = dbRead.prepare('SELECT siSoHienTai FROM LOPHOCPHAN WHERE maLopHocPhan = ?').get('LHP_261_CS102_01');
        assert.equal(sec.siSoHienTai, 13);
      } finally {
        await api('PUT', '/api/admin/semesters-deadlines', {
          token: qtvToken,
          body: {
            maHocKy: 'HK1_2026_2027',
            loaiThoiHan: 'HuyDangKy',
            batDau: origDl.batDau,
            ketThuc: origDl.ketThuc,
          },
        });
      }
    }
  );

  await runCase(
    'S2-12',
    'SINH_VIEN',
    'Hủy đăng ký (01B): Trong hạn -> đặt DaHuy (không xóa dòng), giảm siSoHienTai -1, ghi log',
    'DELETE /api/student/registrations/LHP_261_CS102_01',
    'HTTP 200, DANGKY.trangThai="DaHuy" (bản ghi giữ lại), siSoHienTai 13->12, log HUY_DANG_KY_HOC_PHAN',
    async () => {
      const beforeLogId = getLatestLogId();
      const res = await api('DELETE', '/api/student/registrations/LHP_261_CS102_01', { token: sv01Token });
      assert.equal(res.status, 200);

      const dkRows = dbRead
        .prepare("SELECT * FROM DANGKY WHERE maSinhVien = 'SV20230145' AND maLopHocPhan = 'LHP_261_CS102_01'")
        .all();
      assert.equal(dkRows.length, 1);
      assert.equal(dkRows[0].trangThai, 'DaHuy');

      const sec = dbRead.prepare('SELECT siSoHienTai FROM LOPHOCPHAN WHERE maLopHocPhan = ?').get('LHP_261_CS102_01');
      assert.equal(sec.siSoHienTai, 12);

      const logs = getLogsSince(beforeLogId, 'HUY_DANG_KY_HOC_PHAN');
      assert.ok(logs.some((l) => l.doiTuong === 'LHP_261_CS102_01'));
    }
  );

  await runCase(
    'S2-13',
    'SINH_VIEN',
    'Hủy lại bản ghi đã DaHuy bị chặn và không giảm siSoHienTai lần 2',
    'DELETE /api/student/registrations/LHP_261_CS102_01 (lần 2)',
    'HTTP 404, siSoHienTai giữ nguyên 12',
    async () => {
      const res = await api('DELETE', '/api/student/registrations/LHP_261_CS102_01', { token: sv01Token });
      assert.equal(res.status, 404);
      const sec = dbRead.prepare('SELECT siSoHienTai FROM LOPHOCPHAN WHERE maLopHocPhan = ?').get('LHP_261_CS102_01');
      assert.equal(sec.siSoHienTai, 12);
    }
  );

  await runCase(
    'S2-14',
    'SINH_VIEN',
    'Đăng ký lại lớp đã hủy: kích hoạt lại bản ghi DaHuy thành ConHieuLuc, không tạo dòng trùng và tăng siSoHienTai +1',
    'POST /api/student/registrations { maLopHocPhan: "LHP_261_CS102_01" }',
    'HTTP 201, COUNT(*)=1 với cùng maDangKy, trangThai="ConHieuLuc", siSoHienTai 12->13',
    async () => {
      const prevRow = dbRead
        .prepare("SELECT maDangKy FROM DANGKY WHERE maSinhVien = 'SV20230145' AND maLopHocPhan = 'LHP_261_CS102_01'")
        .get();
      try {
        const res = await api('POST', '/api/student/registrations', {
          token: sv01Token,
          body: { maLopHocPhan: 'LHP_261_CS102_01' },
        });
        assert.equal(res.status, 201);

        const rows = dbRead
          .prepare("SELECT * FROM DANGKY WHERE maSinhVien = 'SV20230145' AND maLopHocPhan = 'LHP_261_CS102_01'")
          .all();
        assert.equal(rows.length, 1);
        assert.equal(rows[0].maDangKy, prevRow.maDangKy);
        assert.equal(rows[0].trangThai, 'ConHieuLuc');

        const sec = dbRead.prepare('SELECT siSoHienTai FROM LOPHOCPHAN WHERE maLopHocPhan = ?').get('LHP_261_CS102_01');
        assert.equal(sec.siSoHienTai, 13);
      } finally {
        // Restore baseline enrollment & capacity for LHP_261_CS102_01
        const dropRes = await api('DELETE', '/api/student/registrations/LHP_261_CS102_01', { token: sv01Token });
        assert.equal(dropRes.status, 200);
        dbWrite
          .prepare("DELETE FROM DANGKY WHERE maSinhVien = 'SV20230145' AND maLopHocPhan = 'LHP_261_CS102_01'")
          .run();
      }
    }
  );

  await runCase(
    'S2-15',
    'SINH_VIEN',
    'Xem thời khóa biểu cá nhân chỉ trả về lịch học các lớp ConHieuLuc',
    'GET /api/student/schedule (SV20230145)',
    'HTTP 200, chứa LHP_261_CS201_01 và LHP_261_CS202_01, không chứa lớp DaHuy LHP_261_MA101_01',
    async () => {
      const res = await api('GET', '/api/student/schedule', { token: sv01Token });
      assert.equal(res.status, 200);
      const ids = res.data.schedule.map((s) => s.maLopHocPhan);
      assert.ok(ids.includes('LHP_261_CS201_01'));
      assert.ok(ids.includes('LHP_261_CS202_01'));
      assert.ok(!ids.includes('LHP_261_MA101_01'));
    }
  );

  await runCase(
    'S2-16',
    'SINH_VIEN',
    'Xem lịch thi cá nhân chỉ trả về lịch thi có daCongBo = 1',
    'GET /api/student/exam-schedule (SV20230146)',
    'HTTP 200, có LT_261_CS202 (daCongBo=1), loại bỏ LT_261_CS301 (daCongBo=0)',
    async () => {
      const res = await api('GET', '/api/student/exam-schedule', { token: sv02Token });
      assert.equal(res.status, 200);
      const examIds = res.data.examSchedule.map((e) => e.maLichThi);
      assert.ok(examIds.includes('LT_261_CS202'));
      assert.ok(!examIds.includes('LT_261_CS301'));
      assert.ok(res.data.examSchedule.every((e) => e.daCongBo === 1));
    }
  );

  await runCase(
    'S2-17',
    'SINH_VIEN',
    'Bảng điểm phân loại đúng 3 trạng thái: Học lại (GK < 4.0), Thi lại (GK >= 4.0 & TK <= 4.0), Đạt',
    'GET /api/student/grades (SV20230145)',
    'DK_03="Học lại", DK_02="Thi lại", DK_01="Đạt"',
    async () => {
      const res = await api('GET', '/api/student/grades', { token: sv01Token });
      assert.equal(res.status, 200);
      const byId = new Map(res.data.danhSachDiem.map((d) => [d.maDangKy, d]));
      assert.equal(byId.get('DK_03').trangThai, 'Học lại');
      assert.equal(byId.get('DK_02').trangThai, 'Thi lại');
      assert.equal(byId.get('DK_01').trangThai, 'Đạt');
    }
  );

  await runCase(
    'S2-18',
    'SINH_VIEN',
    'Tra cứu học phí (04B): Tổng hợp đúng phaiDong, daDong, conNo và tự chuyển ChuaDong quá hạn thành ConNo',
    'Chèn tạm KT_E2E_OVERDUE (ChuaDong, hanNop=2026-12-01, 500000) -> GET /api/student/tuition',
    'KT_E2E_OVERDUE chuyển thành ConNo; phaiDong=12450000, daDong=5850000, conNo=6600000',
    async () => {
      dbWrite
        .prepare(
          `INSERT INTO KHOANTHU (maKhoanThu, maSinhVien, maHocPhi, noiDung, soTienPhaiThu, hanNop, trangThai)
           VALUES ('KT_E2E_OVERDUE', 'SV20230145', NULL, 'Khoản thu quá hạn E2E', 500000, '2026-12-01', 'ChuaDong')`
        )
        .run();
      try {
        const res = await api('GET', '/api/student/tuition', { token: sv01Token });
        assert.equal(res.status, 200);
        const overdue = res.data.khoanThu.find((k) => k.maKhoanThu === 'KT_E2E_OVERDUE');
        assert.ok(overdue);
        assert.equal(overdue.trangThai, 'ConNo');
        assert.equal(res.data.phaiDong, 12450000);
        assert.equal(res.data.daDong, 5850000);
        assert.equal(res.data.conNo, 6600000);

        const dbRow = dbRead.prepare("SELECT trangThai FROM KHOANTHU WHERE maKhoanThu = 'KT_E2E_OVERDUE'").get();
        assert.equal(dbRow.trangThai, 'ConNo');
      } finally {
        const delRes = await api('DELETE', '/api/finance/invoices/KT_E2E_OVERDUE', { token: ptcToken });
        assert.equal(delRes.status, 200);
      }
    }
  );

  // =========================================================================
  // SECTION 3: Role 2 — Giảng viên (Sequence 03)
  // =========================================================================
  await runCase(
    'S3-01',
    'GIANG_VIEN',
    'Giảng viên chỉ xem lớp được phân công, lịch giảng dạy và lịch coi thi của mình',
    'GET /api/lecturer/classes, /schedule, /exam-supervision (GV001)',
    'Chỉ trả về lớp/lịch/ca coi thi của GV001 (không chứa lớp GV002)',
    async () => {
      const clsRes = await api('GET', '/api/lecturer/classes', { token: gv01Token });
      assert.equal(clsRes.status, 200);
      assert.ok(clsRes.data.classes.length > 0);
      assert.ok(clsRes.data.classes.every((c) => c.maGiangVien === 'GV001'));
      assert.ok(!clsRes.data.classes.some((c) => c.maLopHocPhan === 'LHP_261_CS102_01'));

      const schRes = await api('GET', '/api/lecturer/schedule', { token: gv01Token });
      assert.equal(schRes.status, 200);
      const ownedSet = new Set(clsRes.data.classes.map((c) => c.maLopHocPhan));
      assert.ok(schRes.data.schedule.every((s) => ownedSet.has(s.maLopHocPhan)));

      const supRes = await api('GET', '/api/lecturer/exam-supervision', { token: gv01Token });
      assert.equal(supRes.status, 200);
      const pcIds = supRes.data.supervisions.map((p) => p.maPhanCong).sort();
      assert.deepEqual(pcIds, ['PC_01', 'PC_03']);
    }
  );

  await runCase(
    'S3-02',
    'GIANG_VIEN',
    'Giảng viên truy cập sinh viên / bảng điểm / nhập điểm của lớp giảng viên khác bị chặn 403',
    'GV001 gọi /students, GET /grades, POST /grades trên LHP_261_CS102_01 (GV002)',
    'Cả 3 trả về HTTP 403',
    async () => {
      const r1 = await api('GET', '/api/lecturer/classes/LHP_261_CS102_01/students', { token: gv01Token });
      const r2 = await api('GET', '/api/lecturer/classes/LHP_261_CS102_01/grades', { token: gv01Token });
      const r3 = await api('POST', '/api/lecturer/classes/LHP_261_CS102_01/grades', {
        token: gv01Token,
        body: { maSinhVien: 'SV20230145', CC: 8 },
      });
      assert.equal(r1.status, 403);
      assert.equal(r2.status, 403);
      assert.equal(r3.status, 403);
    }
  );

  await runCase(
    'S3-03',
    'GIANG_VIEN',
    'Khi hết hạn THOIHANHOCKY(NhapDiem): giảng viên VẪN xem được bảng điểm, nhưng gửi yêu cầu nhập/sửa điểm bị chặn',
    'Đóng NhapDiem HK1_2026_2027 -> GET & POST /api/lecturer/classes/LHP_261_CS202_01/grades',
    'GET trả về 200 (isOpen=false), POST trả về 400 "Đã hết hoặc chưa đến thời hạn nhập điểm"',
    async () => {
      const origDl = dbRead
        .prepare("SELECT batDau, ketThuc FROM THOIHANHOCKY WHERE maHocKy = 'HK1_2026_2027' AND loaiThoiHan = 'NhapDiem'")
        .get();
      try {
        const closeRes = await api('PUT', '/api/admin/semesters-deadlines', {
          token: qtvToken,
          body: {
            maHocKy: 'HK1_2026_2027',
            loaiThoiHan: 'NhapDiem',
            batDau: '2026-11-01T00:00:00',
            ketThuc: '2026-11-15T23:59:59',
          },
        });
        assert.equal(closeRes.status, 200);

        const getRes = await api('GET', '/api/lecturer/classes/LHP_261_CS202_01/grades', { token: gv01Token });
        assert.equal(getRes.status, 200);
        assert.equal(getRes.data.nhapDiemWindow.isOpen, false);

        const postRes = await api('POST', '/api/lecturer/classes/LHP_261_CS202_01/grades', {
          token: gv01Token,
          body: { maSinhVien: 'SV20230145', CC: 8, GK: 8, CK: 8 },
        });
        assert.equal(postRes.status, 400);
        assert.equal(postRes.data.message, 'Đã hết hoặc chưa đến thời hạn nhập điểm');
      } finally {
        await api('PUT', '/api/admin/semesters-deadlines', {
          token: qtvToken,
          body: {
            maHocKy: 'HK1_2026_2027',
            loaiThoiHan: 'NhapDiem',
            batDau: origDl.batDau,
            ketThuc: origDl.ketThuc,
          },
        });
      }
    }
  );

  await runCase(
    'S3-04',
    'GIANG_VIEN',
    'Nhập điểm ngoài khoảng [0.0, 10.0] (-0.5, 10.5) bị chặn và không lưu DB',
    'POST /grades với CC=-0.5 và GK=10.5 cho SV20230145 lớp LHP_261_CS202_01',
    'HTTP 400, không tạo bản ghi DIEM cho DK_08',
    async () => {
      const rNeg = await api('POST', '/api/lecturer/classes/LHP_261_CS202_01/grades', {
        token: gv01Token,
        body: { maSinhVien: 'SV20230145', CC: -0.5, GK: 7, CK: 8 },
      });
      assert.equal(rNeg.status, 400);

      const rHigh = await api('POST', '/api/lecturer/classes/LHP_261_CS202_01/grades', {
        token: gv01Token,
        body: { maSinhVien: 'SV20230145', CC: 8, GK: 10.5, CK: 8 },
      });
      assert.equal(rHigh.status, 400);

      const diemRow = dbRead.prepare("SELECT * FROM DIEM WHERE maDangKy = 'DK_08'").get();
      assert.equal(diemRow, undefined);
    }
  );

  await runCase(
    'S3-05',
    'GIANG_VIEN',
    'Nhập điểm cho sinh viên chưa đăng ký hoặc có đăng ký DaHuy bị chặn',
    'SV20230146 (chưa đăng ký) & SV20230145 (DK_09 DaHuy) trong LHP_261_MA101_01',
    'Cả 2 trả về HTTP 404',
    async () => {
      const rUnreg = await api('POST', '/api/lecturer/classes/LHP_261_MA101_01/grades', {
        token: gv01Token,
        body: { maSinhVien: 'SV20230146', CC: 8, GK: 8, CK: 8 },
      });
      assert.equal(rUnreg.status, 404);

      const rCancelled = await api('POST', '/api/lecturer/classes/LHP_261_MA101_01/grades', {
        token: gv01Token,
        body: { maSinhVien: 'SV20230145', CC: 8, GK: 8, CK: 8 },
      });
      assert.equal(rCancelled.status, 404);
    }
  );

  await runCase(
    'S3-06',
    'GIANG_VIEN',
    'Nhập điểm mới hợp lệ (CC=8, GK=7, CK=9): tạo DIEM + DIEMTHANHPHAN, tính diemTongKet=8.3, ghi log NhapDiem',
    'POST /api/lecturer/classes/LHP_261_CS202_01/grades { maSinhVien: "SV20230145", CC: 8, GK: 7, CK: 9 }',
    'HTTP 200, diemTongKet=8.3, có 3 DIEMTHANHPHAN, log NhapDiem',
    async () => {
      const beforeLogId = getLatestLogId();
      const res = await api('POST', '/api/lecturer/classes/LHP_261_CS202_01/grades', {
        token: gv01Token,
        body: { maSinhVien: 'SV20230145', CC: 8, GK: 7, CK: 9 },
      });
      assert.equal(res.status, 200);
      assert.equal(res.data.results[0].diemTongKet, 8.3);
      assert.equal(res.data.results[0].hanhDong, 'NhapDiem');

      const diem = dbRead.prepare("SELECT * FROM DIEM WHERE maDangKy = 'DK_08'").get();
      assert.ok(diem);
      assert.equal(diem.diemTongKet, 8.3);
      const comps = dbRead.prepare('SELECT * FROM DIEMTHANHPHAN WHERE maDiem = ?').all(diem.maDiem);
      assert.equal(comps.length, 3);

      const logs = getLogsSince(beforeLogId, 'NhapDiem');
      assert.ok(logs.some((l) => l.doiTuong === 'LHP_261_CS202_01:SV20230145'));
    }
  );

  await runCase(
    'S3-07',
    'GIANG_VIEN',
    'Cập nhật điểm đã có (CC=9, GK=8.5, CK=9.5): cập nhật DIEMTHANHPHAN, tính lại diemTongKet=9.15, ghi log CapNhatDiem (8.3 -> 9.15)',
    'POST /api/lecturer/classes/LHP_261_CS202_01/grades { maSinhVien: "SV20230145", CC: 9, GK: 8.5, CK: 9.5 }',
    'HTTP 200, diemTongKet=9.15, log CapNhatDiem chứa "8.3 -> 9.15"',
    async () => {
      const beforeLogId = getLatestLogId();
      try {
        const res = await api('POST', '/api/lecturer/classes/LHP_261_CS202_01/grades', {
          token: gv01Token,
          body: { maSinhVien: 'SV20230145', CC: 9, GK: 8.5, CK: 9.5 },
        });
        assert.equal(res.status, 200);
        assert.equal(res.data.results[0].diemTongKet, 9.15);
        assert.equal(res.data.results[0].hanhDong, 'CapNhatDiem');

        const diem = dbRead.prepare("SELECT * FROM DIEM WHERE maDangKy = 'DK_08'").get();
        assert.equal(diem.diemTongKet, 9.15);

        const logs = getLogsSince(beforeLogId, 'CapNhatDiem');
        const log = logs.find((l) => l.doiTuong === 'LHP_261_CS202_01:SV20230145');
        assert.ok(log);
        assert.match(log.noiDung, /diemCu=8\.3\s*->\s*diemMoi=9\.15/);
      } finally {
        const diem = dbRead.prepare("SELECT maDiem FROM DIEM WHERE maDangKy = 'DK_08'").get();
        if (diem) {
          dbWrite.prepare('DELETE FROM DIEMTHANHPHAN WHERE maDiem = ?').run(diem.maDiem);
          dbWrite.prepare('DELETE FROM DIEM WHERE maDiem = ?').run(diem.maDiem);
        }
      }
    }
  );

  // =========================================================================
  // SECTION 4: Role 3 — Phòng Đào tạo (Sequence 02A, 02B)
  // =========================================================================
  await runCase(
    'S4-01',
    'PHONG_DAO_TAO',
    'CRUD danh mục: SINHVIEN (không tạo TAIKHOAN), GIANGVIEN, MONHOC, MONTIENQUYET (chặn tự tham chiếu), HOCPHAN, LOPHOCPHAN, PHONGHOC',
    'POST/PUT các danh mục với dữ liệu tạm và dọn dẹp qua API DELETE',
    'Tất cả CRUD hợp lệ thành công; SV mới có maTaiKhoan=NULL; tự tiên quyết trả về 400',
    async () => {
      const tkCountBefore = dbRead.prepare('SELECT COUNT(*) AS c FROM TAIKHOAN').get().c;

      const svCreate = await api('POST', '/api/academic/students', {
        token: pdtToken,
        body: { maSinhVien: 'SV_E2E_01', hoTen: 'Sinh viên E2E', lopSinhHoat: 'CNTT-E2E' },
      });
      assert.equal(svCreate.status, 201);
      assert.equal(svCreate.data.student.maTaiKhoan, null);
      assert.equal(dbRead.prepare('SELECT COUNT(*) AS c FROM TAIKHOAN').get().c, tkCountBefore);
      assert.equal(
        (await api('PUT', '/api/academic/students/SV_E2E_01', { token: pdtToken, body: { hoTen: 'Sinh viên E2E Updated' } })).status,
        200
      );

      assert.equal(
        (await api('POST', '/api/academic/lecturers', { token: pdtToken, body: { maGiangVien: 'GV_E2E_01', hoTen: 'Giảng viên E2E' } })).status,
        201
      );
      assert.equal(
        (await api('PUT', '/api/academic/lecturers/GV_E2E_01', { token: pdtToken, body: { hocVi: 'Tiến sĩ' } })).status,
        200
      );

      assert.equal(
        (await api('POST', '/api/academic/courses', { token: pdtToken, body: { maMonHoc: 'MH_E2E_01', tenMonHoc: 'Môn E2E 1' } })).status,
        201
      );
      assert.equal(
        (await api('POST', '/api/academic/courses', { token: pdtToken, body: { maMonHoc: 'MH_E2E_02', tenMonHoc: 'Môn E2E 2' } })).status,
        201
      );
      assert.equal(
        (await api('PUT', '/api/academic/courses/MH_E2E_01', { token: pdtToken, body: { tenMonHoc: 'Môn E2E 1 Updated' } })).status,
        200
      );

      const selfPrereq = await api('POST', '/api/academic/courses/MH_E2E_01/prerequisites', {
        token: pdtToken,
        body: { maMonTienQuyet: 'MH_E2E_01' },
      });
      assert.equal(selfPrereq.status, 400);

      assert.equal(
        (await api('POST', '/api/academic/courses/MH_E2E_02/prerequisites', { token: pdtToken, body: { maMonTienQuyet: 'MH_E2E_01' } })).status,
        201
      );

      assert.equal(
        (await api('POST', '/api/academic/offerings', {
          token: pdtToken,
          body: { maHocPhan: 'HP_E2E_01', maMonHoc: 'MH_E2E_01', maHocKy: 'HK1_2026_2027', soTinChi: 3 },
        })).status,
        201
      );
      assert.equal(
        (await api('PUT', '/api/academic/offerings/HP_E2E_01', { token: pdtToken, body: { soTinChi: 4 } })).status,
        200
      );

      assert.equal(
        (await api('POST', '/api/academic/sections', {
          token: pdtToken,
          body: { maLopHocPhan: 'LHP_E2E_01', maHocPhan: 'HP_E2E_01', maGiangVien: 'GV_E2E_01', siSoToiDa: 30 },
        })).status,
        201
      );
      assert.equal(
        (await api('PUT', '/api/academic/sections/LHP_E2E_01', { token: pdtToken, body: { siSoToiDa: 35 } })).status,
        200
      );

      assert.equal(
        (await api('POST', '/api/academic/rooms', {
          token: pdtToken,
          body: { maPhongHoc: 'P_E2E_01', tenPhong: 'Phòng E2E', sucChua: 40 },
        })).status,
        201
      );
      assert.equal(
        (await api('PUT', '/api/academic/rooms/P_E2E_01', { token: pdtToken, body: { sucChua: 45 } })).status,
        200
      );

      // Cleanup in reverse dependency order
      assert.equal((await api('DELETE', '/api/academic/rooms/P_E2E_01', { token: pdtToken })).status, 200);
      assert.equal((await api('DELETE', '/api/academic/sections/LHP_E2E_01', { token: pdtToken })).status, 200);
      assert.equal((await api('DELETE', '/api/academic/offerings/HP_E2E_01', { token: pdtToken })).status, 200);
      assert.equal((await api('DELETE', '/api/academic/courses/MH_E2E_02/prerequisites/MH_E2E_01', { token: pdtToken })).status, 200);
      assert.equal((await api('DELETE', '/api/academic/courses/MH_E2E_02', { token: pdtToken })).status, 200);
      assert.equal((await api('DELETE', '/api/academic/courses/MH_E2E_01', { token: pdtToken })).status, 200);
      assert.equal((await api('DELETE', '/api/academic/lecturers/GV_E2E_01', { token: pdtToken })).status, 200);
      assert.equal((await api('DELETE', '/api/academic/students/SV_E2E_01', { token: pdtToken })).status, 200);
    }
  );

  await runCase(
    'S4-02',
    'PHONG_DAO_TAO',
    'Xếp lịch học (chặn trùng phòng/giảng viên), lịch thi, phân công coi thi (chặn trùng coi thi) & xem điểm read-only',
    'LICHHOC / LICHTHI / PHANCONGCOITHI conflict checks + GET /api/academic/students/SV20230145/grades',
    'Xung đột phòng/GV/coi thi trả về 409; xem điểm trả về 200',
    async () => {
      assert.equal((await api('POST', '/api/academic/lecturers', { token: pdtToken, body: { maGiangVien: 'GV_E2E_02', hoTen: 'GV E2E 2' } })).status, 201);
      assert.equal((await api('POST', '/api/academic/rooms', { token: pdtToken, body: { maPhongHoc: 'P_E2E_02', tenPhong: 'Phòng E2E 2', sucChua: 40 } })).status, 201);
      assert.equal((await api('POST', '/api/academic/sections', { token: pdtToken, body: { maLopHocPhan: 'LHP_E2E_A', maHocPhan: 'HP_261_CS102', maGiangVien: 'GV_E2E_02', siSoToiDa: 30 } })).status, 201);
      assert.equal((await api('POST', '/api/academic/sections', { token: pdtToken, body: { maLopHocPhan: 'LHP_E2E_B', maHocPhan: 'HP_261_CS201', maGiangVien: 'GV_E2E_02', siSoToiDa: 30 } })).status, 201);

      try {
        // Base schedule on Thứ 7 tiết 1-3 at P_E2E_02
        assert.equal(
          (await api('POST', '/api/academic/schedules', {
            token: pdtToken,
            body: {
              maLichHoc: 'LH_E2E_01',
              maLopHocPhan: 'LHP_E2E_A',
              maPhongHoc: 'P_E2E_02',
              thu: 7,
              tietBatDau: 1,
              tietKetThuc: 3,
              ngayBatDau: '2026-09-12',
              ngayKetThuc: '2026-12-26',
            },
          })).status,
          201
        );

        // Room conflict (different lecturer section LHP_261_CS201_02, same room P_E2E_02)
        const roomConf = await api('POST', '/api/academic/schedules', {
          token: pdtToken,
          body: {
            maLichHoc: 'LH_E2E_ROOM_CONF',
            maLopHocPhan: 'LHP_261_CS201_02',
            maPhongHoc: 'P_E2E_02',
            thu: 7,
            tietBatDau: 2,
            tietKetThuc: 4,
            ngayBatDau: '2026-09-12',
            ngayKetThuc: '2026-12-26',
          },
        });
        assert.equal(roomConf.status, 409);

        // Lecturer conflict (different room P_A101, same lecturer GV_E2E_02)
        const lecConf = await api('POST', '/api/academic/schedules', {
          token: pdtToken,
          body: {
            maLichHoc: 'LH_E2E_LEC_CONF',
            maLopHocPhan: 'LHP_E2E_B',
            maPhongHoc: 'P_A101',
            thu: 7,
            tietBatDau: 2,
            tietKetThuc: 4,
            ngayBatDau: '2026-09-12',
            ngayKetThuc: '2026-12-26',
          },
        });
        assert.equal(lecConf.status, 409);

        // Exam & proctor conflict
        assert.equal(
          (await api('POST', '/api/academic/exams', {
            token: pdtToken,
            body: {
              maLichThi: 'LT_E2E_01',
              maHocPhan: 'HP_261_CS102',
              maPhongHoc: 'P_E2E_02',
              ngayThi: '2027-01-20',
              gioBatDau: '08:00',
              thoiLuong: 90,
              hinhThucThi: 'Tự luận',
              daCongBo: 0,
            },
          })).status,
          201
        );
        assert.equal(
          (await api('POST', '/api/academic/exams', {
            token: pdtToken,
            body: {
              maLichThi: 'LT_E2E_02',
              maHocPhan: 'HP_261_CS201',
              maPhongHoc: 'P_A101',
              ngayThi: '2027-01-20',
              gioBatDau: '08:30',
              thoiLuong: 90,
              hinhThucThi: 'Tự luận',
              daCongBo: 0,
            },
          })).status,
          201
        );
        assert.equal(
          (await api('POST', '/api/academic/exam-proctors', {
            token: pdtToken,
            body: {
              maPhanCong: 'PC_E2E_01',
              maLichThi: 'LT_E2E_01',
              maGiangVien: 'GV_E2E_02',
              nhiemVu: 'Cán bộ coi thi 1',
            },
          })).status,
          201
        );
        const procConf = await api('POST', '/api/academic/exam-proctors', {
          token: pdtToken,
          body: {
            maPhanCong: 'PC_E2E_02',
            maLichThi: 'LT_E2E_02',
            maGiangVien: 'GV_E2E_02',
            nhiemVu: 'Cán bộ coi thi 1',
          },
        });
        assert.equal(procConf.status, 409);

        // Read-only student grades view
        const gradesRes = await api('GET', '/api/academic/students/SV20230145/grades', { token: pdtToken });
        assert.equal(gradesRes.status, 200);
        assert.equal(gradesRes.data.maSinhVien, 'SV20230145');
      } finally {
        await api('DELETE', '/api/academic/exam-proctors/PC_E2E_01', { token: pdtToken });
        await api('DELETE', '/api/academic/exams/LT_E2E_02', { token: pdtToken });
        await api('DELETE', '/api/academic/exams/LT_E2E_01', { token: pdtToken });
        await api('DELETE', '/api/academic/schedules/LH_E2E_01', { token: pdtToken });
        await api('DELETE', '/api/academic/sections/LHP_E2E_B', { token: pdtToken });
        await api('DELETE', '/api/academic/sections/LHP_E2E_A', { token: pdtToken });
        await api('DELETE', '/api/academic/rooms/P_E2E_02', { token: pdtToken });
        await api('DELETE', '/api/academic/lecturers/GV_E2E_02', { token: pdtToken });
      }
    }
  );

  await runCase(
    'S4-03',
    'PHONG_DAO_TAO',
    'Đăng ký đặc biệt (02A): mã SV không tồn tại -> 404; từ chối nguyện vọng -> ghi NHATKYHETHONG + THONGBAO cá nhân',
    'POST /api/academic/special-registrations/enroll (SV_MISSING & tuChoiNguyenVong=true)',
    '404 cho SV không tồn tại; 200 rejected=true + log + THONGBAO CaNhan cho TK_SV01',
    async () => {
      const rMissing = await api('POST', '/api/academic/special-registrations/enroll', {
        token: pdtToken,
        body: {
          maSinhVien: 'SV_MISSING',
          maLopHocPhan: 'LHP_261_CS102_01',
          hinhThuc: 'EpCung',
          lyDoXuLy: 'Test',
        },
      });
      assert.equal(rMissing.status, 404);

      const beforeLogId = getLatestLogId();
      const beforeTbCount = dbRead.prepare("SELECT COUNT(*) AS c FROM THONGBAO WHERE maTaiKhoanNhan = 'TK_SV01'").get().c;
      const rReject = await api('POST', '/api/academic/special-registrations/enroll', {
        token: pdtToken,
        body: {
          maSinhVien: 'SV20230145',
          maLopHocPhan: 'LHP_261_CS102_01',
          lyDoXuLy: 'Từ chối nguyện vọng thử nghiệm E2E',
          tuChoiNguyenVong: true,
        },
      });
      assert.equal(rReject.status, 200);
      assert.equal(rReject.data.rejected, true);

      const logs = getLogsSince(beforeLogId, 'TU_CHOI_DANG_KY_DAC_BIET');
      assert.ok(logs.some((l) => l.doiTuong === 'SV20230145:LHP_261_CS102_01'));
      const afterTbCount = dbRead.prepare("SELECT COUNT(*) AS c FROM THONGBAO WHERE maTaiKhoanNhan = 'TK_SV01'").get().c;
      assert.equal(afterTbCount, beforeTbCount + 1);
    }
  );

  await runCase(
    'S4-04',
    'PHONG_DAO_TAO',
    'Đăng ký đặc biệt (02A): DangKyBoSung ngoài hạn bị từ chối; EpCung ngoài hạn thành công; EpCung vào lớp đầy bị từ chối',
    'Đóng DangKyHocPhan -> DangKyBoSung (400), EpCung LHP_261_CS102_01 (200), EpCung LHP_261_CS201_01 50/50 (409)',
    'DangKyBoSung bị chặn + log + TB; EpCung hợp lệ lưu (EpCung, NV_PDT01) + siSo 12->13; EpCung lớp đầy 409',
    async () => {
      const origDl = dbRead
        .prepare("SELECT batDau, ketThuc FROM THOIHANHOCKY WHERE maHocKy = 'HK1_2026_2027' AND loaiThoiHan = 'DangKyHocPhan'")
        .get();
      try {
        assert.equal(
          (await api('PUT', '/api/admin/semesters-deadlines', {
            token: qtvToken,
            body: {
              maHocKy: 'HK1_2026_2027',
              loaiThoiHan: 'DangKyHocPhan',
              batDau: '2026-08-20T00:00:00',
              ketThuc: '2026-08-30T23:59:59',
            },
          })).status,
          200
        );

        // 1. DangKyBoSung outside window -> 400 + log + personal notification
        const tbBefore1 = dbRead.prepare("SELECT COUNT(*) AS c FROM THONGBAO WHERE maTaiKhoanNhan = 'TK_SV01'").get().c;
        const rBoSung = await api('POST', '/api/academic/special-registrations/enroll', {
          token: pdtToken,
          body: {
            maSinhVien: 'SV20230145',
            maLopHocPhan: 'LHP_261_CS102_01',
            hinhThuc: 'DangKyBoSung',
            lyDoXuLy: 'Xin bổ sung ngoài hạn',
          },
        });
        assert.equal(rBoSung.status, 400);
        assert.equal(dbRead.prepare("SELECT COUNT(*) AS c FROM THONGBAO WHERE maTaiKhoanNhan = 'TK_SV01'").get().c, tbBefore1 + 1);

        // 2. EpCung outside window -> 200
        const beforeLogId2 = getLatestLogId();
        const rEpCung = await api('POST', '/api/academic/special-registrations/enroll', {
          token: pdtToken,
          body: {
            maSinhVien: 'SV20230145',
            maLopHocPhan: 'LHP_261_CS102_01',
            hinhThuc: 'EpCung',
            lyDoXuLy: 'Ép cứng hợp lệ E2E',
          },
        });
        assert.equal(rEpCung.status, 200);
        assert.equal(rEpCung.data.registration.hinhThuc, 'EpCung');
        assert.equal(rEpCung.data.registration.lyDoXuLy, 'Ép cứng hợp lệ E2E');
        assert.equal(rEpCung.data.registration.maNhanVienXuLy, 'NV_PDT01');
        assert.equal(
          dbRead.prepare('SELECT siSoHienTai FROM LOPHOCPHAN WHERE maLopHocPhan = ?').get('LHP_261_CS102_01').siSoHienTai,
          13
        );
        assert.ok(getLogsSince(beforeLogId2, 'XU_LY_EP_CUNG').length >= 1);
        assert.equal(dbRead.prepare("SELECT COUNT(*) AS c FROM THONGBAO WHERE maTaiKhoanNhan = 'TK_SV01'").get().c, tbBefore1 + 2);

        // 3. EpCung into full class (50/50) -> 409 + log + personal notification
        const tbBefore3 = dbRead.prepare("SELECT COUNT(*) AS c FROM THONGBAO WHERE maTaiKhoanNhan = 'TK_SV02'").get().c;
        const rFull = await api('POST', '/api/academic/special-registrations/enroll', {
          token: pdtToken,
          body: {
            maSinhVien: 'SV20230146',
            maLopHocPhan: 'LHP_261_CS201_01',
            hinhThuc: 'EpCung',
            lyDoXuLy: 'Thử ép cứng lớp đầy',
          },
        });
        assert.equal(rFull.status, 409);
        assert.equal(
          dbRead.prepare('SELECT siSoHienTai FROM LOPHOCPHAN WHERE maLopHocPhan = ?').get('LHP_261_CS201_01').siSoHienTai,
          50
        );
        assert.equal(dbRead.prepare("SELECT COUNT(*) AS c FROM THONGBAO WHERE maTaiKhoanNhan = 'TK_SV02'").get().c, tbBefore3 + 1);
      } finally {
        await api('PUT', '/api/admin/semesters-deadlines', {
          token: qtvToken,
          body: {
            maHocKy: 'HK1_2026_2027',
            loaiThoiHan: 'DangKyHocPhan',
            batDau: origDl.batDau,
            ketThuc: origDl.ketThuc,
          },
        });
      }
    }
  );

  await runCase(
    'S4-05',
    'PHONG_DAO_TAO',
    'Xử lý hủy ngoài hạn (02B): trong hạn tự hủy bị từ chối; quá hạn hủy thành công (DaHuy, giảm sĩ số, log + TB)',
    'POST /api/academic/special-registrations/cancel (trong hạn -> 400; quá hạn -> 200)',
    'Trong hạn: 400; Quá hạn: 200, DaHuy, siSoHienTai 13->12, log HUY_DANG_KY_NGOAI_HAN + THONGBAO',
    async () => {
      const origHuy = dbRead
        .prepare("SELECT batDau, ketThuc FROM THOIHANHOCKY WHERE maHocKy = 'HK1_2026_2027' AND loaiThoiHan = 'HuyDangKy'")
        .get();
      try {
        // 1. Within student drop window -> 400
        const rInWin = await api('POST', '/api/academic/special-registrations/cancel', {
          token: pdtToken,
          body: {
            maSinhVien: 'SV20230145',
            maLopHocPhan: 'LHP_261_CS102_01',
            lyDoXuLy: 'Xin hủy khi còn hạn',
          },
        });
        assert.equal(rInWin.status, 400);
        assert.equal(rInWin.data.message, 'Còn trong thời hạn, hướng dẫn sinh viên tự hủy');

        // 2. Close HuyDangKy window -> 200
        assert.equal(
          (await api('PUT', '/api/admin/semesters-deadlines', {
            token: qtvToken,
            body: {
              maHocKy: 'HK1_2026_2027',
              loaiThoiHan: 'HuyDangKy',
              batDau: '2026-08-25T00:00:00',
              ketThuc: '2026-08-30T23:59:59',
            },
          })).status,
          200
        );

        const beforeLogId = getLatestLogId();
        const tbBefore = dbRead.prepare("SELECT COUNT(*) AS c FROM THONGBAO WHERE maTaiKhoanNhan = 'TK_SV01'").get().c;
        const rOutWin = await api('POST', '/api/academic/special-registrations/cancel', {
          token: pdtToken,
          body: {
            maSinhVien: 'SV20230145',
            maLopHocPhan: 'LHP_261_CS102_01',
            lyDoXuLy: 'Hủy ngoài hạn E2E',
          },
        });
        assert.equal(rOutWin.status, 200);

        const dk = dbRead
          .prepare("SELECT trangThai FROM DANGKY WHERE maSinhVien = 'SV20230145' AND maLopHocPhan = 'LHP_261_CS102_01'")
          .get();
        assert.equal(dk.trangThai, 'DaHuy');
        assert.equal(
          dbRead.prepare('SELECT siSoHienTai FROM LOPHOCPHAN WHERE maLopHocPhan = ?').get('LHP_261_CS102_01').siSoHienTai,
          12
        );
        assert.ok(getLogsSince(beforeLogId, 'HUY_DANG_KY_NGOAI_HAN').length >= 1);
        assert.equal(dbRead.prepare("SELECT COUNT(*) AS c FROM THONGBAO WHERE maTaiKhoanNhan = 'TK_SV01'").get().c, tbBefore + 1);
      } finally {
        await api('PUT', '/api/admin/semesters-deadlines', {
          token: qtvToken,
          body: {
            maHocKy: 'HK1_2026_2027',
            loaiThoiHan: 'HuyDangKy',
            batDau: origHuy.batDau,
            ketThuc: origHuy.ketThuc,
          },
        });
        dbWrite
          .prepare("DELETE FROM DANGKY WHERE maSinhVien = 'SV20230145' AND maLopHocPhan = 'LHP_261_CS102_01'")
          .run();
        dbWrite.prepare("DELETE FROM THONGBAO WHERE maThongBao NOT IN ('TB_01', 'TB_02', 'TB_03')").run();
      }
    }
  );

  await runCase(
    'S4-06',
    'PHONG_DAO_TAO',
    'Quyền thông báo: Tạo/sửa/xóa thông báo DaoTao thành công; sửa/xóa thông báo HocPhi (TB_02) bị chặn 403',
    'POST/PUT/DELETE /api/academic/notifications & PUT/DELETE TB_02',
    'DaoTao 201/200/200; TB_02 trả về 403',
    async () => {
      const created = await api('POST', '/api/academic/notifications', {
        token: pdtToken,
        body: { tieuDe: 'TB Đào tạo E2E', noiDung: 'Nội dung E2E', linhVuc: 'DaoTao' },
      });
      assert.equal(created.status, 201);
      const id = created.data.notification.maThongBao;
      try {
        assert.equal(
          (await api('PUT', `/api/academic/notifications/${id}`, {
            token: pdtToken,
            body: { tieuDe: 'TB Đào tạo E2E Updated' },
          })).status,
          200
        );
      } finally {
        assert.equal((await api('DELETE', `/api/academic/notifications/${id}`, { token: pdtToken })).status, 200);
      }

      assert.equal(
        (await api('PUT', '/api/academic/notifications/TB_02', {
          token: pdtToken,
          body: { tieuDe: 'Hack' },
        })).status,
        403
      );
      assert.equal(
        (await api('DELETE', '/api/academic/notifications/TB_02', { token: pdtToken })).status,
        403
      );
    }
  );

  // =========================================================================
  // SECTION 5: Role 4 — Phòng Tài chính (Sequence 04A)
  // =========================================================================
  await runCase(
    'S5-01',
    'PHONG_TAI_CHINH',
    'CRUD HOCPHI & KHOANTHU (cả có maHocPhi và khoản thu khác maHocPhi = NULL)',
    'POST/PUT/DELETE /api/finance/tuition-rates & /api/finance/invoices',
    'Tạo/cập nhật/xóa HOCPHI, KHOANTHU(maHocPhi) và KHOANTHU(NULL) thành công',
    async () => {
      const rateRes = await api('POST', '/api/finance/tuition-rates', {
        token: ptcToken,
        body: {
          maHocPhi: 'HP_FEE_E2E',
          tenHocPhi: 'Biểu học phí E2E',
          donGiaTinChi: 750000,
          ngayApDung: '2026-09-01',
          hanNop: '2026-12-30',
        },
      });
      assert.equal(rateRes.status, 201);

      const inv1 = await api('POST', '/api/finance/invoices', {
        token: ptcToken,
        body: {
          maKhoanThu: 'KT_E2E_FEE',
          maSinhVien: 'SV20230201',
          maHocPhi: 'HP_FEE_E2E',
          noiDung: 'Học phí E2E',
          soTienPhaiThu: 2250000,
          hanNop: '2026-12-30',
        },
      });
      assert.equal(inv1.status, 201);
      assert.equal(inv1.data.invoice.maHocPhi, 'HP_FEE_E2E');

      const inv2 = await api('POST', '/api/finance/invoices', {
        token: ptcToken,
        body: {
          maKhoanThu: 'KT_E2E_MISC',
          maSinhVien: 'SV20230201',
          maHocPhi: null,
          noiDung: 'Lệ phí thẻ SV E2E',
          soTienPhaiThu: 150000,
          hanNop: '2026-12-30',
        },
      });
      assert.equal(inv2.status, 201);
      assert.equal(inv2.data.invoice.maHocPhi, null);

      assert.equal((await api('DELETE', '/api/finance/invoices/KT_E2E_FEE', { token: ptcToken })).status, 200);
      assert.equal((await api('DELETE', '/api/finance/invoices/KT_E2E_MISC', { token: ptcToken })).status, 200);
      assert.equal((await api('DELETE', '/api/finance/tuition-rates/HP_FEE_E2E', { token: ptcToken })).status, 200);
    }
  );

  await runCase(
    'S5-02',
    'PHONG_TAI_CHINH',
    'Thanh toán (04A): tra cứu mã SV sai -> 404, SV chưa có khoản thu -> [], mã khoản thu không tồn tại -> 404',
    'GET /payments/student/SV_MISSING, /payments/student/SV20230201, POST /payments { maKhoanThu: "KT_MISSING" }',
    '404 / 200 (khoanThu=[]) / 404',
    async () => {
      assert.equal((await api('GET', '/api/finance/payments/student/SV_MISSING', { token: ptcToken })).status, 404);
      const emptyStu = await api('GET', '/api/finance/payments/student/SV20230201', { token: ptcToken });
      assert.equal(emptyStu.status, 200);
      assert.deepEqual(emptyStu.data.khoanThu, []);
      assert.equal(emptyStu.data.phaiDong, 0);

      const missingInv = await api('POST', '/api/finance/payments', {
        token: ptcToken,
        body: { maKhoanThu: 'KT_MISSING', maChungTu: 'CT-MISSING', soTienNop: 100000 },
      });
      assert.equal(missingInv.status, 404);
    }
  );

  await runCase(
    'S5-03',
    'PHONG_TAI_CHINH',
    'Thanh toán (04A): chặn soTienNop <= 0, soTienNop != soTienPhaiThu, trùng maChungTu, và khoản thu đã DaDong',
    'POST /api/finance/payments với 0, 500000, CT-2026-0001, KT_01',
    '400 / 400 / 409 / 409',
    async () => {
      assert.equal(
        (await api('POST', '/api/finance/payments', {
          token: ptcToken,
          body: { maKhoanThu: 'KT_03', maChungTu: 'CT-E2E-ZERO', soTienNop: 0 },
        })).status,
        400
      );
      assert.equal(
        (await api('POST', '/api/finance/payments', {
          token: ptcToken,
          body: { maKhoanThu: 'KT_03', maChungTu: 'CT-E2E-MISMATCH', soTienNop: 500000 },
        })).status,
        400
      );
      assert.equal(
        (await api('POST', '/api/finance/payments', {
          token: ptcToken,
          body: { maKhoanThu: 'KT_03', maChungTu: 'CT-2026-0001', soTienNop: 1200000 },
        })).status,
        409
      );
      assert.equal(
        (await api('POST', '/api/finance/payments', {
          token: ptcToken,
          body: { maKhoanThu: 'KT_01', maChungTu: 'CT-E2E-PAID', soTienNop: 5850000 },
        })).status,
        409
      );
    }
  );

  await runCase(
    'S5-04',
    'PHONG_TAI_CHINH',
    'Thanh toán hợp lệ (04A): tạo THANHTOAN gắn maKhoanThu/maChungTu/NV_PTC01, tự chuyển KHOANTHU thành DaDong & ghi log',
    'POST /api/finance/payments { maKhoanThu: "KT_03", maChungTu: "CT-2026-E2E-01", soTienNop: 1200000 }',
    'HTTP 201, THANHTOAN liên kết đúng, KHOANTHU.trangThai="DaDong", log GHI_NHAN_THANH_TOAN',
    async () => {
      const beforeLogId = getLatestLogId();
      try {
        const res = await api('POST', '/api/finance/payments', {
          token: ptcToken,
          body: { maKhoanThu: 'KT_03', maChungTu: 'CT-2026-E2E-01', soTienNop: 1200000 },
        });
        assert.equal(res.status, 201);
        assert.equal(res.data.thanhToan.maKhoanThu, 'KT_03');
        assert.equal(res.data.thanhToan.maChungTu, 'CT-2026-E2E-01');
        assert.equal(res.data.thanhToan.maNhanVienCapNhat, 'NV_PTC01');
        assert.equal(res.data.khoanThu.trangThai, 'DaDong');

        const dbKt = dbRead.prepare("SELECT trangThai FROM KHOANTHU WHERE maKhoanThu = 'KT_03'").get();
        assert.equal(dbKt.trangThai, 'DaDong');
        const dbTt = dbRead.prepare("SELECT * FROM THANHTOAN WHERE maKhoanThu = 'KT_03'").get();
        assert.equal(dbTt.maChungTu, 'CT-2026-E2E-01');
        assert.ok(getLogsSince(beforeLogId, 'GHI_NHAN_THANH_TOAN').some((l) => l.doiTuong === 'KT_03'));
      } finally {
        dbWrite.prepare("DELETE FROM THANHTOAN WHERE maKhoanThu = 'KT_03'").run();
        dbWrite.prepare("UPDATE KHOANTHU SET trangThai = 'ConNo' WHERE maKhoanThu = 'KT_03'").run();
      }
    }
  );

  await runCase(
    'S5-05',
    'PHONG_TAI_CHINH',
    'Quyền thông báo: Tạo/sửa/xóa thông báo HocPhi thành công; sửa/xóa thông báo DaoTao (TB_01) bị chặn 403',
    'POST/PUT/DELETE /api/finance/notifications & PUT/DELETE TB_01',
    'HocPhi 201/200/200; TB_01 trả về 403',
    async () => {
      const created = await api('POST', '/api/finance/notifications', {
        token: ptcToken,
        body: { tieuDe: 'TB Học phí E2E', noiDung: 'Nội dung E2E', linhVuc: 'HocPhi' },
      });
      assert.equal(created.status, 201);
      const id = created.data.notification.maThongBao;
      try {
        assert.equal(
          (await api('PUT', `/api/finance/notifications/${id}`, {
            token: ptcToken,
            body: { tieuDe: 'TB Học phí E2E Updated' },
          })).status,
          200
        );
      } finally {
        assert.equal((await api('DELETE', `/api/finance/notifications/${id}`, { token: ptcToken })).status, 200);
      }

      assert.equal(
        (await api('PUT', '/api/finance/notifications/TB_01', {
          token: ptcToken,
          body: { tieuDe: 'Hack' },
        })).status,
        403
      );
      assert.equal(
        (await api('DELETE', '/api/finance/notifications/TB_01', { token: ptcToken })).status,
        403
      );
    }
  );

  // =========================================================================
  // SECTION 6: Role 5 — Quản trị viên Hệ thống (Sequence 05B & Config)
  // =========================================================================
  await runCase(
    'S6-01',
    'QUAN_TRI_VIEN',
    'Tạo tài khoản (05B): chặn hồ sơ không tồn tại, đã có tài khoản, trùng tenDangNhap, và sai vai trò theo loại hồ sơ',
    'POST /api/admin/accounts (SV_MISSING / SV20230145 / dup sv20230145 / GIANG_VIEN cho SINHVIEN)',
    '404 / 409 / 409 / 400',
    async () => {
      assert.equal(
        (await api('POST', '/api/admin/accounts', {
          token: qtvToken,
          body: {
            loaiHoSo: 'SINHVIEN',
            maHoSo: 'SV_MISSING',
            tenDangNhap: 'sv_missing',
            matKhau: '123456',
            maVaiTro: 'SINH_VIEN',
          },
        })).status,
        404
      );
      assert.equal(
        (await api('POST', '/api/admin/accounts', {
          token: qtvToken,
          body: {
            loaiHoSo: 'SINHVIEN',
            maHoSo: 'SV20230145',
            tenDangNhap: 'sv_dup_profile',
            matKhau: '123456',
            maVaiTro: 'SINH_VIEN',
          },
        })).status,
        409
      );
      assert.equal(
        (await api('POST', '/api/admin/accounts', {
          token: qtvToken,
          body: {
            loaiHoSo: 'SINHVIEN',
            maHoSo: 'SV20230201',
            tenDangNhap: 'sv20230145',
            matKhau: '123456',
            maVaiTro: 'SINH_VIEN',
          },
        })).status,
        409
      );
      assert.equal(
        (await api('POST', '/api/admin/accounts', {
          token: qtvToken,
          body: {
            loaiHoSo: 'SINHVIEN',
            maHoSo: 'SV20230201',
            tenDangNhap: 'sv20230201_badrole',
            matKhau: '123456',
            maVaiTro: 'GIANG_VIEN',
          },
        })).status,
        400
      );
    }
  );

  await runCase(
    'S6-02',
    'QUAN_TRI_VIEN',
    'Tạo tài khoản hợp lệ cho hồ sơ SV/GV chưa liên kết: cập nhật maTaiKhoan, đăng nhập được ngay, ghi log',
    'POST /api/admin/accounts cho SV20230201 và GV003',
    'HTTP 201, maTaiKhoan được gắn trên SINHVIEN/GIANGVIEN, login 200 ngay lập tức, log TAO_TAI_KHOAN',
    async () => {
      const beforeLogId = getLatestLogId();
      let svAccId = null;
      let gvAccId = null;
      try {
        const svRes = await api('POST', '/api/admin/accounts', {
          token: qtvToken,
          body: {
            loaiHoSo: 'SINHVIEN',
            maHoSo: 'SV20230201',
            tenDangNhap: 'sv20230201',
            matKhau: '123456',
            maVaiTro: 'SINH_VIEN',
          },
        });
        assert.equal(svRes.status, 201);
        svAccId = svRes.data.account.maTaiKhoan;
        assert.equal(
          dbRead.prepare("SELECT maTaiKhoan FROM SINHVIEN WHERE maSinhVien = 'SV20230201'").get().maTaiKhoan,
          svAccId
        );
        assert.equal((await login('sv20230201', '123456')).status, 200);

        const gvRes = await api('POST', '/api/admin/accounts', {
          token: qtvToken,
          body: {
            loaiHoSo: 'GIANGVIEN',
            maHoSo: 'GV003',
            tenDangNhap: 'gv.tuantq',
            matKhau: '123456',
            maVaiTro: 'GIANG_VIEN',
          },
        });
        assert.equal(gvRes.status, 201);
        gvAccId = gvRes.data.account.maTaiKhoan;
        assert.equal(
          dbRead.prepare("SELECT maTaiKhoan FROM GIANGVIEN WHERE maGiangVien = 'GV003'").get().maTaiKhoan,
          gvAccId
        );
        assert.equal((await login('gv.tuantq', '123456')).status, 200);

        const logs = getLogsSince(beforeLogId, 'TAO_TAI_KHOAN');
        assert.ok(logs.some((l) => l.doiTuong === svAccId));
        assert.ok(logs.some((l) => l.doiTuong === gvAccId));
      } finally {
        dbWrite.prepare("UPDATE SINHVIEN SET maTaiKhoan = NULL WHERE maSinhVien = 'SV20230201'").run();
        dbWrite.prepare("UPDATE GIANGVIEN SET maTaiKhoan = NULL WHERE maGiangVien = 'GV003'").run();
        if (svAccId) {
          dbWrite.prepare('UPDATE NHATKYHETHONG SET maNguoiThucHien = NULL WHERE maNguoiThucHien = ?').run(svAccId);
          dbWrite.prepare('DELETE FROM TAIKHOAN WHERE maTaiKhoan = ?').run(svAccId);
        }
        if (gvAccId) {
          dbWrite.prepare('UPDATE NHATKYHETHONG SET maNguoiThucHien = NULL WHERE maNguoiThucHien = ?').run(gvAccId);
          dbWrite.prepare('DELETE FROM TAIKHOAN WHERE maTaiKhoan = ?').run(gvAccId);
        }
      }
    }
  );

  await runCase(
    'S6-03',
    'QUAN_TRI_VIEN',
    'Đổi vai trò: chặn vai trò ngoài 5 vai trò cố định; đổi vai trò hợp lệ cho NHANVIEN ghi log giaTriCu -> giaTriMoi',
    'PUT /api/admin/accounts/TK_PDT01/role (SUPER_ADMIN -> 400; PHONG_TAI_CHINH -> 200)',
    '400 cho SUPER_ADMIN; 200 và log DOI_VAI_TRO chứa "PHONG_DAO_TAO -> PHONG_TAI_CHINH"',
    async () => {
      assert.equal(
        (await api('PUT', '/api/admin/accounts/TK_PDT01/role', {
          token: qtvToken,
          body: { maVaiTroMoi: 'SUPER_ADMIN' },
        })).status,
        400
      );

      const beforeLogId = getLatestLogId();
      try {
        const res = await api('PUT', '/api/admin/accounts/TK_PDT01/role', {
          token: qtvToken,
          body: { maVaiTroMoi: 'PHONG_TAI_CHINH' },
        });
        assert.equal(res.status, 200);
        assert.equal(res.data.giaTriCu, 'PHONG_DAO_TAO');
        assert.equal(res.data.giaTriMoi, 'PHONG_TAI_CHINH');
        const logs = getLogsSince(beforeLogId, 'DOI_VAI_TRO');
        assert.ok(logs.some((l) => l.doiTuong === 'TK_PDT01' && l.noiDung.includes('PHONG_DAO_TAO -> PHONG_TAI_CHINH')));
      } finally {
        assert.equal(
          (await api('PUT', '/api/admin/accounts/TK_PDT01/role', {
            token: qtvToken,
            body: { maVaiTroMoi: 'PHONG_DAO_TAO' },
          })).status,
          200
        );
      }
    }
  );

  await runCase(
    'S6-04',
    'QUAN_TRI_VIEN',
    'Khóa/mở khóa tài khoản: chặn tự khóa, chặn khóa/hạ quyền QTV cuối cùng đang hoạt động, khóa tài khoản khác hiệu lực ngay & ghi log',
    'Luồng 2 admin tạm (TK_PTC01 -> QUAN_TRI_VIEN) + khóa/mở TK_SV02',
    'Tự khóa=400; khóa QTV thứ 2=200; khóa/hạ quyền QTV cuối=400; khóa TK_SV02 token trả 401 ngay',
    async () => {
      // Promote TK_PTC01 to QUAN_TRI_VIEN so 2 active admins exist
      assert.equal(
        (await api('PUT', '/api/admin/accounts/TK_PTC01/role', {
          token: qtvToken,
          body: { maVaiTroMoi: 'QUAN_TRI_VIEN' },
        })).status,
        200
      );

      try {
        // (a) Self-lock blocked even with 2 active admins
        const selfLock = await api('PUT', '/api/admin/accounts/TK_QTV01/status', {
          token: qtvToken,
          body: { trangThaiMoi: 'BiKhoa' },
        });
        assert.equal(selfLock.status, 400);

        // (b) Lock second active admin succeeds -> 1 active admin remains
        const lockSecond = await api('PUT', '/api/admin/accounts/TK_PTC01/status', {
          token: qtvToken,
          body: { trangThaiMoi: 'BiKhoa' },
        });
        assert.equal(lockSecond.status, 200);

        // (c) Last active admin protection on status & role
        const lockLast = await api('PUT', '/api/admin/accounts/TK_QTV01/status', {
          token: qtvToken,
          body: { trangThaiMoi: 'BiKhoa' },
        });
        assert.equal(lockLast.status, 400);

        const demoteLast = await api('PUT', '/api/admin/accounts/TK_QTV01/role', {
          token: qtvToken,
          body: { maVaiTroMoi: 'PHONG_TAI_CHINH' },
        });
        assert.equal(demoteLast.status, 400);
        assert.equal(demoteLast.data.message, 'Không thể thay đổi vai trò của Quản trị viên cuối cùng đang hoạt động');
      } finally {
        await api('PUT', '/api/admin/accounts/TK_PTC01/status', {
          token: qtvToken,
          body: { trangThaiMoi: 'HoatDong' },
        });
        await api('PUT', '/api/admin/accounts/TK_PTC01/role', {
          token: qtvToken,
          body: { maVaiTroMoi: 'PHONG_TAI_CHINH' },
        });
      }

      // Lock & unlock TK_SV02
      const beforeLogId = getLatestLogId();
      try {
        assert.equal(
          (await api('PUT', '/api/admin/accounts/TK_SV02/status', {
            token: qtvToken,
            body: { trangThaiMoi: 'BiKhoa' },
          })).status,
          200
        );
        // Existing token immediately rejected with 401
        assert.equal((await api('GET', '/api/common/profile', { token: sv02Token })).status, 401);
        assert.equal((await login('sv20230146', '123456')).status, 401);
      } finally {
        assert.equal(
          (await api('PUT', '/api/admin/accounts/TK_SV02/status', {
            token: qtvToken,
            body: { trangThaiMoi: 'HoatDong' },
          })).status,
          200
        );
      }
      const logs = getLogsSince(beforeLogId, 'CAP_NHAT_TRANG_THAI');
      assert.ok(logs.some((l) => l.doiTuong === 'TK_SV02' && l.noiDung.includes('HoatDong -> BiKhoa')));
      assert.ok(logs.some((l) => l.doiTuong === 'TK_SV02' && l.noiDung.includes('BiKhoa -> HoatDong')));
      const reLoginSv02 = await login('sv20230146', '123456');
      assert.equal(reLoginSv02.status, 200);
      sv02Token = reLoginSv02.data.token;
    }
  );

  await runCase(
    'S6-05',
    'QUAN_TRI_VIEN',
    'Cấu hình thời hạn học kỳ (THOIHANHOCKY): chặn batDau >= ketThuc; khoảng hợp lệ lưu DB và ghi log cũ -> mới',
    'PUT /api/admin/semesters-deadlines (batDau >= ketThuc -> 400; hợp lệ -> 200)',
    '400 khi batDau >= ketThuc; 200 khi hợp lệ và ghi log CAP_NHAT_THOI_HAN',
    async () => {
      const origDl = dbRead
        .prepare("SELECT batDau, ketThuc FROM THOIHANHOCKY WHERE maHocKy = 'HK1_2026_2027' AND loaiThoiHan = 'DangKyHocPhan'")
        .get();

      assert.equal(
        (await api('PUT', '/api/admin/semesters-deadlines', {
          token: qtvToken,
          body: {
            maHocKy: 'HK1_2026_2027',
            loaiThoiHan: 'DangKyHocPhan',
            batDau: '2027-01-25T23:59:59',
            ketThuc: '2026-08-20T00:00:00',
          },
        })).status,
        400
      );
      assert.equal(
        (await api('PUT', '/api/admin/semesters-deadlines', {
          token: qtvToken,
          body: {
            maHocKy: 'HK1_2026_2027',
            loaiThoiHan: 'DangKyHocPhan',
            batDau: '2026-08-20T00:00:00',
            ketThuc: '2026-08-20T00:00:00',
          },
        })).status,
        400
      );

      const beforeLogId = getLatestLogId();
      try {
        const okRes = await api('PUT', '/api/admin/semesters-deadlines', {
          token: qtvToken,
          body: {
            maHocKy: 'HK1_2026_2027',
            loaiThoiHan: 'DangKyHocPhan',
            batDau: '2026-08-20T00:00:00',
            ketThuc: '2027-01-26T23:59:59',
          },
        });
        assert.equal(okRes.status, 200);
        const saved = dbRead
          .prepare("SELECT ketThuc FROM THOIHANHOCKY WHERE maHocKy = 'HK1_2026_2027' AND loaiThoiHan = 'DangKyHocPhan'")
          .get();
        assert.equal(saved.ketThuc, '2027-01-26T23:59:59');
        const logs = getLogsSince(beforeLogId, 'CAP_NHAT_THOI_HAN');
        assert.ok(logs.some((l) => l.doiTuong === 'HK1_2026_2027:DangKyHocPhan' && l.noiDung.includes('->')));
      } finally {
        await api('PUT', '/api/admin/semesters-deadlines', {
          token: qtvToken,
          body: {
            maHocKy: 'HK1_2026_2027',
            loaiThoiHan: 'DangKyHocPhan',
            batDau: origDl.batDau,
            ketThuc: origDl.ketThuc,
          },
        });
      }
    }
  );

  await runCase(
    'S6-06',
    'QUAN_TRI_VIEN',
    'Tra cứu NHATKYHETHONG có bộ lọc & tải sao lưu .db trả về HTTP 200 là file SQLite hợp lệ',
    'GET /api/admin/logs?hanhDong=DangNhap&nguoiThucHien=sv20230145&tuNgay=... & GET /api/admin/backup',
    'Logs lọc chính xác; file backup bắt đầu bằng "SQLite format 3\\0" và đọc được qua better-sqlite3',
    async () => {
      const logsRes = await api(
        'GET',
        '/api/admin/logs?hanhDong=DangNhap&nguoiThucHien=sv20230145&tuNgay=2026-01-01&denNgay=2030-12-31',
        { token: qtvToken }
      );
      assert.equal(logsRes.status, 200);
      assert.ok(logsRes.data.logs.length > 0);
      assert.ok(
        logsRes.data.logs.every(
          (l) => l.hanhDong === 'DangNhap' && String(l.tenDangNhap).includes('sv20230145')
        )
      );

      const backupRes = await api('GET', '/api/admin/backup', { token: qtvToken, raw: true });
      assert.equal(backupRes.status, 200);
      const magic = backupRes.buffer.subarray(0, 16).toString('utf8');
      assert.equal(magic, 'SQLite format 3\0');

      const tmpFile = path.join(os.tmpdir(), `uniportal-e2e-check-${Date.now()}.db`);
      fs.writeFileSync(tmpFile, backupRes.buffer);
      try {
        const checkDb = new Database(tmpFile, { readonly: true });
        const accCount = checkDb.prepare('SELECT COUNT(*) AS c FROM TAIKHOAN').get().c;
        checkDb.close();
        assert.ok(accCount >= 8);
      } finally {
        if (fs.existsSync(tmpFile)) {
          fs.unlinkSync(tmpFile);
        }
      }
    }
  );

  // Summary output
  const passed = results.filter((r) => r.status === 'PASS').length;
  const failed = results.filter((r) => r.status === 'FAIL').length;

  console.log('\n==================== E2E SUMMARY ====================');
  console.log(`Total: ${results.length} | Passed: ${passed} | Failed: ${failed}`);
  console.log('JSON_SUMMARY_START');
  console.log(JSON.stringify({ total: results.length, passed, failed, cases: results }, null, 2));
  console.log('JSON_SUMMARY_END');

  if (failed > 0) {
    process.exitCode = 1;
  }
}

main()
  .catch((err) => {
    console.error('Fatal test runner error:', err);
    process.exitCode = 1;
  })
  .finally(() => {
    try {
      if (dbRead) dbRead.close();
    } catch {
      // ignore
    }
    try {
      if (dbWrite) dbWrite.close();
    } catch {
      // ignore
    }
    if (spawnedServer) {
      spawnedServer.kill('SIGTERM');
    }
  });
