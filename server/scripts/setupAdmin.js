/**
 * One-time, idempotent Super Admin setup script.
 * Reads INITIAL_ADMIN_EMAIL and INITIAL_ADMIN_PASSWORD from environment variables.
 * Never overwrites or resets an existing Super Admin account.
 *
 * Usage: node server/scripts/setupAdmin.js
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

async function ensureInitialAdmin() {
  const email = (process.env.INITIAL_ADMIN_EMAIL || '').trim().toLowerCase();
  const tempPassword = process.env.INITIAL_ADMIN_PASSWORD || '';

  if (!email || !tempPassword) {
    return {
      created: false,
      skipped: true,
      reason: 'INITIAL_ADMIN_EMAIL or INITIAL_ADMIN_PASSWORD not configured',
    };
  }

  // Only create if NO super_admin account already exists
  const existingAdmin = await User.findOne({ role: 'super_admin' }).lean();
  if (existingAdmin) {
    return { created: false, skipped: true, reason: 'Super Admin already exists' };
  }

  const passwordHash = await bcrypt.hash(tempPassword, 12);
  await User.create({
    name: 'Zaynlo Super Admin',
    email,
    passwordHash,
    role: 'super_admin',
    designation: 'Super Administrator',
    department: 'Executive',
    status: 'Active',
    mustChangePassword: true,
    createdBy: 'setup_script',
  });

  return { created: true, email };
}

if (require.main === module) {
  (async () => {
    const uri = process.env.MONGODB_URI;
    if (!uri) {
      console.error('❌ MONGODB_URI is required');
      process.exit(1);
    }
    await mongoose.connect(uri);
    const result = await ensureInitialAdmin();
    console.log('Setup result:', result);
    await mongoose.disconnect();
    process.exit(0);
  })();
}

module.exports = { ensureInitialAdmin };
