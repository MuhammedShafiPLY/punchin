const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');

const { app, ensureDatabase } = require('../app');
const User = require('../models/User');
const Employee = require('../models/Employee');
const Attendance = require('../models/Attendance');
const CorrectionRequest = require('../models/CorrectionRequest');
const AuditLog = require('../models/AuditLog');
const SyncLog = require('../models/SyncLog');

const TEST_TAG = '__test_rbac_v3';

function extractCookie(setCookieHeaders) {
  if (!setCookieHeaders) return '';
  const arr = Array.isArray(setCookieHeaders) ? setCookieHeaders : [setCookieHeaders];
  return arr
    .map((h) => String(h).split(';')[0])
    .filter(Boolean)
    .join('; ');
}

async function jsonReq(baseUrl, path, { method = 'GET', body, cookie, headers: extraHeaders = {} } = {}) {
  const headers = { 'Content-Type': 'application/json', ...extraHeaders };
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch (_) {
    data = { raw: text };
  }
  const setCookie = res.headers.getSetCookie
    ? res.headers.getSetCookie()
    : res.headers.get('set-cookie');
  return { status: res.status, data, cookie: extractCookie(setCookie) };
}

test('Express API Security, RBAC, Staff Isolation & Manual Override Preservation', async (t) => {
  const dbRes = await ensureDatabase();
  assert.equal(
    dbRes.connected,
    true,
    `Database connection required for integration suite: ${dbRes.error || 'unknown error'}`
  );

  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  const createdEmpIds = ['ZYN-TEST-901', 'ZYN-TEST-902'];
  const createdEmails = [
    `${TEST_TAG}_admin@zaynlo.local`,
    `${TEST_TAG}_mgr@zaynlo.local`,
    `${TEST_TAG}_staff1@zaynlo.local`,
    `${TEST_TAG}_staff2@zaynlo.local`,
  ];
  const createdPhones = ['919999900901', '919999900902'];
  let testAttId = null;

  try {
    // Cleanup any stale artifacts from interrupted previous runs
    await User.deleteMany({ email: { $in: createdEmails } });
    await Employee.deleteMany({ empId: { $in: createdEmpIds } });
    await Attendance.deleteMany({ empId: { $in: createdEmpIds } });

    const pwdHash = await bcrypt.hash('TempPass#2026!', 10);

    const emp1 = await Employee.create({
      empId: 'ZYN-TEST-901',
      name: 'RBAC Test Staff One',
      phoneNumber: '919999900901',
      whatsappNumber: '919999900901',
      email: `${TEST_TAG}_staff1@zaynlo.local`,
      department: 'Engineering',
      designation: 'QA Engineer',
      status: 'Active',
    });

    const emp2 = await Employee.create({
      empId: 'ZYN-TEST-902',
      name: 'RBAC Test Staff Two',
      phoneNumber: '919999900902',
      whatsappNumber: '919999900902',
      email: `${TEST_TAG}_staff2@zaynlo.local`,
      department: 'Design',
      designation: 'Designer',
      status: 'Active',
    });

    await User.create({
      name: 'Test Super Admin',
      email: `${TEST_TAG}_admin@zaynlo.local`,
      passwordHash: pwdHash,
      role: 'super_admin',
      status: 'Active',
      mustChangePassword: false,
    });

    await User.create({
      name: 'Test Manager',
      email: `${TEST_TAG}_mgr@zaynlo.local`,
      passwordHash: pwdHash,
      role: 'manager',
      department: 'Engineering',
      status: 'Active',
      mustChangePassword: false,
    });

    await User.create({
      name: emp1.name,
      email: `${TEST_TAG}_staff1@zaynlo.local`,
      passwordHash: pwdHash,
      role: 'staff',
      employeeId: emp1._id,
      empId: emp1.empId,
      phoneNumber: emp1.phoneNumber,
      status: 'Active',
      mustChangePassword: true, // test forced password change flow!
    });

    const testAtt = await Attendance.create({
      employeeId: emp1._id,
      empId: emp1.empId,
      name: emp1.name,
      phoneNumber: emp1.whatsappNumber,
      date: '2026-12-03',
      status: 'Present',
      firstSignInTimeStr: '9:30 AM',
      lastSignOutTimeStr: '5:30 PM',
      totalMinutesWorked: 480,
      sessions: [
        {
          sessionNumber: 1,
          signInTime: new Date('2026-12-03T04:00:00.000Z'),
          signInTimeStr: '9:30 AM',
          signOutTime: new Date('2026-12-03T12:00:00.000Z'),
          signOutTimeStr: '5:30 PM',
        },
      ],
    });
    testAttId = String(testAtt._id);

    await t.test('Health is public without credential leakage & auth blocks unauthenticated requests', async () => {
      const health = await jsonReq(baseUrl, '/api/health');
      assert.equal(health.status, 200);
      assert.equal(health.data.connected, true);
      assert.equal(health.data.passwordHash, undefined);

      for (const ep of [
        '/api/attendance/dashboard',
        '/api/employees',
        '/api/managers',
        '/api/audit-logs',
        '/api/settings',
      ]) {
        const res = await jsonReq(baseUrl, ep);
        assert.equal(res.status, 401, `Expected 401 for unauthenticated ${ep}`);
      }

      // Public signup disabled
      const signup = await jsonReq(baseUrl, '/api/auth/register', {
        method: 'POST',
        body: { email: 'attacker@example.com', password: 'Password123' },
      });
      assert.equal(signup.status, 404);
    });

    await t.test('Staff forced password change & strict staff data isolation', async () => {
      const badLogin = await jsonReq(baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { email: `${TEST_TAG}_staff1@zaynlo.local`, password: 'WrongPassword!' },
      });
      assert.equal(badLogin.status, 401);

      const login = await jsonReq(baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { email: `${TEST_TAG}_staff1@zaynlo.local`, password: 'TempPass#2026!' },
      });
      assert.equal(login.status, 200);
      assert.equal(login.data.user.mustChangePassword, true);
      const staffCookie = login.cookie;
      assert.ok(staffCookie.includes('zaynlo_token='));

      // Blocked from /api/attendance/my until temporary password is changed
      const blockedBeforeChange = await jsonReq(baseUrl, '/api/attendance/my', {
        cookie: staffCookie,
      });
      assert.equal(blockedBeforeChange.status, 403);
      assert.equal(blockedBeforeChange.data.mustChangePassword, true);

      // Change temporary password
      const changed = await jsonReq(baseUrl, '/api/auth/change-password', {
        method: 'POST',
        cookie: staffCookie,
        body: { currentPassword: 'TempPass#2026!', newPassword: 'StaffNew#2026!' },
      });
      assert.equal(changed.status, 200);
      assert.equal(changed.data.user.mustChangePassword, false);
      const refreshedStaffCookie = changed.cookie || staffCookie;

      // Staff CAN read own data
      const myAtt = await jsonReq(baseUrl, '/api/attendance/my?month=2026-12', {
        cookie: refreshedStaffCookie,
      });
      assert.equal(myAtt.status, 200);
      assert.equal(myAtt.data.employee.empId, 'ZYN-TEST-901');

      // Staff CANNOT view other staff report, staff list, dashboard, managers, or audit logs
      assert.equal(
        (await jsonReq(baseUrl, '/api/attendance/employee/ZYN-TEST-902', { cookie: refreshedStaffCookie })).status,
        403
      );
      assert.equal(
        (await jsonReq(baseUrl, '/api/employees/ZYN-TEST-902', { cookie: refreshedStaffCookie })).status,
        403
      );
      assert.equal(
        (await jsonReq(baseUrl, '/api/employees', { cookie: refreshedStaffCookie })).status,
        403
      );
      assert.equal(
        (await jsonReq(baseUrl, '/api/attendance/dashboard', { cookie: refreshedStaffCookie })).status,
        403
      );
    });

    await t.test('Manager RBAC allows operational read/staff info but forbids admin actions', async () => {
      const login = await jsonReq(baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { email: `${TEST_TAG}_mgr@zaynlo.local`, password: 'TempPass#2026!' },
      });
      assert.equal(login.status, 200);
      const mgrCookie = login.cookie;

      assert.equal((await jsonReq(baseUrl, '/api/attendance/dashboard', { cookie: mgrCookie })).status, 200);
      assert.equal((await jsonReq(baseUrl, '/api/employees', { cookie: mgrCookie })).status, 200);

      // Forbidden admin-only endpoints
      assert.equal((await jsonReq(baseUrl, '/api/managers', { cookie: mgrCookie })).status, 403);
      assert.equal((await jsonReq(baseUrl, '/api/audit-logs', { cookie: mgrCookie })).status, 403);
      assert.equal(
        (await jsonReq(baseUrl, '/api/settings', {
          method: 'PUT',
          cookie: mgrCookie,
          body: { gracePeriodMinutes: 30 },
        })).status,
        403
      );
      assert.equal(
        (await jsonReq(baseUrl, `/api/attendance/${testAttId}`, {
          method: 'PUT',
          cookie: mgrCookie,
          body: { status: 'Present', reason: 'Manager attempt' },
        })).status,
        403
      );
      // Manager cannot deactivate employees
      assert.equal(
        (await jsonReq(baseUrl, '/api/employees/ZYN-TEST-901', {
          method: 'PUT',
          cookie: mgrCookie,
          body: { status: 'Inactive' },
        })).status,
        403
      );
    });

    await t.test('Super Admin attendance edit creates audit log & WhatsApp ingest preserves manual override', async () => {
      const login = await jsonReq(baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { email: `${TEST_TAG}_admin@zaynlo.local`, password: 'TempPass#2026!' },
      });
      assert.equal(login.status, 200);
      assert.ok(login.data.token);
      const adminCookie = login.cookie;

      // Verify Bearer fallback works identically on /api/audit-logs when cookies are unavailable
      const auditViaBearer = await jsonReq(baseUrl, '/api/audit-logs', {
        headers: { Authorization: `Bearer ${login.data.token}` },
      });
      assert.equal(auditViaBearer.status, 200);

      // Edit requires mandatory reason
      const missingReason = await jsonReq(baseUrl, `/api/attendance/${testAttId}`, {
        method: 'PUT',
        cookie: adminCookie,
        body: { status: 'Present', note: 'No reason' },
      });
      assert.equal(missingReason.status, 400);

      // Valid Super Admin edit
      const edited = await jsonReq(baseUrl, `/api/attendance/${testAttId}`, {
        method: 'PUT',
        cookie: adminCookie,
        body: {
          date: '2026-12-03',
          status: 'Present',
          note: 'Admin approved adjustment',
          reason: 'Staff worked client site',
          sessions: [{ signInTimeStr: '09:30 AM', signOutTimeStr: '06:30 PM', note: 'Verified' }],
        },
      });
      assert.equal(edited.status, 200);
      assert.equal(edited.data.record.isManuallyEdited, true);
      assert.equal(edited.data.record.totalMinutesWorked, 540);

      // Audit history recorded
      const hist = await jsonReq(baseUrl, `/api/attendance/${testAttId}/history`, {
        cookie: adminCookie,
      });
      assert.equal(hist.status, 200);
      assert.ok(hist.data.logs.some((l) => l.action === 'ATTENDANCE_EDITED'));

      // Reject unsigned webhook if secret is configured
      if (process.env.WHATSAPP_WEBHOOK_SECRET) {
        const unsigned = await jsonReq(baseUrl, '/api/whatsapp/ingest', {
          method: 'POST',
          body: { senderPhone: '919999900901@c.us', messageText: 'Sign out' },
        });
        assert.equal(unsigned.status, 401);
      }

      // Subsequent WhatsApp webhook on the same date preserves manual admin override
      const ingest = await jsonReq(baseUrl, '/api/whatsapp/ingest', {
        method: 'POST',
        headers: process.env.WHATSAPP_WEBHOOK_SECRET
          ? { 'x-whatsapp-secret': process.env.WHATSAPP_WEBHOOK_SECRET }
          : {},
        body: {
          senderPhone: '919999900901@c.us',
          messageText: 'Sign out',
          messageId: `${TEST_TAG}_msg_1`,
          timestamp: '2026-12-03T11:30:00.000Z',
        },
      });
      assert.equal(ingest.status, 200);
      assert.equal(ingest.data.preservedManualEdit, true);
      assert.equal(ingest.data.record.totalMinutesWorked, 540);
    });

    await t.test('Staff appeal submission and Super Admin point-by-point appeal review adjustment', async () => {
      const staffLogin = await jsonReq(baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { email: `${TEST_TAG}_staff1@zaynlo.local`, password: 'StaffNew#2026!' },
      });
      assert.equal(staffLogin.status, 200);

      const submitted = await jsonReq(baseUrl, '/api/corrections', {
        method: 'POST',
        cookie: staffLogin.cookie,
        body: {
          date: '2026-12-02',
          requestedPunchIn: '09:30 AM',
          requestedPunchOut: '06:00 PM',
          requestedStatus: 'Present',
          reason: 'Forgot WhatsApp punch out',
        },
      });
      assert.equal(submitted.status, 201);
      const corrId = submitted.data.correction._id;

      const adminLogin = await jsonReq(baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { email: `${TEST_TAG}_admin@zaynlo.local`, password: 'TempPass#2026!' },
      });
      assert.equal(adminLogin.status, 200);

      // Admin edits punch-out time, status, and attendance statement before approving
      const reviewed = await jsonReq(baseUrl, `/api/corrections/${corrId}/review`, {
        method: 'PATCH',
        cookie: adminLogin.cookie,
        body: {
          status: 'Approved',
          date: '2026-12-02',
          approvedStatus: 'Late',
          approvedNote: 'Admin verified late arrival & adjusted punch-out',
          reviewNote: 'Verified CCTV sign-out at 5:45 PM',
          sessions: [{ signInTimeStr: '09:50 AM', signOutTimeStr: '05:45 PM', note: 'Verified shift' }],
        },
      });
      assert.equal(reviewed.status, 200);
      assert.equal(reviewed.data.correction.status, 'Approved');
      assert.equal(reviewed.data.attendance.status, 'Late');
      assert.equal(reviewed.data.attendance.lastSignOutTimeStr, '5:45 PM');
      assert.equal(reviewed.data.attendance.note, 'Admin verified late arrival & adjusted punch-out');
      assert.equal(reviewed.data.attendance.totalMinutesWorked, 475);
    });

    await t.test('Super Admin Forgot/Reset Recovery Key clears lockout and updates password securely', async () => {
      const prevKey = process.env.ADMIN_RECOVERY_KEY;
      process.env.ADMIN_RECOVERY_KEY = 'TestRecovery#Key2026!';
      try {
        // Lock the temporary test Super Admin
        await User.updateOne(
          { email: `${TEST_TAG}_admin@zaynlo.local` },
          { $set: { failedLoginAttempts: 5, lockUntil: new Date(Date.now() + 900000) } }
        );

        // Wrong key rejected
        const badKey = await jsonReq(baseUrl, '/api/auth/admin-recovery', {
          method: 'POST',
          body: {
            email: `${TEST_TAG}_admin@zaynlo.local`,
            recoveryKey: 'wrong-key',
            newPassword: 'Recovered#2026!',
          },
        });
        assert.equal(badKey.status, 403);

        // Non-super-admin email rejected even with valid key
        const mgrAttempt = await jsonReq(baseUrl, '/api/auth/admin-recovery', {
          method: 'POST',
          body: {
            email: `${TEST_TAG}_mgr@zaynlo.local`,
            recoveryKey: 'TestRecovery#Key2026!',
            newPassword: 'Recovered#2026!',
          },
        });
        assert.equal(mgrAttempt.status, 403);

        // Valid Super Admin recovery resets password & clears lockUntil
        const okReset = await jsonReq(baseUrl, '/api/auth/admin-recovery', {
          method: 'POST',
          body: {
            email: `${TEST_TAG}_admin@zaynlo.local`,
            recoveryKey: 'TestRecovery#Key2026!',
            newPassword: 'Recovered#2026!',
          },
        });
        assert.equal(okReset.status, 200);

        const relogin = await jsonReq(baseUrl, '/api/auth/login', {
          method: 'POST',
          body: {
            email: `${TEST_TAG}_admin@zaynlo.local`,
            password: 'Recovered#2026!',
          },
        });
        assert.equal(relogin.status, 200);
        assert.equal(relogin.data.user.role, 'super_admin');
      } finally {
        if (prevKey === undefined) delete process.env.ADMIN_RECOVERY_KEY;
        else process.env.ADMIN_RECOVERY_KEY = prevKey;
      }
    });

    await t.test('Email OTP is strictly blocked for Manager, Staff, and unauthorized emails', async () => {
      const prevResend = process.env.RESEND_API_KEY;
      const prevAuthEmail = process.env.AUTHORIZED_OTP_EMAIL;
      process.env.RESEND_API_KEY = 're_test_dummy_key';
      process.env.AUTHORIZED_OTP_EMAIL = `${TEST_TAG}_admin@zaynlo.local`;
      try {
        // Manager account rejected (403)
        const mgrOtp = await jsonReq(baseUrl, '/api/auth/forgot-password', {
          method: 'POST',
          body: { email: `${TEST_TAG}_mgr@zaynlo.local` },
        });
        assert.equal(mgrOtp.status, 403);

        // Staff account rejected (403)
        const staffOtp = await jsonReq(baseUrl, '/api/auth/forgot-password', {
          method: 'POST',
          body: { email: `${TEST_TAG}_staff1@zaynlo.local` },
        });
        assert.equal(staffOtp.status, 403);

        // Arbitrary email rejected (403)
        const unknownOtp = await jsonReq(baseUrl, '/api/auth/forgot-password', {
          method: 'POST',
          body: { email: 'intruder@example.com' },
        });
        assert.equal(unknownOtp.status, 403);

        // Manager cannot call /reset-password either
        const mgrReset = await jsonReq(baseUrl, '/api/auth/reset-password', {
          method: 'POST',
          body: {
            email: `${TEST_TAG}_mgr@zaynlo.local`,
            otp: '123456',
            newPassword: 'HackPassword#123',
          },
        });
        assert.equal(mgrReset.status, 403);
      } finally {
        if (prevResend === undefined) delete process.env.RESEND_API_KEY;
        else process.env.RESEND_API_KEY = prevResend;
        if (prevAuthEmail === undefined) delete process.env.AUTHORIZED_OTP_EMAIL;
        else process.env.AUTHORIZED_OTP_EMAIL = prevAuthEmail;
      }
    });
  } finally {
    // Clean up ONLY synthetic test data (never touch production records!)
    await User.deleteMany({ email: { $in: createdEmails } });
    await Employee.deleteMany({ empId: { $in: createdEmpIds } });
    await CorrectionRequest.deleteMany({ empId: { $in: createdEmpIds } });
    await Attendance.deleteMany({
      $or: [{ empId: { $in: createdEmpIds } }, { phoneNumber: { $in: createdPhones } }],
    });
    await AuditLog.deleteMany({
      $or: [
        { actorEmail: { $in: createdEmails } },
        { targetLabel: { $regex: TEST_TAG } },
        ...(testAttId ? [{ targetId: testAttId }] : []),
      ],
    });
    await SyncLog.deleteMany({ message: { $regex: 'RBAC Test Staff' } });

    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
  }
});
