const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const dotenv = require('dotenv');

// Load environment variables locally: server/.env -> ../.env -> WhatsApp_Automation/.env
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
const Employee = require('./models/Employee');

const APP_TIMEZONE = process.env.TIMEZONE || 'Asia/Kolkata';
const PORT = process.env.PORT || 5000;
let currentMongoUri = process.env.MONGODB_URI || '';

// Official team roster matching WhatsApp_Automation/index.js
const DEFAULT_EMPLOYEES = [
  {
    empId: 'ZYN-101',
    name: 'Muhammed Shafi PP',
    phoneNumber: '917902817585',
    privacyLid: '102340614971456',
    role: 'Full-Stack Developer',
    department: 'Engineering',
    email: 'shafi@zaynlo.com',
    status: 'Active',
    joinedDate: 'Jan 10, 2025',
    shiftStart: '09:30 AM',
    shiftEnd: '05:30 PM',
  },
  {
    empId: 'ZYN-102',
    name: 'Muhammed Minhaj.K',
    phoneNumber: '919562877632',
    privacyLid: '153163449499737',
    role: 'UI/UX & Frontend Engineer',
    department: 'Product & Design',
    email: 'minhaj@zaynlo.com',
    status: 'Active',
    joinedDate: 'Jan 12, 2025',
    shiftStart: '09:30 AM',
    shiftEnd: '05:30 PM',
  },
  {
    empId: 'ZYN-103',
    name: 'Thasneem TK',
    phoneNumber: '918590060429',
    privacyLid: '112021488029743',
    role: 'Software Engineer',
    department: 'Engineering',
    email: 'thasneem@zaynlo.com',
    status: 'Active',
    joinedDate: 'Feb 01, 2025',
    shiftStart: '09:30 AM',
    shiftEnd: '05:30 PM',
  },
  {
    empId: 'ZYN-100',
    name: 'Zaynlo Admin',
    phoneNumber: '919526299568',
    privacyLid: '28347438477345',
    role: 'Operations & Team Lead',
    department: 'Executive',
    email: 'admin@zaynlo.com',
    status: 'Active',
    joinedDate: 'Jan 01, 2025',
    shiftStart: '09:30 AM',
    shiftEnd: '05:30 PM',
  },
];

// Bidirectional LID <-> canonical phone mapping so historical & current WhatsApp records unify cleanly
const LID_TO_PHONE = {
  '102340614971456': '917902817585',
  '153163449499737': '919562877632',
  '112021488029743': '918590060429',
  '28347438477345': '919526299568',
};

const PHONE_TO_NAME = {
  '917902817585': 'Muhammed Shafi PP',
  '919562877632': 'Muhammed Minhaj.K',
  '918590060429': 'Thasneem TK',
  '919526299568': 'Zaynlo Admin',
};

function getPhoneAliases(phoneNumber) {
  const canonical = LID_TO_PHONE[phoneNumber] || phoneNumber;
  const aliases = new Set([phoneNumber, canonical]);
  for (const [lid, phone] of Object.entries(LID_TO_PHONE)) {
    if (phone === canonical) aliases.add(lid);
  }
  return Array.from(aliases);
}

function getTodayDateString(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: APP_TIMEZONE }).format(date);
}

// Normalize both "YYYY-MM-DD" and legacy "Wed Nov 18 2026 ..." date formats
function normalizeDateString(rawDate, fallbackCreatedAt) {
  if (typeof rawDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawDate.trim())) {
    return rawDate.trim();
  }
  const candidate = rawDate || fallbackCreatedAt;
  if (candidate) {
    const parsed = new Date(candidate);
    if (!Number.isNaN(parsed.getTime())) {
      return getTodayDateString(parsed);
    }
  }
  return null;
}

