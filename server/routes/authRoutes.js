const express = require('express');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Employee = require('../models/Employee');
const {
  checkLoginRateLimit,
  signSessionToken,
  setAuthCookie,
  clearAuthCookie,
  requireAuth,
} = require('../middleware/auth');
const { recordAuditLog } = require('../utils/auditLogger');

const router = express.Router();

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;

function formatUserResponse(user, employee = null) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    phoneNumber: user.phoneNumber || employee?.phoneNumber || '',
    designation: user.designation || employee?.designation || '',
    department: user.department || employee?.department || '',
    empId: user.empId || employee?.empId || null,
    employeeId: user.employeeId ? String(user.employeeId) : employee?._id ? String(employee._id) : null,
    mustChangePassword: Boolean(user.mustChangePassword),
    lastLoginAt: user.lastLoginAt || null,
    status: user.status,
  };
}

router.post('/login', async (req, res) => {
  try {
    const ip =
      (req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
      req.socket?.remoteAddress ||
      'unknown';

    const rate = checkLoginRateLimit(ip);
    if (!rate.allowed) {
      return res.status(429).json({
        error: `Too many login attempts. Try again in ${rate.retryMinutes} minute(s).`,
      });
    }

    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const user = await User.findOne({ email });
    if (!user) {
      await recordAuditLog({
        req,
        action: 'LOGIN_FAILED',
        targetType: 'User',
        targetLabel: email,
        reason: 'Unknown email address',
      });
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    if (user.status !== 'Active') {
      await recordAuditLog({
        req,
        user,
        action: 'LOGIN_FAILED',
        targetType: 'User',
        targetId: user._id,
        targetLabel: user.email,
        reason: 'Account deactivated',
      });
      return res.status(403).json({ error: 'Account is deactivated. Contact your Super Admin.' });
    }

    if (user.lockUntil && user.lockUntil.getTime() > Date.now()) {
      const minsLeft = Math.ceil((user.lockUntil.getTime() - Date.now()) / 60000);
      return res.status(423).json({
        error: `Account temporarily locked due to failed logins. Retry in ${minsLeft} minute(s).`,
      });
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      const nextFailed = (user.failedLoginAttempts || 0) + 1;
      const update = { failedLoginAttempts: nextFailed };
      if (nextFailed >= MAX_FAILED_ATTEMPTS) {
        update.lockUntil = new Date(Date.now() + LOCK_DURATION_MS);
      }
      await User.updateOne({ _id: user._id }, { $set: update });

      await recordAuditLog({
        req,
        user,
        action: 'LOGIN_FAILED',
        targetType: 'User',
        targetId: user._id,
        targetLabel: user.email,
        reason: nextFailed >= MAX_FAILED_ATTEMPTS ? 'Account locked after 5 failed attempts' : 'Invalid password',
      });
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    await User.updateOne(
      { _id: user._id },
      {
        $set: {
          failedLoginAttempts: 0,
          lockUntil: null,
          lastLoginAt: new Date(),
        },
      }
    );

    let employee = null;
    if (user.employeeId || user.empId) {
      employee = await Employee.findOne(
        user.employeeId ? { _id: user.employeeId } : { empId: user.empId }
      ).lean();
    }

    const token = signSessionToken(user);
    setAuthCookie(res, token);

    await recordAuditLog({
      req,
      user,
      action: 'LOGIN_SUCCESS',
      targetType: 'User',
      targetId: user._id,
      targetLabel: user.email,
    });

    res.json({
      user: formatUserResponse(user, employee),
    });
  } catch (err) {
    res.status(500).json({ error: 'Authentication error' });
  }
});

router.post('/logout', (req, res) => {
  clearAuthCookie(res);
  res.json({ ok: true });
});

router.get('/me', requireAuth, async (req, res) => {
  let employee = null;
  if (req.user.employeeId || req.user.empId) {
    employee = await Employee.findOne(
      req.user.employeeId ? { _id: req.user.employeeId } : { empId: req.user.empId }
    ).lean();
  }
  res.json({ user: formatUserResponse(req.user, employee) });
});

router.post('/change-password', requireAuth, async (req, res) => {
  try {
    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || '');

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Current password and new password are required' });
    }
    if (newPassword.length < 8) {
      return res.status(400).json({ error: 'New password must be at least 8 characters long' });
    }
    if (currentPassword === newPassword) {
      return res.status(400).json({ error: 'New password must differ from temporary/current password' });
    }

    const userDoc = await User.findById(req.user._id);
    if (!userDoc) return res.status(404).json({ error: 'User not found' });

    const matches = await bcrypt.compare(currentPassword, userDoc.passwordHash);
    if (!matches) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }

    userDoc.passwordHash = await bcrypt.hash(newPassword, 12);
    userDoc.mustChangePassword = false;
    await userDoc.save();

    const token = signSessionToken(userDoc);
    setAuthCookie(res, token);

    await recordAuditLog({
      req,
      user: userDoc,
      action: 'PASSWORD_CHANGED',
      targetType: 'User',
      targetId: userDoc._id,
      targetLabel: userDoc.email,
    });

    res.json({
      ok: true,
      user: formatUserResponse(userDoc),
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update password' });
  }
});

// Reject unknown auth endpoints (e.g. /register, /signup) cleanly with 404
router.use((req, res) => {
  res.status(404).json({ error: 'Authentication endpoint not found' });
});

module.exports = router;
