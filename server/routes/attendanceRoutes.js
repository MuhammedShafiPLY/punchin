const express = require('express');
const Attendance = require('../models/Attendance');
const Employee = require('../models/Employee');
const Holiday = require('../models/Holiday');
const LeaveRequest = require('../models/LeaveRequest');
const SystemSetting = require('../models/SystemSetting');
const AuditLog = require('../models/AuditLog');
const { requireAuth, requireRole } = require('../middleware/auth');
const {
  normalizePhoneNumber,
  getPhoneAliases,
  getTodayDateString,
  getCurrentMinutesInTz,
  normalizeDateString,
  formatShortHours,
  getCalendarDayType,
  classifyAttendance,
  validateAndComputeEditedSessions,
} = require('../utils/attendanceEngine');
const { recordAuditLog } = require('../utils/auditLogger');

const router = express.Router();
router.use(requireAuth);

async function loadContextData() {
  const [policyDoc, employees, holidays, approvedLeaves] = await Promise.all([
    SystemSetting.findOne({ key: 'company_policy' }).lean(),
    Employee.find().lean(),
    Holiday.find({ isActive: true }).lean(),
    LeaveRequest.find({ status: 'Approved' }).lean(),
  ]);

  const policy = policyDoc || {
    officeStartTime: '09:30',
    officeEndTime: '17:30',
    timezone: 'Asia/Kolkata',
    workingDays: [1, 2, 3, 4, 5, 6],
    weeklyOffDays: [0],
    secondSaturdayHoliday: true,
    gracePeriodMinutes: 10,
    standardDailyHours: 8,
    halfDayThresholdHours: 4,
    breakDeductionPolicy: 'gaps_only',
    fixedBreakMinutes: 0,
    overtimeEnabled: true,
    overtimeThresholdHours: 8,
    absenceCutoffTime: '18:00',
  };

  const holidaysMap = new Map();
  holidays.forEach((h) => holidaysMap.set(h.date, h));

  const empByPhone = new Map();
  const empById = new Map();
  employees.forEach((e) => {
    const canon = normalizePhoneNumber(e.whatsappNumber || e.phoneNumber);
    if (canon) empByPhone.set(canon, e);
    if (e.privacyLid) empByPhone.set(e.privacyLid, e);
    empById.set(String(e._id), e);
    if (e.empId) empById.set(e.empId, e);
  });

  // Build approvedLeaveLookup: Map<empKey, Set<dateStr>> — helper check function
  function hasApprovedLeaveOn(emp, dateStr) {
    const canonPhone = normalizePhoneNumber(emp.whatsappNumber || emp.phoneNumber);
    return approvedLeaves.some(
      (lv) =>
        (lv.empId === emp.empId ||
          normalizePhoneNumber(lv.phoneNumber) === canonPhone) &&
        lv.fromDate <= dateStr &&
        dateStr <= lv.toDate
    );
  }

  return { policy, employees, holidaysMap, empByPhone, empById, approvedLeaves, hasApprovedLeaveOn };
}

function addDays(dateStr, deltaDays) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function resolveDateRange({ datePreset = 'today', date, startDate, endDate, month, year }, todayStr) {
  if (datePreset === 'all') {
    return { mode: 'all', startDate: null, endDate: null, label: 'All Recorded Dates' };
  }
  if (datePreset === 'specific' && date) {
    return { mode: 'single', startDate: date, endDate: date, label: date };
  }
  if (datePreset === 'custom' && startDate && endDate) {
    return { mode: 'range', startDate, endDate, label: `${startDate} to ${endDate}` };
  }
  if (datePreset === 'yesterday') {
    const yest = addDays(todayStr, -1);
    return { mode: 'single', startDate: yest, endDate: yest, label: `Yesterday (${yest})` };
  }
  if (datePreset === 'this_week') {
    const [y, m, d] = todayStr.split('-').map(Number);
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    const diffToMon = dow === 0 ? -6 : 1 - dow;
    const start = addDays(todayStr, diffToMon);
    return { mode: 'range', startDate: start, endDate: todayStr, label: `This Week (${start} – ${todayStr})` };
  }
  if (datePreset === 'last_week') {
    const [y, m, d] = todayStr.split('-').map(Number);
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    const diffToMon = dow === 0 ? -6 : 1 - dow;
    const thisMon = addDays(todayStr, diffToMon);
    const start = addDays(thisMon, -7);
    const end = addDays(thisMon, -1);
    return { mode: 'range', startDate: start, endDate: end, label: `Last Week (${start} – ${end})` };
  }
  if (datePreset === 'this_month') {
    const prefix = todayStr.slice(0, 7);
    const start = `${prefix}-01`;
    return { mode: 'range', startDate: start, endDate: todayStr, label: `This Month (${prefix})` };
  }
  if (datePreset === 'last_month') {
    const [y, m] = todayStr.split('-').map(Number);
    const prev = new Date(Date.UTC(y, m - 2, 1));
    const prefix = prev.toISOString().slice(0, 7);
    const lastDay = new Date(Date.UTC(prev.getUTCFullYear(), prev.getUTCMonth() + 1, 0))
      .toISOString()
      .slice(0, 10);
    return { mode: 'range', startDate: `${prefix}-01`, endDate: lastDay, label: `Last Month (${prefix})` };
  }
  if (datePreset === 'month' && month) {
    const targetPrefix = month.includes('-') ? month : `${year || todayStr.slice(0, 4)}-${String(month).padStart(2, '0')}`;
    const [yy, mm] = targetPrefix.split('-').map(Number);
    const lastDay = new Date(Date.UTC(yy, mm, 0)).toISOString().slice(0, 10);
    return { mode: 'range', startDate: `${targetPrefix}-01`, endDate: lastDay, label: targetPrefix };
  }
  if (datePreset === 'year' && year) {
    return { mode: 'range', startDate: `${year}-01-01`, endDate: `${year}-12-31`, label: `Year ${year}` };
  }

  // Default: Today
  return { mode: 'single', startDate: todayStr, endDate: todayStr, label: `Today (${todayStr})` };
}

