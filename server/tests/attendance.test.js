const test = require('node:test');
const assert = require('node:assert/strict');
const {
  normalizePhoneNumber,
  isSecondSaturday,
  classifyAttendance,
  validateAndComputeEditedSessions,
  parseWhatsAppCommand,
} = require('../utils/attendanceEngine');

const DEFAULT_POLICY = {
  officeStartTime: '09:30',
  officeEndTime: '17:30',
  timezone: 'Asia/Kolkata',
  weeklyOffDays: [0],
  secondSaturdayHoliday: true,
  gracePeriodMinutes: 10,
  standardDailyHours: 8,
  halfDayThresholdHours: 4,
  breakDeductionPolicy: 'gaps_only',
  fixedBreakMinutes: 0,
  overtimeEnabled: true,
  overtimeThresholdHours: 8,
  allowOvernightSessions: false,
  absenceCutoffTime: '18:00',
};

test('normalizes WhatsApp numbers and privacy LIDs', () => {
  assert.equal(normalizePhoneNumber('917902817585@c.us'), '917902817585');
  assert.equal(normalizePhoneNumber('102340614971456@lid'), '917902817585');
  assert.equal(normalizePhoneNumber('153163449499737'), '919562877632');
});

test('identifies second Saturday holiday accurately', () => {
  assert.equal(isSecondSaturday('2026-12-12'), true); // 2nd Sat of Dec 2026
  assert.equal(isSecondSaturday('2026-12-05'), false); // 1st Sat
  assert.equal(isSecondSaturday('2026-12-19'), false); // 3rd Sat
});

test('separates Attendance Status (Present) from Live Session Status (Completed) for Signed-Out records', () => {
  const rawRecord = {
    status: 'Signed-Out',
    firstSignInTimeStr: '9:32 AM',
    lastSignOutTimeStr: '6:11 PM',
    sessions: [
      {
        sessionNumber: 1,
        signInTime: '2026-12-05T04:02:00.000Z', // 9:32 AM IST
        signInTimeStr: '9:32 AM',
        signOutTime: '2026-12-05T12:41:00.000Z', // 6:11 PM IST
        signOutTimeStr: '6:11 PM',
      },
    ],
  };

  const res = classifyAttendance({
    rawRecord,
    dateStr: '2026-12-05',
    todayStr: '2026-12-05',
    nowMinutes: 1100,
    policy: DEFAULT_POLICY,
  });

  assert.equal(res.attendanceStatus, 'Present');
  assert.equal(res.liveSessionStatus, 'Completed');
  assert.equal(res.finalizedMinutes, 519);
  assert.equal(res.overtimeMinutes, 39); // 519 - 480
});

test('marks late arrival when first punch-in exceeds grace period', () => {
  const rawRecord = {
    status: 'Present',
    firstSignInTimeStr: '9:50 AM',
    sessions: [
      {
        sessionNumber: 1,
        signInTime: '2026-12-05T04:20:00.000Z', // 9:50 AM IST
        signInTimeStr: '9:50 AM',
      },
    ],
  };

  const res = classifyAttendance({
    rawRecord,
    dateStr: '2026-12-05',
    todayStr: '2026-12-05',
    nowMinutes: 700,
    policy: DEFAULT_POLICY,
    now: new Date('2026-12-05T06:20:00.000Z'),
  });

  assert.equal(res.attendanceStatus, 'Late');
  assert.equal(res.liveSessionStatus, 'Working');
});

test('marks Half Day when finalized minutes are below halfDayThresholdHours', () => {
  const rawRecord = {
    status: 'Signed-Out',
    firstSignInTimeStr: '9:30 AM',
    lastSignOutTimeStr: '12:30 PM',
    sessions: [
      {
        sessionNumber: 1,
        signInTime: '2026-12-04T04:00:00.000Z',
        signOutTime: '2026-12-04T07:00:00.000Z', // 180 mins = 3h < 4h
      },
    ],
  };

  const res = classifyAttendance({
    rawRecord,
    dateStr: '2026-12-04',
    todayStr: '2026-12-05',
    nowMinutes: 700,
    policy: DEFAULT_POLICY,
  });

  assert.equal(res.attendanceStatus, 'Half Day');
  assert.equal(res.liveSessionStatus, 'Completed');
});

