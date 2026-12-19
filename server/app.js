const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const mongoose = require('mongoose');
const dotenv = require('dotenv');

const envCandidates = [
  path.join(__dirname, '.env'),
  path.join(__dirname, '..', '.env'),
  path.join(__dirname, '..', '..', 'WhatsApp_Automation', '.env'),
];

for (const envPath of envCandidates) {
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath, override: false });
  }
}

const Attendance = require('./models/Attendance');
const SyncLog = require('./models/SyncLog');
const { getTodayDateString } = require('./utils/attendanceEngine');
const { runSafeMigration } = require('./scripts/migrateDatabase');
const { ensureInitialAdmin } = require('./scripts/setupAdmin');

const authRoutes = require('./routes/authRoutes');
const managerRoutes = require('./routes/managerRoutes');
const staffRoutes = require('./routes/staffRoutes');
const attendanceRoutes = require('./routes/attendanceRoutes');
const leaveHolidayRoutes = require('./routes/leaveHolidayRoutes');
const correctionRoutes = require('./routes/correctionRoutes');
const adminRoutes = require('./routes/adminRoutes');

const APP_TIMEZONE = process.env.TIMEZONE || 'Asia/Kolkata';
const PORT = process.env.PORT || 5000;

let dbError = null;
let migratedOnce = false;
let connectPromise = null;

async function ensureDatabase(customUri) {
  const uriToUse = (customUri || process.env.MONGODB_URI || '')
    .trim()
    .replace(/^["']|["']$/g, '');
  if (!uriToUse) {
    dbError = process.env.VERCEL
      ? 'MONGODB_URI is not set in Vercel Environment Variables.'
      : 'MONGODB_URI is not configured in server/.env';
    return { connected: false, error: dbError };
  }

  if (!customUri && mongoose.connection.readyState === 1) {
    return { connected: true, database: mongoose.connection.name };
  }

  if (connectPromise && !customUri) {
    return connectPromise;
  }

  connectPromise = (async () => {
    try {
      if (customUri && mongoose.connection.readyState !== 0) {
        await mongoose.disconnect();
        migratedOnce = false;
      }

      if (mongoose.connection.readyState !== 1) {
        await mongoose.connect(uriToUse, { serverSelectionTimeoutMS: 6000 });
      }

      dbError = null;

      if (!migratedOnce) {
        migratedOnce = true;
        await runSafeMigration();
        await ensureInitialAdmin();
      }

      return { connected: true, database: mongoose.connection.name };
    } catch (err) {
      dbError = err.message;
      return { connected: false, error: err.message };
    } finally {
      connectPromise = null;
    }
  })();

  return connectPromise;
}

const app = express();
app.set('trust proxy', 1);

app.use(
  cors({
    origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : true,
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

// Ensure MongoDB connection on every /api request without crashing health diagnostics
app.use('/api', async (req, res, next) => {
  try {
    await ensureDatabase();
  } catch (err) {
    dbError = err.message;
  }
  next();
});

// Public health status (no sensitive data)
app.get('/api/health', async (req, res) => {
  const isConnected = mongoose.connection.readyState === 1;
  let lastSync = null;
  let attendanceCount = 0;

  if (isConnected) {
    try {
      attendanceCount = await Attendance.countDocuments();
      lastSync = await SyncLog.findOne({ status: 'success' }).sort({ createdAt: -1 }).lean();
    } catch (_) {}
  }

  res.json({
    ok: true,
    connected: isConnected,
    database: isConnected ? mongoose.connection.name : null,
    timezone: APP_TIMEZONE,
    today: getTodayDateString(APP_TIMEZONE),
    attendanceCount,
    lastSyncAt: lastSync?.createdAt || null,
    whatsappStatus: isConnected ? 'Connected' : 'Disconnected',
    error: isConnected ? null : dbError,
  });
});

// Protected & Role-Based Routes
app.use('/api/auth', authRoutes);
app.use('/api/managers', managerRoutes);
app.use('/api/employees', staffRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/corrections', correctionRoutes);
app.use('/api', leaveHolidayRoutes);
app.use('/api', adminRoutes);

module.exports = { app, ensureDatabase, PORT };
