// Deterministic Attendance Calculation & WhatsApp Parsing Engine

const DEFAULT_TIMEZONE = 'Asia/Kolkata';

const LID_TO_PHONE = {
  '102340614971456': '917902817585',
  '153163449499737': '919562877632',
  '112021488029743': '918590060429',
  '28347438477345': '919526299568',
};

function normalizePhoneNumber(raw, customLidMap = {}) {
  if (!raw) return '';
  const digits = String(raw).split('@')[0].split(':')[0].replace(/[^0-9]/g, '');
  if (!digits) return '';
  return customLidMap[digits] || LID_TO_PHONE[digits] || digits;
}

function getPhoneAliases(phoneNumber, employees = []) {
  const canonical = normalizePhoneNumber(phoneNumber);
  const aliases = new Set([phoneNumber, canonical].filter(Boolean));

  for (const [lid, phone] of Object.entries(LID_TO_PHONE)) {
    if (phone === canonical) aliases.add(lid);
  }
  for (const emp of employees) {
    const empPhone = normalizePhoneNumber(emp.whatsappNumber || emp.phoneNumber);
    if (empPhone === canonical) {
      if (emp.phoneNumber) aliases.add(emp.phoneNumber);
      if (emp.whatsappNumber) aliases.add(emp.whatsappNumber);
      if (emp.privacyLid) aliases.add(emp.privacyLid);
    }
  }
  return Array.from(aliases);
}

function getTodayDateString(timezone = DEFAULT_TIMEZONE, date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(date);
}

function getCurrentMinutesInTz(timezone = DEFAULT_TIMEZONE, date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const h = Number(parts.find((p) => p.type === 'hour')?.value || 0);
  const m = Number(parts.find((p) => p.type === 'minute')?.value || 0);
  return h * 60 + m;
}

function formatDisplayTime(date = new Date(), timezone = DEFAULT_TIMEZONE) {
  return new Date(date).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: timezone,
  });
}

function normalizeDateString(rawDate, fallbackCreatedAt, timezone = DEFAULT_TIMEZONE) {
  if (typeof rawDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawDate.trim())) {
    return rawDate.trim();
  }
  const candidate = rawDate || fallbackCreatedAt;
  if (candidate) {
    const parsed = new Date(candidate);
    if (!Number.isNaN(parsed.getTime())) {
      return getTodayDateString(timezone, parsed);
    }
  }
  return null;
}

function getDayOfWeek(dateStr) {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Sun .. 6=Sat
}

function isSecondSaturday(dateStr) {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return dow === 6 && d >= 8 && d <= 14;
}

function parseHHMMToMinutes(hhmm, fallbackMinutes = 570) {
  if (!hhmm || typeof hhmm !== 'string') return fallbackMinutes;
  const match = hhmm.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return fallbackMinutes;
  return Number(match[1]) * 60 + Number(match[2]);
}

function parseTimeStrToMinutes(timeStr) {
  if (!timeStr || typeof timeStr !== 'string') return null;
  const match = timeStr.trim().match(/^(\d{1,2})[:.](\d{2})\s*(am|pm)?$/i);
  if (!match) return null;
  let h = parseInt(match[1], 10);
  const m = parseInt(match[2], 10);
  const period = match[3] ? match[3].toUpperCase() : null;
  if (period === 'PM' && h < 12) h += 12;
  if (period === 'AM' && h === 12) h = 0;
  return h * 60 + m;
}