test('never marks future dates, holidays, weekly off, approved leaves, or active workday before cutoff as Absent', () => {
  const holidaysMap = new Map([['2026-12-25', { name: 'Christmas' }]]);

  assert.equal(
    classifyAttendance({ rawRecord: null, dateStr: '2026-12-25', todayStr: '2026-12-05', nowMinutes: 1200, policy: DEFAULT_POLICY, holidaysMap }).attendanceStatus,
    'Holiday'
  );
  assert.equal(
    classifyAttendance({ rawRecord: null, dateStr: '2026-12-06', todayStr: '2026-12-05', nowMinutes: 1200, policy: DEFAULT_POLICY }).attendanceStatus,
    'Weekly Off'
  );
  assert.equal(
    classifyAttendance({ rawRecord: null, dateStr: '2026-12-08', todayStr: '2026-12-05', nowMinutes: 1200, policy: DEFAULT_POLICY }).attendanceStatus,
    'Pending'
  );
  assert.equal(
    classifyAttendance({ rawRecord: null, dateStr: '2026-12-05', todayStr: '2026-12-05', nowMinutes: 600, policy: DEFAULT_POLICY }).attendanceStatus,
    'Pending'
  );
  assert.equal(
    classifyAttendance({ rawRecord: null, dateStr: '2026-12-04', todayStr: '2026-12-05', nowMinutes: 600, policy: DEFAULT_POLICY, hasApprovedLeave: true }).attendanceStatus,
    'Leave'
  );
  assert.equal(
    classifyAttendance({ rawRecord: null, dateStr: '2026-12-04', todayStr: '2026-12-05', nowMinutes: 600, policy: DEFAULT_POLICY }).attendanceStatus,
    'Absent'
  );
});

test('detects Missing Punch-Out on past dates with open session', () => {
  const rawRecord = {
    status: 'Present',
    firstSignInTimeStr: '9:30 AM',
    sessions: [
      {
        sessionNumber: 1,
        signInTime: '2026-12-04T04:00:00.000Z',
        signOutTime: null,
      },
    ],
  };

  const res = classifyAttendance({
    rawRecord,
    dateStr: '2026-12-04',
    todayStr: '2026-12-05',
    nowMinutes: 600,
    policy: DEFAULT_POLICY,
  });

  assert.equal(res.liveSessionStatus, 'Missing Punch-Out');
  assert.equal(res.missingPunchOut, true);
});

test('validates admin-edited sessions, rejects overlaps/reversed times, and calculates break & overtime', () => {
  assert.throws(() => {
    validateAndComputeEditedSessions(
      [{ signInTimeStr: '10:00 AM', signOutTimeStr: '09:00 AM' }],
      '2026-12-05',
      DEFAULT_POLICY
    );
  }, /after Punch-In/);

  assert.throws(() => {
    validateAndComputeEditedSessions(
      [
        { signInTimeStr: '09:30 AM', signOutTimeStr: '01:00 PM' },
        { signInTimeStr: '12:30 PM', signOutTimeStr: '05:30 PM' },
      ],
      '2026-12-05',
      DEFAULT_POLICY
    );
  }, /overlaps/);

  const valid = validateAndComputeEditedSessions(
    [
      { signInTimeStr: '09:30 AM', signOutTimeStr: '01:00 PM' },
      { signInTimeStr: '01:45 PM', signOutTimeStr: '06:30 PM' },
    ],
    '2026-12-05',
    DEFAULT_POLICY
  );

  // Session 1: 210m, Session 2: 285m => 495m worked; Break gap: 45m; Overtime: 15m
  assert.equal(valid.totalMinutesWorked, 495);
  assert.equal(valid.breakMinutes, 45);
  assert.equal(valid.overtimeMinutes, 15);
});

test('parses WhatsApp attendance patterns case-insensitively', () => {
  assert.equal(parseWhatsAppCommand('sign in 9:30 am').intent, 'SIGN_IN');
  assert.equal(parseWhatsAppCommand('Punch Out 5:45 pm').intent, 'SIGN_OUT');
  assert.equal(parseWhatsAppCommand('break start for lunch').intent, 'BREAK_START');
  assert.equal(parseWhatsAppCommand('back from break').intent, 'BREAK_END');
  assert.equal(parseWhatsAppCommand('running late due to traffic').intent, 'LATE');
  assert.equal(parseWhatsAppCommand('sick leave today').intent, 'LEAVE');
});
