const assert = require('node:assert/strict');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const Database = require('better-sqlite3');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });

const BACKEND_DIR = __dirname;
const DB_PATH = process.env.DB_PATH
  ? path.resolve(BACKEND_DIR, process.env.DB_PATH)
  : path.resolve(BACKEND_DIR, 'database', 'uniportal.db');

let BASE_URL = '';
let passedCount = 0;

async function runTest(name, fn) {
  await fn();
  passedCount += 1;
  console.log(`PASS: ${name}`);
}

async function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 5051;
      srv.close((err) => (err ? reject(err) : resolve(port)));
    });
  });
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

async function login(tenDangNhap, matKhau = '123456') {
  const res = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: { tenDangNhap, matKhau },
  });
  assert.equal(res.status, 200, `Login failed for ${tenDangNhap}: ${res.status} ${res.text}`);
  assert.ok(res.json?.token, `Missing token for ${tenDangNhap}`);
  return res.json.token;
}

function openDbReadOnly() {
  return new Database(DB_PATH, { readonly: true, fileMustExist: true });
}

function openDbReadWrite() {
  const db = new Database(DB_PATH, { fileMustExist: true });
  db.pragma('foreign_keys = ON');
  return db;
}

function getLatestLogId(db) {
  return db.prepare('SELECT COALESCE(MAX(maNhatKy), 0) AS maxId FROM NHATKYHETHONG').get().maxId;
}

function getLogsSince(db, sinceId) {
  return db
    .prepare('SELECT * FROM NHATKYHETHONG WHERE maNhatKy > ? ORDER BY maNhatKy ASC')
    .all(sinceId);
}

function getPersonalNotifsFor(db, maTaiKhoanNhan) {
  return db
    .prepare("SELECT * FROM THONGBAO WHERE linhVuc = 'CaNhan' AND maTaiKhoanNhan = ? ORDER BY rowid ASC")
    .all(maTaiKhoanNhan);
}

function assertBaselineSeedState(db, label = 'Baseline') {
  const svCount = db.prepare('SELECT COUNT(*) AS cnt FROM SINHVIEN').get().cnt;
  assert.equal(svCount, 5, `${label}: expected 5 SINHVIEN`);
  const gvCount = db.prepare('SELECT COUNT(*) AS cnt FROM GIANGVIEN').get().cnt;
  assert.equal(gvCount, 3, `${label}: expected 3 GIANGVIEN`);
  const dkCount = db.prepare('SELECT COUNT(*) AS cnt FROM DANGKY').get().cnt;
  assert.equal(dkCount, 11, `${label}: expected 11 DANGKY`);
  const ktCount = db.prepare('SELECT COUNT(*) AS cnt FROM KHOANTHU').get().cnt;
  assert.equal(ktCount, 5, `${label}: expected 5 KHOANTHU`);
  const logCount = db.prepare('SELECT COUNT(*) AS cnt FROM NHATKYHETHONG').get().cnt;
  assert.equal(logCount, 3, `${label}: expected 3 NHATKYHETHONG`);
  const tbCount = db.prepare('SELECT COUNT(*) AS cnt FROM THONGBAO').get().cnt;
  assert.equal(tbCount, 3, `${label}: expected 3 THONGBAO`);
  const cs201 = db.prepare("SELECT siSoHienTai, siSoToiDa, trangThai FROM LOPHOCPHAN WHERE maLopHocPhan = 'LHP_261_CS201_01'").get();
  assert.equal(cs201.siSoHienTai, 50, `${label}: LHP_261_CS201_01 siSoHienTai`);
  assert.equal(cs201.siSoToiDa, 50, `${label}: LHP_261_CS201_01 siSoToiDa`);
  assert.equal(cs201.trangThai, 'DaDay', `${label}: LHP_261_CS201_01 trangThai`);
}

async function createDbSnapshot(snapshotPath) {
  const srcDb = new Database(DB_PATH, { fileMustExist: true });
  try {
    srcDb.pragma('wal_checkpoint(TRUNCATE)');
    assertBaselineSeedState(srcDb, 'Pre-test');
    await srcDb.backup(snapshotPath);
  } finally {
    srcDb.close();
  }
  const verifySnap = new Database(snapshotPath, { readonly: true, fileMustExist: true });
  try {
    assertBaselineSeedState(verifySnap, 'Snapshot verification');
  } finally {
    verifySnap.close();
  }
}