function getDateTimeInTz(dateStr, hhmmOrTimeStr, timezone = DEFAULT_TIMEZONE) {
  // Convert "YYYY-MM-DD" + "09:30" or "09:30 AM" in Asia/Kolkata (+05:30) to UTC Date
  if (!dateStr || !hhmmOrTimeStr) return null;
  const mins = parseTimeStrToMinutes(hhmmOrTimeStr);
  if (mins === null) return null;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  // Use Asia/Kolkata offset +05:30 (or compute dynamically)
  const offset = timezone === 'Asia/Kolkata' ? '+05:30' : 'Z';
  const iso = `${dateStr}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00${offset}`;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatMinutesToHoursAndMinutes(totalMinutes) {
  if (!totalMinutes || totalMinutes <= 0) return '0 minutes';
  const hours = Math.floor(totalMinutes / 60);
  const minutes = Math.round(totalMinutes % 60);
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

function getCalendarDayType(dateStr, policy = {}, holidaysMap = new Map()) {
  if (holidaysMap && holidaysMap.has(dateStr)) {
    return { type: 'Holiday', holidayName: holidaysMap.get(dateStr).name };
  }
  const dow = getDayOfWeek(dateStr);
  const weeklyOffDays = Array.isArray(policy.weeklyOffDays) ? policy.weeklyOffDays : [0];
  if (dow !== null && weeklyOffDays.includes(dow)) {
    return { type: 'Weekly Off', holidayName: 'Weekly Off' };
  }
  if (policy.secondSaturdayHoliday && isSecondSaturday(dateStr)) {
    return { type: 'Holiday', holidayName: 'Second Saturday' };
  }
  return { type: null, holidayName: null };
}

function computeSessionMetrics(rawSessions = [], dateStr, todayStr, policy = {}, now = new Date()) {
  const timezone = policy.timezone || DEFAULT_TIMEZONE;
  const sessions = Array.isArray(rawSessions) ? rawSessions : [];

  // Sort chronologically by signInTime
  const sorted = [...sessions].sort(
    (a, b) => new Date(a.signInTime).getTime() - new Date(b.signInTime).getTime()
  );

  let finalizedMinutes = 0;
  let estimatedLiveMinutes = 0;
  let hasOpenSession = false;
  let missingPunchOut = false;

  const enrichedSessions = sorted.map((s) => {
    const signIn = s.signInTime ? new Date(s.signInTime) : null;
    const signOut = s.signOutTime ? new Date(s.signOutTime) : null;
    let mins = typeof s.durationMinutes === 'number' ? s.durationMinutes : 0;
    let isOpen = false;

    if (signIn && signOut) {
      const diffMs = signOut.getTime() - signIn.getTime();
      mins = diffMs > 0 ? Math.floor(diffMs / 60000) : 0;
      finalizedMinutes += mins;
    } else if (signIn && !signOut) {
      if (dateStr === todayStr) {
        isOpen = true;
        hasOpenSession = true;
        const diffMs = now.getTime() - signIn.getTime();
        estimatedLiveMinutes = diffMs > 0 ? Math.floor(diffMs / 60000) : 0;
        mins = estimatedLiveMinutes;
      } else if (dateStr < todayStr) {
        missingPunchOut = true;
      }
    }

    return {
      ...s,
      signInTimeStr: s.signInTimeStr || (signIn ? formatDisplayTime(signIn, timezone) : null),
      signOutTimeStr: s.signOutTimeStr || (signOut ? formatDisplayTime(signOut, timezone) : null),
      durationMinutes: signOut ? mins : 0,
      isOpen,
      liveMinutes: mins,
      liveDurationStr: formatShortHours(mins),
    };
  });

  // Break duration = sum of actual gaps between consecutive completed sessions
  let breakMinutes = 0;
  for (let i = 0; i < enrichedSessions.length - 1; i++) {
    const currOut = enrichedSessions[i].signOutTime
      ? new Date(enrichedSessions[i].signOutTime).getTime()
      : null;
    const nextIn = enrichedSessions[i + 1].signInTime
      ? new Date(enrichedSessions[i + 1].signInTime).getTime()
      : null;
    if (currOut && nextIn && nextIn > currOut) {
      breakMinutes += Math.floor((nextIn - currOut) / 60000);
    }
  }

  // Only deduct a fixed break if explicitly configured by company policy
  if (policy.breakDeductionPolicy === 'fixed' && Number(policy.fixedBreakMinutes) > 0 && finalizedMinutes > Number(policy.fixedBreakMinutes)) {
    finalizedMinutes = Math.max(0, finalizedMinutes - Number(policy.fixedBreakMinutes));
    breakMinutes = Number(policy.fixedBreakMinutes);
  }

  const effectiveTotalMinutes = finalizedMinutes + estimatedLiveMinutes;

  const overtimeThresholdMins = Number(policy.overtimeThresholdHours || 8) * 60;
  const overtimeMinutes =
    policy.overtimeEnabled !== false && finalizedMinutes > overtimeThresholdMins
      ? finalizedMinutes - overtimeThresholdMins
      : 0;

  let liveSessionStatus = 'Not Started';
  if (hasOpenSession) {
    liveSessionStatus = 'Working';
  } else if (missingPunchOut) {
    liveSessionStatus = 'Missing Punch-Out';
  } else if (enrichedSessions.length > 0) {
    const last = enrichedSessions[enrichedSessions.length - 1];
    if (last.note && /break/i.test(last.note) && dateStr === todayStr) {
      liveSessionStatus = 'On Break';
    } else {
      liveSessionStatus = 'Completed';
    }
  }

  return {
    enrichedSessions,
    finalizedMinutes,
    estimatedLiveMinutes,
    effectiveTotalMinutes,
    breakMinutes,
    overtimeMinutes,
    liveSessionStatus,
    hasOpenSession,
    missingPunchOut,
  };
}

function classifyAttendance({
  rawRecord,
  dateStr,
  todayStr,
  nowMinutes,
  policy = {},
  hasApprovedLeave = false,
  holidaysMap = new Map(),
  now = new Date(),
}) {
  const timezone = policy.timezone || DEFAULT_TIMEZONE;
  const calendarDay = getCalendarDayType(dateStr, policy, holidaysMap);

  if (!rawRecord) {
    if (hasApprovedLeave) {
      return { attendanceStatus: 'Leave', liveSessionStatus: 'Not Started' };
    }
    if (calendarDay.type) {
      return { attendanceStatus: calendarDay.type, liveSessionStatus: 'Not Started' };
    }
    if (dateStr > todayStr) {
      return { attendanceStatus: 'Pending', liveSessionStatus: 'Not Started' };
    }
    const cutoffMins = parseHHMMToMinutes(policy.absenceCutoffTime || '18:00', 1080);
    if (dateStr === todayStr && nowMinutes < cutoffMins) {
      return { attendanceStatus: 'Pending', liveSessionStatus: 'Not Started' };
    }
    return { attendanceStatus: 'Absent', liveSessionStatus: 'Not Started' };
  }

  const sessions = Array.isArray(rawRecord.sessions) ? rawRecord.sessions : [];
  const metrics = computeSessionMetrics(sessions, dateStr, todayStr, policy, now);

  // Backwards-compatible legacy records without sessions[]
  const firstSignInStr =
    rawRecord.firstSignInTimeStr ||
    rawRecord.punchInTime ||
    metrics.enrichedSessions[0]?.signInTimeStr ||
    (rawRecord.firstSignInTime ? formatDisplayTime(rawRecord.firstSignInTime, timezone) : null);

  const lastSignOutStr =
    rawRecord.lastSignOutTimeStr ||
    rawRecord.punchOutTime ||
    (metrics.hasOpenSession
      ? null
      : metrics.enrichedSessions[metrics.enrichedSessions.length - 1]?.signOutTimeStr ||
        (rawRecord.lastSignOutTime ? formatDisplayTime(rawRecord.lastSignOutTime, timezone) : null));

  let finalizedMinutes =
    sessions.length > 0 ? metrics.finalizedMinutes : Number(rawRecord.totalMinutesWorked || 0);
  let effectiveTotalMinutes =
    sessions.length > 0 ? metrics.effectiveTotalMinutes : finalizedMinutes;

  let liveSessionStatus = metrics.liveSessionStatus;
  if (sessions.length === 0 && firstSignInStr) {
    liveSessionStatus = lastSignOutStr ? 'Completed' : dateStr < todayStr ? 'Missing Punch-Out' : 'Working';
  }

  // Respect explicit admin manual status if edited, otherwise evaluate rules cleanly
  let attendanceStatus = rawRecord.status;

  if (rawRecord.isManuallyEdited && attendanceStatus && attendanceStatus !== 'Signed-Out') {
    // Keep admin-corrected status
  } else if (hasApprovedLeave || attendanceStatus === 'Leave') {
    attendanceStatus = hasApprovedLeave ? 'Leave' : attendanceStatus;
    // Note: WhatsApp "Leave" notification without approval remains Leave in historical record if recorded,
    // or Pending if unapproved — here existing DB 'Leave' is preserved cleanly.
  } else if (calendarDay.type && !firstSignInStr) {
    attendanceStatus = calendarDay.type;
  } else if (attendanceStatus === 'Signed-Out' || attendanceStatus === 'Present' || firstSignInStr) {
    // Employee who completed their session is classified as Present or Late (never "Signed-Out"!)
    const startMins = parseHHMMToMinutes(policy.officeStartTime || '09:30', 570);
    const graceMins = Number(policy.gracePeriodMinutes ?? 10);
    const firstInMins = parseTimeStrToMinutes(firstSignInStr);

    const halfDayThresholdMins = Number(policy.halfDayThresholdHours || 4) * 60;
    if (
      !metrics.hasOpenSession &&
      finalizedMinutes > 0 &&
      finalizedMinutes < halfDayThresholdMins &&
      (dateStr < todayStr || liveSessionStatus === 'Completed')
    ) {
      attendanceStatus = 'Half Day';
    } else if (
      attendanceStatus === 'Late' ||
      (firstInMins !== null && firstInMins > startMins + graceMins)
    ) {
      attendanceStatus = 'Late';
    } else {
      attendanceStatus = 'Present';
    }
  } else if (!attendanceStatus) {
    attendanceStatus = dateStr < todayStr ? 'Absent' : 'Pending';
  }

  return {
    attendanceStatus,
    liveSessionStatus,
    firstSignInStr,
    lastSignOutStr,
    finalizedMinutes,
    estimatedLiveMinutes: metrics.estimatedLiveMinutes,
    effectiveTotalMinutes,
    breakMinutes: metrics.breakMinutes,
    overtimeMinutes: metrics.overtimeMinutes,
    enrichedSessions: metrics.enrichedSessions,
    hasOpenSession: metrics.hasOpenSession,
    missingPunchOut: metrics.missingPunchOut,
  };
}

function validateAndComputeEditedSessions(inputSessions = [], dateStr, policy = {}) {
  const timezone = policy.timezone || DEFAULT_TIMEZONE;
  const allowOvernight = Boolean(policy.allowOvernightSessions);

  if (!Array.isArray(inputSessions)) {
    throw new Error('Sessions must be an array');
  }

  const normalized = [];
  for (let i = 0; i < inputSessions.length; i++) {
    const s = inputSessions[i];
    const inDate = s.signInTime
      ? new Date(s.signInTime)
      : getDateTimeInTz(dateStr, s.signInTimeStr, timezone);

    if (!inDate || Number.isNaN(inDate.getTime())) {
      throw new Error(`Session #${i + 1}: Valid Punch-In time is required`);
    }

    let outDate = null;
    if (s.signOutTime || s.signOutTimeStr) {
      outDate = s.signOutTime
        ? new Date(s.signOutTime)
        : getDateTimeInTz(dateStr, s.signOutTimeStr, timezone);

      if (!outDate || Number.isNaN(outDate.getTime())) {
        throw new Error(`Session #${i + 1}: Invalid Punch-Out time`);
      }

      if (outDate.getTime() <= inDate.getTime()) {
        if (allowOvernight) {
          outDate = new Date(outDate.getTime() + 24 * 60 * 60 * 1000);
        } else {
          throw new Error(`Session #${i + 1}: Punch-Out time must be after Punch-In time`);
        }
      }
    }

    const durationMins = outDate
      ? Math.floor((outDate.getTime() - inDate.getTime()) / 60000)
      : 0;

    normalized.push({
      sessionNumber: i + 1,
      signInTime: inDate,
      signInTimeStr: formatDisplayTime(inDate, timezone),
      signOutTime: outDate,
      signOutTimeStr: outDate ? formatDisplayTime(outDate, timezone) : null,
      durationMinutes: durationMins,
      durationStr: outDate ? formatMinutesToHoursAndMinutes(durationMins) : null,
      note: s.note || null,
      source: s.source || 'admin',
    });
  }

  normalized.sort((a, b) => a.signInTime.getTime() - b.signInTime.getTime());

  // Check overlapping sessions
  for (let i = 0; i < normalized.length - 1; i++) {
    const curr = normalized[i];
    const next = normalized[i + 1];
    if (!curr.signOutTime) {
      throw new Error(`Session #${i + 1} must be punched out before Session #${i + 2} begins`);
    }
    if (curr.signOutTime.getTime() > next.signInTime.getTime()) {
      throw new Error(`Session #${i + 1} overlaps with Session #${i + 2}`);
    }
    curr.sessionNumber = i + 1;
  }
  if (normalized.length > 0) {
    normalized[normalized.length - 1].sessionNumber = normalized.length;
  }

  const totalMinutesWorked = normalized.reduce((sum, s) => sum + (s.durationMinutes || 0), 0);
  let breakMinutes = 0;
  for (let i = 0; i < normalized.length - 1; i++) {
    breakMinutes += Math.floor(
      (normalized[i + 1].signInTime.getTime() - normalized[i].signOutTime.getTime()) / 60000
    );
  }

  const overtimeThresholdMins = Number(policy.overtimeThresholdHours || 8) * 60;
  const overtimeMinutes =
    policy.overtimeEnabled !== false && totalMinutesWorked > overtimeThresholdMins
      ? totalMinutesWorked - overtimeThresholdMins
      : 0;

  return {
    sessions: normalized,
    firstSignInTime: normalized[0]?.signInTime || null,
    firstSignInTimeStr: normalized[0]?.signInTimeStr || null,
    lastSignOutTime: normalized[normalized.length - 1]?.signOutTime || null,
    lastSignOutTimeStr: normalized[normalized.length - 1]?.signOutTimeStr || null,
    totalMinutesWorked,
    breakMinutes,
    overtimeMinutes,
    totalHours: formatMinutesToHoursAndMinutes(totalMinutesWorked),
  };
}

function parseWhatsAppCommand(text = '') {
  const clean = String(text || '').trim();
  const lower = clean.toLowerCase();
  const timeMatch = clean.match(/(\d{1,2}[:.]\d{2}\s*(?:am|pm)?)/i);
  const time = timeMatch ? timeMatch[1].trim() : null;

  if (/\b(break\s*start|starting\s*break|on\s*break|lunch\s*break)\b/i.test(lower)) {
    return { intent: 'BREAK_START', time, note: clean };
  }
  if (/\b(break\s*end|back\s*from\s*break|resuming|back\s*to\s*work)\b/i.test(lower)) {
    return { intent: 'BREAK_END', time, note: clean };
  }
  if (/\b(late|running\s*late|delayed|delay|traffic|stuck)\b/i.test(lower)) {
    return { intent: 'LATE', time, note: clean };
  }
  if (/\b(leave|sick|fever|absent|not\s*coming|day\s*off|half\s*day|vacation)\b/i.test(lower)) {
    return { intent: 'LEAVE', time, note: clean };
  }
  if (/\b(sign\s*out|signout|punch\s*out|punchout|log\s*out|logged\s*out|signing\s*off|check\s*out|leaving)\b/i.test(lower)) {
    return { intent: 'SIGN_OUT', time, note: clean };
  }
  if (/\b(sign\s*in|signin|punch\s*in|punchin|log\s*in|logged\s*in|check\s*in|present|reached)\b/i.test(lower) || lower === 'p') {
    return { intent: 'SIGN_IN', time, note: clean };
  }
  return { intent: 'OTHER', time: null, note: null };
}

module.exports = {
  DEFAULT_TIMEZONE,
  LID_TO_PHONE,
  normalizePhoneNumber,
  getPhoneAliases,
  getTodayDateString,
  getCurrentMinutesInTz,
  formatDisplayTime,
  normalizeDateString,
  getDayOfWeek,
  isSecondSaturday,
  parseHHMMToMinutes,
  parseTimeStrToMinutes,
  getDateTimeInTz,
  formatMinutesToHoursAndMinutes,
  formatShortHours,
  getCalendarDayType,
  computeSessionMetrics,
  classifyAttendance,
  validateAndComputeEditedSessions,
  parseWhatsAppCommand,
};
