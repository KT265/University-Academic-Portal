const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });

const BACKEND_DIR = __dirname;
const PORT = Number(process.env.PORT) || 5000;
const BASE_URL = `http://localhost:${PORT}`;
const DB_PATH = process.env.DB_PATH
  ? path.resolve(BACKEND_DIR, process.env.DB_PATH)
  : path.resolve(BACKEND_DIR, 'database', 'uniportal.db');

const EXPECTED_ROLE_MATRIX = {
  SINH_VIEN: [
    'Q01', 'Q02', 'Q03', 'Q04', 'Q05',
    'Q08', 'Q09', 'Q10', 'Q11', 'Q12', 'Q13', 'Q14', 'Q15',
  ],
  GIANG_VIEN: [
    'Q01', 'Q02', 'Q03', 'Q04', 'Q05',
    'Q16', 'Q17', 'Q18', 'Q19', 'Q20', 'Q21',
  ],
  PHONG_DAO_TAO: [
    'Q01', 'Q02', 'Q03', 'Q04', 'Q05', 'Q06', 'Q07', 'Q08',
    'Q16', 'Q17',
    'Q22', 'Q23', 'Q24', 'Q25', 'Q26', 'Q27', 'Q28', 'Q29', 'Q30', 'Q31', 'Q32',
    'Q38',
  ],
  PHONG_TAI_CHINH: [
    'Q01', 'Q02', 'Q03', 'Q04', 'Q05', 'Q07', 'Q15',
    'Q33', 'Q34', 'Q35', 'Q36', 'Q37',
  ],
  QUAN_TRI_VIEN: [
    'Q01', 'Q02', 'Q03', 'Q04', 'Q05', 'Q07',
    'Q38', 'Q39', 'Q40', 'Q41', 'Q42', 'Q43',
  ],
};

let passedCount = 0;
async function runTest(name, fn) {
  await fn();
  passedCount += 1;
  console.log(`PASS: ${name}`);
}

async function apiRequest(routePath, { method = 'GET', token = null, body = undefined, rawBody = undefined, headers = {} } = {}) {
  const reqHeaders = { ...headers };
  if (token) {
    reqHeaders.Authorization = `Bearer ${token}`;
  }
  let payload;
  if (rawBody !== undefined) {
    payload = rawBody;
    if (!reqHeaders['Content-Type']) {
      reqHeaders['Content-Type'] = 'application/json';
    }
  } else if (body !== undefined) {
    payload = JSON.stringify(body);
    if (!reqHeaders['Content-Type']) {
      reqHeaders['Content-Type'] = 'application/json';
    }
  }

  const res = await fetch(`${BASE_URL}${routePath}`, {
    method,
    headers: reqHeaders,
    body: payload,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, text, json };
}

async function login(tenDangNhap, matKhau) {
  return apiRequest('/api/auth/login', {
    method: 'POST',
    body: { tenDangNhap, matKhau },
  });
}

function openDbReadOnly() {
  return new Database(DB_PATH, { readonly: true, fileMustExist: true });
}

function captureRolePermissions(db) {
  return db
    .prepare('SELECT maVaiTro, maQuyen FROM VAITRO_QUYEN ORDER BY maVaiTro, maQuyen')
    .all();
}

function assertPhase1DbState(db, label = 'Post-restore') {
  const accounts = db
    .prepare('SELECT maTaiKhoan, tenDangNhap, matKhauMaHoa, trangThai, maVaiTro FROM TAIKHOAN ORDER BY maTaiKhoan')
    .all();
  assert.equal(accounts.length, 8, `${label}: expected 8 TAIKHOAN rows`);
  const tkSv03 = accounts.find((a) => a.maTaiKhoan === 'TK_SV03');
  assert.ok(tkSv03, `${label}: TK_SV03 must exist`);
  assert.equal(tkSv03.trangThai, 'BiKhoa', `${label}: TK_SV03 must be BiKhoa`);
  for (const acc of accounts) {
    if (acc.maTaiKhoan !== 'TK_SV03') {
      assert.equal(acc.trangThai, 'HoatDong', `${label}: ${acc.maTaiKhoan} must be HoatDong`);
    }
  }
  const tkSv01 = accounts.find((a) => a.maTaiKhoan === 'TK_SV01');
  assert.ok(bcrypt.compareSync('123456', tkSv01.matKhauMaHoa), `${label}: TK_SV01 password must be 123456`);

  const unlinkedSV = db
    .prepare('SELECT maSinhVien FROM SINHVIEN WHERE maTaiKhoan IS NULL ORDER BY maSinhVien')
    .all()
    .map((r) => r.maSinhVien);
  assert.deepEqual(unlinkedSV, ['SV20230201', 'SV20230202'], `${label}: unlinked SINHVIEN mismatch`);

  const unlinkedGV = db
    .prepare('SELECT maGiangVien FROM GIANGVIEN WHERE maTaiKhoan IS NULL ORDER BY maGiangVien')
    .all()
    .map((r) => r.maGiangVien);
  assert.deepEqual(unlinkedGV, ['GV003'], `${label}: unlinked GIANGVIEN mismatch`);

  const unlinkedNV = db
    .prepare('SELECT COUNT(*) AS cnt FROM NHANVIEN WHERE maTaiKhoan IS NULL')
    .get().cnt;
  assert.equal(unlinkedNV, 0, `${label}: unlinked NHANVIEN must be 0`);

  const configCount = db.prepare('SELECT COUNT(*) AS cnt FROM CAUHINHHETHONG').get().cnt;
  assert.equal(configCount, 5, `${label}: expected 5 CAUHINHHETHONG rows`);
  const maxCredits = db
    .prepare("SELECT giaTri FROM CAUHINHHETHONG WHERE tenThamSo = 'SO_TIN_CHI_TOI_DA'")
    .get();
  assert.equal(maxCredits?.giaTri, '24', `${label}: SO_TIN_CHI_TOI_DA must be 24`);

  const deadlineCount = db.prepare('SELECT COUNT(*) AS cnt FROM THOIHANHOCKY').get().cnt;
  assert.equal(deadlineCount, 6, `${label}: expected 6 THOIHANHOCKY rows`);

  const logCount = db.prepare('SELECT COUNT(*) AS cnt FROM NHATKYHETHONG').get().cnt;
  assert.equal(logCount, 3, `${label}: expected 3 NHATKYHETHONG rows`);

  const roles = db.prepare('SELECT maVaiTro FROM VAITRO ORDER BY maVaiTro').all().map((r) => r.maVaiTro);
  assert.deepEqual(
    roles,
    ['GIANG_VIEN', 'PHONG_DAO_TAO', 'PHONG_TAI_CHINH', 'QUAN_TRI_VIEN', 'SINH_VIEN'],
    `${label}: VAITRO mismatch`
  );

  const vqRows = captureRolePermissions(db);
  const expectedCount = Object.values(EXPECTED_ROLE_MATRIX).reduce((sum, arr) => sum + arr.length, 0);
  assert.equal(vqRows.length, expectedCount, `${label}: VAITRO_QUYEN row count mismatch`);
  for (const [role, perms] of Object.entries(EXPECTED_ROLE_MATRIX)) {
    const actualPerms = vqRows.filter((r) => r.maVaiTro === role).map((r) => r.maQuyen);
    assert.deepEqual(actualPerms, [...perms].sort(), `${label}: VAITRO_QUYEN mismatch for ${role}`);
  }
}

async function createDbSnapshot(snapshotPath) {
  const srcDb = new Database(DB_PATH, { fileMustExist: true });
  try {
    srcDb.pragma('wal_checkpoint(TRUNCATE)');
    assertPhase1DbState(srcDb, 'Pre-test');
    await srcDb.backup(snapshotPath);
  } finally {
    srcDb.close();
  }

  // Ensure snapshot opens cleanly and close its handle immediately
  const verifySnap = new Database(snapshotPath, { readonly: true, fileMustExist: true });
  try {
    assertPhase1DbState(verifySnap, 'Snapshot verification');
  } finally {
    verifySnap.close();
  }
}

async function waitForServerReady(child, stderrChunks, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`server.js exited prematurely with code ${child.exitCode}: ${stderrChunks.join('')}`);
    }
    try {
      const res = await fetch(`${BASE_URL}/api/health`);
      if (res.status === 200) {
        return;
      }
    } catch {
      // Server not listening yet
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`Timed out waiting for server on port ${PORT}. Stderr: ${stderrChunks.join('')}`);
}