async function waitForServerReady(child, port, stderrChunks, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`server.js exited prematurely with code ${child.exitCode}: ${stderrChunks.join('')}`);
    }
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/health`);
      if (res.status === 200) {
        return;
      }
    } catch {
      // Waiting for startup
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`Timed out waiting for server on port ${port}. Stderr: ${stderrChunks.join('')}`);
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

  const port = process.env.PORT ? Number(process.env.PORT) : await getFreePort();
  BASE_URL = `http://127.0.0.1:${port}`;

  const tempWorkDir = fs.mkdtempSync(path.join(os.tmpdir(), 'uniportal-phase3-test-'));
  const snapshotPath = path.join(tempWorkDir, 'uniportal.snapshot.db');

  await createDbSnapshot(snapshotPath);
  console.log(`Created Phase 3 DB snapshot at ${snapshotPath}`);

  const stdoutChunks = [];
  const stderrChunks = [];
  let serverProc = null;

  try {
    serverProc = spawn(process.execPath, ['server.js'], {
      cwd: BACKEND_DIR,
      env: { ...process.env, PORT: String(port) },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    serverProc.stdout.on('data', (chunk) => stdoutChunks.push(chunk.toString()));
    serverProc.stderr.on('data', (chunk) => stderrChunks.push(chunk.toString()));

    await waitForServerReady(serverProc, port, stderrChunks);
    console.log(`Server started on ${BASE_URL}`);

    // Obtain tokens for all active roles
    const tokens = {
      SV01: await login('sv20230145'),
      SV02: await login('sv20230146'),
      GV01: await login('gv.hunglv'),
      GV02: await login('gv.lannt'),
      PDT01: await login('pdt.huongnt'),
      PTC01: await login('ptc.quanpm'),
      QTV01: await login('sys.khoipm'),
    };

    // Helper for PDT01 deadline manipulation in sequence boundary tests
    async function setDeadline(maHocKy, loaiThoiHan, batDau, ketThuc) {
      const res = await apiRequest('/api/academic/deadlines', {
        method: 'PUT',
        token: tokens.PDT01,
        body: { maHocKy, loaiThoiHan, batDau, ketThuc },
      });
      assert.equal(res.status, 200, `Failed to set deadline ${maHocKy}/${loaiThoiHan}: ${res.text}`);
    }

    // =========================================================================
    // 1. CROSS-ROLE RBAC & AUTHENTICATION MATRIX
    // =========================================================================
    await runTest('RBAC: unauthenticated returns 401 and cross-role access returns 403 across all 4 Phase 3 groups', async () => {
      const unauthEndpoints = [
        { method: 'GET', path: '/api/student/courses' },
        { method: 'GET', path: '/api/lecturer/classes' },
        { method: 'GET', path: '/api/academic/students' },
        { method: 'GET', path: '/api/finance/invoices' },
      ];
      for (const ep of unauthEndpoints) {
        const noTok = await apiRequest(ep.path, { method: ep.method });
        assert.equal(noTok.status, 401, `No token on ${ep.path} expected 401, got ${noTok.status}`);
        const badTok = await apiRequest(ep.path, { method: ep.method, token: 'invalid.jwt.token' });
        assert.equal(badTok.status, 401, `Bad token on ${ep.path} expected 401, got ${badTok.status}`);
      }

      const roleProbes = {
        student: [
          { method: 'PUT', path: '/api/student/profile', body: {} },
          { method: 'GET', path: '/api/student/courses' },
          { method: 'POST', path: '/api/student/registrations', body: { maLopHocPhan: 'LHP_261_CS102_01' } },
          { method: 'GET', path: '/api/student/registrations' },
          { method: 'DELETE', path: '/api/student/registrations/LHP_261_CS102_01' },
          { method: 'GET', path: '/api/student/schedule' },
          { method: 'GET', path: '/api/student/exam-schedule' },
          { method: 'GET', path: '/api/student/grades' },
          { method: 'GET', path: '/api/student/tuition' },
        ],
        lecturer: [
          { method: 'PUT', path: '/api/lecturer/profile', body: {} },
          { method: 'GET', path: '/api/lecturer/classes' },
          { method: 'GET', path: '/api/lecturer/classes/LHP_261_CS201_01/students' },
          { method: 'GET', path: '/api/lecturer/schedule' },
          { method: 'GET', path: '/api/lecturer/exam-supervision' },
          { method: 'GET', path: '/api/lecturer/classes/LHP_261_CS201_01/grades' },
          { method: 'POST', path: '/api/lecturer/classes/LHP_261_CS201_01/grades', body: { maSinhVien: 'SV20230145', CC: 9 } },
        ],
        academic: [
          { method: 'GET', path: '/api/academic/students' },
          { method: 'POST', path: '/api/academic/students', body: {} },
          { method: 'GET', path: '/api/academic/lecturers' },
          { method: 'GET', path: '/api/academic/semesters' },
          { method: 'GET', path: '/api/academic/deadlines' },
          { method: 'GET', path: '/api/academic/courses' },
          { method: 'GET', path: '/api/academic/offerings' },
          { method: 'GET', path: '/api/academic/sections' },
          { method: 'GET', path: '/api/academic/rooms' },
          { method: 'GET', path: '/api/academic/schedules' },
          { method: 'GET', path: '/api/academic/exams' },
          { method: 'GET', path: '/api/academic/exam-proctors' },
          { method: 'GET', path: '/api/academic/students/SV20230145/grades' },
          { method: 'GET', path: '/api/academic/reports' },
          { method: 'GET', path: '/api/academic/notifications' },
          { method: 'GET', path: '/api/academic/special-registrations/student/SV20230145' },
          { method: 'POST', path: '/api/academic/special-registrations/enroll', body: {} },
          { method: 'POST', path: '/api/academic/special-registrations/cancel', body: {} },
        ],
        finance: [
          { method: 'GET', path: '/api/finance/tuition-rates' },
          { method: 'GET', path: '/api/finance/invoices' },
          { method: 'GET', path: '/api/finance/payments/student/SV20230145' },
          { method: 'GET', path: '/api/finance/payments' },
          { method: 'POST', path: '/api/finance/payments', body: {} },
          { method: 'GET', path: '/api/finance/debts' },
          { method: 'GET', path: '/api/finance/stats' },
          { method: 'GET', path: '/api/finance/notifications' },
        ],
      };

      const forbiddenByRole = {
        SV01: ['lecturer', 'academic', 'finance'],
        GV01: ['student', 'academic', 'finance'],
        PDT01: ['student', 'lecturer', 'finance'],
        PTC01: ['student', 'lecturer', 'academic'],
        QTV01: ['student', 'lecturer', 'academic', 'finance'],
      };

      for (const [roleKey, groups] of Object.entries(forbiddenByRole)) {
        for (const group of groups) {
          for (const probe of roleProbes[group]) {
            const res = await apiRequest(probe.path, {
              method: probe.method,
              token: tokens[roleKey],
              body: probe.body,
            });
            assert.equal(
              res.status,
              403,
              `${roleKey} calling ${probe.method} ${probe.path} expected 403, got ${res.status} (${res.text})`
            );
            assert.equal(res.json?.message, 'Bạn không có quyền thực hiện chức năng này');
          }
        }
      }

      // Also verify SV01 cannot access /api/admin/*
      const svAdmin = await apiRequest('/api/admin/accounts-and-profiles', { token: tokens.SV01 });
      assert.equal(svAdmin.status, 403);
    });

    // =========================================================================
    // 2. STUDENT ROUTES (/api/student)
    // =========================================================================
    await runTest('Student PUT /api/student/profile updates own contact info, rejects invalid inputs, and preserves immutable fields', async () => {
      const badDate = await apiRequest('/api/student/profile', {
        method: 'PUT',
        token: tokens.SV01,
        body: { ngaySinh: '2026-02-30' },
      });
      assert.equal(badDate.status, 400);

      const badType = await apiRequest('/api/student/profile', {
        method: 'PUT',
        token: tokens.SV01,
        body: { soDienThoai: 912345001 },
      });
      assert.equal(badType.status, 400);

      const okRes = await apiRequest('/api/student/profile', {
        method: 'PUT',
        token: tokens.SV01,
        body: {
          soDienThoai: '0999888777',
          email: 'an.nv.updated@uniportal.edu.vn',
          diaChi: 'Quận Tây Hồ, Hà Nội',
          ngaySinh: '2005-04-13',
          gioiTinh: 'Nam',
        },
      });
      assert.equal(okRes.status, 200, okRes.text);
      assert.equal(okRes.json?.hoSo?.soDienThoai, '0999888777');
      assert.equal(okRes.json?.hoSo?.email, 'an.nv.updated@uniportal.edu.vn');

      // Immutable fields attempt (must not change hoTen, lopSinhHoat, maTaiKhoan, maSinhVien)
      const immutableRes = await apiRequest('/api/student/profile', {
        method: 'PUT',
        token: tokens.SV01,
        body: {
          maSinhVien: 'SV99999999',
          hoTen: 'Hacker Name',
          lopSinhHoat: 'HACK-K99',
          maTaiKhoan: 'TK_QTV01',
          diaChi: 'Quận Hoàn Kiếm, Hà Nội',
        },
      });
      assert.ok([200, 400].includes(immutableRes.status), `Unexpected status ${immutableRes.status}`);

      const roDb = openDbReadOnly();
      try {
        const sv = roDb.prepare("SELECT * FROM SINHVIEN WHERE maSinhVien = 'SV20230145'").get();
        assert.equal(sv.hoTen, 'Nguyễn Văn An');
        assert.equal(sv.lopSinhHoat, 'CNTT-K68A');
        assert.equal(sv.maTaiKhoan, 'TK_SV01');
        assert.equal(sv.soDienThoai, '0999888777');
      } finally {
        roDb.close();
      }
    });

    await runTest('Student GET /api/student/courses returns current semester sections with readiness flags (daDangKy, datTienQuyet, conCho, trungLich)', async () => {
      const res = await apiRequest('/api/student/courses', { token: tokens.SV01 });
      assert.equal(res.status, 200, res.text);
      assert.equal(res.json?.hocKy?.maHocKy, 'HK1_2026_2027');
      assert.ok(Array.isArray(res.json?.courses) && res.json.courses.length === 6);

      const byId = Object.fromEntries(res.json.courses.map((c) => [c.maLopHocPhan, c]));

      assert.equal(byId.LHP_261_CS201_01.daDangKy, true);
      assert.equal(byId.LHP_261_CS201_01.conCho, false);

      assert.equal(byId.LHP_261_CS301_01.daDangKy, false);
      assert.equal(byId.LHP_261_CS301_01.datTienQuyet, false);
      assert.ok(
        Array.isArray(byId.LHP_261_CS301_01.monTienQuyetConThieu) &&
        byId.LHP_261_CS301_01.monTienQuyetConThieu.some((m) =>
          typeof m === 'string' ? m === 'CS202' : (m.maMonTienQuyet === 'CS202' || m.maMonHoc === 'CS202')
        )
      );

      assert.equal(byId.LHP_261_CS102_01.daDangKy, false);
      assert.equal(byId.LHP_261_CS102_01.datTienQuyet, true);
      assert.equal(byId.LHP_261_CS102_01.conCho, true);
      assert.equal(byId.LHP_261_CS102_01.trungLich, false);
      assert.equal(byId.LHP_261_CS102_01.coTheDangKy, true);

      assert.equal(byId.LHP_261_MA101_01.daDangKy, false);
      assert.equal(byId.LHP_261_MA101_01.datTienQuyet, true);
      assert.equal(byId.LHP_261_MA101_01.conCho, true);
      assert.equal(byId.LHP_261_MA101_01.coTheDangKy, true);

      // Search & semester filter
      const searchRes = await apiRequest('/api/student/courses?search=CS301', { token: tokens.SV01 });
      assert.equal(searchRes.status, 200);
      assert.equal(searchRes.json.courses.length, 1);
      assert.equal(searchRes.json.courses[0].maLopHocPhan, 'LHP_261_CS301_01');
    });

    await runTest('Student POST /api/student/registrations executes Sequence 01A in exact step order (deadline, duplicate, prereq, capacity, schedule conflict, new INSERT, DaHuy reactivation)', async () => {
      // Bad payload / missing / past-semester section
      const badPayload = await apiRequest('/api/student/registrations', {
        method: 'POST',
        token: tokens.SV01,
        body: {},
      });
      assert.equal(badPayload.status, 400);

      // Step 1a: Missing THOIHANHOCKY for a temporary active semester covering today
      const tmpSem = await apiRequest('/api/academic/semesters', {
        method: 'POST',
        token: tokens.PDT01,
        body: {
          maHocKy: 'HK_TMP_NODL',
          tenHocKy: 'Học kỳ test thiếu hạn',
          namHoc: '2026-2027',
          ngayBatDau: '2026-12-01',
          ngayKetThuc: '2026-12-31',
        },
      });
      assert.equal(tmpSem.status, 201, tmpSem.text);

      const missingDeadlineRes = await apiRequest('/api/student/registrations', {
        method: 'POST',
        token: tokens.SV01,
        body: { maLopHocPhan: 'LHP_261_CS102_01' },
      });
      assert.equal(missingDeadlineRes.status, 400);

      // Move temporary semester to future so HK1_2026_2027 is current again
      const moveTmpSem = await apiRequest('/api/academic/semesters/HK_TMP_NODL', {
        method: 'PUT',
        token: tokens.PDT01,
        body: { ngayBatDau: '2028-01-01', ngayKetThuc: '2028-05-01' },
      });
      assert.equal(moveTmpSem.status, 200);

      // Step 1b: Outside DangKyHocPhan deadline
      await setDeadline('HK1_2026_2027', 'DangKyHocPhan', '2026-08-20T00:00:00', '2026-08-30T23:59:59');
      const outsideRes = await apiRequest('/api/student/registrations', {
        method: 'POST',
        token: tokens.SV01,
        body: { maLopHocPhan: 'LHP_261_CS102_01' },
      });
      assert.equal(outsideRes.status, 400);
      await setDeadline('HK1_2026_2027', 'DangKyHocPhan', '2026-08-20T00:00:00', '2027-01-25T23:59:59');

      // Missing section -> 404; past semester section -> 400
      const notFoundSec = await apiRequest('/api/student/registrations', {
        method: 'POST',
        token: tokens.SV01,
        body: { maLopHocPhan: 'LHP_NOT_FOUND' },
      });
      assert.equal(notFoundSec.status, 404);

      const pastSec = await apiRequest('/api/student/registrations', {
        method: 'POST',
        token: tokens.SV01,
        body: { maLopHocPhan: 'LHP_252_CS101_01' },
      });
      assert.equal(pastSec.status, 400);

      // Step 2: Already ConHieuLuc -> 409 (checked BEFORE capacity: LHP_261_CS201_01 is both ConHieuLuc & full)
      const alreadyReg = await apiRequest('/api/student/registrations', {
        method: 'POST',
        token: tokens.SV01,
        body: { maLopHocPhan: 'LHP_261_CS201_01' },
      });
      assert.equal(alreadyReg.status, 409);
      assert.equal(alreadyReg.json?.message, 'Bạn đã đăng ký lớp học phần này');

      // Step 3: Missing prerequisite -> 400 (SV01 lacks CS202 for LHP_261_CS301_01)
      const missingPrereq = await apiRequest('/api/student/registrations', {
        method: 'POST',
        token: tokens.SV01,
        body: { maLopHocPhan: 'LHP_261_CS301_01' },
      });
      assert.equal(missingPrereq.status, 400);

      // Step 4: Full capacity -> 409 (SV02 passed CS101, not registered in LHP_261_CS201_01 which is 50/50)
      const fullCap = await apiRequest('/api/student/registrations', {
        method: 'POST',
        token: tokens.SV02,
        body: { maLopHocPhan: 'LHP_261_CS201_01' },
      });
      assert.equal(fullCap.status, 409);
      assert.ok(fullCap.json?.message?.includes('đủ sĩ số'));

      // Step 5: Schedule conflict -> 409
      // Create temporary open section of MA101 conflicting with SV01's LHP_261_CS201_01 (thu 2, tiet 1-4)
      const secConflict = await apiRequest('/api/academic/sections', {
        method: 'POST',
        token: tokens.PDT01,
        body: {
          maLopHocPhan: 'LHP_261_MA101_CONF',
          maHocPhan: 'HP_261_MA101',
          maGiangVien: 'GV003',
          siSoToiDa: 30,
          trangThai: 'DangMo',
        },
      });
      assert.equal(secConflict.status, 201, secConflict.text);

      const schedConflict = await apiRequest('/api/academic/schedules', {
        method: 'POST',
        token: tokens.PDT01,
        body: {
          maLichHoc: 'LH_261_CONF',
          maLopHocPhan: 'LHP_261_MA101_CONF',
          maPhongHoc: 'P_B201',
          thu: 2,
          tietBatDau: 2,
          tietKetThuc: 4,
          ngayBatDau: '2026-09-07',
          ngayKetThuc: '2026-12-28',
        },
      });
      assert.equal(schedConflict.status, 201, schedConflict.text);

      // Confirm /courses flags trungLich = true for LHP_261_MA101_CONF
      const coursesCheck = await apiRequest('/api/student/courses', { token: tokens.SV01 });
      const confCourse = coursesCheck.json.courses.find((c) => c.maLopHocPhan === 'LHP_261_MA101_CONF');
      assert.equal(confCourse?.trungLich, true);

      const conflictRes = await apiRequest('/api/student/registrations', {
        method: 'POST',
        token: tokens.SV01,
        body: { maLopHocPhan: 'LHP_261_MA101_CONF' },
      });
      assert.equal(conflictRes.status, 409);

      // Clean up temporary conflict schedule & section
      assert.equal((await apiRequest('/api/academic/schedules/LH_261_CONF', { method: 'DELETE', token: tokens.PDT01 })).status, 200);
      assert.equal((await apiRequest('/api/academic/sections/LHP_261_MA101_CONF', { method: 'DELETE', token: tokens.PDT01 })).status, 200);

      // Step 6a: New registration INSERT (SV01 -> LHP_261_CS102_01, siSo 12 -> 13)
      let sinceId;
      {
        const ro = openDbReadOnly();
        try {
          sinceId = getLatestLogId(ro);
        } finally {
          ro.close();
        }
      }

      const newReg = await apiRequest('/api/student/registrations', {
        method: 'POST',
        token: tokens.SV01,
        body: { maLopHocPhan: 'LHP_261_CS102_01' },
      });
      assert.equal(newReg.status, 201, newReg.text);

      // Step 6b: Reactivate existing DaHuy row DK_09 (SV01 -> LHP_261_MA101_01, siSo 25 -> 26)
      const reactivateReg = await apiRequest('/api/student/registrations', {
        method: 'POST',
        token: tokens.SV01,
        body: { maLopHocPhan: 'LHP_261_MA101_01' },
      });
      assert.equal(reactivateReg.status, 201, reactivateReg.text);

      const roDb = openDbReadOnly();
      try {
        const cs102 = roDb.prepare("SELECT siSoHienTai FROM LOPHOCPHAN WHERE maLopHocPhan = 'LHP_261_CS102_01'").get();
        assert.equal(cs102.siSoHienTai, 13);

        const dkCs102 = roDb.prepare("SELECT * FROM DANGKY WHERE maSinhVien = 'SV20230145' AND maLopHocPhan = 'LHP_261_CS102_01'").get();
        assert.equal(dkCs102.trangThai, 'ConHieuLuc');
        assert.equal(dkCs102.hinhThuc, 'TuDangKy');
        assert.equal(dkCs102.lyDoXuLy, null);
        assert.equal(dkCs102.maNhanVienXuLy, null);

        const ma101 = roDb.prepare("SELECT siSoHienTai FROM LOPHOCPHAN WHERE maLopHocPhan = 'LHP_261_MA101_01'").get();
        assert.equal(ma101.siSoHienTai, 26);

        const dk09Rows = roDb.prepare("SELECT * FROM DANGKY WHERE maSinhVien = 'SV20230145' AND maLopHocPhan = 'LHP_261_MA101_01'").all();
        assert.equal(dk09Rows.length, 1, 'Reactivating DaHuy must UPDATE DK_09, not insert duplicate');
        assert.equal(dk09Rows[0].maDangKy, 'DK_09');
        assert.equal(dk09Rows[0].trangThai, 'ConHieuLuc');
        assert.equal(dk09Rows[0].hinhThuc, 'TuDangKy');
        assert.equal(dk09Rows[0].lyDoXuLy, null);

        const logs = getLogsSince(roDb, sinceId);
        assert.ok(logs.some((l) => l.doiTuong === 'LHP_261_CS102_01' && l.maNguoiThucHien === 'TK_SV01'));
        assert.ok(logs.some((l) => l.doiTuong === 'LHP_261_MA101_01' && l.maNguoiThucHien === 'TK_SV01'));
      } finally {
        roDb.close();
      }
    });

    await runTest('Student GET /api/student/registrations & DELETE /api/student/registrations/:maLopHocPhan (Sequence 01B)', async () => {
      const regList = await apiRequest('/api/student/registrations', { token: tokens.SV01 });
      assert.equal(regList.status, 200);
      const ids = regList.json.registrations.map((r) => r.maLopHocPhan);
      assert.ok(ids.includes('LHP_261_CS102_01'));
      assert.ok(ids.includes('LHP_261_MA101_01'));
      assert.ok(ids.includes('LHP_261_CS201_01'));
      assert.ok(ids.includes('LHP_261_CS202_01'));

      // Outside HuyDangKy window -> exact rejection message
      await setDeadline('HK1_2026_2027', 'HuyDangKy', '2026-08-25T00:00:00', '2026-09-01T23:59:59');
      const outsideCancel = await apiRequest('/api/student/registrations/LHP_261_CS102_01', {
        method: 'DELETE',
        token: tokens.SV01,
      });
      assert.equal(outsideCancel.status, 400);
      assert.equal(outsideCancel.json?.message, 'Đã hết thời hạn hủy, liên hệ Phòng đào tạo để được xem xét');
      await setDeadline('HK1_2026_2027', 'HuyDangKy', '2026-08-25T00:00:00', '2027-01-25T23:59:59');

      // Not registered section -> 404
      const notReg = await apiRequest('/api/student/registrations/LHP_261_CS201_02', {
        method: 'DELETE',
        token: tokens.SV01,
      });
      assert.equal(notReg.status, 404);

      // Success cancel LHP_261_CS102_01 -> DaHuy + siSo 13 -> 12 + log
      let sinceId;
      {
        const ro = openDbReadOnly();
        try {
          sinceId = getLatestLogId(ro);
        } finally {
          ro.close();
        }
      }

      const okCancel = await apiRequest('/api/student/registrations/LHP_261_CS102_01', {
        method: 'DELETE',
        token: tokens.SV01,
      });
      assert.equal(okCancel.status, 200, okCancel.text);

      // Double-cancel prevention -> 404 and siSo stays 12
      const doubleCancel = await apiRequest('/api/student/registrations/LHP_261_CS102_01', {
        method: 'DELETE',
        token: tokens.SV01,
      });
      assert.equal(doubleCancel.status, 404);

      const roDb = openDbReadOnly();
      try {
        const cs102 = roDb.prepare("SELECT siSoHienTai FROM LOPHOCPHAN WHERE maLopHocPhan = 'LHP_261_CS102_01'").get();
        assert.equal(cs102.siSoHienTai, 12);
        const dk = roDb.prepare("SELECT trangThai FROM DANGKY WHERE maSinhVien = 'SV20230145' AND maLopHocPhan = 'LHP_261_CS102_01'").get();
        assert.equal(dk.trangThai, 'DaHuy');
        const logs = getLogsSince(roDb, sinceId);
        assert.ok(logs.some((l) => l.doiTuong === 'LHP_261_CS102_01' && l.maNguoiThucHien === 'TK_SV01'));
      } finally {
        roDb.close();
      }
    });

    await runTest('Student GET /schedule, /exam-schedule (daCongBo=1 only), and /grades (CC/GK/CK, soTinChiTichLuy, gpa, classifications)', async () => {
      const schedRes = await apiRequest('/api/student/schedule', { token: tokens.SV01 });
      assert.equal(schedRes.status, 200);
      assert.ok(Array.isArray(schedRes.json?.schedule) && schedRes.json.schedule.length >= 3);

      // SV02 is enrolled in CS202 (daCongBo=1) and CS301 (daCongBo=0) -> MUST only see CS202
      const examSv2 = await apiRequest('/api/student/exam-schedule', { token: tokens.SV02 });
      assert.equal(examSv2.status, 200);
      const examIds = examSv2.json.examSchedule.map((e) => e.maLichThi);
      assert.ok(examIds.includes('LT_261_CS202'));
      assert.ok(!examIds.includes('LT_261_CS301'), 'Unpublished exam daCongBo=0 must NOT appear');

      // SV01 grades: CS101 (8.4 Đạt, 3 TC), MA101 (3.6 Thi lại, 3 TC), CS102 (3.2 Học lại, 3 TC), CS201 (null Chưa tổng kết)
      const gradesRes = await apiRequest('/api/student/grades', { token: tokens.SV01 });
      assert.equal(gradesRes.status, 200, gradesRes.text);
      assert.equal(gradesRes.json?.soTinChiTichLuy, 3);
      assert.equal(gradesRes.json?.gpa, 5.07);

      const list = gradesRes.json.danhSachDiem;
      const byCourse = Object.fromEntries(list.map((g) => [g.maLopHocPhan, g]));

      assert.equal(byCourse.LHP_252_CS101_01.trangThai, 'Đạt');
      assert.deepEqual(byCourse.LHP_252_CS101_01.thanhPhan, { CC: 9, GK: 8, CK: 8.5 });
      assert.equal(byCourse.LHP_252_CS101_01.diemTongKet, 8.4);

      assert.equal(byCourse.LHP_252_MA101_01.trangThai, 'Thi lại');
      assert.deepEqual(byCourse.LHP_252_MA101_01.thanhPhan, { CC: 6, GK: 5, CK: 2.5 });
      assert.equal(byCourse.LHP_252_MA101_01.diemTongKet, 3.6);

      assert.equal(byCourse.LHP_252_CS102_01.trangThai, 'Học lại');
      assert.deepEqual(byCourse.LHP_252_CS102_01.thanhPhan, { CC: 5, GK: 3, CK: 3 });
      assert.equal(byCourse.LHP_252_CS102_01.diemTongKet, 3.2);

      assert.deepEqual(byCourse.LHP_261_CS201_01.thanhPhan, { CC: 8.5, GK: 7.5, CK: null });
      assert.equal(byCourse.LHP_261_CS201_01.diemTongKet, null);
    });

    await runTest('Student GET /api/student/tuition executes Sequence 04B (auto-transitions overdue ChuaDong -> ConNo and computes phaiDong, daDong, conNo)', async () => {
      // Insert a temporary overdue ChuaDong invoice in DB to verify auto-transition to ConNo
      {
        const rw = openDbReadWrite();
        try {
          rw.prepare(
            "INSERT INTO KHOANTHU (maKhoanThu, maSinhVien, maHocPhi, noiDung, soTienPhaiThu, hanNop, trangThai) VALUES ('KT_TMP_OVERDUE', 'SV20230145', NULL, 'Phí thư viện quá hạn test', 300000, '2026-12-01', 'ChuaDong')"
          ).run();
        } finally {
          rw.close();
        }
      }

      const tuitionRes = await apiRequest('/api/student/tuition', { token: tokens.SV01 });
      assert.equal(tuitionRes.status, 200, tuitionRes.text);
      // Seeded SV01: KT_01 (5,850,000 DaDong), KT_02 (4,900,000 ChuaDong), KT_03 (1,200,000 ConNo) + KT_TMP_OVERDUE (300,000)
      assert.equal(tuitionRes.json?.phaiDong, 12250000);
      assert.equal(tuitionRes.json?.daDong, 5850000);
      assert.equal(tuitionRes.json?.conNo, 6400000);
      assert.ok(Array.isArray(tuitionRes.json?.thanhToan) && tuitionRes.json.thanhToan.length === 1);
      assert.equal(tuitionRes.json.thanhToan[0].maChungTu, 'CT-2026-0001');

      const overdueInv = tuitionRes.json.khoanThu.find((k) => k.maKhoanThu === 'KT_TMP_OVERDUE');
      assert.equal(overdueInv?.trangThai, 'ConNo', 'Overdue ChuaDong must automatically transition to ConNo');

      const roDb = openDbReadOnly();
      try {
        const row = roDb.prepare("SELECT trangThai FROM KHOANTHU WHERE maKhoanThu = 'KT_TMP_OVERDUE'").get();
        assert.equal(row.trangThai, 'ConNo');
      } finally {
        roDb.close();
      }

      // Clean up temporary invoice via Finance API
      const delInv = await apiRequest('/api/finance/invoices/KT_TMP_OVERDUE', {
        method: 'DELETE',
        token: tokens.PTC01,
      });
      assert.equal(delInv.status, 200, delInv.text);
    });

    // =========================================================================
    // 3. LECTURER ROUTES (/api/lecturer)
    // =========================================================================
    await runTest('Lecturer profile, classes, class students (403 non-owned, ConHieuLuc only), schedule, and exam-supervision', async () => {
      const badProf = await apiRequest('/api/lecturer/profile', {
        method: 'PUT',
        token: tokens.GV01,
        body: { ngaySinh: '1982-02-30' },
      });
      assert.equal(badProf.status, 400);

      const okProf = await apiRequest('/api/lecturer/profile', {
        method: 'PUT',
        token: tokens.GV01,
        body: { soDienThoai: '0988999111', hocVi: 'Phó Giáo sư, Tiến sĩ' },
      });
      assert.equal(okProf.status, 200);
      assert.equal(okProf.json?.hoSo?.soDienThoai, '0988999111');

      const classesRes = await apiRequest('/api/lecturer/classes', { token: tokens.GV01 });
      assert.equal(classesRes.status, 200);
      assert.ok(classesRes.json.classes.every((c) => c.maGiangVien === 'GV001'));
      assert.ok(!classesRes.json.classes.some((c) => c.maLopHocPhan === 'LHP_261_CS102_01'));

      // Non-owned class -> 403
      const nonOwnedStudents = await apiRequest('/api/lecturer/classes/LHP_261_CS102_01/students', { token: tokens.GV01 });
      assert.equal(nonOwnedStudents.status, 403);

      // Owned class -> only ConHieuLuc students (GV02 on LHP_261_CS102_01 must NOT see DaHuy SV20230145)
      const ownedStudents = await apiRequest('/api/lecturer/classes/LHP_261_CS102_01/students', { token: tokens.GV02 });
      assert.equal(ownedStudents.status, 200);
      assert.ok(!ownedStudents.json.students.some((s) => s.maSinhVien === 'SV20230145'));

      const gv1Students = await apiRequest('/api/lecturer/classes/LHP_261_CS202_01/students', { token: tokens.GV01 });
      assert.equal(gv1Students.status, 200);
      assert.ok(gv1Students.json.students.some((s) => s.maSinhVien === 'SV20230145'));
      assert.ok(gv1Students.json.students.some((s) => s.maSinhVien === 'SV20230146'));

      const schedRes = await apiRequest('/api/lecturer/schedule', { token: tokens.GV01 });
      assert.equal(schedRes.status, 200);
      assert.ok(schedRes.json.schedule.length > 0);

      const supRes = await apiRequest('/api/lecturer/exam-supervision', { token: tokens.GV01 });
      assert.equal(supRes.status, 200);
      const pcIds = supRes.json.supervisions.map((p) => p.maPhanCong);
      assert.ok(pcIds.includes('PC_01') && pcIds.includes('PC_03'));
    });

    await runTest('Lecturer Sequence 03: GET grades works outside NhapDiem window; POST grades validates ownership, NhapDiem deadline, bounds/types, duplicates, registration, computes 0.1*CC+0.3*GK+0.6*CK, normalizes components, and logs NhapDiem/CapNhatDiem', async () => {
      // Non-owned GET -> 403
      const nonOwnedGet = await apiRequest('/api/lecturer/classes/LHP_261_CS102_01/grades', { token: tokens.GV01 });
      assert.equal(nonOwnedGet.status, 403);

      // Non-owned POST -> 403
      const nonOwnedPost = await apiRequest('/api/lecturer/classes/LHP_261_CS102_01/grades', {
        method: 'POST',
        token: tokens.GV01,
        body: { maSinhVien: 'SV20230146', CC: 8, GK: 8, CK: 8 },
      });
      assert.equal(nonOwnedPost.status, 403);

      // Close NhapDiem window -> GET still 200, POST returns 400
      await setDeadline('HK1_2026_2027', 'NhapDiem', '2026-09-01T00:00:00', '2026-10-01T23:59:59');
      const getClosed = await apiRequest('/api/lecturer/classes/LHP_261_CS201_01/grades', { token: tokens.GV01 });
      assert.equal(getClosed.status, 200);

      const postClosed = await apiRequest('/api/lecturer/classes/LHP_261_CS202_01/grades', {
        method: 'POST',
        token: tokens.GV01,
        body: { maSinhVien: 'SV20230145', CC: 8, GK: 8, CK: 8 },
      });
      assert.equal(postClosed.status, 400);

      // Re-open NhapDiem window
      await setDeadline('HK1_2026_2027', 'NhapDiem', '2026-11-01T00:00:00', '2027-01-28T23:59:59');

      // Invalid values (<0, >10, "", null, boolean, duplicate normalized components)
      const invalidBodies = [
        { maSinhVien: 'SV20230145', CC: -0.1 },
        { maSinhVien: 'SV20230145', GK: 10.1 },
        { maSinhVien: 'SV20230145', CK: '' },
        { maSinhVien: 'SV20230145', CC: null },
        { maSinhVien: 'SV20230145', CC: true },
        { maSinhVien: 'SV20230145', CC: 8, 'Chuyên cần': 9 },
        { maSinhVien: 'SV20230145', thanhPhan: [{ tenThanhPhan: 'GK', giaTri: 7 }, { tenThanhPhan: 'Giữa kỳ', giaTri: 8 }] },
      ];
      for (const badBody of invalidBodies) {
        const res = await apiRequest('/api/lecturer/classes/LHP_261_CS202_01/grades', {
          method: 'POST',
          token: tokens.GV01,
          body: badBody,
        });
        assert.equal(res.status, 400, `Expected 400 for ${JSON.stringify(badBody)}, got ${res.status}`);
      }

      // Unregistered / DaHuy student -> 404
      const unregRes = await apiRequest('/api/lecturer/classes/LHP_261_CS102_01/grades', {
        method: 'POST',
        token: tokens.GV02,
        body: { maSinhVien: 'SV20230145', CC: 8 },
      });
      assert.equal(unregRes.status, 404);

      let sinceId;
      {
        const ro = openDbReadOnly();
        try {
          sinceId = getLatestLogId(ro);
        } finally {
          ro.close();
        }
      }

      // Success NhapDiem (new DIEM for SV20230145 in LHP_261_CS202_01 DK_08) with mixed component labels
      // 0.1*8.3 + 0.3*7.7 + 0.6*9.1 = 0.83 + 2.31 + 5.46 = 8.60
      const enterRes = await apiRequest('/api/lecturer/classes/LHP_261_CS202_01/grades', {
        method: 'POST',
        token: tokens.GV01,
        body: { maSinhVien: 'SV20230145', 'Chuyên cần': 8.3, GK: 7.7, 'Cuối kỳ': 9.1 },
      });
      assert.equal(enterRes.status, 200, enterRes.text);

      // Success CapNhatDiem on DK_08: 0.1*9 + 0.3*8.5 + 0.6*9.5 = 0.9 + 2.55 + 5.7 = 9.15
      const updateRes = await apiRequest('/api/lecturer/classes/LHP_261_CS202_01/grades', {
        method: 'POST',
        token: tokens.GV01,
        body: { maSinhVien: 'SV20230145', CC: 9, GK: 8.5, CK: 9.5 },
      });
      assert.equal(updateRes.status, 200, updateRes.text);

      // Partial completion on DIEM_07 (LHP_261_CS201_01: CC=8.5, GK=7.5 -> add CK=8.0 => 7.9)
      const partialRes = await apiRequest('/api/lecturer/classes/LHP_261_CS201_01/grades', {
        method: 'POST',
        token: tokens.GV01,
        body: { grades: [{ maSinhVien: 'SV20230145', CK: 8.0 }] },
      });
      assert.equal(partialRes.status, 200, partialRes.text);

      const roDb = openDbReadOnly();
      try {
        const d08 = roDb.prepare("SELECT * FROM DIEM WHERE maDangKy = 'DK_08'").get();
        assert.equal(d08.diemTongKet, 9.15);
        const dtp08 = roDb.prepare('SELECT tenThanhPhan, giaTri FROM DIEMTHANHPHAN WHERE maDiem = ?').all(d08.maDiem);
        const names08 = dtp08.map((r) => r.tenThanhPhan).sort();
        assert.deepEqual(names08, ['Chuyên cần', 'Cuối kỳ', 'Giữa kỳ']);

        const d07 = roDb.prepare("SELECT diemTongKet FROM DIEM WHERE maDangKy = 'DK_07'").get();
        assert.equal(d07.diemTongKet, 7.9);

        const logs = getLogsSince(roDb, sinceId);
        const nhapLog = logs.find((l) => l.hanhDong === 'NhapDiem' && l.doiTuong === 'LHP_261_CS202_01:SV20230145');
        assert.ok(nhapLog, 'Expected NhapDiem log');
        assert.ok(
          nhapLog.noiDung.includes('diemCu=null -> diemMoi=8.6') || nhapLog.noiDung.includes('null -> 8.6'),
          `Expected diemCu=null -> diemMoi=8.6 in ${nhapLog.noiDung}`
        );

        const capNhatLog = logs.find((l) => l.hanhDong === 'CapNhatDiem' && l.doiTuong === 'LHP_261_CS202_01:SV20230145');
        assert.ok(capNhatLog, 'Expected CapNhatDiem log');
        assert.ok(
          capNhatLog.noiDung.includes('diemCu=8.6 -> diemMoi=9.15') || capNhatLog.noiDung.includes('8.6 -> 9.15'),
          `Expected diemCu=8.6 -> diemMoi=9.15 in ${capNhatLog.noiDung}`
        );
      } finally {
        roDb.close();
      }
    });

    // =========================================================================
    // 4. ACADEMIC AFFAIRS ROUTES (/api/academic)
    // =========================================================================
    await runTest('Academic CRUD: Students (no TAIKHOAN), Lecturers, Semesters, Deadlines, Courses & Prerequisites (cycle/self/dup)', async () => {
      // Students CRUD
      const svList = await apiRequest('/api/academic/students?search=SV20230145', { token: tokens.PDT01 });
      assert.equal(svList.status, 200);
      assert.equal(svList.json.students.length, 1);

      const svCreate = await apiRequest('/api/academic/students', {
        method: 'POST',
        token: tokens.PDT01,
        body: {
          maSinhVien: 'SV20230999',
          hoTen: 'Phạm Test SV',
          ngaySinh: '2005-05-05',
          gioiTinh: 'Nam',
          email: 'sv999@uniportal.edu.vn',
          soDienThoai: '0901000999',
          diaChi: 'Hà Nội',
          lopSinhHoat: 'CNTT-K68C',
        },
      });
      assert.equal(svCreate.status, 201, svCreate.text);
      assert.equal(svCreate.json?.student?.maTaiKhoan ?? null, null);

      const roDbCheck = openDbReadOnly();
      try {
        const tkCount = roDbCheck.prepare('SELECT COUNT(*) AS cnt FROM TAIKHOAN').get().cnt;
        assert.equal(tkCount, 8, 'Academic Affairs must NOT create TAIKHOAN');
      } finally {
        roDbCheck.close();
      }

      assert.equal((await apiRequest('/api/academic/students/SV20230999', { method: 'PUT', token: tokens.PDT01, body: { diaChi: 'Đà Nẵng' } })).status, 200);
      assert.equal((await apiRequest('/api/academic/students/SV20230145', { method: 'DELETE', token: tokens.PDT01 })).status, 409);
      assert.equal((await apiRequest('/api/academic/students/SV20230999', { method: 'DELETE', token: tokens.PDT01 })).status, 200);

      // Lecturers CRUD
      assert.equal((await apiRequest('/api/academic/lecturers', { token: tokens.PDT01 })).status, 200);
      const gvCreate = await apiRequest('/api/academic/lecturers', {
        method: 'POST',
        token: tokens.PDT01,
        body: { maGiangVien: 'GV999', hoTen: 'Giảng viên Test', hocVi: 'Thạc sĩ', boMon: 'CNPM' },
      });
      assert.equal(gvCreate.status, 201);
      assert.equal(gvCreate.json?.lecturer?.maTaiKhoan ?? null, null);
      assert.equal((await apiRequest('/api/academic/lecturers/GV999', { method: 'PUT', token: tokens.PDT01, body: { boMon: 'KHMT' } })).status, 200);
      assert.equal((await apiRequest('/api/academic/lecturers/GV001', { method: 'DELETE', token: tokens.PDT01 })).status, 409);
      assert.equal((await apiRequest('/api/academic/lecturers/GV999', { method: 'DELETE', token: tokens.PDT01 })).status, 200);

      // Semesters & Deadlines validation
      assert.equal((await apiRequest('/api/academic/semesters', { token: tokens.PDT01 })).status, 200);
      assert.equal(
        (await apiRequest('/api/academic/semesters', {
          method: 'POST',
          token: tokens.PDT01,
          body: { maHocKy: 'HK1_2026_2027', tenHocKy: 'Dup', namHoc: '2026-2027', ngayBatDau: '2026-09-01', ngayKetThuc: '2027-01-31' },
        })).status,
        409
      );
      assert.equal((await apiRequest('/api/academic/deadlines?maHocKy=HK1_2026_2027', { token: tokens.PDT01 })).status, 200);
      assert.equal(
        (await apiRequest('/api/academic/deadlines', {
          method: 'PUT',
          token: tokens.PDT01,
          body: { maHocKy: 'HK1_2026_2027', loaiThoiHan: 'DangKyHocPhan', batDau: '2027-02-01T00:00:00', ketThuc: '2027-01-01T00:00:00' },
        })).status,
        400
      );

      // Courses & Prerequisites (self, missing, cycle, dup)
      assert.equal((await apiRequest('/api/academic/courses', { token: tokens.PDT01 })).status, 200);
      assert.equal(
        (await apiRequest('/api/academic/courses', {
          method: 'POST',
          token: tokens.PDT01,
          body: { maMonHoc: 'CS999', tenMonHoc: 'Môn Test', moTa: 'Test' },
        })).status,
        201
      );
      assert.equal((await apiRequest('/api/academic/courses/CS999', { method: 'PUT', token: tokens.PDT01, body: { tenMonHoc: 'Môn Test Updated' } })).status, 200);

      // Self prereq -> 400
      assert.equal(
        (await apiRequest('/api/academic/courses/CS999/prerequisites', {
          method: 'POST',
          token: tokens.PDT01,
          body: { maMonTienQuyet: 'CS999' },
        })).status,
        400
      );
      // Transitive cycle check: CS301 -> CS202 -> CS201 -> CS101 exists; making CS101 depend on CS301 creates a cycle -> 400
      assert.equal(
        (await apiRequest('/api/academic/courses/CS101/prerequisites', {
          method: 'POST',
          token: tokens.PDT01,
          body: { maMonTienQuyet: 'CS301' },
        })).status,
        400
      );
      // Duplicate prereq -> 409
      assert.equal(
        (await apiRequest('/api/academic/courses/CS102/prerequisites', {
          method: 'POST',
          token: tokens.PDT01,
          body: { maMonTienQuyet: 'CS101' },
        })).status,
        409
      );
      // Valid prereq add + delete
      assert.equal(
        (await apiRequest('/api/academic/courses/CS999/prerequisites', {
          method: 'POST',
          token: tokens.PDT01,
          body: { maMonTienQuyet: 'CS101' },
        })).status,
        201
      );
      assert.equal(
        (await apiRequest('/api/academic/courses/CS999/prerequisites/CS101', {
          method: 'DELETE',
          token: tokens.PDT01,
        })).status,
        200
      );
      assert.equal((await apiRequest('/api/academic/courses/CS101', { method: 'DELETE', token: tokens.PDT01 })).status, 409);
      assert.equal((await apiRequest('/api/academic/courses/CS999', { method: 'DELETE', token: tokens.PDT01 })).status, 200);
    });

    await runTest('Academic CRUD: Offerings, Sections (DaDay -> DangMo capacity bump, reject < siSoHienTai), Rooms, Schedules (room/section/lecturer conflicts)', async () => {
      // Offerings CRUD
      assert.equal((await apiRequest('/api/academic/offerings', { token: tokens.PDT01 })).status, 200);
      assert.equal(
        (await apiRequest('/api/academic/offerings', {
          method: 'POST',
          token: tokens.PDT01,
          body: { maHocPhan: 'HP_TMP_01', maMonHoc: 'CS101', maHocKy: 'HK1_2026_2027', soTinChi: 0, trangThai: 'DangMo' },
        })).status,
        400
      );
      assert.equal(
        (await apiRequest('/api/academic/offerings', {
          method: 'POST',
          token: tokens.PDT01,
          body: { maHocPhan: 'HP_TMP_01', maMonHoc: 'CS101', maHocKy: 'HK1_2026_2027', soTinChi: 3, trangThai: 'DangMo' },
        })).status,
        201
      );
      assert.equal((await apiRequest('/api/academic/offerings/HP_TMP_01', { method: 'PUT', token: tokens.PDT01, body: { soTinChi: 4 } })).status, 200);

      // Sections CRUD + capacity DaDay -> DangMo transition
      assert.equal((await apiRequest('/api/academic/sections', { token: tokens.PDT01 })).status, 200);
      assert.equal(
        (await apiRequest('/api/academic/sections', {
          method: 'POST',
          token: tokens.PDT01,
          body: { maLopHocPhan: 'LHP_TMP_01', maHocPhan: 'HP_TMP_01', maGiangVien: 'GV001', siSoToiDa: 40, trangThai: 'DangMo' },
        })).status,
        201
      );

      // Reject siSoToiDa < siSoHienTai on LHP_261_CS201_01 (50/50)
      const shrinkFail = await apiRequest('/api/academic/sections/LHP_261_CS201_01', {
        method: 'PUT',
        token: tokens.PDT01,
        body: { siSoToiDa: 49 },
      });
      assert.equal(shrinkFail.status, 400);

      // Bump siSoToiDa to 55 -> automatically reverts 'DaDay' -> 'DangMo'
      const bumpOk = await apiRequest('/api/academic/sections/LHP_261_CS201_01', {
        method: 'PUT',
        token: tokens.PDT01,
        body: { siSoToiDa: 55 },
      });
      assert.equal(bumpOk.status, 200);
      assert.equal(bumpOk.json?.section?.trangThai, 'DangMo');

      // Restore back to 50 -> 'DaDay'
      const restoreCap = await apiRequest('/api/academic/sections/LHP_261_CS201_01', {
        method: 'PUT',
        token: tokens.PDT01,
        body: { siSoToiDa: 50 },
      });
      assert.equal(restoreCap.status, 200);
      assert.equal(restoreCap.json?.section?.trangThai, 'DaDay');

      // Rooms CRUD
      assert.equal((await apiRequest('/api/academic/rooms', { token: tokens.PDT01 })).status, 200);
      assert.equal(
        (await apiRequest('/api/academic/rooms', {
          method: 'POST',
          token: tokens.PDT01,
          body: { maPhongHoc: 'P_TMP01', tenPhong: 'Phòng Test', sucChua: 40, tinhTrang: 'SanSang' },
        })).status,
        201
      );
      assert.equal((await apiRequest('/api/academic/rooms/P_TMP01', { method: 'PUT', token: tokens.PDT01, body: { sucChua: 45 } })).status, 200);

      // Schedules CRUD + conflicts
      assert.equal((await apiRequest('/api/academic/schedules', { token: tokens.PDT01 })).status, 200);
      // 1. Room conflict with LH_261_02 (P_A101, thu 2, tiet 1-4, 2026-09-07..2026-12-28)
      assert.equal(
        (await apiRequest('/api/academic/schedules', {
          method: 'POST',
          token: tokens.PDT01,
          body: {
            maLichHoc: 'LH_TMP_ROOMCONF',
            maLopHocPhan: 'LHP_261_CS301_01',
            maPhongHoc: 'P_A101',
            thu: 2,
            tietBatDau: 2,
            tietKetThuc: 3,
            ngayBatDau: '2026-09-14',
            ngayKetThuc: '2026-12-01',
          },
        })).status,
        409
      );
      // 2. Section self-conflict with LH_261_05 (LHP_261_CS301_01, thu 5, tiet 4-6)
      assert.equal(
        (await apiRequest('/api/academic/schedules', {
          method: 'POST',
          token: tokens.PDT01,
          body: {
            maLichHoc: 'LH_TMP_SECCONF',
            maLopHocPhan: 'LHP_261_CS301_01',
            maPhongHoc: 'P_TMP01',
            thu: 5,
            tietBatDau: 5,
            tietKetThuc: 6,
            ngayBatDau: '2026-09-14',
            ngayKetThuc: '2026-12-01',
          },
        })).status,
        409
      );
      // 3. Lecturer conflict (LHP_TMP_01 has GV001, who teaches LHP_261_CS201_01 at thu 2 tiet 1-4 in P_A101)
      assert.equal(
        (await apiRequest('/api/academic/schedules', {
          method: 'POST',
          token: tokens.PDT01,
          body: {
            maLichHoc: 'LH_TMP_GVCONF',
            maLopHocPhan: 'LHP_TMP_01',
            maPhongHoc: 'P_TMP01',
            thu: 2,
            tietBatDau: 3,
            tietKetThuc: 5,
            ngayBatDau: '2026-09-14',
            ngayKetThuc: '2026-12-01',
          },
        })).status,
        409
      );
      // Valid schedule create, update, delete
      assert.equal(
        (await apiRequest('/api/academic/schedules', {
          method: 'POST',
          token: tokens.PDT01,
          body: {
            maLichHoc: 'LH_TMP_01',
            maLopHocPhan: 'LHP_TMP_01',
            maPhongHoc: 'P_TMP01',
            thu: 7,
            tietBatDau: 1,
            tietKetThuc: 3,
            ngayBatDau: '2026-09-12',
            ngayKetThuc: '2026-12-26',
          },
        })).status,
        201
      );
      assert.equal((await apiRequest('/api/academic/schedules/LH_TMP_01', { method: 'PUT', token: tokens.PDT01, body: { tietKetThuc: 4 } })).status, 200);
      assert.equal((await apiRequest('/api/academic/schedules/LH_TMP_01', { method: 'DELETE', token: tokens.PDT01 })).status, 200);
      assert.equal((await apiRequest('/api/academic/rooms/P_TMP01', { method: 'DELETE', token: tokens.PDT01 })).status, 200);
      assert.equal((await apiRequest('/api/academic/sections/LHP_TMP_01', { method: 'DELETE', token: tokens.PDT01 })).status, 200);
      assert.equal((await apiRequest('/api/academic/offerings/HP_TMP_01', { method: 'DELETE', token: tokens.PDT01 })).status, 200);
    });

    await runTest('Academic Exams & Proctors (strict HH:MM, daCongBo, room overlap, proctor overlap, proctor conflict on reschedule)', async () => {
      assert.equal((await apiRequest('/api/academic/exams', { token: tokens.PDT01 })).status, 200);

      // Invalid gioBatDau -> 400
      for (const badTime of ['8:00', '24:00', '08:60', '08:00:00', 'abc']) {
        const res = await apiRequest('/api/academic/exams', {
          method: 'POST',
          token: tokens.PDT01,
          body: {
            maLichThi: 'LT_TMP_BAD',
            maHocPhan: 'HP_261_CS102',
            maPhongHoc: 'P_B201',
            ngayThi: '2027-01-16',
            gioBatDau: badTime,
            thoiLuong: 90,
            hinhThucThi: 'Tự luận',
            daCongBo: 0,
          },
        });
        assert.equal(res.status, 400, `gioBatDau=${badTime} expected 400, got ${res.status}`);
      }

      // Room exam overlap with LT_261_CS201 (P_A101, 2027-01-08, 08:00..09:30) -> 409
      const roomOverlap = await apiRequest('/api/academic/exams', {
        method: 'POST',
        token: tokens.PDT01,
        body: {
          maLichThi: 'LT_TMP_OVERLAP',
          maHocPhan: 'HP_261_CS102',
          maPhongHoc: 'P_A101',
          ngayThi: '2027-01-08',
          gioBatDau: '09:00',
          thoiLuong: 60,
          hinhThucThi: 'Tự luận',
        },
      });
      assert.equal(roomOverlap.status, 409);

      // Valid exam on same day (2027-01-08, 13:30..15:00 in P_B201)
      const createEx = await apiRequest('/api/academic/exams', {
        method: 'POST',
        token: tokens.PDT01,
        body: {
          maLichThi: 'LT_TMP_01',
          maHocPhan: 'HP_261_CS102',
          maPhongHoc: 'P_B201',
          ngayThi: '2027-01-08',
          gioBatDau: '13:30',
          thoiLuong: 90,
          hinhThucThi: 'Thực hành',
          daCongBo: 0,
        },
      });
      assert.equal(createEx.status, 201, createEx.text);

      // Publish/unpublish LT_261_CS301 and verify SV02 exam-schedule visibility
      assert.equal((await apiRequest('/api/academic/exams/LT_261_CS301/publish', { method: 'PATCH', token: tokens.PDT01, body: { daCongBo: 1 } })).status, 200);
      const sv2ExPub = await apiRequest('/api/student/exam-schedule', { token: tokens.SV02 });
      assert.ok(sv2ExPub.json.examSchedule.some((e) => e.maLichThi === 'LT_261_CS301'));
      assert.equal((await apiRequest('/api/academic/exams/LT_261_CS301/publish', { method: 'PATCH', token: tokens.PDT01, body: { daCongBo: 0 } })).status, 200);

      // Proctors: overlap check on LT_261_CS201 (GV001 is assigned at 2027-01-08 08:00..09:30)
      assert.equal((await apiRequest('/api/academic/exam-proctors', { token: tokens.PDT01 })).status, 200);
      // Duplicate assignment -> 409
      assert.equal(
        (await apiRequest('/api/academic/exam-proctors', {
          method: 'POST',
          token: tokens.PDT01,
          body: { maLichThi: 'LT_261_CS201', maGiangVien: 'GV001', nhiemVu: 'Cán bộ coi thi 1' },
        })).status,
        409
      );
      // Assign GV001 to LT_TMP_01 (2027-01-08 13:30..15:00) -> 201
      const assignOk = await apiRequest('/api/academic/exam-proctors', {
        method: 'POST',
        token: tokens.PDT01,
        body: { maLichThi: 'LT_TMP_01', maGiangVien: 'GV001', nhiemVu: 'Cán bộ coi thi 1' },
      });
      assert.equal(assignOk.status, 201, assignOk.text);
      const tmpPcId = assignOk.json?.proctor?.maPhanCong;
      assert.ok(tmpPcId);

      // Rescheduling LT_TMP_01 to 08:30 (overlapping GV001's LT_261_CS201) -> MUST return 409
      const rescheduleConflict = await apiRequest('/api/academic/exams/LT_TMP_01', {
        method: 'PUT',
        token: tokens.PDT01,
        body: { gioBatDau: '08:30' },
      });
      assert.equal(rescheduleConflict.status, 409);

      // Cannot delete exam with proctor assigned -> 409; delete proctor then exam -> 200
      assert.equal((await apiRequest('/api/academic/exams/LT_TMP_01', { method: 'DELETE', token: tokens.PDT01 })).status, 409);
      assert.equal((await apiRequest(`/api/academic/exam-proctors/${tmpPcId}`, { method: 'DELETE', token: tokens.PDT01 })).status, 200);
      assert.equal((await apiRequest('/api/academic/exams/LT_TMP_01', { method: 'DELETE', token: tokens.PDT01 })).status, 200);
    });

    await runTest('Academic read-only grades (NO grade mutation routes), reports, and DaoTao-only notifications (403 on HocPhi/CaNhan)', async () => {
      const svGrades = await apiRequest('/api/academic/students/SV20230145/grades', { token: tokens.PDT01 });
      assert.equal(svGrades.status, 200);
      assert.equal(svGrades.json?.maSinhVien, 'SV20230145');
      assert.equal((await apiRequest('/api/academic/students/SV_MISSING/grades', { token: tokens.PDT01 })).status, 404);

      // Ensure NO grade mutation endpoints exist on /api/academic
      const forbiddenGradeMutations = [
        { method: 'POST', path: '/api/academic/grades' },
        { method: 'PUT', path: '/api/academic/grades' },
        { method: 'POST', path: '/api/academic/students/SV20230145/grades' },
        { method: 'PUT', path: '/api/academic/students/SV20230145/grades' },
        { method: 'POST', path: '/api/academic/classes/LHP_261_CS201_01/grades' },
        { method: 'POST', path: '/api/lecturer/classes/LHP_261_CS201_01/grades' },
      ];
      for (const probe of forbiddenGradeMutations) {
        const res = await apiRequest(probe.path, { method: probe.method, token: tokens.PDT01, body: {} });
        assert.ok([403, 404].includes(res.status), `Academic grade mutation ${probe.method} ${probe.path} got ${res.status}`);
      }

      const rep = await apiRequest('/api/academic/reports?maHocKy=HK1_2026_2027', { token: tokens.PDT01 });
      assert.equal(rep.status, 200);

      // Notifications: DaoTao allowed, HocPhi/CaNhan rejected 403
      const notifList = await apiRequest('/api/academic/notifications', { token: tokens.PDT01 });
      assert.equal(notifList.status, 200);
      assert.ok(notifList.json.notifications.every((n) => n.linhVuc === 'DaoTao'));

      assert.equal(
        (await apiRequest('/api/academic/notifications', {
          method: 'POST',
          token: tokens.PDT01,
          body: { tieuDe: 'Sai lĩnh vực', noiDung: 'Test', linhVuc: 'HocPhi' },
        })).status,
        403
      );
      assert.equal(
        (await apiRequest('/api/academic/notifications', {
          method: 'POST',
          token: tokens.PDT01,
          body: { tieuDe: 'Sai lĩnh vực', noiDung: 'Test', linhVuc: 'CaNhan' },
        })).status,
        403
      );
      assert.equal((await apiRequest('/api/academic/notifications/TB_02', { method: 'PUT', token: tokens.PDT01, body: { tieuDe: 'Hack' } })).status, 403);
      assert.equal((await apiRequest('/api/academic/notifications/TB_03', { method: 'DELETE', token: tokens.PDT01 })).status, 403);

      const createTb = await apiRequest('/api/academic/notifications', {
        method: 'POST',
        token: tokens.PDT01,
        body: { tieuDe: 'Thông báo ĐT mới', noiDung: 'Nội dung ĐT', linhVuc: 'DaoTao' },
      });
      assert.equal(createTb.status, 201);
      const tbId = createTb.json?.notification?.maThongBao;
      assert.ok(tbId);
      assert.equal((await apiRequest(`/api/academic/notifications/${tbId}`, { method: 'PUT', token: tokens.PDT01, body: { linhVuc: 'HocPhi' } })).status, 403);
      assert.equal((await apiRequest(`/api/academic/notifications/${tbId}`, { method: 'PUT', token: tokens.PDT01, body: { tieuDe: 'Đã sửa ĐT' } })).status, 200);
      assert.equal((await apiRequest(`/api/academic/notifications/${tbId}`, { method: 'DELETE', token: tokens.PDT01 })).status, 200);
    });

    await runTest('Academic Sequence 02A & 02B: special-registrations lookup, enroll (tuChoi, DangKyBoSung, EpCung outside window + prereq/full/conflict blocks, DaHuy reactivation), cancel (reject inside HuyDangKy, succeed past HuyDangKy), logs + CaNhan THONGBAO on every branch', async () => {
      // Lookup
      const lookup = await apiRequest('/api/academic/special-registrations/student/SV20230145', { token: tokens.PDT01 });
      assert.equal(lookup.status, 200);
      assert.equal((await apiRequest('/api/academic/special-registrations/student/SV_MISSING', { token: tokens.PDT01 })).status, 404);

      const countLogsAndNotifs = () => {
        const ro = openDbReadOnly();
        try {
          return {
            maxLog: getLatestLogId(ro),
            notifCount: getPersonalNotifsFor(ro, 'TK_SV01').length,
          };
        } finally {
          ro.close();
        }
      };

      const assertLogAndPersonalNotifAdded = (before, label) => {
        const ro = openDbReadOnly();
        try {
          const newLogs = getLogsSince(ro, before.maxLog);
          const notifs = getPersonalNotifsFor(ro, 'TK_SV01');
          assert.ok(newLogs.length >= 1, `${label}: expected NHATKYHETHONG entry`);
          assert.ok(notifs.length > before.notifCount, `${label}: expected new CaNhan THONGBAO for TK_SV01`);
        } finally {
          ro.close();
        }
      };

      // 1. Sequence 02A: tuChoiNguyenVong = true -> 200 + log + CaNhan THONGBAO
      let snap = countLogsAndNotifs();
      const rejectEnroll = await apiRequest('/api/academic/special-registrations/enroll', {
        method: 'POST',
        token: tokens.PDT01,
        body: {
          maSinhVien: 'SV20230145',
          maLopHocPhan: 'LHP_261_CS102_01',
          lyDoXuLy: 'Hồ sơ chưa hợp lệ',
          tuChoiNguyenVong: true,
        },
      });
      assert.equal(rejectEnroll.status, 200);
      assert.equal(rejectEnroll.json?.rejected, true);
      assertLogAndPersonalNotifAdded(snap, '02A tuChoiNguyenVong');

      // 2. Close DangKyHocPhan window -> DangKyBoSung blocked (400 + log + THONGBAO)
      await setDeadline('HK1_2026_2027', 'DangKyHocPhan', '2026-08-20T00:00:00', '2026-09-01T23:59:59');
      snap = countLogsAndNotifs();
      const boSungBlocked = await apiRequest('/api/academic/special-registrations/enroll', {
        method: 'POST',
        token: tokens.PDT01,
        body: {
          maSinhVien: 'SV20230145',
          maLopHocPhan: 'LHP_261_CS102_01',
          hinhThuc: 'DangKyBoSung',
          lyDoXuLy: 'Xin bổ sung ngoài hạn',
        },
      });
      assert.equal(boSungBlocked.status, 400);
      assertLogAndPersonalNotifAdded(snap, '02A DangKyBoSung outside window');

      // 3. EpCung outside window is STILL blocked by prerequisite (create CS401 requiring CS301 so SV20230145 definitely lacks it)
      assert.equal((await apiRequest('/api/academic/courses', { method: 'POST', token: tokens.PDT01, body: { maMonHoc: 'CS401', tenMonHoc: 'Môn Nâng Cao' } })).status, 201);
      assert.equal((await apiRequest('/api/academic/courses/CS401/prerequisites', { method: 'POST', token: tokens.PDT01, body: { maMonTienQuyet: 'CS301' } })).status, 201);
      assert.equal((await apiRequest('/api/academic/offerings', { method: 'POST', token: tokens.PDT01, body: { maHocPhan: 'HP_261_CS401', maMonHoc: 'CS401', maHocKy: 'HK1_2026_2027', soTinChi: 3, trangThai: 'DangMo' } })).status, 201);
      assert.equal((await apiRequest('/api/academic/sections', { method: 'POST', token: tokens.PDT01, body: { maLopHocPhan: 'LHP_261_CS401_01', maHocPhan: 'HP_261_CS401', maGiangVien: 'GV003', siSoToiDa: 20, trangThai: 'DangMo' } })).status, 201);

      snap = countLogsAndNotifs();
      const epCungPrereq = await apiRequest('/api/academic/special-registrations/enroll', {
        method: 'POST',
        token: tokens.PDT01,
        body: {
          maSinhVien: 'SV20230145',
          maLopHocPhan: 'LHP_261_CS401_01',
          hinhThuc: 'EpCung',
          lyDoXuLy: 'Thử ép cứng thiếu tiên quyết',
        },
      });
      assert.equal(epCungPrereq.status, 400);
      assertLogAndPersonalNotifAdded(snap, '02A EpCung missing prereq');

      assert.equal((await apiRequest('/api/academic/sections/LHP_261_CS401_01', { method: 'DELETE', token: tokens.PDT01 })).status, 200);
      assert.equal((await apiRequest('/api/academic/offerings/HP_261_CS401', { method: 'DELETE', token: tokens.PDT01 })).status, 200);
      assert.equal((await apiRequest('/api/academic/courses/CS401/prerequisites/CS301', { method: 'DELETE', token: tokens.PDT01 })).status, 200);
      assert.equal((await apiRequest('/api/academic/courses/CS401', { method: 'DELETE', token: tokens.PDT01 })).status, 200);

      // 4. EpCung outside window is STILL blocked by full capacity (SV02 -> LHP_261_CS201_01 50/50)
      let sv2NotifsBefore;
      {
        const ro = openDbReadOnly();
        try {
          sv2NotifsBefore = getPersonalNotifsFor(ro, 'TK_SV02').length;
        } finally {
          ro.close();
        }
      }
      const epCungFull = await apiRequest('/api/academic/special-registrations/enroll', {
        method: 'POST',
        token: tokens.PDT01,
        body: {
          maSinhVien: 'SV20230146',
          maLopHocPhan: 'LHP_261_CS201_01',
          hinhThuc: 'EpCung',
          lyDoXuLy: 'Thử ép cứng lớp đầy',
        },
      });
      assert.equal(epCungFull.status, 409);
      {
        const ro = openDbReadOnly();
        try {
          assert.ok(getPersonalNotifsFor(ro, 'TK_SV02').length > sv2NotifsBefore);
        } finally {
          ro.close();
        }
      }

      // 5. EpCung outside window is STILL blocked by schedule conflict
      await apiRequest('/api/academic/sections', {
        method: 'POST',
        token: tokens.PDT01,
        body: { maLopHocPhan: 'LHP_261_MA101_EC', maHocPhan: 'HP_261_MA101', maGiangVien: 'GV003', siSoToiDa: 20, trangThai: 'DangMo' },
      });
      await apiRequest('/api/academic/schedules', {
        method: 'POST',
        token: tokens.PDT01,
        body: { maLichHoc: 'LH_261_EC', maLopHocPhan: 'LHP_261_MA101_EC', maPhongHoc: 'P_B201', thu: 2, tietBatDau: 2, tietKetThuc: 3, ngayBatDau: '2026-09-07', ngayKetThuc: '2026-12-28' },
      });
      snap = countLogsAndNotifs();
      const epCungConflict = await apiRequest('/api/academic/special-registrations/enroll', {
        method: 'POST',
        token: tokens.PDT01,
        body: {
          maSinhVien: 'SV20230145',
          maLopHocPhan: 'LHP_261_MA101_EC',
          hinhThuc: 'EpCung',
          lyDoXuLy: 'Thử ép cứng trùng lịch',
        },
      });
      assert.equal(epCungConflict.status, 409);
      assertLogAndPersonalNotifAdded(snap, '02A EpCung schedule conflict');
      await apiRequest('/api/academic/schedules/LH_261_EC', { method: 'DELETE', token: tokens.PDT01 });
      await apiRequest('/api/academic/sections/LHP_261_MA101_EC', { method: 'DELETE', token: tokens.PDT01 });

      // 6. EpCung ALLOWED outside DangKyHocPhan window & reactivates DaHuy row (SV20230145 + LHP_261_CS102_01)
      snap = countLogsAndNotifs();
      const epCungOk = await apiRequest('/api/academic/special-registrations/enroll', {
        method: 'POST',
        token: tokens.PDT01,
        body: {
          maSinhVien: 'SV20230145',
          maLopHocPhan: 'LHP_261_CS102_01',
          hinhThuc: 'EpCung',
          lyDoXuLy: 'Ép cứng ngoài hạn theo đơn SV',
        },
      });
      assert.equal(epCungOk.status, 200, epCungOk.text);
      assertLogAndPersonalNotifAdded(snap, '02A EpCung success');
      {
        const ro = openDbReadOnly();
        try {
          const dk = ro.prepare("SELECT * FROM DANGKY WHERE maSinhVien = 'SV20230145' AND maLopHocPhan = 'LHP_261_CS102_01'").get();
          assert.equal(dk.trangThai, 'ConHieuLuc');
          assert.equal(dk.hinhThuc, 'EpCung');
          assert.equal(dk.maNhanVienXuLy, 'NV_PDT01');
          const lhp = ro.prepare("SELECT siSoHienTai FROM LOPHOCPHAN WHERE maLopHocPhan = 'LHP_261_CS102_01'").get();
          assert.equal(lhp.siSoHienTai, 13);
        } finally {
          ro.close();
        }
      }

      // Restore DangKyHocPhan window
      await setDeadline('HK1_2026_2027', 'DangKyHocPhan', '2026-08-20T00:00:00', '2027-01-25T23:59:59');

      // Sequence 02B: Cancel
      // 1. tuChoiNguyenVong = true
      snap = countLogsAndNotifs();
      const rejectCancel = await apiRequest('/api/academic/special-registrations/cancel', {
        method: 'POST',
        token: tokens.PDT01,
        body: {
          maSinhVien: 'SV20230145',
          maLopHocPhan: 'LHP_261_CS102_01',
          lyDoXuLy: 'Không đủ căn cứ hủy',
          tuChoiNguyenVong: true,
        },
      });
      assert.equal(rejectCancel.status, 200);
      assert.equal(rejectCancel.json?.rejected, true);
      assertLogAndPersonalNotifAdded(snap, '02B tuChoiNguyenVong');

      // 2. Rejected when STILL inside HuyDangKy window -> exact message
      snap = countLogsAndNotifs();
      const insideWindowCancel = await apiRequest('/api/academic/special-registrations/cancel', {
        method: 'POST',
        token: tokens.PDT01,
        body: {
          maSinhVien: 'SV20230145',
          maLopHocPhan: 'LHP_261_CS102_01',
          lyDoXuLy: 'Xin hủy',
        },
      });
      assert.equal(insideWindowCancel.status, 400);
      assert.equal(insideWindowCancel.json?.message, 'Còn trong thời hạn, hướng dẫn sinh viên tự hủy');
      assertLogAndPersonalNotifAdded(snap, '02B rejected inside HuyDangKy window');

      // 3. Past HuyDangKy window -> succeeds + DaHuy + siSo 13 -> 12 + log + THONGBAO
      await setDeadline('HK1_2026_2027', 'HuyDangKy', '2026-08-25T00:00:00', '2026-09-01T23:59:59');
      snap = countLogsAndNotifs();
      const outWindowCancel = await apiRequest('/api/academic/special-registrations/cancel', {
        method: 'POST',
        token: tokens.PDT01,
        body: {
          maSinhVien: 'SV20230145',
          maLopHocPhan: 'LHP_261_CS102_01',
          lyDoXuLy: 'Hủy ngoài hạn do bệnh án',
        },
      });
      assert.equal(outWindowCancel.status, 200, outWindowCancel.text);
      assertLogAndPersonalNotifAdded(snap, '02B out-of-window cancel success');
      {
        const ro = openDbReadOnly();
        try {
          const dk = ro.prepare("SELECT * FROM DANGKY WHERE maSinhVien = 'SV20230145' AND maLopHocPhan = 'LHP_261_CS102_01'").get();
          assert.equal(dk.trangThai, 'DaHuy');
          assert.equal(dk.lyDoXuLy, 'Hủy ngoài hạn do bệnh án');
          assert.equal(dk.maNhanVienXuLy, 'NV_PDT01');
          const lhp = ro.prepare("SELECT siSoHienTai FROM LOPHOCPHAN WHERE maLopHocPhan = 'LHP_261_CS102_01'").get();
          assert.equal(lhp.siSoHienTai, 12);
        } finally {
          ro.close();
        }
      }

      await setDeadline('HK1_2026_2027', 'HuyDangKy', '2026-08-25T00:00:00', '2027-01-25T23:59:59');
    });

    // =========================================================================
    // 5. FINANCE ROUTES (/api/finance)
    // =========================================================================
    await runTest('Finance CRUD: HOCPHI, KHOANTHU (auto-calc from HOCPHI, 0-credit 400, misc NULL, DaDong guards), debts, stats, and HocPhi-only notifications (403 on DaoTao/CaNhan)', async () => {
      // HOCPHI CRUD
      assert.equal((await apiRequest('/api/finance/tuition-rates', { token: tokens.PTC01 })).status, 200);
      assert.equal(
        (await apiRequest('/api/finance/tuition-rates', {
          method: 'POST',
          token: tokens.PTC01,
          body: { maHocPhi: 'HP_FEE_BAD', tenHocPhi: 'Bad', donGiaTinChi: '', ngayApDung: '2026-09-01', hanNop: '2026-12-30' },
        })).status,
        400
      );
      assert.equal(
        (await apiRequest('/api/finance/tuition-rates', {
          method: 'POST',
          token: tokens.PTC01,
          body: { maHocPhi: 'HP_FEE_TMP', tenHocPhi: 'Biểu phí Test', donGiaTinChi: 750000, ngayApDung: '2026-09-01', hanNop: '2026-12-30' },
        })).status,
        201
      );
      assert.equal((await apiRequest('/api/finance/tuition-rates/HP_FEE_TMP', { method: 'PUT', token: tokens.PTC01, body: { donGiaTinChi: 800000 } })).status, 200);
      assert.equal((await apiRequest('/api/finance/tuition-rates/HP_FEE_252', { method: 'DELETE', token: tokens.PTC01 })).status, 409);
      assert.equal((await apiRequest('/api/finance/tuition-rates/HP_FEE_TMP', { method: 'DELETE', token: tokens.PTC01 })).status, 200);

      // KHOANTHU CRUD
      assert.equal((await apiRequest('/api/finance/invoices', { token: tokens.PTC01 })).status, 200);
      // Auto-calc from HOCPHI for SV20230146 (6 credits * 700,000 = 4,200,000)
      const autoCalcOk = await apiRequest('/api/finance/invoices', {
        method: 'POST',
        token: tokens.PTC01,
        body: {
          maKhoanThu: 'KT_TMP_AUTO',
          maSinhVien: 'SV20230146',
          maHocPhi: 'HP_FEE_261',
          noiDung: 'Học phí test tự tính',
        },
      });
      assert.equal(autoCalcOk.status, 201, autoCalcOk.text);
      assert.equal(autoCalcOk.json?.invoice?.soTienPhaiThu, 4200000);

      // Auto-calc on 0-credit student SV20230201 -> 400
      const autoCalcZero = await apiRequest('/api/finance/invoices', {
        method: 'POST',
        token: tokens.PTC01,
        body: {
          maKhoanThu: 'KT_TMP_ZERO',
          maSinhVien: 'SV20230201',
          maHocPhi: 'HP_FEE_261',
          noiDung: 'Học phí 0 tín chỉ',
        },
      });
      assert.equal(autoCalcZero.status, 400);

      // Misc invoice (maHocPhi = null)
      const miscInv = await apiRequest('/api/finance/invoices', {
        method: 'POST',
        token: tokens.PTC01,
        body: {
          maKhoanThu: 'KT_TMP_MISC',
          maSinhVien: 'SV20230146',
          maHocPhi: null,
          noiDung: 'Lệ phí cấp bảng điểm',
          soTienPhaiThu: 50000,
          hanNop: '2026-12-25',
        },
      });
      assert.equal(miscInv.status, 201, miscInv.text);
      assert.equal(miscInv.json?.invoice?.maHocPhi, null);

      // Cannot manually set trangThai = 'DaDong' -> 400; cannot edit/delete DaDong (KT_01) -> 409
      assert.equal(
        (await apiRequest('/api/finance/invoices/KT_TMP_MISC', {
          method: 'PUT',
          token: tokens.PTC01,
          body: { trangThai: 'DaDong' },
        })).status,
        400
      );
      assert.equal(
        (await apiRequest('/api/finance/invoices/KT_01', {
          method: 'PUT',
          token: tokens.PTC01,
          body: { noiDung: 'Sửa khoản đã đóng' },
        })).status,
        409
      );
      assert.equal((await apiRequest('/api/finance/invoices/KT_01', { method: 'DELETE', token: tokens.PTC01 })).status, 409);

      assert.equal((await apiRequest('/api/finance/invoices/KT_TMP_MISC', { method: 'PUT', token: tokens.PTC01, body: { soTienPhaiThu: 60000 } })).status, 200);
      assert.equal((await apiRequest('/api/finance/invoices/KT_TMP_MISC', { method: 'DELETE', token: tokens.PTC01 })).status, 200);
      assert.equal((await apiRequest('/api/finance/invoices/KT_TMP_AUTO', { method: 'DELETE', token: tokens.PTC01 })).status, 200);

      // Debts & Stats
      const debts = await apiRequest('/api/finance/debts?quaHan=true', { token: tokens.PTC01 });
      assert.equal(debts.status, 200);
      assert.ok(debts.json.debts.some((d) => d.maKhoanThu === 'KT_03'));

      const stats = await apiRequest('/api/finance/stats', { token: tokens.PTC01 });
      assert.equal(stats.status, 200);

      // Notifications: HocPhi allowed, DaoTao/CaNhan rejected 403
      const notifList = await apiRequest('/api/finance/notifications', { token: tokens.PTC01 });
      assert.equal(notifList.status, 200);
      assert.ok(notifList.json.notifications.every((n) => n.linhVuc === 'HocPhi'));

      assert.equal(
        (await apiRequest('/api/finance/notifications', {
          method: 'POST',
          token: tokens.PTC01,
          body: { tieuDe: 'Sai lĩnh vực', noiDung: 'Test', linhVuc: 'DaoTao' },
        })).status,
        403
      );
      assert.equal((await apiRequest('/api/finance/notifications/TB_01', { method: 'PUT', token: tokens.PTC01, body: { tieuDe: 'Hack' } })).status, 403);
      assert.equal((await apiRequest('/api/finance/notifications/TB_03', { method: 'DELETE', token: tokens.PTC01 })).status, 403);

      const createTb = await apiRequest('/api/finance/notifications', {
        method: 'POST',
        token: tokens.PTC01,
        body: { tieuDe: 'Thông báo HP mới', noiDung: 'Nội dung HP', linhVuc: 'HocPhi' },
      });
      assert.equal(createTb.status, 201);
      const tbId = createTb.json?.notification?.maThongBao;
      assert.ok(tbId);
      assert.equal((await apiRequest(`/api/finance/notifications/${tbId}`, { method: 'PUT', token: tokens.PTC01, body: { linhVuc: 'DaoTao' } })).status, 403);
      assert.equal((await apiRequest(`/api/finance/notifications/${tbId}`, { method: 'PUT', token: tokens.PTC01, body: { tieuDe: 'Đã sửa HP' } })).status, 200);
      assert.equal((await apiRequest(`/api/finance/notifications/${tbId}`, { method: 'DELETE', token: tokens.PTC01 })).status, 200);
    });

    await runTest('Finance Sequence 04A: GET /payments/student/:maSinhVien (auto-overdue ConNo) & POST /payments (DaDong 409, duplicate maChungTu 409, invalid amount 400, atomic 1-tx THANHTOAN + KHOANTHU.DaDong + log)', async () => {
      assert.equal((await apiRequest('/api/finance/payments/student/SV_MISSING', { token: tokens.PTC01 })).status, 404);

      const svPayLookup = await apiRequest('/api/finance/payments/student/SV20230145', { token: tokens.PTC01 });
      assert.equal(svPayLookup.status, 200);
      assert.equal(svPayLookup.json?.sinhVien?.maSinhVien, 'SV20230145');

      // Already DaDong (KT_01) -> 409
      const paidRes = await apiRequest('/api/finance/payments', {
        method: 'POST',
        token: tokens.PTC01,
        body: { maKhoanThu: 'KT_01', maChungTu: 'CT-2026-9991', soTienNop: 5850000 },
      });
      assert.equal(paidRes.status, 409);

      // Duplicate maChungTu ('CT-2026-0001') -> 409
      const dupCtRes = await apiRequest('/api/finance/payments', {
        method: 'POST',
        token: tokens.PTC01,
        body: { maKhoanThu: 'KT_03', maChungTu: 'CT-2026-0001', soTienNop: 1200000 },
      });
      assert.equal(dupCtRes.status, 409);

      // Invalid amounts (<=0, "", null, boolean, mismatch) -> 400
      for (const badAmt of [0, -100, '', null, true, 1199999]) {
        const res = await apiRequest('/api/finance/payments', {
          method: 'POST',
          token: tokens.PTC01,
          body: { maKhoanThu: 'KT_03', maChungTu: 'CT-2026-9992', soTienNop: badAmt },
        });
        assert.equal(res.status, 400, `soTienNop=${JSON.stringify(badAmt)} expected 400, got ${res.status}`);
      }

      // Valid payment on KT_03 (1,200,000) -> 201 + THANHTOAN + KHOANTHU='DaDong' + NHATKYHETHONG
      let sinceId;
      {
        const ro = openDbReadOnly();
        try {
          sinceId = getLatestLogId(ro);
        } finally {
          ro.close();
        }
      }

      const payOk = await apiRequest('/api/finance/payments', {
        method: 'POST',
        token: tokens.PTC01,
        body: { maKhoanThu: 'KT_03', maChungTu: 'CT-2026-0099', soTienNop: 1200000 },
      });
      assert.equal(payOk.status, 201, payOk.text);
      assert.equal(payOk.json?.khoanThu?.trangThai, 'DaDong');
      assert.equal(payOk.json?.thanhToan?.maChungTu, 'CT-2026-0099');

      const roDb = openDbReadOnly();
      try {
        const kt03 = roDb.prepare("SELECT trangThai FROM KHOANTHU WHERE maKhoanThu = 'KT_03'").get();
        assert.equal(kt03.trangThai, 'DaDong');
        const tt = roDb.prepare("SELECT * FROM THANHTOAN WHERE maKhoanThu = 'KT_03'").get();
        assert.equal(tt.maChungTu, 'CT-2026-0099');
        assert.equal(tt.soTienNop, 1200000);
        assert.equal(tt.maNhanVienCapNhat, 'NV_PTC01');
        const logs = getLogsSince(roDb, sinceId);
        assert.ok(logs.some((l) => l.doiTuong === 'KT_03' && l.maNguoiThucHien === 'TK_PTC01'));
      } finally {
        roDb.close();
      }

      const allPayments = await apiRequest('/api/finance/payments', { token: tokens.PTC01 });
      assert.equal(allPayments.status, 200);
      assert.ok(allPayments.json.payments.some((p) => p.maChungTu === 'CT-2026-0099'));
    });

    console.log(`\nALL ${passedCount} PHASE 3 ACCEPTANCE TESTS PASSED!`);
  } finally {
    await stopServer(serverProc);
    restoreSnapshot(snapshotPath);

    const postDb = new Database(DB_PATH, { readonly: true, fileMustExist: true });
    try {
      assertBaselineSeedState(postDb, 'Post-restore verification');
    } finally {
      postDb.close();
    }
    removeWalAndShm();

    fs.rmSync(tempWorkDir, { recursive: true, force: true });
    console.log('Restored uniportal.db to exact baseline state and verified counts.');
  }
}

main().catch((err) => {
  console.error('TEST RUN FAILED:', err);
  process.exitCode = 1;
});
