const express = require('express');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const { requireAuth, requireRole } = require('../middleware/auth');
const { recordAuditLog } = require('../utils/auditLogger');

const router = express.Router();

// Strictly Super Admin Only
router.use(requireAuth, requireRole('super_admin'));

router.get('/', async (req, res) => {
  try {
    const { search = '', status = 'all' } = req.query;
    const query = { role: 'manager' };
    if (status !== 'all') query.status = status;

    let managers = await User.find(query)
      .select('-passwordHash')
      .sort({ createdAt: -1 })
      .lean();

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      managers = managers.filter(
        (m) =>
          m.name.toLowerCase().includes(q) ||
          m.email.toLowerCase().includes(q) ||
          (m.department || '').toLowerCase().includes(q) ||
          (m.designation || '').toLowerCase().includes(q)
      );
    }

    res.json({ managers });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const { name, email, phoneNumber, designation, department, temporaryPassword, status = 'Active' } =
      req.body || {};

    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!name?.trim() || !cleanEmail || !temporaryPassword) {
      return res.status(400).json({ error: 'Full name, email, and temporary password are required' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ error: 'Invalid email address' });
    }
    if (String(temporaryPassword).length < 8) {
      return res.status(400).json({ error: 'Temporary password must be at least 8 characters' });
    }

    const exists = await User.findOne({ email: cleanEmail }).lean();
    if (exists) {
      return res.status(409).json({ error: 'An account with this email already exists' });
    }

    const passwordHash = await bcrypt.hash(String(temporaryPassword), 12);
    const created = await User.create({
      name: name.trim(),
      email: cleanEmail,
      passwordHash,
      role: 'manager',
      phoneNumber: String(phoneNumber || '').trim(),
      designation: String(designation || 'Manager').trim(),
      department: String(department || 'Operations').trim(),
      status: status === 'Inactive' ? 'Inactive' : 'Active',
      mustChangePassword: true,
      createdBy: req.user.email,
    });

    await recordAuditLog({
      req,
      action: 'MANAGER_CREATED',
      targetType: 'User',
      targetId: created._id,
      targetLabel: created.email,
      newValues: {
        name: created.name,
        email: created.email,
        department: created.department,
        designation: created.designation,
        status: created.status,
      },
    });

    const safe = created.toObject();
    delete safe.passwordHash;
    res.status(201).json({ manager: safe });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const manager = await User.findOne({ _id: req.params.id, role: 'manager' });
    if (!manager) return res.status(404).json({ error: 'Manager not found' });

    const prev = {
      name: manager.name,
      phoneNumber: manager.phoneNumber,
      designation: manager.designation,
      department: manager.department,
      status: manager.status,
    };

    const { name, phoneNumber, designation, department, status } = req.body || {};
    if (name !== undefined) manager.name = String(name).trim();
    if (phoneNumber !== undefined) manager.phoneNumber = String(phoneNumber).trim();
    if (designation !== undefined) manager.designation = String(designation).trim();
    if (department !== undefined) manager.department = String(department).trim();
    if (status === 'Active' || status === 'Inactive') manager.status = status;

    await manager.save();

    await recordAuditLog({
      req,
      action: 'MANAGER_UPDATED',
      targetType: 'User',
      targetId: manager._id,
      targetLabel: manager.email,
      previousValues: prev,
      newValues: {
        name: manager.name,
        phoneNumber: manager.phoneNumber,
        designation: manager.designation,
        department: manager.department,
        status: manager.status,
      },
    });

    const safe = manager.toObject();
    delete safe.passwordHash;
    res.json({ manager: safe });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/:id/reset-password', async (req, res) => {
  try {
    const manager = await User.findOne({ _id: req.params.id, role: 'manager' });
    if (!manager) return res.status(404).json({ error: 'Manager not found' });

    const newTemp = String(req.body?.temporaryPassword || '');
    if (newTemp.length < 8) {
      return res.status(400).json({ error: 'Temporary password must be at least 8 characters' });
    }

    manager.passwordHash = await bcrypt.hash(newTemp, 12);
    manager.mustChangePassword = true;
    manager.failedLoginAttempts = 0;
    manager.lockUntil = null;
    await manager.save();

    await recordAuditLog({
      req,
      action: 'MANAGER_PASSWORD_RESET',
      targetType: 'User',
      targetId: manager._id,
      targetLabel: manager.email,
      reason: 'Admin issued temporary password reset',
    });

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