async function stopServer(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) {
    return;
  }
  await new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (!settled) {
        settled = true;
        clearTimeout(killTimer);
        resolve();
      }
    };
    child.once('exit', done);
    child.kill('SIGTERM');
    const killTimer = setTimeout(() => {
      if (!settled && child.exitCode === null) {
        child.kill('SIGKILL');
      }
    }, 3000);
  });
}

function removeWalAndShm() {
  for (const suffix of ['-wal', '-shm']) {
    const target = `${DB_PATH}${suffix}`;
    if (fs.existsSync(target)) {
      fs.unlinkSync(target);
    }
  }
}

function restoreSnapshot(snapshotPath) {
  removeWalAndShm();
  fs.copyFileSync(snapshotPath, DB_PATH);
  removeWalAndShm();
}

async function main() {
  assert.ok(fs.existsSync(DB_PATH), `Database not found at ${DB_PATH}`);

  const tempWorkDir = fs.mkdtempSync(path.join(os.tmpdir(), 'uniportal-phase2-test-'));
  const snapshotPath = path.join(tempWorkDir, 'uniportal.snapshot.db');
  const downloadedBackupPath = path.join(tempWorkDir, 'downloaded-backup.db');

  await createDbSnapshot(snapshotPath);
  console.log(`Created Phase 1 DB snapshot at ${snapshotPath}`);

  const stdoutChunks = [];
  const stderrChunks = [];
  let serverProc = null;

  try {
    serverProc = spawn(process.execPath, ['server.js'], {
      cwd: BACKEND_DIR,
      env: { ...process.env, PORT: String(PORT) },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    serverProc.stdout.on('data', (chunk) => stdoutChunks.push(chunk.toString()));
    serverProc.stderr.on('data', (chunk) => stderrChunks.push(chunk.toString()));

    await waitForServerReady(serverProc, stderrChunks);
    console.log(`Server started on ${BASE_URL}`);

    // Track created passwords to guarantee zero password leakage into NHATKYHETHONG
    const sensitivePasswords = ['123456', 'WrongPass!999', 'NewPass@2026', 'SvPass!2026', 'GvPass!2026'];
    const tokens = {};
    let initialBaselineVQ = null;

    {
      const roDb = openDbReadOnly();
      try {
        initialBaselineVQ = captureRolePermissions(roDb);
      } finally {
        roDb.close();
      }
    }

    // 1. Health & Express 5 edge cases
    await runTest('GET /api/health returns 200 and Express 5 error/404 guards work', async () => {
      const health = await apiRequest('/api/health');
      assert.equal(health.status, 200);
      assert.equal(health.json?.status, 'ok');
      assert.ok(typeof health.json?.timestamp === 'string' && !Number.isNaN(Date.parse(health.json.timestamp)));

      const notFound = await apiRequest('/api/non-existent-route');
      assert.equal(notFound.status, 404);

      const badJson = await apiRequest('/api/auth/login', {
        method: 'POST',
        rawBody: '{"tenDangNhap":',
      });
      assert.equal(badJson.status, 400);
      assert.ok(badJson.json?.message);
    });

    // 2. Login failure cases + audit log verification
    await runTest('POST /api/auth/login rejects unknown user, wrong password, locked account, and non-string payload with generic 401 and logs failures', async () => {
      const cases = [
        { label: 'unknown user', body: { tenDangNhap: 'no_such_user', matKhau: '123456' }, expectedActor: null },
        { label: 'wrong password', body: { tenDangNhap: 'sv20230145', matKhau: 'WrongPass!999' }, expectedActor: 'TK_SV01' },
        { label: 'locked account', body: { tenDangNhap: 'sv20230199', matKhau: '123456' }, expectedActor: 'TK_SV03' },
        { label: 'non-string payload', body: { tenDangNhap: 123, matKhau: {} }, expectedActor: null },
      ];

      for (const tc of cases) {
        const res = await apiRequest('/api/auth/login', { method: 'POST', body: tc.body });
        assert.equal(res.status, 401, `${tc.label}: expected 401, got ${res.status}`);
        assert.equal(res.json?.message, 'Đăng nhập không thành công', `${tc.label}: generic message mismatch`);
      }

      const emptyBodyRes = await apiRequest('/api/auth/login', { method: 'POST' });
      assert.equal(emptyBodyRes.status, 401);
      assert.equal(emptyBodyRes.json?.message, 'Đăng nhập không thành công');

      const roDb = openDbReadOnly();
      try {
        const logs = roDb
          .prepare("SELECT maNguoiThucHien, tenDangNhap, hanhDong, doiTuong, noiDung FROM NHATKYHETHONG WHERE hanhDong = 'DangNhap' ORDER BY maNhatKy DESC LIMIT 5")
          .all();
        assert.equal(logs.length, 5, 'Expected 5 failed DangNhap log entries');
        assert.ok(logs.some((l) => l.doiTuong === 'no_such_user' && l.maNguoiThucHien === null));
        assert.ok(logs.some((l) => l.doiTuong === 'sv20230145' && l.maNguoiThucHien === 'TK_SV01'));
        assert.ok(logs.some((l) => l.doiTuong === 'sv20230199' && l.maNguoiThucHien === 'TK_SV03'));
      } finally {
        roDb.close();
      }
    });

    // 3. Valid logins for all 5 roles
    await runTest('POST /api/auth/login succeeds for all 5 roles with JWT, profile, and VAITRO_QUYEN permissions', async () => {
      const loginAccounts = [
        { key: 'SV01', user: 'sv20230145', role: 'SINH_VIEN', loaiHoSo: 'SINHVIEN', maHoSo: 'SV20230145' },
        { key: 'SV02', user: 'sv20230146', role: 'SINH_VIEN', loaiHoSo: 'SINHVIEN', maHoSo: 'SV20230146' },
        { key: 'GV01', user: 'gv.hunglv', role: 'GIANG_VIEN', loaiHoSo: 'GIANGVIEN', maHoSo: 'GV001' },
        { key: 'PDT01', user: 'pdt.huongnt', role: 'PHONG_DAO_TAO', loaiHoSo: 'NHANVIEN', maHoSo: 'NV_PDT01' },
        { key: 'PTC01', user: 'ptc.quanpm', role: 'PHONG_TAI_CHINH', loaiHoSo: 'NHANVIEN', maHoSo: 'NV_PTC01' },
        { key: 'QTV01', user: 'sys.khoipm', role: 'QUAN_TRI_VIEN', loaiHoSo: 'NHANVIEN', maHoSo: 'NV_QTV01' },
      ];

      for (const acc of loginAccounts) {
        const res = await login(acc.user, '123456');
        assert.equal(res.status, 200, `Login failed for ${acc.user}: ${res.text}`);
        assert.ok(typeof res.json?.token === 'string' && res.json.token.length > 20);
        assert.equal(res.json?.user?.tenDangNhap, acc.user);
        assert.equal(res.json?.user?.maVaiTro, acc.role);
        assert.equal(res.json?.user?.loaiHoSo, acc.loaiHoSo);
        assert.equal(res.json?.user?.maHoSo, acc.maHoSo);
        assert.equal(res.json?.user?.matKhauMaHoa, undefined, 'matKhauMaHoa must never be returned');
        assert.ok(res.json?.user?.hoSo, 'hoSo must be returned');
        assert.deepEqual(
          [...(res.json?.quyen || [])].sort(),
          [...EXPECTED_ROLE_MATRIX[acc.role]].sort(),
          `Permissions mismatch for ${acc.role}`
        );
        tokens[acc.key] = res.json.token;
      }
    });

    // 4. Unauthenticated & 403 RBAC checks
    await runTest('Unauthenticated requests return 401 and non-admin roles receive 403 on all /api/admin/* endpoints', async () => {
      const noToken = await apiRequest('/api/common/profile');
      assert.equal(noToken.status, 401);

      const badToken = await apiRequest('/api/common/profile', { token: 'invalid.jwt.token' });
      assert.equal(badToken.status, 401);

      const nonAdminKeys = ['SV01', 'GV01', 'PDT01', 'PTC01'];
      const adminProbes = [
        { method: 'GET', path: '/api/admin/accounts-and-profiles' },
        { method: 'POST', path: '/api/admin/accounts', body: { loaiHoSo: 'SINHVIEN', maHoSo: 'SV20230201', tenDangNhap: 'x', matKhau: '123456', maVaiTro: 'SINH_VIEN' } },
        { method: 'PUT', path: '/api/admin/accounts/TK_SV02/role', body: { maVaiTroMoi: 'SINH_VIEN' } },
        { method: 'PUT', path: '/api/admin/accounts/TK_SV02/status', body: { trangThaiMoi: 'BiKhoa' } },
        { method: 'GET', path: '/api/admin/semesters-deadlines' },
        { method: 'PUT', path: '/api/admin/semesters-deadlines', body: { maHocKy: 'HK1_2026_2027', loaiThoiHan: 'DangKyHocPhan', batDau: '2026-08-20T00:00:00', ketThuc: '2027-01-25T23:59:59' } },
        { method: 'GET', path: '/api/admin/configs' },
        { method: 'PUT', path: '/api/admin/configs', body: { maCauHinh: 'CH_01', giaTri: '24' } },
        { method: 'GET', path: '/api/admin/logs' },
        { method: 'GET', path: '/api/admin/backup' },
      ];

      for (const roleKey of nonAdminKeys) {
        for (const probe of adminProbes) {
          const res = await apiRequest(probe.path, {
            method: probe.method,
            token: tokens[roleKey],
            body: probe.body,
          });
          assert.equal(res.status, 403, `${roleKey} calling ${probe.method} ${probe.path} expected 403, got ${res.status}`);
          assert.equal(res.json?.message, 'Bạn không có quyền thực hiện chức năng này');
        }
      }
    });

    // 5. Change password & password hygiene
    await runTest('POST /api/auth/change-password validates old password, updates hash, and never logs passwords', async () => {
      const wrongOld = await apiRequest('/api/auth/change-password', {
        method: 'POST',
        token: tokens.SV01,
        body: { matKhauCu: 'WrongOld123', matKhauMoi: 'NewPass@2026' },
      });
      assert.equal(wrongOld.status, 400);

      const shortNew = await apiRequest('/api/auth/change-password', {
        method: 'POST',
        token: tokens.SV01,
        body: { matKhauCu: '123456', matKhauMoi: '123' },
      });
      assert.equal(shortNew.status, 400);

      const ok = await apiRequest('/api/auth/change-password', {
        method: 'POST',
        token: tokens.SV01,
        body: { matKhauCu: '123456', matKhauMoi: 'NewPass@2026' },
      });
      assert.equal(ok.status, 200);

      const oldLogin = await login('sv20230145', '123456');
      assert.equal(oldLogin.status, 401);
      assert.equal(oldLogin.json?.message, 'Đăng nhập không thành công');

      const newLogin = await login('sv20230145', 'NewPass@2026');
      assert.equal(newLogin.status, 200);
      tokens.SV01 = newLogin.json.token;
    });

    // 6. Common profile & notifications
    await runTest('GET /api/common/profile and GET /api/common/notifications return correct profiles and scoped notifications', async () => {
      const sv1Profile = await apiRequest('/api/common/profile', { token: tokens.SV01 });
      assert.equal(sv1Profile.status, 200);
      assert.equal(sv1Profile.json?.user?.maTaiKhoan, 'TK_SV01');
      assert.equal(sv1Profile.json?.user?.matKhauMaHoa, undefined);
      assert.equal(sv1Profile.json?.hoSo?.maSinhVien, 'SV20230145');

      const sv1AllNotif = await apiRequest('/api/common/notifications', { token: tokens.SV01 });
      assert.equal(sv1AllNotif.status, 200);
      const sv1Ids = sv1AllNotif.json.notifications.map((n) => n.maThongBao).sort();
      assert.deepEqual(sv1Ids, ['TB_01', 'TB_02', 'TB_03']);

      const sv2AllNotif = await apiRequest('/api/common/notifications', { token: tokens.SV02 });
      assert.equal(sv2AllNotif.status, 200);
      const sv2Ids = sv2AllNotif.json.notifications.map((n) => n.maThongBao).sort();
      assert.deepEqual(sv2Ids, ['TB_01', 'TB_02']);

      const sv1DaoTao = await apiRequest('/api/common/notifications?linhVuc=DaoTao', { token: tokens.SV01 });
      assert.equal(sv1DaoTao.status, 200);
      assert.deepEqual(sv1DaoTao.json.notifications.map((n) => n.maThongBao), ['TB_01']);

      const sv1HocPhi = await apiRequest('/api/common/notifications?linhVuc=HocPhi', { token: tokens.SV01 });
      assert.equal(sv1HocPhi.status, 200);
      assert.deepEqual(sv1HocPhi.json.notifications.map((n) => n.maThongBao), ['TB_02']);

      const sv1CaNhan = await apiRequest('/api/common/notifications?linhVuc=CaNhan', { token: tokens.SV01 });
      assert.equal(sv1CaNhan.status, 200);
      assert.deepEqual(sv1CaNhan.json.notifications.map((n) => n.maThongBao), ['TB_03']);

      const sv2CaNhan = await apiRequest('/api/common/notifications?linhVuc=CaNhan', { token: tokens.SV02 });
      assert.equal(sv2CaNhan.status, 200);
      assert.deepEqual(sv2CaNhan.json.notifications, []);

      const badLinhVuc = await apiRequest('/api/common/notifications?linhVuc=InvalidScope', { token: tokens.SV01 });
      assert.equal(badLinhVuc.status, 400);
    });

    // 7. Live lock enforcement on authenticateToken + status guardrails
    await runTest('PUT /api/admin/accounts/:maTaiKhoan/status enforces live lock/unlock, self-lock, and last-active-admin protection', async () => {
      // Confirm TK_SV02 works before locking
      const preLock = await apiRequest('/api/common/profile', { token: tokens.SV02 });
      assert.equal(preLock.status, 200);

      // Lock TK_SV02
      const lockRes = await apiRequest('/api/admin/accounts/TK_SV02/status', {
        method: 'PUT',
        token: tokens.QTV01,
        body: { trangThaiMoi: 'BiKhoa' },
      });
      assert.equal(lockRes.status, 200);
      assert.equal(lockRes.json?.account?.trangThai, 'BiKhoa');

      // Previously issued JWT for TK_SV02 must be rejected immediately
      const rejectedRes = await apiRequest('/api/common/profile', { token: tokens.SV02 });
      assert.equal(rejectedRes.status, 401);

      // Unlock TK_SV02 and verify previously issued token works again
      const unlockRes = await apiRequest('/api/admin/accounts/TK_SV02/status', {
        method: 'PUT',
        token: tokens.QTV01,
        body: { trangThaiMoi: 'HoatDong' },
      });
      assert.equal(unlockRes.status, 200);
      assert.equal(unlockRes.json?.account?.trangThai, 'HoatDong');

      const postUnlock = await apiRequest('/api/common/profile', { token: tokens.SV02 });
      assert.equal(postUnlock.status, 200);

      // Self-lock on TK_QTV01 -> 400
      const selfLock = await apiRequest('/api/admin/accounts/TK_QTV01/status', {
        method: 'PUT',
        token: tokens.QTV01,
        body: { trangThaiMoi: 'BiKhoa' },
      });
      assert.equal(selfLock.status, 400);

      // Changing last active admin's role away from QUAN_TRI_VIEN -> 400
      const demoteLastAdmin = await apiRequest('/api/admin/accounts/TK_QTV01/role', {
        method: 'PUT',
        token: tokens.QTV01,
        body: { maVaiTroMoi: 'PHONG_DAO_TAO' },
      });
      assert.equal(demoteLastAdmin.status, 400);

      // Two-admin scenario to test last-active-admin protection distinctly from self-lock:
      const promotePtc = await apiRequest('/api/admin/accounts/TK_PTC01/role', {
        method: 'PUT',
        token: tokens.QTV01,
        body: { maVaiTroMoi: 'QUAN_TRI_VIEN' },
      });
      assert.equal(promotePtc.status, 200);
      const ptcAdminLogin = await login('ptc.quanpm', '123456');
      assert.equal(ptcAdminLogin.status, 200);
      const ptcAdminToken = ptcAdminLogin.json.token;

      // With 2 active admins, TK_PTC01 can lock TK_QTV01
      const lockQtvByPtc = await apiRequest('/api/admin/accounts/TK_QTV01/status', {
        method: 'PUT',
        token: ptcAdminToken,
        body: { trangThaiMoi: 'BiKhoa' },
      });
      assert.equal(lockQtvByPtc.status, 200);

      // Now TK_PTC01 is the sole active admin; TK_QTV01 token is rejected, and TK_PTC01 cannot lock/demote itself
      const qtvRejected = await apiRequest('/api/admin/accounts-and-profiles', { token: tokens.QTV01 });
      assert.equal(qtvRejected.status, 401);
      const ptcSelfLock = await apiRequest('/api/admin/accounts/TK_PTC01/status', {
        method: 'PUT',
        token: ptcAdminToken,
        body: { trangThaiMoi: 'BiKhoa' },
      });
      assert.equal(ptcSelfLock.status, 400);
      const ptcDemoteSelf = await apiRequest('/api/admin/accounts/TK_PTC01/role', {
        method: 'PUT',
        token: ptcAdminToken,
        body: { maVaiTroMoi: 'PHONG_TAI_CHINH' },
      });
      assert.equal(ptcDemoteSelf.status, 400);

      // Restore TK_QTV01 and TK_PTC01
      const unlockQtvByPtc = await apiRequest('/api/admin/accounts/TK_QTV01/status', {
        method: 'PUT',
        token: ptcAdminToken,
        body: { trangThaiMoi: 'HoatDong' },
      });
      assert.equal(unlockQtvByPtc.status, 200);
      const restorePtcRole = await apiRequest('/api/admin/accounts/TK_PTC01/role', {
        method: 'PUT',
        token: tokens.QTV01,
        body: { maVaiTroMoi: 'PHONG_TAI_CHINH' },
      });
      assert.equal(restorePtcRole.status, 200);
      const ptcRelogin = await login('ptc.quanpm', '123456');
      assert.equal(ptcRelogin.status, 200);
      tokens.PTC01 = ptcRelogin.json.token;

      // Invalid status value -> 400 and non-existent account -> 404
      const badStatus = await apiRequest('/api/admin/accounts/TK_SV02/status', {
        method: 'PUT',
        token: tokens.QTV01,
        body: { trangThaiMoi: 'Deleted' },
      });
      assert.equal(badStatus.status, 400);

      const missingAcc = await apiRequest('/api/admin/accounts/TK_NOT_EXIST/status', {
        method: 'PUT',
        token: tokens.QTV01,
        body: { trangThaiMoi: 'BiKhoa' },
      });
      assert.equal(missingAcc.status, 404);
    });

    // 8. Accounts & unlinked profiles + POST /api/admin/accounts
    await runTest('GET /api/admin/accounts-and-profiles & POST /api/admin/accounts handle validation and transactional account creation', async () => {
      const listRes = await apiRequest('/api/admin/accounts-and-profiles', { token: tokens.QTV01 });
      assert.equal(listRes.status, 200);
      assert.equal(listRes.json.accounts.length, 8);
      for (const acc of listRes.json.accounts) {
        assert.equal(acc.matKhauMaHoa, undefined, 'accounts-and-profiles must omit matKhauMaHoa');
      }
      assert.equal(listRes.json.roles.length, 5);
      const unlinkedSvIds = listRes.json.unlinkedProfiles.sinhVien.map((s) => s.maSinhVien).sort();
      const unlinkedGvIds = listRes.json.unlinkedProfiles.giangVien.map((g) => g.maGiangVien).sort();
      assert.deepEqual(unlinkedSvIds, ['SV20230201', 'SV20230202']);
      assert.deepEqual(unlinkedGvIds, ['GV003']);
      assert.equal(listRes.json.unlinkedProfiles.nhanVien.length, 0);

      // Prototype-key / invalid loaiHoSo regression -> 400 (not 500)
      for (const badType of ['constructor', '__proto__', 'toString']) {
        const protoRes = await apiRequest('/api/admin/accounts', {
          method: 'POST',
          token: tokens.QTV01,
          body: {
            loaiHoSo: badType,
            maHoSo: 'SV20230201',
            tenDangNhap: 'sv20230201',
            matKhau: 'SvPass!2026',
            maVaiTro: 'SINH_VIEN',
          },
        });
        assert.equal(protoRes.status, 400, `loaiHoSo="${badType}" expected 400, got ${protoRes.status}`);
      }

      // Role/profile mismatch -> 400
      const mismatch1 = await apiRequest('/api/admin/accounts', {
        method: 'POST',
        token: tokens.QTV01,
        body: {
          loaiHoSo: 'SINHVIEN',
          maHoSo: 'SV20230201',
          tenDangNhap: 'sv20230201',
          matKhau: 'SvPass!2026',
          maVaiTro: 'GIANG_VIEN',
        },
      });
      assert.equal(mismatch1.status, 400);

      const mismatch2 = await apiRequest('/api/admin/accounts', {
        method: 'POST',
        token: tokens.QTV01,
        body: {
          loaiHoSo: 'GIANGVIEN',
          maHoSo: 'GV003',
          tenDangNhap: 'gv.tuantq',
          matKhau: 'GvPass!2026',
          maVaiTro: 'QUAN_TRI_VIEN',
        },
      });
      assert.equal(mismatch2.status, 400);

      // Non-existent profile -> 404
      const notFoundProfile = await apiRequest('/api/admin/accounts', {
        method: 'POST',
        token: tokens.QTV01,
        body: {
          loaiHoSo: 'SINHVIEN',
          maHoSo: 'SV99999999',
          tenDangNhap: 'sv99999999',
          matKhau: 'SvPass!2026',
          maVaiTro: 'SINH_VIEN',
        },
      });
      assert.equal(notFoundProfile.status, 404);

      // Already linked profile -> 409
      const alreadyLinked = await apiRequest('/api/admin/accounts', {
        method: 'POST',
        token: tokens.QTV01,
        body: {
          loaiHoSo: 'SINHVIEN',
          maHoSo: 'SV20230145',
          tenDangNhap: 'sv20230145_dup',
          matKhau: 'SvPass!2026',
          maVaiTro: 'SINH_VIEN',
        },
      });
      assert.equal(alreadyLinked.status, 409);

      // Duplicate username -> 409
      const dupUsername = await apiRequest('/api/admin/accounts', {
        method: 'POST',
        token: tokens.QTV01,
        body: {
          loaiHoSo: 'SINHVIEN',
          maHoSo: 'SV20230201',
          tenDangNhap: 'sv20230145',
          matKhau: 'SvPass!2026',
          maVaiTro: 'SINH_VIEN',
        },
      });
      assert.equal(dupUsername.status, 409);

      // Valid creation for SV20230201
      const createSv = await apiRequest('/api/admin/accounts', {
        method: 'POST',
        token: tokens.QTV01,
        body: {
          loaiHoSo: 'SINHVIEN',
          maHoSo: 'SV20230201',
          tenDangNhap: 'sv20230201',
          matKhau: 'SvPass!2026',
          maVaiTro: 'SINH_VIEN',
        },
      });
      assert.equal(createSv.status, 201);
      assert.equal(createSv.json?.account?.tenDangNhap, 'sv20230201');
      assert.equal(createSv.json?.account?.maVaiTro, 'SINH_VIEN');
      assert.equal(createSv.json?.account?.matKhauMaHoa, undefined);

      // Valid creation for GV003
      const createGv = await apiRequest('/api/admin/accounts', {
        method: 'POST',
        token: tokens.QTV01,
        body: {
          loaiHoSo: 'GIANGVIEN',
          maHoSo: 'GV003',
          tenDangNhap: 'gv.tuantq',
          matKhau: 'GvPass!2026',
          maVaiTro: 'GIANG_VIEN',
        },
      });
      assert.equal(createGv.status, 201);
      assert.equal(createGv.json?.account?.tenDangNhap, 'gv.tuantq');
      assert.equal(createGv.json?.account?.maVaiTro, 'GIANG_VIEN');

      // Login with both newly created accounts
      const svLogin = await login('sv20230201', 'SvPass!2026');
      assert.equal(svLogin.status, 200);
      assert.equal(svLogin.json?.user?.maHoSo, 'SV20230201');

      const gvLogin = await login('gv.tuantq', 'GvPass!2026');
      assert.equal(gvLogin.status, 200);
      assert.equal(gvLogin.json?.user?.maHoSo, 'GV003');
    });

    // 9. PUT /api/admin/accounts/:maTaiKhoan/role
    await runTest('PUT /api/admin/accounts/:maTaiKhoan/role rejects mismatched/invalid roles and logs giaTriCu -> giaTriMoi', async () => {
      const invalidRole = await apiRequest('/api/admin/accounts/TK_PDT01/role', {
        method: 'PUT',
        token: tokens.QTV01,
        body: { maVaiTroMoi: 'SUPER_ADMIN' },
      });
      assert.equal(invalidRole.status, 400);

      const mismatchSvRole = await apiRequest('/api/admin/accounts/TK_SV01/role', {
        method: 'PUT',
        token: tokens.QTV01,
        body: { maVaiTroMoi: 'GIANG_VIEN' },
      });
      assert.equal(mismatchSvRole.status, 400);

      const mismatchStaffRole = await apiRequest('/api/admin/accounts/TK_PDT01/role', {
        method: 'PUT',
        token: tokens.QTV01,
        body: { maVaiTroMoi: 'SINH_VIEN' },
      });
      assert.equal(mismatchStaffRole.status, 400);

      const validChange = await apiRequest('/api/admin/accounts/TK_PDT01/role', {
        method: 'PUT',
        token: tokens.QTV01,
        body: { maVaiTroMoi: 'PHONG_TAI_CHINH' },
      });
      assert.equal(validChange.status, 200);
      assert.equal(validChange.json?.giaTriCu, 'PHONG_DAO_TAO');
      assert.equal(validChange.json?.giaTriMoi, 'PHONG_TAI_CHINH');
      assert.equal(validChange.json?.account?.maVaiTro, 'PHONG_TAI_CHINH');

      const roDb = openDbReadOnly();
      try {
        const logRow = roDb
          .prepare("SELECT noiDung, doiTuong FROM NHATKYHETHONG WHERE hanhDong = 'DOI_VAI_TRO' AND doiTuong = 'TK_PDT01' ORDER BY maNhatKy DESC LIMIT 1")
          .get();
        assert.ok(logRow, 'Expected DOI_VAI_TRO log entry');
        assert.ok(logRow.noiDung.includes('PHONG_DAO_TAO -> PHONG_TAI_CHINH'));
      } finally {
        roDb.close();
      }
    });

    // 10. GET/PUT /api/admin/semesters-deadlines
    await runTest('GET/PUT /api/admin/semesters-deadlines validates ranges, rejects duplicate/bad dates, updates THOIHANHOCKY, and preserves VAITRO_QUYEN', async () => {
      const getRes = await apiRequest('/api/admin/semesters-deadlines', { token: tokens.QTV01 });
      assert.equal(getRes.status, 200);
      assert.equal(getRes.json.semesters.length, 2);
      assert.equal(getRes.json.deadlines.length, 6);

      // batDau >= ketThuc -> 400
      const invalidRange = await apiRequest('/api/admin/semesters-deadlines', {
        method: 'PUT',
        token: tokens.QTV01,
        body: {
          maHocKy: 'HK1_2026_2027',
          loaiThoiHan: 'DangKyHocPhan',
          batDau: '2027-01-25T23:59:59',
          ketThuc: '2026-08-20T00:00:00',
        },
      });
      assert.equal(invalidRange.status, 400);

      // Rolled-over invalid calendar date -> 400
      const invalidCalendar = await apiRequest('/api/admin/semesters-deadlines', {
        method: 'PUT',
        token: tokens.QTV01,
        body: {
          maHocKy: 'HK1_2026_2027',
          loaiThoiHan: 'DangKyHocPhan',
          batDau: '2026-02-30T00:00:00',
          ketThuc: '2026-03-05T23:59:59',
        },
      });
      assert.equal(invalidCalendar.status, 400);

      // Duplicate loaiThoiHan in batch -> 400
      const dupBatch = await apiRequest('/api/admin/semesters-deadlines', {
        method: 'PUT',
        token: tokens.QTV01,
        body: {
          maHocKy: 'HK1_2026_2027',
          deadlines: [
            { loaiThoiHan: 'DangKyHocPhan', batDau: '2026-08-20T00:00:00', ketThuc: '2027-01-20T23:59:59' },
            { loaiThoiHan: 'DangKyHocPhan', batDau: '2026-08-21T00:00:00', ketThuc: '2027-01-21T23:59:59' },
          ],
        },
      });
      assert.equal(dupBatch.status, 400);

      // Valid update
      const validUpdate = await apiRequest('/api/admin/semesters-deadlines', {
        method: 'PUT',
        token: tokens.QTV01,
        body: {
          maHocKy: 'HK1_2026_2027',
          loaiThoiHan: 'DangKyHocPhan',
          batDau: '2026-08-21T08:00:00',
          ketThuc: '2027-01-26T23:59:59',
        },
      });
      assert.equal(validUpdate.status, 200);

      const roDb = openDbReadOnly();
      try {
        const updated = roDb
          .prepare("SELECT batDau, ketThuc, maNguoiCapNhat FROM THOIHANHOCKY WHERE maHocKy = 'HK1_2026_2027' AND loaiThoiHan = 'DangKyHocPhan'")
          .get();
        assert.ok(updated.batDau.startsWith('2026-08-21'));
        assert.ok(updated.ketThuc.startsWith('2027-01-26'));
        assert.equal(updated.maNguoiCapNhat, 'TK_QTV01');

        const logRow = roDb
          .prepare("SELECT noiDung FROM NHATKYHETHONG WHERE hanhDong = 'CAP_NHAT_THOI_HAN' AND doiTuong = 'HK1_2026_2027:DangKyHocPhan' ORDER BY maNhatKy DESC LIMIT 1")
          .get();
        assert.ok(logRow, 'Expected CAP_NHAT_THOI_HAN log');
        assert.ok(logRow.noiDung.includes('2026-08-20T00:00:00'));
        assert.ok(logRow.noiDung.includes('2026-08-21T08:00:00'));

        const currentVQ = captureRolePermissions(roDb);
        assert.deepEqual(currentVQ, initialBaselineVQ, 'VAITRO_QUYEN must remain untouched');
      } finally {
        roDb.close();
      }
    });

    // 11. GET/PUT /api/admin/configs
    await runTest('GET/PUT /api/admin/configs fetches and updates CAUHINHHETHONG with audit log', async () => {
      const getRes = await apiRequest('/api/admin/configs', { token: tokens.QTV01 });
      assert.equal(getRes.status, 200);
      assert.equal(getRes.json.configs.length, 5);

      const putRes = await apiRequest('/api/admin/configs', {
        method: 'PUT',
        token: tokens.QTV01,
        body: { maCauHinh: 'CH_01', giaTri: '26' },
      });
      assert.equal(putRes.status, 200);

      const verifyRes = await apiRequest('/api/admin/configs', { token: tokens.QTV01 });
      const ch01 = verifyRes.json.configs.find((c) => c.maCauHinh === 'CH_01');
      assert.equal(ch01?.giaTri, '26');

      const roDb = openDbReadOnly();
      try {
        const logRow = roDb
          .prepare("SELECT noiDung FROM NHATKYHETHONG WHERE hanhDong = 'CAP_NHAT_CAU_HINH' AND doiTuong = 'SO_TIN_CHI_TOI_DA' ORDER BY maNhatKy DESC LIMIT 1")
          .get();
        assert.ok(logRow);
        assert.ok(logRow.noiDung.includes('24 -> 26'));
      } finally {
        roDb.close();
      }
    });

    // 12. GET /api/admin/logs
    await runTest('GET /api/admin/logs filters by hanhDong, nguoiThucHien, date range and validates query params', async () => {
      const byAction = await apiRequest('/api/admin/logs?hanhDong=DOI_VAI_TRO', { token: tokens.QTV01 });
      assert.equal(byAction.status, 200);
      assert.ok(byAction.json.logs.length >= 1);
      assert.ok(byAction.json.logs.every((l) => l.hanhDong === 'DOI_VAI_TRO'));

      const byActor = await apiRequest('/api/admin/logs?nguoiThucHien=TK_QTV01', { token: tokens.QTV01 });
      assert.equal(byActor.status, 200);
      assert.ok(byActor.json.logs.length >= 3);
      assert.ok(byActor.json.logs.every((l) => l.maNguoiThucHien === 'TK_QTV01' || (l.tenDangNhap && l.tenDangNhap.includes('TK_QTV01'))));

      const byDates = await apiRequest('/api/admin/logs?tuNgay=2026-01-01&denNgay=2099-12-31&limit=10&offset=0', { token: tokens.QTV01 });
      assert.equal(byDates.status, 200);
      assert.ok(byDates.json.logs.length > 0);
      assert.ok(typeof byDates.json.total === 'number' && byDates.json.total >= byDates.json.logs.length);

      const invalidDate1 = await apiRequest('/api/admin/logs?tuNgay=2026-02-30', { token: tokens.QTV01 });
      assert.equal(invalidDate1.status, 400);

      const invalidDate2 = await apiRequest('/api/admin/logs?denNgay=not-a-date', { token: tokens.QTV01 });
      assert.equal(invalidDate2.status, 400);

      const invalidLimit1 = await apiRequest('/api/admin/logs?limit=0', { token: tokens.QTV01 });
      assert.equal(invalidLimit1.status, 400);

      const invalidLimit2 = await apiRequest('/api/admin/logs?limit=abc', { token: tokens.QTV01 });
      assert.equal(invalidLimit2.status, 400);

      const invalidOffset = await apiRequest('/api/admin/logs?offset=-1', { token: tokens.QTV01 });
      assert.equal(invalidOffset.status, 400);

      for (const hugeOffset of ['9223372036854775807', '9999999999999999999999']) {
        const hugeOffsetRes = await apiRequest(`/api/admin/logs?offset=${hugeOffset}`, { token: tokens.QTV01 });
        assert.equal(hugeOffsetRes.status, 400, `offset=${hugeOffset} expected 400, got ${hugeOffsetRes.status}`);
      }
    });

    // 13. GET /api/admin/backup
    await runTest('GET /api/admin/backup returns a valid SQLite database file', async () => {
      const res = await fetch(`${BASE_URL}/api/admin/backup`, {
        headers: { Authorization: `Bearer ${tokens.QTV01}` },
      });
      assert.equal(res.status, 200);
      const buf = Buffer.from(await res.arrayBuffer());
      assert.ok(buf.length > 4096, 'Backup file unexpectedly small');
      assert.equal(buf.subarray(0, 16).toString('utf8'), 'SQLite format 3\0', 'Missing SQLite magic header');

      fs.writeFileSync(downloadedBackupPath, buf);
      const backupDb = new Database(downloadedBackupPath, { readonly: true, fileMustExist: true });
      try {
        const tkCount = backupDb.prepare('SELECT COUNT(*) AS cnt FROM TAIKHOAN').get().cnt;
        assert.equal(tkCount, 10, 'Backup should contain 8 seeded + 2 created TAIKHOAN rows');
        const ch01 = backupDb
          .prepare("SELECT giaTri FROM CAUHINHHETHONG WHERE maCauHinh = 'CH_01'")
          .get();
        assert.equal(ch01?.giaTri, '26');
      } finally {
        backupDb.close();
      }

      // Regression: rapid client aborts on GET /api/admin/backup must not leak uniportal-backup-*.db files in os.tmpdir()
      const listTmpBackups = () =>
        fs.readdirSync(os.tmpdir()).filter((f) => f.startsWith('uniportal-backup-') && f.endsWith('.db'));
      const preAbortBackups = new Set(listTmpBackups());

      for (const delayMs of [0, 1, 3, 5, 10]) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), delayMs);
        if (delayMs === 0) {
          controller.abort();
        }
        try {
          const abortedRes = await fetch(`${BASE_URL}/api/admin/backup`, {
            headers: { Authorization: `Bearer ${tokens.QTV01}` },
            signal: controller.signal,
          });
          await abortedRes.arrayBuffer();
        } catch (err) {
          if (err?.name !== 'AbortError') {
            throw err;
          }
        } finally {
          clearTimeout(timer);
        }
      }

      await new Promise((resolve) => setTimeout(resolve, 300));
      const leakedBackups = listTmpBackups().filter((f) => !preAbortBackups.has(f));
      assert.deepEqual(leakedBackups, [], `Leaked temp backup files after client abort: ${leakedBackups.join(', ')}`);
    });

    // 14. Scope boundary & zero password leakage
    await runTest('No grade/tuition/training mutation routes exist in /api/admin and zero passwords appear in NHATKYHETHONG', async () => {
      const forbiddenDomainRoutes = [
        { method: 'PUT', path: '/api/admin/grades' },
        { method: 'POST', path: '/api/admin/grades' },
        { method: 'PUT', path: '/api/admin/diem' },
        { method: 'POST', path: '/api/admin/diem' },
        { method: 'PUT', path: '/api/admin/tuition' },
        { method: 'POST', path: '/api/admin/hocphi' },
        { method: 'POST', path: '/api/admin/khoanthu' },
        { method: 'POST', path: '/api/admin/thanhtoan' },
        { method: 'POST', path: '/api/admin/hocky' },
        { method: 'PUT', path: '/api/admin/monhoc' },
        { method: 'POST', path: '/api/admin/lophocphan' },
        { method: 'POST', path: '/api/admin/dangky' },
      ];
      for (const probe of forbiddenDomainRoutes) {
        const res = await apiRequest(probe.path, {
          method: probe.method,
          token: tokens.QTV01,
          body: {},
        });
        assert.equal(res.status, 404, `Forbidden admin domain route ${probe.method} ${probe.path} should return 404, got ${res.status}`);
      }

      const roDb = openDbReadOnly();
      try {
        const allLogs = roDb.prepare('SELECT * FROM NHATKYHETHONG').all();
        for (const row of allLogs) {
          const serialized = JSON.stringify(row);
          for (const pw of sensitivePasswords) {
            assert.ok(!serialized.includes(pw), `Password "${pw}" leaked in NHATKYHETHONG row ${row.maNhatKy}`);
          }
          assert.ok(!serialized.includes('$2b$'), `Bcrypt hash leaked in NHATKYHETHONG row ${row.maNhatKy}`);
          assert.ok(!serialized.includes('$2a$'), `Bcrypt hash leaked in NHATKYHETHONG row ${row.maNhatKy}`);
        }
      } finally {
        roDb.close();
      }
    });

    console.log(`\nALL ${passedCount} PHASE 2 ACCEPTANCE TESTS PASSED!`);
  } finally {
    await stopServer(serverProc);
    restoreSnapshot(snapshotPath);

    // Post-restore read-only assertion
    const postDb = new Database(DB_PATH, { readonly: true, fileMustExist: true });
    try {
      assertPhase1DbState(postDb, 'Post-restore verification');
    } finally {
      postDb.close();
    }
    removeWalAndShm();

    fs.rmSync(tempWorkDir, { recursive: true, force: true });
    console.log('Restored uniportal.db to exact Phase 1 initial seed state and verified counts.');
  }
}

main().catch((err) => {
  console.error('TEST RUN FAILED:', err);
  process.exitCode = 1;
});