function buildNormalizedAttendanceRow(rawDoc, emp, dateStr, ctx, todayStr, nowMinutes, now) {
  const { policy, holidaysMap, hasApprovedLeaveOn } = ctx;
  const approvedLeave = emp ? hasApprovedLeaveOn(emp, dateStr) : false;

  const classified = classifyAttendance({
    rawRecord: rawDoc,
    dateStr,
    todayStr,
    nowMinutes,
    policy,
    hasApprovedLeave: approvedLeave,
    holidaysMap,
    now,
  });

  const phone = emp
    ? normalizePhoneNumber(emp.whatsappNumber || emp.phoneNumber)
    : normalizePhoneNumber(rawDoc?.phoneNumber);

  return {
    _id: rawDoc ? String(rawDoc._id) : `synthetic-${emp?.empId || phone}-${dateStr}`,
    isSynthetic: !rawDoc,
    empId: emp?.empId || rawDoc?.empId || 'UNLINKED',
    employeeId: emp?._id ? String(emp._id) : rawDoc?.employeeId ? String(rawDoc.employeeId) : null,
    name: emp?.name || rawDoc?.name || 'Unknown Member',
    department: emp?.department || 'Operations',
    designation: emp?.designation || emp?.role || 'Team Member',
    photoUrl: emp?.photoUrl || '',
    phoneNumber: phone,
    date: dateStr,
    firstPunchIn: classified.firstSignInStr || null,
    lastPunchOut: classified.lastSignOutStr || null,
    sessions: classified.enrichedSessions || [],
    sessionCount: (classified.enrichedSessions || []).length,
    breakMinutes: classified.breakMinutes || 0,
    breakDurationStr: formatShortHours(classified.breakMinutes || 0),
    finalizedMinutes: classified.finalizedMinutes || 0,
    estimatedLiveMinutes: classified.estimatedLiveMinutes || 0,
    totalWorkedMinutes: classified.effectiveTotalMinutes || 0,
    totalWorkedStr: formatShortHours(classified.effectiveTotalMinutes || 0),
    overtimeMinutes: classified.overtimeMinutes || 0,
    overtimeStr: formatShortHours(classified.overtimeMinutes || 0),
    attendanceStatus: classified.attendanceStatus,
    liveSessionStatus: classified.liveSessionStatus,
    hasOpenSession: Boolean(classified.hasOpenSession),
    missingPunchOut: Boolean(classified.missingPunchOut),
    note: rawDoc?.note || rawDoc?.reason || '',
    isManuallyEdited: Boolean(rawDoc?.isManuallyEdited),
    editReason: rawDoc?.editReason || null,
    lastEditedBy: rawDoc?.lastEditedBy || null,
    lastEditedAt: rawDoc?.lastEditedAt || null,
    updatedAt: rawDoc?.updatedAt || null,
  };
}

