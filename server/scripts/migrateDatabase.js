/**
 * Backward-compatible, non-destructive database migration script.
 * Preserves all historical WhatsApp attendance documents and avoids creating duplicates.
 */
const Employee = require('../models/Employee');
const Attendance = require('../models/Attendance');
const SystemSetting = require('../models/SystemSetting');
const { normalizePhoneNumber, normalizeDateString, LID_TO_PHONE } = require('../utils/attendanceEngine');

const DEFAULT_EMPLOYEES = [
  {
    empId: 'ZYN-101',
    name: 'Muhammed Shafi PP',
    phoneNumber: '917902817585',
    whatsappNumber: '917902817585',
    privacyLid: '102340614971456',
    role: 'Full-Stack Developer',
    designation: 'Full-Stack Developer',
    department: 'Engineering',
    email: 'shafi@zaynlo.com',
    employmentType: 'Full-time',
    status: 'Active',
    joinedDate: '2025-01-10',
    shiftStart: '09:30 AM',
    shiftEnd: '05:30 PM',
  },
  {
    empId: 'ZYN-102',
    name: 'Muhammed Minhaj.K',
    phoneNumber: '919562877632',
    whatsappNumber: '919562877632',
    privacyLid: '153163449499737',
    role: 'UI/UX & Frontend Engineer',
    designation: 'UI/UX & Frontend Engineer',
    department: 'Product & Design',
    email: 'minhaj@zaynlo.com',
    employmentType: 'Full-time',
    status: 'Active',
    joinedDate: '2025-01-12',
    shiftStart: '09:30 AM',
    shiftEnd: '05:30 PM',
  },
  {
    empId: 'ZYN-103',
    name: 'Thasneem TK',
    phoneNumber: '918590060429',
    whatsappNumber: '918590060429',
    privacyLid: '112021488029743',
    role: 'Software Engineer',
    designation: 'Software Engineer',
    department: 'Engineering',
    email: 'thasneem@zaynlo.com',
    employmentType: 'Full-time',
    status: 'Active',
    joinedDate: '2025-02-01',
    shiftStart: '09:30 AM',
    shiftEnd: '05:30 PM',
  },
  {
    empId: 'ZYN-100',
    name: 'Zaynlo Admin',
    phoneNumber: '919526299568',
    whatsappNumber: '919526299568',
    privacyLid: '28347438477345',
    role: 'Operations & Team Lead',
    designation: 'Operations & Team Lead',
    department: 'Executive',
    email: 'admin@zaynlo.com',
    employmentType: 'Executive',
    status: 'Active',
    joinedDate: '2025-01-01',
    shiftStart: '09:30 AM',
    shiftEnd: '05:30 PM',
  },
];

async function runSafeMigration() {
  // 1. Ensure singleton SystemSetting exists
  await SystemSetting.updateOne(
    { key: 'company_policy' },
    { $setOnInsert: { key: 'company_policy' } },
    { upsert: true }
  );

  // 2. Ensure default employees exist & have whatsappNumber/designation populated
  for (const emp of DEFAULT_EMPLOYEES) {
    await Employee.updateOne(
      { phoneNumber: emp.phoneNumber },
      { $setOnInsert: emp },
      { upsert: true }
    );
    await Employee.updateOne(
      { phoneNumber: emp.phoneNumber, whatsappNumber: { $in: [null, ''] } },
      { $set: { whatsappNumber: emp.phoneNumber, designation: emp.designation } }
    );
  }

  // 3. Auto-register any unknown senders found in historical Attendance without creating duplicates
  const allEmployees = await Employee.find().lean();
  const byPhone = new Map();
  for (const emp of allEmployees) {
    const canon = normalizePhoneNumber(emp.whatsappNumber || emp.phoneNumber);
    if (canon) byPhone.set(canon, emp);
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

  let nextIdx = allEmployees.length + 1;
  for (const sender of distinctSenders) {
    if (!sender._id) continue;
    const canonical = LID_TO_PHONE[sender._id] || normalizePhoneNumber(sender._id);
    if (canonical && !byPhone.has(canonical)) {
      const created = await Employee.findOneAndUpdate(
        { phoneNumber: canonical },
        {
          $setOnInsert: {
            empId: `ZYN-${100 + nextIdx}`,
            name: sender.name || `Team Member ${canonical.slice(-4)}`,
            phoneNumber: canonical,
            whatsappNumber: canonical,
            role: 'Team Member',
            designation: 'Team Member',
            department: 'Operations',
            employmentType: 'Full-time',
            status: 'Active',
            joinedDate: normalizeDateString(sender.lastSeenDate) || '',
          },
        },
        { upsert: true, new: true }
      );
      byPhone.set(canonical, created);
      nextIdx++;
    }
  }

  // 4. Backfill empId / employeeId onto Attendance docs that lack them (safe, non-destructive)
  const unlinkedDocs = await Attendance.find({
    $or: [{ empId: null }, { employeeId: null }],
  }).limit(500);

  for (const doc of unlinkedDocs) {
    const canonical = LID_TO_PHONE[doc.phoneNumber] || normalizePhoneNumber(doc.phoneNumber);
    const emp = byPhone.get(canonical);
    if (emp) {
      await Attendance.updateOne(
        { _id: doc._id },
        { $set: { empId: emp.empId, employeeId: emp._id } }
      );
    }
  }
}

module.exports = { runSafeMigration };
