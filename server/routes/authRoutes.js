const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const nodemailer = require('nodemailer');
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
    setAuthCookie(res, token, req);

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
      token,
    });
  } catch (err) {
    res.status(500).json({ error: 'Authentication error' });
  }
});

router.post('/logout', (req, res) => {
  clearAuthCookie(res, req);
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
    setAuthCookie(res, token, req);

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
      token,
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update password' });
  }
});

function sha256Buffer(value) {
  return crypto.createHash('sha256').update(String(value)).digest();
}

function getClientIp(req) {
  return (
    (req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
    req.socket?.remoteAddress ||
    'unknown'
  );
}

function hasEmailProviderConfigured() {
  const hasResend = Boolean((process.env.RESEND_API_KEY || '').trim());
  const hasSmtp = Boolean(
    (process.env.SMTP_USER || '').trim() && (process.env.SMTP_PASS || '').trim()
  );
  return hasResend || hasSmtp;
}

function isAuthorizedOtpTarget(email, userDoc) {
  if (!userDoc || userDoc.role !== 'super_admin' || userDoc.status !== 'Active') {
    return false;
  }
  const allowedOverride = (process.env.AUTHORIZED_OTP_EMAIL || '').trim().toLowerCase();
  if (allowedOverride && email !== allowedOverride) {
    return false;
  }
  return true;
}

async function sendResetOtpEmail({ toEmail, toName, otp }) {
  const smtpUser = (process.env.SMTP_USER || '').trim();
  const smtpPass = (process.env.SMTP_PASS || '').trim();
  const resendKey = (process.env.RESEND_API_KEY || '').trim();

  const html = `<p>Hello ${toName},</p><p>Your one-time Super Admin password reset code is:</p><h2 style="letter-spacing:4px;">${otp}</h2><p>This code expires in 10 minutes. If you did not request a reset, ignore this email.</p>`;

  if (smtpUser && smtpPass) {
    const port = Number(process.env.SMTP_PORT || 465);
    const transporter = nodemailer.createTransport({
      host: (process.env.SMTP_HOST || '').trim() || 'smtp.gmail.com',
      port,
      secure: port === 465,
      auth: { user: smtpUser, pass: smtpPass },
    });
    const fromAddr = (process.env.EMAIL_FROM || '').trim() || `Zaynlo Attendance <${smtpUser}>`;
    await transporter.sendMail({
      from: fromAddr,
      to: toEmail,
      subject: 'Zaynlo Attendance — Super Admin Password Reset Code',
      html,
    });
    return;
  }

  const fromEmail =
    (process.env.EMAIL_FROM || '').trim() || 'Zaynlo Attendance <onboarding@resend.dev>';
  const mailRes = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${resendKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: fromEmail,
      to: [toEmail],
      subject: 'Zaynlo Attendance — Super Admin Password Reset Code',
      html,
    }),
  });
  if (!mailRes.ok) {
    throw new Error('Email provider rejected delivery');
  }
}

router.get('/recovery-options', (req, res) => {
  res.json({
    adminRecoveryEnabled: Boolean((process.env.ADMIN_RECOVERY_KEY || '').trim()),
    emailOtpEnabled: hasEmailProviderConfigured(),
  });
});

