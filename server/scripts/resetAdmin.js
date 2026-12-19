/**
 * Explicit manual Super Admin password reset & unlock script.
 * Does NOT run automatically at application startup.
 *
 * Usage:
 *   npm run reset:admin
 *   node server/scripts/resetAdmin.js --password="YourNewTempPassword"
 */
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const dotenv = require('dotenv');

const envPath = path.join(__dirname, '..', '.env');
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath });
}

const User = require('../models/User');
const AuditLog = require('../models/AuditLog');

function getPasswordArg() {
  const arg = process.argv.find((a) => a.startsWith('--password='));
  if (arg) return arg.slice('--password='.length).trim();
  return (process.env.INITIAL_ADMIN_PASSWORD || '').trim();
}

(async () => {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('❌ MONGODB_URI is required in server/.env');
    process.exit(1);
  }

  const newPassword = getPasswordArg();
  if (!newPassword || newPassword.length < 4) {
    console.error('❌ Provide a password via --password="..." or set INITIAL_ADMIN_PASSWORD in server/.env');
    process.exit(1);
  }

  await mongoose.connect(uri);
  const admin = await User.findOne({ role: 'super_admin' });
  if (!admin) {
    console.error('❌ No Super Admin account found. Run "npm run setup:admin" instead.');
    await mongoose.disconnect();
    process.exit(1);
  }

  admin.passwordHash = await bcrypt.hash(newPassword, 12);
  admin.mustChangePassword = true;
  admin.failedLoginAttempts = 0;
  admin.lockUntil = null;
  admin.resetOtpHash = null;
  admin.resetOtpExpiresAt = null;
  admin.resetOtpAttempts = 0;
  await admin.save();

  await AuditLog.create({
    actorId: 'cli_script',
    actorEmail: admin.email,
    actorName: 'CLI Recovery Script',
    actorRole: 'system',
    action: 'ADMIN_CLI_PASSWORD_RESET',
    targetType: 'User',
    targetId: String(admin._id),
    targetLabel: admin.email,
    reason: 'Manual Super Admin unlock & temporary password reset via CLI script',
  });

  console.log(`✅ Super Admin (${admin.email}) unlocked and temporary password reset (password change required on next login).`);
  await mongoose.disconnect();
  process.exit(0);
})();
