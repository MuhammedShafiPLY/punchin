const express = require('express');
const Attendance = require('../models/Attendance');
const Employee = require('../models/Employee');
const LeaveRequest = require('../models/LeaveRequest');
const SystemSetting = require('../models/SystemSetting');
const AuditLog = require('../models/AuditLog');
const SyncLog = require('../models/SyncLog');
const { requireAuth, requireRole } = require('../middleware/auth');
const { runSafeMigration } = require('../scripts/migrateDatabase');
const {
  normalizePhoneNumber,
  getPhoneAliases,
  getTodayDateString,
  formatDisplayTime,
  formatMinutesToHoursAndMinutes,
  parseWhatsAppCommand,
} = require('../utils/attendanceEngine');
const { recordAuditLog } = require('../utils/auditLogger');

const router = express.Router();

// ==========================================
// System Settings (Read: Authenticated, Write: Super Admin Only)
// ==========================================
router.get('/settings', requireAuth, async (req, res) => {
  try {
    let settings = await SystemSetting.findOne({ key: 'company_policy' }).lean();
    if (!settings) {
      settings = await SystemSetting.create({ key: 'company_policy' });
    }
    res.json({ settings });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/settings', requireAuth, requireRole('super_admin'), async (req, res) => {
  try {
    const existing = await SystemSetting.findOne({ key: 'company_policy' });
    const prev = existing ? existing.toObject() : {};

    const allowed = [
      'companyName',
      'officeStartTime',
      'officeEndTime',
      'timezone',
      'workingDays',
      'weeklyOffDays',
      'secondSaturdayHoliday',
      'gracePeriodMinutes',
      'standardDailyHours',
      'halfDayThresholdHours',
      'breakDeductionPolicy',
      'fixedBreakMinutes',
      'overtimeEnabled',
      'overtimeThresholdHours',
      'allowOvernightSessions',
      'absenceCutoffTime',
      'whatsappGroupName',
      'whatsappAutoSync',
    ];

    const updates = { updatedBy: req.user.email };
    for (const key of allowed) {
      if (req.body[key] !== undefined) updates[key] = req.body[key];
    }

    const updated = await SystemSetting.findOneAndUpdate(
      { key: 'company_policy' },
      { $set: updates },
      { upsert: true, new: true }
    );

    await recordAuditLog({
      req,
      action: 'SETTINGS_UPDATED',
      targetType: 'SystemSetting',
      targetId: 'company_policy',
      targetLabel: 'Company Attendance Policy',
      previousValues: prev,
      newValues: updates,
    });

    res.json({ settings: updated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// Immutable Activity / Audit Logs (Super Admin Only)
// ==========================================
router.get('/audit-logs', requireAuth, requireRole('super_admin'), async (req, res) => {
  try {
    const { action = 'all', search = '', page = 1, limit = 30 } = req.query;
    const query = {};
    if (action !== 'all') query.action = action;

    let logs = await AuditLog.find(query).sort({ createdAt: -1 }).limit(500).lean();
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      logs = logs.filter(
        (l) =>
          (l.actorEmail || '').toLowerCase().includes(q) ||
          (l.targetLabel || '').toLowerCase().includes(q) ||
          (l.action || '').toLowerCase().includes(q) ||
          (l.reason || '').toLowerCase().includes(q)
      );
    }

    const totalCount = logs.length;
    const p = Math.max(1, Number(page) || 1);
    const lim = Math.min(100, Math.max(10, Number(limit) || 30));
    const sliced = logs.slice((p - 1) * lim, p * lim);

    res.json({
      totalCount,
      page: p,
      totalPages: Math.max(1, Math.ceil(totalCount / lim)),
      logs: sliced,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// WhatsApp Sync Logs & Manual Sync (Super Admin Only)
// ==========================================
router.get('/sync-logs', requireAuth, requireRole('super_admin'), async (req, res) => {
  try {
    const logs = await SyncLog.find().sort({ createdAt: -1 }).limit(50).lean();
    const lastSuccess = logs.find((l) => l.status === 'success') || null;
    res.json({ logs, lastSuccess });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/whatsapp/sync', requireAuth, requireRole('super_admin'), async (req, res) => {
  try {
    await runSafeMigration();
    const count = await Attendance.countDocuments();
    const syncEntry = await SyncLog.create({
      source: 'manual_sync',
      status: 'success',
      recordsProcessed: count,
      message: `Synchronized ${count} WhatsApp attendance records cleanly while preserving manual overrides.`,
      triggeredBy: req.user.email,
    });

    await recordAuditLog({
      req,
      action: 'WHATSAPP_SYNC',
      targetType: 'SyncLog',
      targetId: syncEntry._id,
      targetLabel: `Synced ${count} records`,
    });

    res.json({ ok: true, recordsProcessed: count, syncLog: syncEntry });
  } catch (err) {
    await SyncLog.create({
      source: 'manual_sync',
      status: 'error',
      message: err.message,
      triggeredBy: req.user.email,
    });
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// Secure WhatsApp Webhook Ingestion (Preserves manual admin edits!)
// ==========================================
router.post('/whatsapp/ingest', async (req, res) => {
  try {
    const configuredSecret = process.env.WHATSAPP_WEBHOOK_SECRET || '';
    if (configuredSecret && req.headers['x-whatsapp-secret'] !== configuredSecret) {
      return res.status(401).json({ error: 'Invalid webhook signature' });
    }

    const { senderPhone, messageText, messageId = null, timestamp = null } = req.body || {};
    if (!senderPhone || !messageText) {
      return res.status(400).json({ error: 'senderPhone and messageText are required' });
    }

    const policy = (await SystemSetting.findOne({ key: 'company_policy' }).lean()) || {};
    const timezone = policy.timezone || 'Asia/Kolkata';
    const cleanPhone = normalizePhoneNumber(senderPhone);

    // Match ONLY registered employees
    const employees = await Employee.find().lean();
    const emp = employees.find(
      (e) =>
        normalizePhoneNumber(e.whatsappNumber || e.phoneNumber) === cleanPhone ||
        e.privacyLid === String(senderPhone).split('@')[0]
    );

    if (!emp) {
      await SyncLog.create({
        source: 'whatsapp_webhook',
        status: 'warning',
        unrecognizedCount: 1,
        unrecognizedDetails: [{ senderPhone, messageText }],
        message: `Ignored WhatsApp message from unregistered number: ${senderPhone}`,
        triggeredBy: 'webhook',
      });
      return res.status(404).json({ ignored: true, reason: 'Unregistered employee WhatsApp number' });
    }

    const parsed = parseWhatsAppCommand(messageText);
    if (parsed.intent === 'OTHER') {
      return res.json({ ignored: true, reason: 'Message is not an attendance command' });
    }

    const eventDate = timestamp ? new Date(timestamp) : new Date();
    const dateStr = getTodayDateString(timezone, eventDate);
    const timeStr = formatDisplayTime(eventDate, timezone);
    const aliases = getPhoneAliases(emp.whatsappNumber || emp.phoneNumber, [emp]);

    let record = await Attendance.findOne({
      $or: [{ empId: emp.empId, date: dateStr }, { phoneNumber: { $in: aliases }, date: dateStr }],
    });

    // Duplicate messageId protection
    if (messageId && record?.rawWhatsappEvents?.some((ev) => ev.messageId === messageId)) {
      return res.json({ duplicate: true, recordId: record._id });
    }

    const rawEvent = {
      messageId,
      eventType: parsed.intent,
      rawText: messageText,
      receivedAt: eventDate,
      senderRaw: senderPhone,
    };

    // CRITICAL: Preserve authorized manual admin edits!
    if (record?.isManuallyEdited) {
      record.rawWhatsappEvents.push(rawEvent);
      await record.save();
      await SyncLog.create({
        source: 'whatsapp_webhook',
        status: 'success',
        recordsProcessed: 1,
        message: `Logged raw WhatsApp event (${parsed.intent}) for ${emp.name} without overwriting admin correction.`,
        triggeredBy: 'webhook',
      });
      return res.json({ preservedManualEdit: true, record });
    }

    if (parsed.intent === 'LEAVE') {
      // Do NOT automatically treat a WhatsApp leave notification as Approved Leave! Create Pending LeaveRequest.
      await LeaveRequest.create({
        employeeId: emp._id,
        empId: emp.empId,
        employeeName: emp.name,
        phoneNumber: cleanPhone,
        leaveType: 'Casual',
        fromDate: dateStr,
        toDate: dateStr,
        daysCount: 1,
        reason: parsed.note || messageText,
        status: 'Pending',
        source: 'whatsapp',
      });

      if (!record) {
        record = await Attendance.create({
          employeeId: emp._id,
          empId: emp.empId,
          name: emp.name,
          phoneNumber: cleanPhone,
          date: dateStr,
          status: 'Pending',
          note: `Leave notice (Pending approval): ${messageText}`,
          rawWhatsappEvents: [rawEvent],
        });
      } else {
        record.rawWhatsappEvents.push(rawEvent);
        record.note = `Leave notice (Pending approval): ${messageText}`;
        await record.save();
      }
      return res.json({ ok: true, leaveRequestCreated: true, status: 'Pending', record });
    }

    if (parsed.intent === 'SIGN_IN' || parsed.intent === 'BREAK_END') {
      if (!record) {
        record = await Attendance.create({
          employeeId: emp._id,
          empId: emp.empId,
          name: emp.name,
          phoneNumber: cleanPhone,
          date: dateStr,
          sessions: [
            {
              sessionNumber: 1,
              signInTime: eventDate,
              signInTimeStr: timeStr,
              note: parsed.note,
              source: 'whatsapp',
            },
          ],
          firstSignInTime: eventDate,
          firstSignInTimeStr: timeStr,
          signInTime: eventDate,
          status: 'Present',
          note: parsed.note,
          rawWhatsappEvents: [rawEvent],
        });
      } else {
        const last = record.sessions[record.sessions.length - 1];
        if (!last || last.signOutTime) {
          record.sessions.push({
            sessionNumber: (last?.sessionNumber || 0) + 1,
            signInTime: eventDate,
            signInTimeStr: timeStr,
            note: parsed.note,
            source: 'whatsapp',
          });
        }
        if (!record.firstSignInTime) {
          record.firstSignInTime = eventDate;
          record.firstSignInTimeStr = timeStr;
        }
        record.status = 'Present';
        record.rawWhatsappEvents.push(rawEvent);
        await record.save();
      }
      return res.json({ ok: true, intent: parsed.intent, record });
    }

    if (parsed.intent === 'SIGN_OUT' || parsed.intent === 'BREAK_START') {
      if (!record) {
        record = await Attendance.create({
          employeeId: emp._id,
          empId: emp.empId,
          name: emp.name,
          phoneNumber: cleanPhone,
          date: dateStr,
          sessions: [
            {
              sessionNumber: 1,
              signInTime: eventDate,
              signInTimeStr: timeStr,
              signOutTime: eventDate,
              signOutTimeStr: timeStr,
              durationMinutes: 0,
              note: parsed.note,
              source: 'whatsapp',
            },
          ],
          lastSignOutTime: eventDate,
          lastSignOutTimeStr: timeStr,
          status: 'Present',
          rawWhatsappEvents: [rawEvent],
        });
      } else {
        const openSession = record.sessions.slice().reverse().find((s) => !s.signOutTime);
        if (openSession) {
          openSession.signOutTime = eventDate;
          openSession.signOutTimeStr = timeStr;
          const mins = Math.max(0, Math.floor((eventDate.getTime() - new Date(openSession.signInTime).getTime()) / 60000));
          openSession.durationMinutes = mins;
          openSession.durationStr = formatMinutesToHoursAndMinutes(mins);
          if (parsed.intent === 'BREAK_START') openSession.note = parsed.note || 'Break';
        }
        const totalMins = record.sessions.reduce((sum, s) => sum + (s.durationMinutes || 0), 0);
        record.lastSignOutTime = eventDate;
        record.lastSignOutTimeStr = timeStr;
        record.signOutTime = eventDate;
        record.totalMinutesWorked = totalMins;
        record.totalHours = formatMinutesToHoursAndMinutes(totalMins);
        record.status = 'Present';
        record.rawWhatsappEvents.push(rawEvent);
        await record.save();
      }
      return res.json({ ok: true, intent: parsed.intent, record });
    }

    if (parsed.intent === 'LATE') {
      if (!record) {
        record = await Attendance.create({
          employeeId: emp._id,
          empId: emp.empId,
          name: emp.name,
          phoneNumber: cleanPhone,
          date: dateStr,
          status: 'Late',
          note: parsed.note,
          rawWhatsappEvents: [rawEvent],
        });
      } else {
        record.note = parsed.note || record.note;
        if (record.status === 'Pending') record.status = 'Late';
        record.rawWhatsappEvents.push(rawEvent);
        await record.save();
      }
      return res.json({ ok: true, intent: 'LATE', record });
    }

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