// Super Admin Recovery using configured server-side ADMIN_RECOVERY_KEY
router.post('/admin-recovery', async (req, res) => {
  try {
    const ip = getClientIp(req);
    const rate = checkLoginRateLimit(ip);
    if (!rate.allowed) {
      return res.status(429).json({
        error: `Too many recovery attempts. Retry in ${rate.retryMinutes} minute(s).`,
      });
    }

    const configuredKey = (process.env.ADMIN_RECOVERY_KEY || '').trim();
    if (!configuredKey) {
      return res.status(503).json({
        error:
          'Admin Recovery Key is not configured on this server. Set ADMIN_RECOVERY_KEY in environment variables or run "npm run reset:admin" locally.',
      });
    }

    const email = String(req.body?.email || '').trim().toLowerCase();
    const recoveryKey = String(req.body?.recoveryKey || '').trim();
    const newPassword = String(req.body?.newPassword || '');

    if (!email || !recoveryKey || !newPassword) {
      return res.status(400).json({
        error: 'Super Admin email, recovery key, and new password are required',
      });
    }
    if (newPassword.length < 8) {
      return res.status(400).json({
        error: 'New password must be at least 8 characters long',
      });
    }

    const keyMatch = crypto.timingSafeEqual(
      sha256Buffer(recoveryKey),
      sha256Buffer(configuredKey)
    );
    if (!keyMatch) {
      await recordAuditLog({
        req,
        action: 'ADMIN_RECOVERY_FAILED',
        targetType: 'User',
        targetLabel: email,
        reason: 'Invalid Admin Recovery Key provided',
      });
      return res.status(403).json({ error: 'Invalid Super Admin email or Recovery Key' });
    }

    const adminUser = await User.findOne({ email, role: 'super_admin' });
    if (!adminUser) {
      await recordAuditLog({
        req,
        action: 'ADMIN_RECOVERY_FAILED',
        targetType: 'User',
        targetLabel: email,
        reason: 'Email does not match Super Admin account',
      });
      return res.status(403).json({ error: 'Invalid Super Admin email or Recovery Key' });
    }
    if (adminUser.status !== 'Active') {
      return res.status(403).json({ error: 'Super Admin account is inactive' });
    }

    adminUser.passwordHash = await bcrypt.hash(newPassword, 12);
    adminUser.mustChangePassword = false;
    adminUser.failedLoginAttempts = 0;
    adminUser.lockUntil = null;
    adminUser.resetOtpHash = null;
    adminUser.resetOtpExpiresAt = null;
    adminUser.resetOtpAttempts = 0;
    await adminUser.save();

    await recordAuditLog({
      req,
      user: adminUser,
      action: 'ADMIN_RECOVERY_RESET',
      targetType: 'User',
      targetId: adminUser._id,
      targetLabel: adminUser.email,
      reason: 'Super Admin password reset & lockout cleared via Recovery Key',
    });

    res.json({
      ok: true,
      message: 'Super Admin password reset and account unlocked. Sign in with your new password.',
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to process Super Admin recovery' });
  }
});

// Email OTP Forgot Password — strictly restricted to the authorized Super Admin account
router.post('/forgot-password', async (req, res) => {
  try {
    const ip = getClientIp(req);
    const rate = checkLoginRateLimit(ip);
    if (!rate.allowed) {
      return res.status(429).json({
        error: `Too many requests. Try again in ${rate.retryMinutes} minute(s).`,
      });
    }

    if (!hasEmailProviderConfigured()) {
      return res.status(503).json({
        error:
          'Email delivery is not configured on this server. Set Gmail SMTP (SMTP_USER & SMTP_PASS) or RESEND_API_KEY in server environment variables, or use the Super Admin Recovery Key tab.',
        emailOtpEnabled: false,
      });
    }

    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address' });
    }

    const userDoc = await User.findOne({ email });
    if (!isAuthorizedOtpTarget(email, userDoc)) {
      await recordAuditLog({
        req,
        action: 'PASSWORD_RESET_OTP_BLOCKED',
        targetType: 'User',
        targetLabel: email,
        reason: 'Email OTP requested for non-authorized / non-Super-Admin address',
      });
      return res.status(403).json({
        error:
          'Email OTP reset is restricted exclusively to the authorized Super Admin email. Managers and Staff must request a password reset from their Super Admin.',
      });
    }

    const otp = String(crypto.randomInt(100000, 1000000));
    userDoc.resetOtpHash = crypto.createHash('sha256').update(otp).digest('hex');
    userDoc.resetOtpExpiresAt = new Date(Date.now() + 10 * 60 * 1000);
    userDoc.resetOtpAttempts = 0;
    await userDoc.save();

    try {
      await sendResetOtpEmail({ toEmail: userDoc.email, toName: userDoc.name, otp });
    } catch (_) {
      return res.status(502).json({
        error: 'Failed to send reset code email. Verify SMTP / Resend credentials and retry.',
      });
    }

    await recordAuditLog({
      req,
      user: userDoc,
      action: 'PASSWORD_RESET_OTP_SENT',
      targetType: 'User',
      targetId: userDoc._id,
      targetLabel: userDoc.email,
    });

    res.json({
      ok: true,
      message: `A 6-digit reset code has been sent to the authorized Super Admin email (${userDoc.email}).`,
    });
  } catch (err) {
    res.status(500).json({ error: 'Unable to send password reset code' });
  }
});

router.post('/reset-password', async (req, res) => {
  try {
    const ip = getClientIp(req);
    const rate = checkLoginRateLimit(ip);
    if (!rate.allowed) {
      return res.status(429).json({
        error: `Too many reset attempts. Retry in ${rate.retryMinutes} minute(s).`,
      });
    }

    const email = String(req.body?.email || '').trim().toLowerCase();
    const otp = String(req.body?.otp || '').trim();
    const newPassword = String(req.body?.newPassword || '');

    if (!email || !otp || !newPassword) {
      return res.status(400).json({ error: 'Email, reset code, and new password are required' });
    }
    if (newPassword.length < 8) {
      return res.status(400).json({ error: 'New password must be at least 8 characters long' });
    }

    const userDoc = await User.findOne({ email });
    if (!isAuthorizedOtpTarget(email, userDoc)) {
      return res.status(403).json({
        error:
          'Email OTP reset is restricted exclusively to the authorized Super Admin email.',
      });
    }

    if (
      !userDoc.resetOtpHash ||
      !userDoc.resetOtpExpiresAt ||
      userDoc.resetOtpExpiresAt.getTime() < Date.now()
    ) {
      return res.status(400).json({ error: 'Invalid or expired reset code' });
    }

    if ((userDoc.resetOtpAttempts || 0) >= 5) {
      return res.status(429).json({
        error: 'Maximum verification attempts reached. Request a new reset code.',
      });
    }

    const submittedBuf = Buffer.from(
      crypto.createHash('sha256').update(otp).digest('hex'),
      'hex'
    );
    const storedBuf = Buffer.from(userDoc.resetOtpHash, 'hex');
    const matches =
      submittedBuf.length === storedBuf.length &&
      crypto.timingSafeEqual(submittedBuf, storedBuf);

    if (!matches) {
      userDoc.resetOtpAttempts = (userDoc.resetOtpAttempts || 0) + 1;
      await userDoc.save();
      return res.status(400).json({ error: 'Invalid reset code' });
    }

    userDoc.passwordHash = await bcrypt.hash(newPassword, 12);
    userDoc.mustChangePassword = false;
    userDoc.failedLoginAttempts = 0;
    userDoc.lockUntil = null;
    userDoc.resetOtpHash = null;
    userDoc.resetOtpExpiresAt = null;
    userDoc.resetOtpAttempts = 0;
    await userDoc.save();

    await recordAuditLog({
      req,
      user: userDoc,
      action: 'PASSWORD_RESET_OTP_COMPLETED',
      targetType: 'User',
      targetId: userDoc._id,
      targetLabel: userDoc.email,
      reason: 'Password reset & lockout cleared via email OTP',
    });

    res.json({
      ok: true,
      message: 'Password reset and account unlocked. Sign in with your new password.',
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to verify reset code' });
  }
});

// Reject unknown auth endpoints (e.g. /register, /signup) cleanly with 404
router.use((req, res) => {
  res.status(404).json({ error: 'Authentication endpoint not found' });
});

module.exports = router;
