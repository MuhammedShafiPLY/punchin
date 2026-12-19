const AuditLog = require('../models/AuditLog');

function sanitizeAuditPayload(obj, depth = 0, seen = new WeakSet()) {
  if (!obj || typeof obj !== 'object') return obj;
  if (obj instanceof Date) return obj.toISOString();
  if (typeof obj.toHexString === 'function') return obj.toHexString();
  if (Buffer.isBuffer(obj)) return '[Binary]';
  if (depth > 8 || seen.has(obj)) return '[Truncated]';
  seen.add(obj);

  const plain =
    typeof obj.toObject === 'function' ? obj.toObject({ getters: false, virtuals: false }) : obj;
  const forbidden = new Set([
    'password',
    'passwordHash',
    'newPassword',
    'currentPassword',
    'recoveryKey',
    'otp',
    'resetOtpHash',
    'token',
    'jwt',
    'secret',
    'temporaryPassword',
  ]);

  if (Array.isArray(plain)) {
    return plain.map((item) => sanitizeAuditPayload(item, depth + 1, seen));
  }
  const clean = {};
  for (const [k, v] of Object.entries(plain)) {
    if (k.startsWith('$') || k === '__v' || forbidden.has(k)) continue;
    clean[k] = typeof v === 'object' && v !== null ? sanitizeAuditPayload(v, depth + 1, seen) : v;
  }
  return clean;
}

async function recordAuditLog({
  req = null,
  user = null,
  action,
  targetType = '',
  targetId = '',
  targetLabel = '',
  previousValues = null,
  newValues = null,
  reason = '',
}) {
  try {
    const actor = user || req?.user || null;
    const ipAddress =
      (req?.headers?.['x-forwarded-for'] || '').split(',')[0].trim() ||
      req?.socket?.remoteAddress ||
      '';

    await AuditLog.create({
      actorId: actor?._id ? String(actor._id) : 'system',
      actorEmail: actor?.email || 'system',
      actorName: actor?.name || 'System',
      actorRole: actor?.role || 'system',
      action,
      targetType,
      targetId: targetId ? String(targetId) : '',
      targetLabel,
      previousValues: sanitizeAuditPayload(previousValues),
      newValues: sanitizeAuditPayload(newValues),
      reason: reason || '',
      ipAddress,
    });
  } catch (err) {
    // Never leak credentials or crash request on audit write issues
    console.warn('AuditLog write notice:', err.message);
  }
}

module.exports = { recordAuditLog, sanitizeAuditPayload };