function formatMinutesToHoursAndMinutes(totalMinutes) {
  if (!totalMinutes || totalMinutes <= 0) return '0 minutes';
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes} minute${minutes !== 1 ? 's' : ''}`;
  if (minutes === 0) return `${hours} hour${hours !== 1 ? 's' : ''}`;
  return `${hours} hour${hours !== 1 ? 's' : ''} ${minutes} minute${minutes !== 1 ? 's' : ''}`;
}

function formatShortHours(totalMinutes) {
  const mins = Math.max(0, Math.round(totalMinutes || 0));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

function enrichAttendanceRecord(doc) {
  const rec = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  const sessions = Array.isArray(rec.sessions) ? rec.sessions : [];
  const now = new Date();
  const todayStr = getTodayDateString(now);

  const normalizedDate = normalizeDateString(rec.date, rec.createdAt) || todayStr;
  const canonicalPhone = LID_TO_PHONE[rec.phoneNumber] || rec.phoneNumber;
  const canonicalName = PHONE_TO_NAME[canonicalPhone] || rec.name;

  let completedMinutes = 0;
  let liveOpenMinutes = 0;
  let hasOpenSession = false;

  const enrichedSessions = sessions.map((s) => {
    let mins = s.durationMinutes || 0;
    let isOpen = false;
    if (!s.signOutTime && s.signInTime && normalizedDate === todayStr) {
      isOpen = true;
      hasOpenSession = true;
      const diffMs = now.getTime() - new Date(s.signInTime).getTime();
      liveOpenMinutes = diffMs > 0 ? Math.floor(diffMs / 60000) : 0;
      mins = liveOpenMinutes;
    } else {
      completedMinutes += mins;
    }
    return {
      ...s,
      isOpen,
      liveMinutes: mins,
      liveDurationStr: formatShortHours(mins),
    };
  });

  const effectiveTotalMinutes =
    sessions.length > 0 ? completedMinutes + liveOpenMinutes : rec.totalMinutesWorked || 0;

  return {
    ...rec,
    rawPhoneNumber: rec.phoneNumber,
    phoneNumber: canonicalPhone,
    name: canonicalName,
    date: normalizedDate,
    firstSignInTimeStr: rec.firstSignInTimeStr || rec.punchInTime || null,
    lastSignOutTimeStr: rec.lastSignOutTimeStr || rec.punchOutTime || null,
    note: rec.note || rec.reason || null,
    sessions: enrichedSessions,
    sessionCount: enrichedSessions.length,
    hasOpenSession,
    effectiveTotalMinutes,
    effectiveTotalShort: formatShortHours(effectiveTotalMinutes),
    effectiveTotalStr:
      effectiveTotalMinutes > 0
        ? formatMinutesToHoursAndMinutes(effectiveTotalMinutes)
        : rec.totalHours || '0 minutes',
  };
}

let dbError = null;
let seededDefaults = false;
let connectPromise = null;

async function ensureDatabase(customUri) {
  const uriToUse = (customUri || currentMongoUri || process.env.MONGODB_URI || '').trim();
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
        seededDefaults = false;
      }

      if (mongoose.connection.readyState !== 1) {
        await mongoose.connect(uriToUse, {
          serverSelectionTimeoutMS: 8000,
        });
      }

      currentMongoUri = uriToUse;
      dbError = null;

      if (!seededDefaults) {
        seededDefaults = true;
        for (const emp of DEFAULT_EMPLOYEES) {
          await Employee.updateOne(
            { phoneNumber: emp.phoneNumber },
            { $setOnInsert: emp },
            { upsert: true }
          );
        }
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
app.use(
  cors({
    origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : '*',
  })
);
app.use(express.json());

app.use('/api', async (req, res, next) => {
  if (req.path === '/connect') return next();
  await ensureDatabase();
  next();
});

app.post('/api/connect', async (req, res) => {
  if (process.env.VERCEL) {
    return res.status(400).json({
      error:
        'On Vercel, add MONGODB_URI in Project Settings -> Environment Variables and redeploy.',
    });
  }

  const { mongoUri } = req.body || {};
  if (!mongoUri || !String(mongoUri).trim().startsWith('mongodb')) {
    return res
      .status(400)
      .json({ error: 'Please provide a valid MongoDB Atlas connection string (mongodb+srv://...)' });
  }

  const result = await ensureDatabase(mongoUri);
  if (!result.connected) {
    return res.status(400).json({ error: result.error || 'Failed to connect to MongoDB Atlas' });
  }

  try {
    const envFilePath = path.join(__dirname, '.env');
    const envContent = `MONGODB_URI="${String(mongoUri).trim()}"\nTIMEZONE="${APP_TIMEZONE}"\nPORT=${PORT}\n`;
    fs.writeFileSync(envFilePath, envContent, 'utf8');
  } catch (e) {
    console.warn('Could not write server/.env:', e.message);
  }

  res.json({
    ok: true,
    connected: true,
    database: result.database,
  });
});

app.get('/api/health', async (req, res) => {
  const isConnected = mongoose.connection.readyState === 1;
  let attendanceCount = 0;
  let employeeCount = 0;

  if (isConnected) {
    try {
      attendanceCount = await Attendance.countDocuments();
      employeeCount = await Employee.countDocuments();
    } catch (_) {}
  }

  res.json({
    ok: true,
    connected: isConnected,
    database: isConnected ? mongoose.connection.name : null,
    timezone: APP_TIMEZONE,
    today: getTodayDateString(),
    attendanceCount,
    employeeCount,
    error: isConnected ? null : dbError,
  });
});

app.get('/api/employees', async (req, res) => {
  if (mongoose.connection.readyState !== 1) {
    return res.json({ connected: false, employees: [] });
  }

  try {
    const dbEmployees = await Employee.find().sort({ empId: 1 }).lean();
    const byPhone = new Map();
    for (const emp of dbEmployees) {
      const canonical = LID_TO_PHONE[emp.phoneNumber] || emp.phoneNumber;
      byPhone.set(canonical, { ...emp, phoneNumber: canonical });
    }

    const distinctSenders = await Attendance.aggregate([
      { $sort: { updatedAt: -1 } },
      {
        $group: {
          _id: '$phoneNumber',
          name: { $first: '$name' },
          lastSeenDate: { $first: '$date' },
        },
      },
    ]);

    let autoIdx = dbEmployees.length + 1;
    for (const sender of distinctSenders) {
      if (!sender._id) continue;
      const canonical = LID_TO_PHONE[sender._id] || sender._id;
      if (!byPhone.has(canonical)) {
        const tail = String(canonical).slice(-4).padStart(4, '0');
        const autoEmp = {
          empId: `ZYN-${100 + autoIdx}`,
          name: PHONE_TO_NAME[canonical] || sender.name || `Member ${tail}`,
          phoneNumber: canonical,
          role: 'Team Member',
          department: 'Operations',
          email: '',
          status: 'Active',
          joinedDate: normalizeDateString(sender.lastSeenDate) || getTodayDateString(),
          shiftStart: '09:30 AM',
          shiftEnd: '05:30 PM',
        };
        byPhone.set(canonical, autoEmp);
        autoIdx++;
      }
    }

    res.json({ connected: true, employees: Array.from(byPhone.values()) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/employees', async (req, res) => {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({ error: 'MongoDB Atlas not connected' });
  }

  try {
    const body = req.body;
    const cleanPhone = String(body.phoneNumber || '').replace(/[^0-9]/g, '');
    if (!cleanPhone || !body.name) {
      return res.status(400).json({ error: 'Name and WhatsApp phoneNumber are required' });
    }
    const created = await Employee.findOneAndUpdate(
      { phoneNumber: cleanPhone },
      {
        $set: {
          name: body.name.trim(),
          phoneNumber: cleanPhone,
          empId: body.empId || `ZYN-${Math.floor(100 + Math.random() * 900)}`,
          role: body.role || 'Team Member',
          department: body.department || 'Engineering',
          email: body.email || '',
          status: body.status || 'Active',
          joinedDate: body.joinedDate || getTodayDateString(),
          shiftStart: body.shiftStart || '09:30 AM',
          shiftEnd: body.shiftEnd || '05:30 PM',
        },
      },
      { upsert: true, new: true }
    );
    res.json({ employee: created });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/employees/:phoneNumber', async (req, res) => {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({ error: 'MongoDB Atlas not connected' });
  }
  try {
    const updated = await Employee.findOneAndUpdate(
      { phoneNumber: req.params.phoneNumber },
      { $set: req.body },
      { new: true }
    );
    if (!updated) return res.status(404).json({ error: 'Employee not found' });
    res.json({ employee: updated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/employees/:phoneNumber', async (req, res) => {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({ error: 'MongoDB Atlas not connected' });
  }
  try {
    await Employee.deleteOne({ phoneNumber: req.params.phoneNumber });
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/attendance/dates', async (req, res) => {
  if (mongoose.connection.readyState !== 1) {
    return res.json({ connected: false, dates: [] });
  }
  try {
    const docs = await Attendance.find({}, { date: 1, createdAt: 1 }).lean();
    const dateSet = new Set();
    for (const d of docs) {
      const norm = normalizeDateString(d.date, d.createdAt);
      if (norm) dateSet.add(norm);
    }
    const dates = Array.from(dateSet).sort((a, b) => b.localeCompare(a));
    res.json({ connected: true, today: getTodayDateString(), dates });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/attendance', async (req, res) => {
  if (mongoose.connection.readyState !== 1) {
    return res.json({ connected: false, records: [] });
  }

  try {
    const { date, month, phoneNumber, status, limit = 2000 } = req.query;
    const query = {};
    if (phoneNumber) {
      query.phoneNumber = { $in: getPhoneAliases(phoneNumber) };
    }
    if (status && status !== 'all') {
      query.status = status;
    }

    const docs = await Attendance.find(query)
      .sort({ updatedAt: -1, createdAt: -1 })
      .limit(Number(limit));

    let records = docs.map(enrichAttendanceRecord);

    if (date && date !== 'all') {
      records = records.filter((r) => r.date === date);
    }
    if (month && month !== 'all') {
      records = records.filter((r) => (r.date || '').startsWith(month));
    }

    records.sort((a, b) => {
      const dateCmp = (b.date || '').localeCompare(a.date || '');
      if (dateCmp !== 0) return dateCmp;
      return new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime();
    });

    res.json({
      connected: true,
      today: getTodayDateString(),
      count: records.length,
      records,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/attendance/today', async (req, res) => {
  const targetDate = req.query.date || getTodayDateString();
  if (mongoose.connection.readyState !== 1) {
    return res.json({ connected: false, date: targetDate, records: [], summary: null });
  }

  try {
    const docs = await Attendance.find({}).sort({ updatedAt: -1 });
    const records = docs
      .map(enrichAttendanceRecord)
      .filter((r) => r.date === targetDate);

    const presentCount = records.filter((r) => r.status === 'Present').length;
    const signedOutCount = records.filter((r) => r.status === 'Signed-Out').length;
    const lateCount = records.filter((r) => r.status === 'Late').length;
    const leaveCount = records.filter((r) => r.status === 'Leave').length;
    const totalMinutesAll = records.reduce((acc, r) => acc + (r.effectiveTotalMinutes || 0), 0);
    const activeWorkers = records.filter((r) => r.effectiveTotalMinutes > 0).length;

    res.json({
      connected: true,
      date: targetDate,
      records,
      summary: {
        totalRecords: records.length,
        presentCount,
        signedOutCount,
        lateCount,
        leaveCount,
        avgMinutesWorked: activeWorkers > 0 ? Math.round(totalMinutesAll / activeWorkers) : 0,
        totalMinutesWorked: totalMinutesAll,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/attendance/employee/:phoneNumber', async (req, res) => {
  if (mongoose.connection.readyState !== 1) {
    return res.json({ connected: false, records: [] });
  }

  try {
    const { phoneNumber } = req.params;
    const { month } = req.query;
    const aliases = getPhoneAliases(phoneNumber);

    const docs = await Attendance.find({ phoneNumber: { $in: aliases } }).sort({ updatedAt: -1 });
    let records = docs.map(enrichAttendanceRecord);

    if (month && month !== 'all') {
      records = records.filter((r) => (r.date || '').startsWith(month));
    }

    records.sort((a, b) => (b.date || '').localeCompare(a.date || ''));

    const daysWorked = records.filter((r) => r.status === 'Present' || r.status === 'Signed-Out').length;
    const lateDays = records.filter((r) => r.status === 'Late').length;
    const leaveDays = records.filter((r) => r.status === 'Leave').length;
    const totalMinutes = records.reduce((sum, r) => sum + (r.effectiveTotalMinutes || 0), 0);
    const avgMinutes = daysWorked > 0 ? Math.round(totalMinutes / daysWorked) : 0;

    res.json({
      connected: true,
      phoneNumber,
      month: month || 'all',
      stats: {
        daysWorked,
        lateDays,
        leaveDays,
        totalMinutes,
        totalHoursNum: Number((totalMinutes / 60).toFixed(1)),
        totalShort: formatShortHours(totalMinutes),
        avgDailyHours: Number((avgMinutes / 60).toFixed(2)),
      },
      records,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/attendance/:id', async (req, res) => {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({ error: 'MongoDB Atlas not connected' });
  }
  try {
    const { status, note } = req.body;
    const update = {};
    if (status) update.status = status;
    if (note !== undefined) update.note = note;

    const updated = await Attendance.findByIdAndUpdate(req.params.id, { $set: update }, { new: true });
    if (!updated) return res.status(404).json({ error: 'Record not found' });
    res.json({ record: enrichAttendanceRecord(updated) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = { app, ensureDatabase, PORT };
