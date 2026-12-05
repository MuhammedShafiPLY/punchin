const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

// Ephemeral fallback only when JWT_SECRET is not set in local dev (never hardcoded secret)
const RUNTIME_DEV_SECRET = crypto.randomBytes(32).toString('hex');

function getJwtSecret() {
  return process.env.JWT_SECRET || RUNTIME_DEV_SECRET;
}

const COOKIE_NAME = 'zaynlo_token';
const SESSION_TTL_HOURS = 12;

// Simple sliding-window login rate limiter per IP
const loginRateMap = new Map();
const RATE_WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS_PER_IP = 20;

function checkLoginRateLimit(ip) {
  const now = Date.now();
  const entry = loginRateMap.get(ip) || { count: 0, resetAt: now + RATE_WINDOW_MS };
  if (now > entry.resetAt) {
    loginRateMap.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return { allowed: true };
  }
  if (entry.count >= MAX_ATTEMPTS_PER_IP) {
    const retryMinutes = Math.ceil((entry.resetAt - now) / 60000);
    return { allowed: false, retryMinutes };
  }
  entry.count += 1;
  loginRateMap.set(ip, entry);
  return { allowed: true };
}

function signSessionToken(user) {
  return jwt.sign(
    {
      sub: String(user._id),
      role: user.role,
      empId: user.empId || null,
    },
    getJwtSecret(),
    { expiresIn: `${SESSION_TTL_HOURS}h` }
  );
}

function setAuthCookie(res, token) {
  const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    maxAge: SESSION_TTL_HOURS * 60 * 60 * 1000,
    path: '/',
  });
}

function clearAuthCookie(res) {
  const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    path: '/',
  });
}

function extractToken(req) {
  if (req.cookies && req.cookies[COOKIE_NAME]) {
    return req.cookies[COOKIE_NAME];
  }
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

async function requireAuth(req, res, next) {
  try {
    const token = extractToken(req);
    if (!token) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const decoded = jwt.verify(token, getJwtSecret());
    const user = await User.findById(decoded.sub).select('-passwordHash').lean();

    if (!user || user.status !== 'Active') {
      clearAuthCookie(res);
      return res.status(401).json({ error: 'Session invalid or account deactivated' });
    }

    // Force password change before accessing protected endpoints
    const cleanOriginalUrl = (req.originalUrl || '').split('?')[0];
    const allowedWhileTemp = [
      '/api/auth/me',
      '/api/auth/change-password',
      '/api/auth/logout',
    ];
    if (user.mustChangePassword && !allowedWhileTemp.includes(cleanOriginalUrl)) {
      return res.status(403).json({
        error: 'Password change required before accessing the system',
        mustChangePassword: true,
      });
    }

    req.user = user;
    next();
  } catch (err) {
    clearAuthCookie(res);
    return res.status(401).json({ error: 'Session expired. Please sign in again.' });
  }
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden: insufficient permissions for this action' });
    }
    next();
  };
}

module.exports = {
  COOKIE_NAME,
  checkLoginRateLimit,
  signSessionToken,
  setAuthCookie,
  clearAuthCookie,
  requireAuth,
  requireRole,
};
