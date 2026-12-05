const express = require('express');
const bcrypt = require('bcryptjs');
const Employee = require('../models/Employee');
const User = require('../models/User');
const { requireAuth, requireRole } = require('../middleware/auth');
const { normalizePhoneNumber } = require('../utils/attendanceEngine');
const { recordAuditLog } = require('../utils/auditLogger');

const router = express.Router();

router.use(requireAuth);

// List all employees (Super Admin & Manager)
router.get('/', requireRole('super_admin', 'manager'), async (req, res) => {
  try {
    const { search = '', department = 'all', status = 'all' } = req.query;
    const query = {};
    if (department !== 'all') query.department = department;
    if (status !== 'all') query.status = status;

    let employees = await Employee.find(query).sort({ empId: 1 }).lean();

    // Attach login account metadata (without passwordHash)
    const users = await User.find({ role: 'staff' }).select('-passwordHash').lean();
    const userByEmpId = new Map();
    users.forEach((u) => {
      if (u.employeeId) userByEmpId.set(String(u.employeeId), u);
      if (u.empId) userByEmpId.set(u.empId, u);
    });

    employees = employees.map((e) => {
      const account = userByEmpId.get(String(e._id)) || userByEmpId.get(e.empId) || null;
      return {
        ...e,
        hasLogin: Boolean(account),
        loginEmail: account?.email || e.email || '',
        loginStatus: account?.status || null,
        lastLoginAt: account?.lastLoginAt || null,
      };
    });

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      employees = employees.filter(
        (e) =>
          e.name.toLowerCase().includes(q) ||
          (e.empId || '').toLowerCase().includes(q) ||
          (e.phoneNumber || '').includes(q) ||
          (e.whatsappNumber || '').includes(q) ||
          (e.email || '').toLowerCase().includes(q) ||
          (e.designation || e.role || '').toLowerCase().includes(q)
      );
    }

    res.json({ employees });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Single employee profile (Super Admin, Manager, or Staff viewing ONLY themselves)
router.get('/:id', async (req, res) => {
  try {
    const idParam = req.params.id;
    const emp = await Employee.findOne(
      idParam.match(/^[0-9a-fA-F]{24}$/) ? { _id: idParam } : { empId: idParam }
    ).lean();

    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    if (req.user.role === 'staff') {
      const ownsRecord =
        (req.user.employeeId && String(req.user.employeeId) === String(emp._id)) ||
        (req.user.empId && req.user.empId === emp.empId);
      if (!ownsRecord) {
        return res.status(403).json({ error: 'Forbidden: cannot access another employee profile' });
      }
    }

    res.json({ employee: emp });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Create employee (Super Admin & Manager)
router.post('/', requireRole('super_admin', 'manager'), async (req, res) => {
  try {
    const {
      empId,
      name,
      photoUrl = '',
      email = '',
      phoneNumber = '',
      whatsappNumber = '',
      department = 'Engineering',
      designation = 'Team Member',
      joiningDate = '',
      employmentType = 'Full-time',
      workSchedule = {},
      status = 'Active',
      createLogin = false,
      temporaryPassword = '',
    } = req.body || {};

    const cleanWhatsapp = normalizePhoneNumber(whatsappNumber || phoneNumber);
    const cleanPhone = normalizePhoneNumber(phoneNumber || whatsappNumber) || cleanWhatsapp;
    const cleanEmail = String(email || '').trim().toLowerCase();

    if (!name?.trim() || !cleanWhatsapp) {
      return res.status(400).json({ error: 'Full name and valid WhatsApp number are required' });
    }
    if (cleanWhatsapp.length < 10) {
      return res.status(400).json({ error: 'WhatsApp number must include country code (e.g. 919876543210)' });
    }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ error: 'Invalid email address format' });
    }

    // Prevent duplicates
    const existingPhone = await Employee.findOne({
      $or: [{ phoneNumber: cleanWhatsapp }, { whatsappNumber: cleanWhatsapp }],
    }).lean();
    if (existingPhone) {
      return res.status(409).json({ error: `WhatsApp number already registered to ${existingPhone.name}` });
    }
    if (cleanEmail) {
      const existingEmail = await Employee.findOne({ email: cleanEmail }).lean();
      if (existingEmail) {
        return res.status(409).json({ error: `Email already registered to ${existingEmail.name}` });
      }
    }

    // Generate unique empId if omitted
    let finalEmpId = String(empId || '').trim().toUpperCase();
    if (!finalEmpId) {
      const count = await Employee.countDocuments();
      let candidateNum = 101 + count;
      while (await Employee.exists({ empId: `ZYN-${candidateNum}` })) {
        candidateNum++;
      }
      finalEmpId = `ZYN-${candidateNum}`;
    } else if (await Employee.exists({ empId: finalEmpId })) {
      return res.status(409).json({ error: `Employee ID ${finalEmpId} already exists` });
    }

    if (createLogin) {
      if (!cleanEmail) {
        return res.status(400).json({ error: 'Email address is required when creating a staff login' });
      }
      if (String(temporaryPassword).length < 8) {
        return res.status(400).json({ error: 'Temporary password must be at least 8 characters' });
      }
      if (await User.exists({ email: cleanEmail })) {
        return res.status(409).json({ error: 'A login account with this email already exists' });
      }
    }

    const startTime = workSchedule.startTime || '09:30';
    const endTime = workSchedule.endTime || '17:30';

    const employee = await Employee.create({
      empId: finalEmpId,
      name: name.trim(),
      phoneNumber: cleanPhone,
      whatsappNumber: cleanWhatsapp,
      photoUrl: String(photoUrl || '').trim(),
      email: cleanEmail,
      department,
      designation: designation.trim(),
      role: designation.trim(),
      joinedDate: joiningDate || new Date().toISOString().slice(0, 10),
      employmentType,
      status: status === 'Inactive' ? 'Inactive' : 'Active',
      shiftStart: startTime,
      shiftEnd: endTime,
      workSchedule: {
        startTime,
        endTime,
        workingDays: Array.isArray(workSchedule.workingDays) ? workSchedule.workingDays : [1, 2, 3, 4, 5, 6],
      },
    });

    if (createLogin) {
      const passwordHash = await bcrypt.hash(String(temporaryPassword), 12);
      const user = await User.create({
        name: employee.name,
        email: cleanEmail,
        passwordHash,
        role: 'staff',
        phoneNumber: employee.phoneNumber,
        designation: employee.designation,
        department: employee.department,
        employeeId: employee._id,
        empId: employee.empId,
        status: employee.status,
        mustChangePassword: true,
        createdBy: req.user.email,
      });
      employee.userId = user._id;
      await employee.save();
    }

    await recordAuditLog({
      req,
      action: 'STAFF_CREATED',
      targetType: 'Employee',
      targetId: employee.empId,
      targetLabel: employee.name,
      newValues: {
        empId: employee.empId,
        name: employee.name,
        department: employee.department,
        whatsappNumber: employee.whatsappNumber,
        hasLogin: Boolean(createLogin),
      },
    });

    res.status(201).json({ employee });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Edit staff (Managers cannot deactivate employees!)
router.put('/:id', requireRole('super_admin', 'manager'), async (req, res) => {
  try {
    const idParam = req.params.id;
    const emp = await Employee.findOne(
      idParam.match(/^[0-9a-fA-F]{24}$/) ? { _id: idParam } : { empId: idParam }
    );
    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    const prev = {
      name: emp.name,
      department: emp.department,
      designation: emp.designation,
      email: emp.email,
      whatsappNumber: emp.whatsappNumber,
      status: emp.status,
    };

    const {
      name,
      photoUrl,
      email,
      phoneNumber,
      whatsappNumber,
      department,
      designation,
      joiningDate,
      employmentType,
      workSchedule,
      status,
    } = req.body || {};

    if (status !== undefined && status !== emp.status && req.user.role !== 'super_admin') {
      return res.status(403).json({
        error: 'Forbidden: Only Super Admin can activate or deactivate employee accounts',
      });
    }

    if (name !== undefined) emp.name = String(name).trim();
    if (photoUrl !== undefined) emp.photoUrl = String(photoUrl).trim();
    if (department !== undefined) emp.department = department;
    if (designation !== undefined) {
      emp.designation = String(designation).trim();
      emp.role = String(designation).trim();
    }
    if (joiningDate !== undefined) emp.joinedDate = joiningDate;
    if (employmentType !== undefined) emp.employmentType = employmentType;
    if (email !== undefined) {
      const cleanEmail = String(email).trim().toLowerCase();
      if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return res.status(400).json({ error: 'Invalid email address' });
      }
      emp.email = cleanEmail;
    }
    if (whatsappNumber !== undefined || phoneNumber !== undefined) {
      const cleanWa = normalizePhoneNumber(whatsappNumber || emp.whatsappNumber);
      const cleanPh = normalizePhoneNumber(phoneNumber || cleanWa);
      if (cleanWa) emp.whatsappNumber = cleanWa;
      if (cleanPh) emp.phoneNumber = cleanPh;
    }
    if (workSchedule && typeof workSchedule === 'object') {
      emp.workSchedule = {
        startTime: workSchedule.startTime || emp.workSchedule?.startTime || '09:30',
        endTime: workSchedule.endTime || emp.workSchedule?.endTime || '17:30',
        workingDays: Array.isArray(workSchedule.workingDays)
          ? workSchedule.workingDays
          : emp.workSchedule?.workingDays || [1, 2, 3, 4, 5, 6],
      };
      emp.shiftStart = emp.workSchedule.startTime;
      emp.shiftEnd = emp.workSchedule.endTime;
    }
    if (status === 'Active' || status === 'Inactive') {
      emp.status = status;
      await User.updateMany(
        { $or: [{ employeeId: emp._id }, { empId: emp.empId }] },
        { $set: { status } }
      );
    }

    await emp.save();

    await recordAuditLog({
      req,
      action: status && status !== prev.status ? 'STAFF_STATUS_CHANGED' : 'STAFF_UPDATED',
      targetType: 'Employee',
      targetId: emp.empId,
      targetLabel: emp.name,
      previousValues: prev,
      newValues: {
        name: emp.name,
        department: emp.department,
        designation: emp.designation,
        email: emp.email,
        whatsappNumber: emp.whatsappNumber,
        status: emp.status,
      },
    });

    res.json({ employee: emp });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Create staff login or reset staff password
router.post('/:id/account', requireRole('super_admin', 'manager'), async (req, res) => {
  try {
    const idParam = req.params.id;
    const emp = await Employee.findOne(
      idParam.match(/^[0-9a-fA-F]{24}$/) ? { _id: idParam } : { empId: idParam }
    );
    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    const { email, temporaryPassword } = req.body || {};
    const cleanEmail = String(email || emp.email || '').trim().toLowerCase();

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ error: 'Valid email address is required for staff portal login' });
    }
    if (!temporaryPassword || String(temporaryPassword).length < 8) {
      return res.status(400).json({ error: 'Temporary password must be at least 8 characters' });
    }

    const existingAccount = await User.findOne({
      $or: [{ employeeId: emp._id }, { empId: emp.empId }, { email: cleanEmail }],
    });

    if (existingAccount) {
      if (req.user.role !== 'super_admin') {
        return res.status(403).json({ error: 'Forbidden: Only Super Admin can reset existing staff passwords' });
      }
      if (existingAccount.role !== 'staff') {
        return res.status(409).json({ error: 'This email belongs to an Admin or Manager account' });
      }
      existingAccount.passwordHash = await bcrypt.hash(String(temporaryPassword), 12);
      existingAccount.mustChangePassword = true;
      existingAccount.failedLoginAttempts = 0;
      existingAccount.lockUntil = null;
      await existingAccount.save();

      await recordAuditLog({
        req,
        action: 'STAFF_PASSWORD_RESET',
        targetType: 'User',
        targetId: emp.empId,
        targetLabel: existingAccount.email,
      });

      return res.json({ ok: true, mode: 'reset', email: existingAccount.email });
    }

    const passwordHash = await bcrypt.hash(String(temporaryPassword), 12);
    const createdUser = await User.create({
      name: emp.name,
      email: cleanEmail,
      passwordHash,
      role: 'staff',
      phoneNumber: emp.phoneNumber,
      designation: emp.designation || emp.role,
      department: emp.department,
      employeeId: emp._id,
      empId: emp.empId,
      status: emp.status,
      mustChangePassword: true,
      createdBy: req.user.email,
    });

    if (!emp.email) emp.email = cleanEmail;
    emp.userId = createdUser._id;
    await emp.save();

    await recordAuditLog({
      req,
      action: 'STAFF_LOGIN_CREATED',
      targetType: 'User',
      targetId: emp.empId,
      targetLabel: createdUser.email,
    });

    res.status(201).json({ ok: true, mode: 'created', email: createdUser.email });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