// ==========================================
// 1. Dashboard KPIs & Charts (Super Admin & Manager)
// ==========================================
router.get('/dashboard', requireRole('super_admin', 'manager'), async (req, res) => {
  try {
    const ctx = await loadContextData();
    const { policy, employees, empByPhone } = ctx;
    const timezone = policy.timezone || 'Asia/Kolkata';
    const now = new Date();
    const todayStr = getTodayDateString(timezone, now);
    const nowMinutes = getCurrentMinutesInTz(timezone, now);

    const activeEmployees = employees.filter((e) => e.status === 'Active');
    const period = resolveDateRange(req.query, todayStr);

    // Fetch all attendance docs once cleanly (indexed/bounded)
    const allDocs = await Attendance.find().sort({ updatedAt: -1 }).lean();

    // Index today's docs by unique canonical employee phone/empId (NEVER mix historical records!)
    const todayDocByEmpKey = new Map();
    for (const doc of allDocs) {
      const normDate = normalizeDateString(doc.date, doc.createdAt, timezone);
      if (normDate !== todayStr) continue;
      const canonPhone = normalizePhoneNumber(doc.phoneNumber);
      const emp = empByPhone.get(canonPhone) || empByPhone.get(doc.phoneNumber);
      const key = emp ? emp.empId : canonPhone;
      if (!todayDocByEmpKey.has(key)) {
        todayDocByEmpKey.set(key, { doc, emp });
      }
    }

    // Calculate Today's Headcount KPIs using unique active employees
    let presentToday = 0;
    let currentlyWorking = 0;
    let lateArrivalsToday = 0;
    let absentToday = 0;
    let onLeaveToday = 0;
    let completedWorkSessions = 0;
    let totalTodayWorkedMinutes = 0;
    let todayWorkersWithHours = 0;

    for (const emp of activeEmployees) {
      const entry = todayDocByEmpKey.get(emp.empId);
      const row = buildNormalizedAttendanceRow(entry?.doc || null, emp, todayStr, ctx, todayStr, nowMinutes, now);

      if (row.attendanceStatus === 'Present') presentToday++;
      if (row.attendanceStatus === 'Late') {
        lateArrivalsToday++;
        presentToday++; // Late employees are also physically/actively present
      }
      if (row.attendanceStatus === 'Half Day') presentToday++;
      if (row.attendanceStatus === 'Absent') absentToday++;
      if (row.attendanceStatus === 'Leave') onLeaveToday++;
      if (row.liveSessionStatus === 'Working') currentlyWorking++;
      if (row.liveSessionStatus === 'Completed') completedWorkSessions++;
      if (row.totalWorkedMinutes > 0) {
        totalTodayWorkedMinutes += row.totalWorkedMinutes;
        todayWorkersWithHours++;
      }
    }

    const avgWorkedHoursToday =
      todayWorkersWithHours > 0
        ? Number((totalTodayWorkedMinutes / todayWorkersWithHours / 60).toFixed(1))
        : 0;

    // Period Analytics (for charts & period summary)
    const periodDocs = allDocs.filter((doc) => {
      const d = normalizeDateString(doc.date, doc.createdAt, timezone);
      if (!d) return false;
      if (period.mode === 'all') return true;
      return d >= period.startDate && d <= period.endDate;
    });

    // Weekly Attendance Overview (last 7 days ending at period.endDate or todayStr)
    const anchorDate = period.endDate || todayStr;
    const weeklyOverview = [];
    for (let i = 6; i >= 0; i--) {
      const dStr = addDays(anchorDate, -i);
      const docsForDay = new Map();
      for (const doc of allDocs) {
        if (normalizeDateString(doc.date, doc.createdAt, timezone) === dStr) {
          const emp = empByPhone.get(normalizePhoneNumber(doc.phoneNumber));
          if (emp) docsForDay.set(emp.empId, doc);
        }
      }
      let p = 0, l = 0, a = 0, lv = 0;
      for (const emp of activeEmployees) {
        const row = buildNormalizedAttendanceRow(docsForDay.get(emp.empId) || null, emp, dStr, ctx, todayStr, nowMinutes, now);
        if (row.attendanceStatus === 'Present' || row.attendanceStatus === 'Half Day') p++;
        else if (row.attendanceStatus === 'Late') l++;
        else if (row.attendanceStatus === 'Leave') lv++;
        else if (row.attendanceStatus === 'Absent') a++;
      }
      const [yy, mm, dd] = dStr.split('-').map(Number);
      const dayLabel = new Date(Date.UTC(yy, mm - 1, dd)).toLocaleDateString('en-US', {
        weekday: 'short',
        timeZone: 'UTC',
      });
      weeklyOverview.push({ date: dStr, label: dayLabel, present: p, late: l, absent: a, leave: lv });
    }

    // Employee Working Hours & Late Summary for the selected reporting period
    const hoursByEmp = new Map();
    const lateList = [];
    for (const doc of periodDocs) {
      const dStr = normalizeDateString(doc.date, doc.createdAt, timezone);
      const emp = empByPhone.get(normalizePhoneNumber(doc.phoneNumber));
      const row = buildNormalizedAttendanceRow(doc, emp, dStr, ctx, todayStr, nowMinutes, now);

      const prev = hoursByEmp.get(row.empId) || {
        empId: row.empId,
        name: row.name,
        department: row.department,
        totalMinutes: 0,
        days: 0,
      };
      prev.totalMinutes += row.totalWorkedMinutes;
      if (row.totalWorkedMinutes > 0) prev.days += 1;
      hoursByEmp.set(row.empId, prev);

      if (row.attendanceStatus === 'Late') {
        lateList.push({
          empId: row.empId,
          name: row.name,
          department: row.department,
          date: row.date,
          firstPunchIn: row.firstPunchIn,
          note: row.note,
        });
      }
    }

    const employeeWorkingHours = Array.from(hoursByEmp.values())
      .map((e) => ({
        ...e,
        totalHours: Number((e.totalMinutes / 60).toFixed(1)),
      }))
      .sort((a, b) => b.totalMinutes - a.totalMinutes);

    // Recent Attendance Activity (latest 10 updated records)
    const recentActivity = allDocs.slice(0, 10).map((doc) => {
      const dStr = normalizeDateString(doc.date, doc.createdAt, timezone);
      const emp = empByPhone.get(normalizePhoneNumber(doc.phoneNumber));
      return buildNormalizedAttendanceRow(doc, emp, dStr, ctx, todayStr, nowMinutes, now);
    });

    res.json({
      todayDate: todayStr,
      reportingPeriod: period,
      todayKpis: {
        totalActiveStaff: activeEmployees.length,
        presentToday,
        currentlyWorking,
        lateArrivalsToday,
        absentToday,
        onLeaveToday,
        completedWorkSessions,
        avgWorkedHoursToday,
      },
      weeklyOverview,
      employeeWorkingHours,
      lateArrivalSummary: lateList.slice(0, 10),
      recentActivity,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 2. Paginated, Filterable Attendance Sheet (Super Admin & Manager)
// ==========================================
router.get('/sheet', requireRole('super_admin', 'manager'), async (req, res) => {
  try {
    const ctx = await loadContextData();
    const { policy, employees, empByPhone } = ctx;
    const timezone = policy.timezone || 'Asia/Kolkata';
    const now = new Date();
    const todayStr = getTodayDateString(timezone, now);
    const nowMinutes = getCurrentMinutesInTz(timezone, now);

    const {
      datePreset = 'today',
      date,
      startDate,
      endDate,
      month,
      year,
      search = '',
      status = 'all',
      department = 'all',
      empId = 'all',
      sortBy = 'date',
      sortDir = 'desc',
      page = 1,
      limit = 25,
    } = req.query;

    const period = resolveDateRange({ datePreset, date, startDate, endDate, month, year }, todayStr);
    const allDocs = await Attendance.find().sort({ updatedAt: -1 }).lean();

    let rows = [];

    if (period.mode === 'single') {
      // For a single date, show ALL active employees (plus any unlinked records for that day)
      const targetDate = period.startDate;
      const docByEmpId = new Map();
      const extraDocs = [];

      for (const doc of allDocs) {
        if (normalizeDateString(doc.date, doc.createdAt, timezone) !== targetDate) continue;
        const emp = empByPhone.get(normalizePhoneNumber(doc.phoneNumber));
        if (emp) {
          docByEmpId.set(emp.empId, doc);
        } else {
          extraDocs.push(doc);
        }
      }

      for (const emp of employees.filter((e) => e.status === 'Active' || docByEmpId.has(e.empId))) {
        rows.push(
          buildNormalizedAttendanceRow(
            docByEmpId.get(emp.empId) || null,
            emp,
            targetDate,
            ctx,
            todayStr,
            nowMinutes,
            now
          )
        );
      }
      for (const doc of extraDocs) {
        rows.push(buildNormalizedAttendanceRow(doc, null, targetDate, ctx, todayStr, nowMinutes, now));
      }
    } else {
      // Multi-day range or 'all': list recorded documents inside range
      for (const doc of allDocs) {
        const dStr = normalizeDateString(doc.date, doc.createdAt, timezone);
        if (!dStr) continue;
        if (period.mode !== 'all' && (dStr < period.startDate || dStr > period.endDate)) continue;
        const emp = empByPhone.get(normalizePhoneNumber(doc.phoneNumber));
        rows.push(buildNormalizedAttendanceRow(doc, emp, dStr, ctx, todayStr, nowMinutes, now));
      }
    }

    // Apply backend filters
    if (department !== 'all') {
      rows = rows.filter((r) => r.department === department);
    }
    if (empId !== 'all') {
      rows = rows.filter((r) => r.empId === empId);
    }
    if (status !== 'all') {
      rows = rows.filter((r) => r.attendanceStatus === status);
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      rows = rows.filter(
        (r) =>
          r.name.toLowerCase().includes(q) ||
          (r.empId || '').toLowerCase().includes(q) ||
          (r.department || '').toLowerCase().includes(q) ||
          (r.note || '').toLowerCase().includes(q)
      );
    }

    // Sorting
    const dir = sortDir === 'asc' ? 1 : -1;
    rows.sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name) * dir;
      if (sortBy === 'empId') return (a.empId || '').localeCompare(b.empId || '') * dir;
      if (sortBy === 'department') return (a.department || '').localeCompare(b.department || '') * dir;
      if (sortBy === 'totalWorkedMinutes') return (a.totalWorkedMinutes - b.totalWorkedMinutes) * dir;
      if (sortBy === 'status') return a.attendanceStatus.localeCompare(b.attendanceStatus) * dir;
      // Default: date
      const cmp = (a.date || '').localeCompare(b.date || '');
      if (cmp !== 0) return cmp * dir;
      return a.name.localeCompare(b.name);
    });

    const totalCount = rows.length;
    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.min(200, Math.max(5, Number(limit) || 25));
    const startIdx = (pageNum - 1) * limitNum;
    const paginated = rows.slice(startIdx, startIdx + limitNum);

    res.json({
      period,
      totalCount,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.max(1, Math.ceil(totalCount / limitNum)),
      records: paginated,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 3. Monthly Attendance Matrix (Super Admin & Manager)
// ==========================================
router.get('/matrix', requireRole('super_admin', 'manager'), async (req, res) => {
  try {
    const ctx = await loadContextData();
    const { policy, employees, holidaysMap, empByPhone } = ctx;
    const timezone = policy.timezone || 'Asia/Kolkata';
    const now = new Date();
    const todayStr = getTodayDateString(timezone, now);
    const nowMinutes = getCurrentMinutesInTz(timezone, now);

    const targetMonth = /^\d{4}-\d{2}$/.test(req.query.month || '')
      ? req.query.month
      : todayStr.slice(0, 7);

    const [y, m] = targetMonth.split('-').map(Number);
    const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const departmentFilter = req.query.department || 'all';

    const days = Array.from({ length: daysInMonth }, (_, i) => {
      const dd = String(i + 1).padStart(2, '0');
      const dateStr = `${targetMonth}-${dd}`;
      const cal = getCalendarDayType(dateStr, policy, holidaysMap);
      const dow = new Date(Date.UTC(y, m - 1, i + 1)).getUTCDay();
      return {
        day: dd,
        date: dateStr,
        weekday: new Date(Date.UTC(y, m - 1, i + 1)).toLocaleDateString('en-US', {
          weekday: 'short',
          timeZone: 'UTC',
        }),
        isToday: dateStr === todayStr,
        isWeekend: dow === 0 || dow === 6,
        calendarType: cal.type,
        holidayName: cal.holidayName,
      };
    });

    const docs = await Attendance.find().lean();
    const docMatrix = new Map(); // empId -> Map<dateStr, doc>
    for (const doc of docs) {
      const dStr = normalizeDateString(doc.date, doc.createdAt, timezone);
      if (!dStr || !dStr.startsWith(targetMonth)) continue;
      const emp = empByPhone.get(normalizePhoneNumber(doc.phoneNumber));
      if (!emp) continue;
      if (!docMatrix.has(emp.empId)) docMatrix.set(emp.empId, new Map());
      docMatrix.get(emp.empId).set(dStr, doc);
    }

    const targetEmployees = employees.filter(
      (e) =>
        (e.status === 'Active' || docMatrix.has(e.empId)) &&
        (departmentFilter === 'all' || e.department === departmentFilter)
    );

    const rows = targetEmployees.map((emp) => {
      const empDocs = docMatrix.get(emp.empId) || new Map();
      let totalWorkingDays = 0;
      let presentDays = 0;
      let lateDays = 0;
      let absentDays = 0;
      let leaveDays = 0;
      let halfDays = 0;
      let totalWorkedMinutes = 0;
      let overtimeMinutes = 0;

      const cells = {};

      for (const d of days) {
        const rawDoc = empDocs.get(d.date) || null;
        const row = buildNormalizedAttendanceRow(rawDoc, emp, d.date, ctx, todayStr, nowMinutes, now);

        if (!d.calendarType) {
          totalWorkingDays++;
        }

        const st = row.attendanceStatus;
        if (st === 'Present') presentDays++;
        else if (st === 'Late') lateDays++;
        else if (st === 'Absent') absentDays++;
        else if (st === 'Leave') leaveDays++;
        else if (st === 'Half Day') halfDays++;

        totalWorkedMinutes += row.totalWorkedMinutes || 0;
        overtimeMinutes += row.overtimeMinutes || 0;

        cells[d.date] = {
          status: st,
          liveSessionStatus: row.liveSessionStatus,
          totalWorkedMinutes: row.totalWorkedMinutes,
          totalWorkedStr: row.totalWorkedStr,
          firstPunchIn: row.firstPunchIn,
          lastPunchOut: row.lastPunchOut,
          note: row.note,
          record: row,
        };
      }

      return {
        empId: emp.empId,
        name: emp.name,
        department: emp.department,
        designation: emp.designation || emp.role,
        summary: {
          totalWorkingDays,
          presentDays, // On-time present days
          lateDays, // Late days (counted in attended without double-counting)
          totalAttendedDays: presentDays + lateDays + halfDays * 0.5,
          absentDays,
          leaveDays,
          halfDays,
          totalWorkedHours: Number((totalWorkedMinutes / 60).toFixed(1)),
          totalWorkedStr: formatShortHours(totalWorkedMinutes),
          overtimeHours: Number((overtimeMinutes / 60).toFixed(1)),
          overtimeStr: formatShortHours(overtimeMinutes),
        },
        cells,
      };
    });

    res.json({
      month: targetMonth,
      daysInMonth,
      todayDate: todayStr,
      days,
      rows,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 4. Staff Self-Service Portal Data (Strict User Isolation!)
// ==========================================
router.get('/my', requireRole('staff'), async (req, res) => {
  try {
    const ctx = await loadContextData();
    const { policy, employees } = ctx;
    const timezone = policy.timezone || 'Asia/Kolkata';
    const now = new Date();
    const todayStr = getTodayDateString(timezone, now);
    const nowMinutes = getCurrentMinutesInTz(timezone, now);

    const emp = employees.find(
      (e) =>
        (req.user.employeeId && String(e._id) === String(req.user.employeeId)) ||
        (req.user.empId && e.empId === req.user.empId)
    );

    if (!emp) {
      return res.status(404).json({ error: 'Employee profile linked to this account was not found' });
    }

    const aliases = getPhoneAliases(emp.whatsappNumber || emp.phoneNumber, employees);
    const docs = await Attendance.find({
      $or: [{ empId: emp.empId }, { phoneNumber: { $in: aliases } }],
    })
      .sort({ updatedAt: -1 })
      .lean();

    const docByDate = new Map();
    for (const doc of docs) {
      const dStr = normalizeDateString(doc.date, doc.createdAt, timezone);
      if (dStr && !docByDate.has(dStr)) {
        docByDate.set(dStr, doc);
      }
    }

    const targetMonth = /^\d{4}-\d{2}$/.test(req.query.month || '')
      ? req.query.month
      : todayStr.slice(0, 7);

    const [y, m] = targetMonth.split('-').map(Number);
    const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();

    const todayRow = buildNormalizedAttendanceRow(
      docByDate.get(todayStr) || null,
      emp,
      todayStr,
      ctx,
      todayStr,
      nowMinutes,
      now
    );

    let presentDays = 0, lateDays = 0, absentDays = 0, leaveDays = 0, halfDays = 0, totalWorkedMinutes = 0;
    const monthRecords = [];

    for (let day = daysInMonth; day >= 1; day--) {
      const dateStr = `${targetMonth}-${String(day).padStart(2, '0')}`;
      const row = buildNormalizedAttendanceRow(
        docByDate.get(dateStr) || null,
        emp,
        dateStr,
        ctx,
        todayStr,
        nowMinutes,
        now
      );

      if (row.attendanceStatus === 'Present') presentDays++;
      else if (row.attendanceStatus === 'Late') lateDays++;
      else if (row.attendanceStatus === 'Absent') absentDays++;
      else if (row.attendanceStatus === 'Leave') leaveDays++;
      else if (row.attendanceStatus === 'Half Day') halfDays++;

      totalWorkedMinutes += row.totalWorkedMinutes || 0;
      monthRecords.push(row);
    }

    res.json({
      employee: {
        empId: emp.empId,
        name: emp.name,
        email: emp.email,
        department: emp.department,
        designation: emp.designation || emp.role,
        joinedDate: emp.joinedDate,
        employmentType: emp.employmentType,
        workSchedule: emp.workSchedule,
      },
      todayDate: todayStr,
      today: todayRow,
      month: targetMonth,
      monthlySummary: {
        presentDays: presentDays + lateDays, // Total attended days
        onTimePresentDays: presentDays,
        lateDays,
        absentDays,
        leaveDays,
        halfDays,
        totalWorkedHours: Number((totalWorkedMinutes / 60).toFixed(1)),
        totalWorkedStr: formatShortHours(totalWorkedMinutes),
      },
      records: monthRecords,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 5. Individual Employee Attendance Report
// ==========================================
router.get('/employee/:empId', async (req, res) => {
  try {
    const ctx = await loadContextData();
    const { policy, employees } = ctx;
    const timezone = policy.timezone || 'Asia/Kolkata';
    const now = new Date();
    const todayStr = getTodayDateString(timezone, now);
    const nowMinutes = getCurrentMinutesInTz(timezone, now);

    const param = req.params.empId;
    const emp = employees.find(
      (e) =>
        e.empId === param ||
        normalizePhoneNumber(e.whatsappNumber || e.phoneNumber) === normalizePhoneNumber(param)
    );

    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    // Staff isolation check
    if (req.user.role === 'staff' && req.user.empId !== emp.empId) {
      return res.status(403).json({ error: 'Forbidden: cannot view another employee report' });
    }

    const aliases = getPhoneAliases(emp.whatsappNumber || emp.phoneNumber, employees);
    const docs = await Attendance.find({
      $or: [{ empId: emp.empId }, { phoneNumber: { $in: aliases } }],
    })
      .sort({ updatedAt: -1 })
      .lean();

    const targetMonth = req.query.month || 'all';
    const records = [];
    for (const doc of docs) {
      const dStr = normalizeDateString(doc.date, doc.createdAt, timezone);
      if (!dStr) continue;
      if (targetMonth !== 'all' && !dStr.startsWith(targetMonth)) continue;
      records.push(buildNormalizedAttendanceRow(doc, emp, dStr, ctx, todayStr, nowMinutes, now));
    }

    records.sort((a, b) => (b.date || '').localeCompare(a.date || ''));

    const presentDays = records.filter((r) => r.attendanceStatus === 'Present').length;
    const lateDays = records.filter((r) => r.attendanceStatus === 'Late').length;
    const leaveDays = records.filter((r) => r.attendanceStatus === 'Leave').length;
    const halfDays = records.filter((r) => r.attendanceStatus === 'Half Day').length;
    const totalMinutes = records.reduce((sum, r) => sum + (r.totalWorkedMinutes || 0), 0);
    const overtimeMinutes = records.reduce((sum, r) => sum + (r.overtimeMinutes || 0), 0);
    const attendedDays = presentDays + lateDays + halfDays;

    res.json({
      employee: {
        empId: emp.empId,
        name: emp.name,
        department: emp.department,
        designation: emp.designation || emp.role,
        email: emp.email,
        phoneNumber: emp.phoneNumber,
        whatsappNumber: emp.whatsappNumber || emp.phoneNumber,
        joinedDate: emp.joinedDate,
        employmentType: emp.employmentType,
        status: emp.status,
      },
      month: targetMonth,
      stats: {
        daysWorked: attendedDays,
        presentDays,
        lateDays,
        leaveDays,
        halfDays,
        totalMinutes,
        totalHoursNum: Number((totalMinutes / 60).toFixed(1)),
        totalShort: formatShortHours(totalMinutes),
        overtimeShort: formatShortHours(overtimeMinutes),
        avgDailyHours: attendedDays > 0 ? Number((totalMinutes / attendedDays / 60).toFixed(2)) : 0,
      },
      records,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 6. Super Admin-Only Attendance Editing & Audit History
// ==========================================
router.get('/:id/history', requireRole('super_admin'), async (req, res) => {
  try {
    const logs = await AuditLog.find({ targetType: 'Attendance', targetId: req.params.id })
      .sort({ createdAt: -1 })
      .lean();
    res.json({ logs });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/manual', requireRole('super_admin'), async (req, res) => {
  try {
    const { empId, date, sessions = [], status = 'Present', note = '', reason = '' } = req.body || {};
    if (!empId || !date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return res.status(400).json({ error: 'Valid Employee ID and YYYY-MM-DD date are required' });
    }
    if (!String(reason).trim()) {
      return res.status(400).json({ error: 'Reason for manual attendance entry is mandatory' });
    }

    const emp = await Employee.findOne({ empId }).lean();
    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    const policy = (await SystemSetting.findOne({ key: 'company_policy' }).lean()) || {};
    const phone = normalizePhoneNumber(emp.whatsappNumber || emp.phoneNumber);
    const aliases = getPhoneAliases(phone, [emp]);

    const existing = await Attendance.findOne({
      $or: [{ empId: emp.empId, date }, { phoneNumber: { $in: aliases }, date }],
    });

    if (existing) {
      return res.status(409).json({
        error: 'Attendance record already exists for this employee and date. Use Edit Attendance instead.',
      });
    }

    let computed = {
      sessions: [],
      firstSignInTime: null,
      firstSignInTimeStr: null,
      lastSignOutTime: null,
      lastSignOutTimeStr: null,
      totalMinutesWorked: 0,
      breakMinutes: 0,
      overtimeMinutes: 0,
      totalHours: '0 minutes',
    };

    if (Array.isArray(sessions) && sessions.length > 0) {
      computed = validateAndComputeEditedSessions(sessions, date, policy);
    }

    const created = await Attendance.create({
      employeeId: emp._id,
      empId: emp.empId,
      name: emp.name,
      phoneNumber: phone,
      date,
      ...computed,
      status,
      note: note || null,
      isManuallyEdited: true,
      manualOverrideFields: ['sessions', 'status', 'note'],
      lastEditedBy: req.user.email,
      lastEditedAt: new Date(),
      editReason: reason.trim(),
    });

    await recordAuditLog({
      req,
      action: 'ATTENDANCE_CREATED',
      targetType: 'Attendance',
      targetId: created._id,
      targetLabel: `${emp.name} (${date})`,
      previousValues: null,
      newValues: {
        date,
        status: created.status,
        firstSignInTimeStr: created.firstSignInTimeStr,
        lastSignOutTimeStr: created.lastSignOutTimeStr,
        totalMinutesWorked: created.totalMinutesWorked,
        note: created.note,
      },
      reason: reason.trim(),
    });

    res.status(201).json({ record: created });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.put('/:id', requireRole('super_admin'), async (req, res) => {
  try {
    const { date, sessions, status, note, reason } = req.body || {};
    if (!String(reason || '').trim()) {
      return res.status(400).json({ error: 'Reason for modification is mandatory' });
    }

    const record = await Attendance.findById(req.params.id);
    if (!record) return res.status(404).json({ error: 'Attendance record not found' });

    const policy = (await SystemSetting.findOne({ key: 'company_policy' }).lean()) || {};
    const targetDate = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : normalizeDateString(record.date, record.createdAt);

    if (targetDate !== record.date) {
      const collision = await Attendance.findOne({
        _id: { $ne: record._id },
        phoneNumber: record.phoneNumber,
        date: targetDate,
      }).lean();
      if (collision) {
        return res.status(409).json({ error: `A record already exists for ${targetDate}` });
      }
    }

    const prevValues = {
      date: record.date,
      status: record.status,
      firstSignInTimeStr: record.firstSignInTimeStr || record.punchInTime,
      lastSignOutTimeStr: record.lastSignOutTimeStr || record.punchOutTime,
      totalMinutesWorked: record.totalMinutesWorked,
      breakMinutes: record.breakMinutes,
      sessions: record.sessions,
      note: record.note,
    };

    if (Array.isArray(sessions)) {
      const computed = validateAndComputeEditedSessions(sessions, targetDate, policy);
      record.sessions = computed.sessions;
      record.firstSignInTime = computed.firstSignInTime;
      record.firstSignInTimeStr = computed.firstSignInTimeStr;
      record.lastSignOutTime = computed.lastSignOutTime;
      record.lastSignOutTimeStr = computed.lastSignOutTimeStr;
      record.signInTime = computed.firstSignInTime;
      record.signOutTime = computed.lastSignOutTime;
      record.totalMinutesWorked = computed.totalMinutesWorked;
      record.breakMinutes = computed.breakMinutes;
      record.overtimeMinutes = computed.overtimeMinutes;
      record.totalHours = computed.totalHours;
    }

    record.date = targetDate;
    if (status) record.status = status;
    if (note !== undefined) record.note = note;
    record.isManuallyEdited = true;
    record.manualOverrideFields = ['sessions', 'date', 'status', 'note'];
    record.lastEditedBy = req.user.email;
    record.lastEditedAt = new Date();
    record.editReason = String(reason).trim();

    await record.save();

    await recordAuditLog({
      req,
      action: 'ATTENDANCE_EDITED',
      targetType: 'Attendance',
      targetId: record._id,
      targetLabel: `${record.name} (${record.date})`,
      previousValues: prevValues,
      newValues: {
        date: record.date,
        status: record.status,
        firstSignInTimeStr: record.firstSignInTimeStr,
        lastSignOutTimeStr: record.lastSignOutTimeStr,
        totalMinutesWorked: record.totalMinutesWorked,
        breakMinutes: record.breakMinutes,
        sessions: record.sessions,
        note: record.note,
      },
      reason: String(reason).trim(),
    });

    res.json({ record });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;
