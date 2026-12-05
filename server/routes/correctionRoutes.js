const express = require('express');
const CorrectionRequest = require('../models/CorrectionRequest');
const Attendance = require('../models/Attendance');
const Employee = require('../models/Employee');
const SystemSetting = require('../models/SystemSetting');
const { requireAuth, requireRole } = require('../middleware/auth');
const {
  normalizePhoneNumber,
  getPhoneAliases,
  validateAndComputeEditedSessions,
} = require('../utils/attendanceEngine');
const { recordAuditLog } = require('../utils/auditLogger');

const router = express.Router();
router.use(requireAuth);

router.get('/', async (req, res) => {
  try {
    const query = {};
    if (req.user.role === 'staff') {
      query.$or = [
        ...(req.user.empId ? [{ empId: req.user.empId }] : []),
        ...(req.user.phoneNumber ? [{ phoneNumber: req.user.phoneNumber }] : []),
      ];
    } else if (req.user.role !== 'super_admin') {
      return res.status(403).json({ error: 'Forbidden: Only Super Admin reviews attendance correction requests' });
    }

    const corrections = await CorrectionRequest.find(query).sort({ createdAt: -1 }).lean();
    res.json({ corrections });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', requireRole('staff'), async (req, res) => {
  try {
    const { date, requestedPunchIn, requestedPunchOut, requestedStatus = 'Present', reason } = req.body || {};
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return res.status(400).json({ error: 'Valid attendance date (YYYY-MM-DD) is required' });
    }
    if (!String(reason || '').trim()) {
      return res.status(400).json({ error: 'Explanation reason is required' });
    }

    const emp = await Employee.findOne(
      req.user.employeeId ? { _id: req.user.employeeId } : { empId: req.user.empId }
    ).lean();
    if (!emp) return res.status(404).json({ error: 'Employee profile not found' });

    const phone = normalizePhoneNumber(emp.whatsappNumber || emp.phoneNumber);
    const aliases = getPhoneAliases(phone, [emp]);
    const existingAtt = await Attendance.findOne({
      $or: [{ empId: emp.empId, date }, { phoneNumber: { $in: aliases }, date }],
    }).lean();

    const created = await CorrectionRequest.create({
      employeeId: emp._id,
      empId: emp.empId,
      employeeName: emp.name,
      phoneNumber: phone,
      attendanceId: existingAtt?._id || null,
      date,
      requestedPunchIn: requestedPunchIn || null,
      requestedPunchOut: requestedPunchOut || null,
      requestedStatus,
      reason: String(reason).trim(),
      status: 'Pending',
    });

    await recordAuditLog({
      req,
      action: 'CORRECTION_REQUESTED',
      targetType: 'CorrectionRequest',
      targetId: created._id,
      targetLabel: `${emp.name} (${date})`,
      newValues: { date, requestedPunchIn, requestedPunchOut, requestedStatus },
      reason: created.reason,
    });

    res.status(201).json({ correction: created });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.patch('/:id/review', requireRole('super_admin'), async (req, res) => {
  try {
    const {
      status,
      reviewNote = '',
      date,
      sessions,
      approvedPunchIn,
      approvedPunchOut,
      approvedStatus,
      approvedNote,
    } = req.body || {};

    if (status !== 'Approved' && status !== 'Rejected') {
      return res.status(400).json({ error: 'Status must be Approved or Rejected' });
    }

    const corr = await CorrectionRequest.findById(req.params.id);
    if (!corr) return res.status(404).json({ error: 'Correction request not found' });

    const prevRequestState = { status: corr.status, reviewNote: corr.reviewNote };
    corr.status = status;
    corr.reviewedBy = req.user.email;
    corr.reviewedAt = new Date();
    corr.reviewNote = String(reviewNote).trim();
    await corr.save();

    let updatedAttendance = null;
    if (status === 'Approved') {
      const policy = (await SystemSetting.findOne({ key: 'company_policy' }).lean()) || {};
      const emp = await Employee.findOne({ empId: corr.empId }).lean();
      const aliases = getPhoneAliases(corr.phoneNumber, emp ? [emp] : []);

      const targetDate =
        date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : corr.date;

      let att = await Attendance.findOne({
        $or: [
          ...(corr.attendanceId ? [{ _id: corr.attendanceId }] : []),
          { empId: corr.empId, date: targetDate },
          { phoneNumber: { $in: aliases }, date: targetDate },
        ],
      });

      const finalStatus = approvedStatus || corr.requestedStatus || att?.status || 'Present';
      const finalNote =
        approvedNote !== undefined
          ? String(approvedNote).trim()
          : att?.note || corr.reason;

      // Use Super Admin-edited multi-session list if provided, otherwise fallback to edited/requested single pair
      let sessionInput = [];
      if (Array.isArray(sessions) && sessions.length > 0) {
        sessionInput = sessions.map((s) => ({
          signInTimeStr: s.signInTimeStr,
          signOutTimeStr: s.signOutTimeStr || null,
          note: s.note || '',
          source: 'correction',
        }));
      } else {
        const finalIn = approvedPunchIn !== undefined ? approvedPunchIn : corr.requestedPunchIn;
        const finalOut = approvedPunchOut !== undefined ? approvedPunchOut : corr.requestedPunchOut;
        if (finalIn) {
          sessionInput = [
            {
              signInTimeStr: finalIn,
              signOutTimeStr: finalOut || null,
              note: `Approved appeal: ${corr.reviewNote || corr.reason}`,
              source: 'correction',
            },
          ];
        }
      }

      const computed =
        sessionInput.length > 0
          ? validateAndComputeEditedSessions(sessionInput, targetDate, policy)
          : null;

      const editSummary = corr.reviewNote
        ? `Appeal approved & adjusted: ${corr.reviewNote}`
        : `Approved staff appeal: ${corr.reason}`;

      if (!att) {
        att = await Attendance.create({
          employeeId: corr.employeeId,
          empId: corr.empId,
          name: corr.employeeName,
          phoneNumber: corr.phoneNumber,
          date: targetDate,
          ...(computed || {}),
          status: finalStatus,
          note: finalNote || null,
          isManuallyEdited: true,
          manualOverrideFields: ['sessions', 'date', 'status', 'note'],
          lastEditedBy: req.user.email,
          lastEditedAt: new Date(),
          editReason: editSummary,
        });
      } else {
        const prevAttSnapshot = {
          date: att.date,
          status: att.status,
          firstSignInTimeStr: att.firstSignInTimeStr,
          lastSignOutTimeStr: att.lastSignOutTimeStr,
          totalMinutesWorked: att.totalMinutesWorked,
          note: att.note,
        };

        if (computed) {
          att.sessions = computed.sessions;
          att.firstSignInTime = computed.firstSignInTime;
          att.firstSignInTimeStr = computed.firstSignInTimeStr;
          att.lastSignOutTime = computed.lastSignOutTime;
          att.lastSignOutTimeStr = computed.lastSignOutTimeStr;
          att.signInTime = computed.firstSignInTime;
          att.signOutTime = computed.lastSignOutTime;
          att.totalMinutesWorked = computed.totalMinutesWorked;
          att.breakMinutes = computed.breakMinutes;
          att.overtimeMinutes = computed.overtimeMinutes;
          att.totalHours = computed.totalHours;
        }
        att.date = targetDate;
        att.status = finalStatus;
        if (approvedNote !== undefined || !att.note) {
          att.note = finalNote || null;
        }
        att.isManuallyEdited = true;
        att.manualOverrideFields = ['sessions', 'date', 'status', 'note'];
        att.lastEditedBy = req.user.email;
        att.lastEditedAt = new Date();
        att.editReason = editSummary;
        await att.save();

        await recordAuditLog({
          req,
          action: 'ATTENDANCE_EDITED',
          targetType: 'Attendance',
          targetId: att._id,
          targetLabel: `${att.name} (${att.date})`,
          previousValues: prevAttSnapshot,
          newValues: {
            date: att.date,
            status: att.status,
            firstSignInTimeStr: att.firstSignInTimeStr,
            lastSignOutTimeStr: att.lastSignOutTimeStr,
            totalMinutesWorked: att.totalMinutesWorked,
            note: att.note,
          },
          reason: editSummary,
        });
      }
      updatedAttendance = att;
    }

    await recordAuditLog({
      req,
      action: status === 'Approved' ? 'CORRECTION_APPROVED' : 'CORRECTION_REJECTED',
      targetType: 'CorrectionRequest',
      targetId: corr._id,
      targetLabel: `${corr.employeeName} (${corr.date})`,
      previousValues: prevRequestState,
      newValues: {
        status,
        reviewNote: corr.reviewNote,
        approvedStatus: updatedAttendance?.status || null,
        approvedPunchIn: updatedAttendance?.firstSignInTimeStr || null,
        approvedPunchOut: updatedAttendance?.lastSignOutTimeStr || null,
        approvedNote: updatedAttendance?.note || null,
      },
      reason: corr.reviewNote || corr.reason,
    });

    res.json({ correction: corr, attendance: updatedAttendance });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;
