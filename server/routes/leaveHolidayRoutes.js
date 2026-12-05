const express = require('express');
const LeaveRequest = require('../models/LeaveRequest');
const Holiday = require('../models/Holiday');
const Employee = require('../models/Employee');
const Attendance = require('../models/Attendance');
const { requireAuth, requireRole } = require('../middleware/auth');
const { recordAuditLog } = require('../utils/auditLogger');
const { normalizePhoneNumber } = require('../utils/attendanceEngine');

const router = express.Router();

function computeDaysInclusive(fromDate, toDate) {
  const [y1, m1, d1] = fromDate.split('-').map(Number);
  const [y2, m2, d2] = toDate.split('-').map(Number);
  const diff = (Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000;
  return diff >= 0 ? Math.floor(diff) + 1 : 0;
}

// ==========================================
// Leave Management
// ==========================================
router.get('/leaves', requireAuth, async (req, res) => {
  try {
    const query = {};
    if (req.user.role === 'staff') {
      query.$or = [
        ...(req.user.empId ? [{ empId: req.user.empId }] : []),
        ...(req.user.phoneNumber ? [{ phoneNumber: req.user.phoneNumber }] : []),
      ];
    } else if (req.query.status && req.query.status !== 'all') {
      query.status = req.query.status;
    }

    const leaves = await LeaveRequest.find(query).sort({ createdAt: -1 }).lean();
    res.json({ leaves });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/leaves', requireAuth, async (req, res) => {
  try {
    const { empId, leaveType = 'Casual', fromDate, toDate, reason } = req.body || {};
    if (!fromDate || !toDate || !/^\d{4}-\d{2}-\d{2}$/.test(fromDate) || !/^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
      return res.status(400).json({ error: 'Valid From Date and To Date (YYYY-MM-DD) are required' });
    }
    const daysCount = computeDaysInclusive(fromDate, toDate);
    if (daysCount <= 0) {
      return res.status(400).json({ error: 'To Date must be on or after From Date' });
    }
    if (!String(reason || '').trim()) {
      return res.status(400).json({ error: 'Leave reason is required' });
    }

    let emp = null;
    if (req.user.role === 'staff') {
      emp = await Employee.findOne(
        req.user.employeeId ? { _id: req.user.employeeId } : { empId: req.user.empId }
      ).lean();
    } else {
      emp = await Employee.findOne({ empId }).lean();
    }

    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    const created = await LeaveRequest.create({
      employeeId: emp._id,
      empId: emp.empId,
      employeeName: emp.name,
      phoneNumber: normalizePhoneNumber(emp.whatsappNumber || emp.phoneNumber),
      leaveType,
      fromDate,
      toDate,
      daysCount,
      reason: String(reason).trim(),
      status: 'Pending',
      source: req.user.role === 'staff' ? 'portal' : 'admin',
    });

    await recordAuditLog({
      req,
      action: 'LEAVE_REQUESTED',
      targetType: 'LeaveRequest',
      targetId: created._id,
      targetLabel: `${emp.name} (${fromDate} – ${toDate})`,
      newValues: { leaveType, fromDate, toDate, daysCount, reason: created.reason },
    });

    res.status(201).json({ leave: created });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.patch('/leaves/:id/review', requireAuth, requireRole('super_admin', 'manager'), async (req, res) => {
  try {
    const { status, reviewNote = '' } = req.body || {};
    if (status !== 'Approved' && status !== 'Rejected') {
      return res.status(400).json({ error: 'Status must be Approved or Rejected' });
    }

    const leave = await LeaveRequest.findById(req.params.id);
    if (!leave) return res.status(404).json({ error: 'Leave request not found' });

    const prevStatus = leave.status;
    leave.status = status;
    leave.reviewedBy = req.user.email;
    leave.reviewedAt = new Date();
    leave.reviewNote = String(reviewNote).trim();
    await leave.save();

    // If approved, also reflect on attendance records in date range (without overwriting manual edits)
    if (status === 'Approved') {
      let cur = leave.fromDate;
      const [y2, m2, d2] = leave.toDate.split('-').map(Number);
      const endMs = Date.UTC(y2, m2 - 1, d2);
      while (true) {
        const [y1, m1, d1] = cur.split('-').map(Number);
        if (Date.UTC(y1, m1 - 1, d1) > endMs) break;
        const existing = await Attendance.findOne({ phoneNumber: leave.phoneNumber, date: cur });
        if (!existing) {
          await Attendance.create({
            employeeId: leave.employeeId,
            empId: leave.empId,
            name: leave.employeeName,
            phoneNumber: leave.phoneNumber,
            date: cur,
            status: 'Leave',
            note: `Approved ${leave.leaveType} Leave: ${leave.reason}`,
          });
        } else if (!existing.isManuallyEdited && !existing.firstSignInTimeStr) {
          existing.status = 'Leave';
          existing.note = `Approved ${leave.leaveType} Leave: ${leave.reason}`;
          await existing.save();
        }
        const nextDt = new Date(Date.UTC(y1, m1 - 1, d1 + 1));
        cur = nextDt.toISOString().slice(0, 10);
      }
    }

    await recordAuditLog({
      req,
      action: status === 'Approved' ? 'LEAVE_APPROVED' : 'LEAVE_REJECTED',
      targetType: 'LeaveRequest',
      targetId: leave._id,
      targetLabel: `${leave.employeeName} (${leave.fromDate} – ${leave.toDate})`,
      previousValues: { status: prevStatus },
      newValues: { status, reviewNote: leave.reviewNote },
      reason: leave.reviewNote,
    });

    res.json({ leave });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// Holiday Management
// ==========================================
router.get('/holidays', requireAuth, async (req, res) => {
  try {
    const query = req.user.role === 'super_admin' ? {} : { isActive: true };
    const holidays = await Holiday.find(query).sort({ date: 1 }).lean();
    res.json({ holidays });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/holidays', requireAuth, requireRole('super_admin'), async (req, res) => {
  try {
    const { name, date, type = 'Public', description = '' } = req.body || {};
    if (!name?.trim() || !date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return res.status(400).json({ error: 'Holiday name and YYYY-MM-DD date are required' });
    }
    const existing = await Holiday.findOne({ date });
    if (existing) {
      return res.status(409).json({ error: `A holiday already exists on ${date}` });
    }
    const created = await Holiday.create({
      name: name.trim(),
      date,
      type,
      description: String(description).trim(),
      isActive: true,
      createdBy: req.user.email,
    });

    await recordAuditLog({
      req,
      action: 'HOLIDAY_CREATED',
      targetType: 'Holiday',
      targetId: created._id,
      targetLabel: `${created.name} (${created.date})`,
      newValues: { name: created.name, date: created.date, type: created.type },
    });

    res.status(201).json({ holiday: created });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/holidays/:id', requireAuth, requireRole('super_admin'), async (req, res) => {
  try {
    const holiday = await Holiday.findById(req.params.id);
    if (!holiday) return res.status(404).json({ error: 'Holiday not found' });

    const prev = { name: holiday.name, date: holiday.date, type: holiday.type, isActive: holiday.isActive };
    const { name, date, type, description, isActive } = req.body || {};
    if (name !== undefined) holiday.name = String(name).trim();
    if (date !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(date)) holiday.date = date;
    if (type !== undefined) holiday.type = type;
    if (description !== undefined) holiday.description = String(description).trim();
    if (isActive !== undefined) holiday.isActive = Boolean(isActive);
    await holiday.save();

    await recordAuditLog({
      req,
      action: 'HOLIDAY_UPDATED',
      targetType: 'Holiday',
      targetId: holiday._id,
      targetLabel: `${holiday.name} (${holiday.date})`,
      previousValues: prev,
      newValues: { name: holiday.name, date: holiday.date, type: holiday.type, isActive: holiday.isActive },
    });

    res.json({ holiday });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
