import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  UserPlus,
  Search,
  Edit3,
  KeyRound,
  FileText,
  UserCheck,
  UserX,
  Eye,
  Mail,
  Phone,
  MessageSquare,
  Building2,
  Briefcase,
  Calendar,
  Clock,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import { api } from '../utils/api';
import { useAttendance } from '../context/AttendanceContext';
import Modal from '../components/ui/Modal';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { SkeletonTable } from '../components/ui/Skeleton';

const INITIAL_FORM = {
  empId: '',
  name: '',
  email: '',
  phoneNumber: '',
  whatsappNumber: '',
  department: 'Engineering',
  designation: 'Software Engineer',
  joiningDate: new Date().toISOString().slice(0, 10),
  employmentType: 'Full-time',
  status: 'Active',
  startTime: '09:30',
  endTime: '17:30',
  gracePeriodMinutes: 15,
  createLogin: false,
  temporaryPassword: '',
};

const DEPARTMENTS = [
  'Engineering',
  'Operations',
  'Design',
  'Product',
  'Marketing',
  'Sales',
  'HR & Admin',
  'Finance',
  'Management',
];

const EMPLOYMENT_TYPES = ['Full-time', 'Part-time', 'Contract', 'Intern'];

export default function StaffDirectoryView() {
  const { user, showToast, setSelectedEmpId, setCurrentView } = useAttendance();
  const isSuperAdmin = user?.role === 'super_admin';

  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  // Add / Edit modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingEmp, setEditingEmp] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // View Profile modal
  const [profileEmp, setProfileEmp] = useState(null);

  // Account / Reset Password modal
  const [accountEmp, setAccountEmp] = useState(null);
  const [accountEmail, setAccountEmail] = useState('');
  const [accountPassword, setAccountPassword] = useState('');
  const [accountSaving, setAccountSaving] = useState(false);
  const [accountError, setAccountError] = useState('');

  // Deactivate / Activate confirm dialog
  const [statusTarget, setStatusTarget] = useState(null);
  const [statusUpdating, setStatusUpdating] = useState(false);

  const loadStaff = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.getEmployees({
        search,
        department: departmentFilter,
        status: statusFilter,
      });
      setEmployees(data.employees || []);
    } catch (err) {
      setError(err.message || 'Failed to load staff directory');
    } finally {
      setLoading(false);
    }
  }, [search, departmentFilter, statusFilter]);

  useEffect(() => {
    const t = setTimeout(loadStaff, 200);
    return () => clearTimeout(t);
  }, [loadStaff]);

  const departments = useMemo(() => {
    const set = new Set(DEPARTMENTS);
    employees.forEach((e) => {
      if (e.department) set.add(e.department);
    });
    return Array.from(set);
  }, [employees]);

  const openAddModal = () => {
    setEditingEmp(null);
    setForm({ ...INITIAL_FORM, joiningDate: new Date().toISOString().slice(0, 10) });
    setFormError('');
    setFormOpen(true);
  };

  const openEditModal = (emp) => {
    setEditingEmp(emp);
    setForm({
      empId: emp.empId || '',
      name: emp.name || '',
      email: emp.email || '',
      phoneNumber: emp.phoneNumber || '',
      whatsappNumber: emp.whatsappNumber || emp.phoneNumber || '',
      department: emp.department || 'Engineering',
      designation: emp.designation || emp.role || 'Team Member',
      joiningDate: emp.joinedDate || '',
      employmentType: emp.employmentType || 'Full-time',
      status: emp.status || 'Active',
      startTime: emp.workSchedule?.startTime || emp.shiftStart || '09:30',
      endTime: emp.workSchedule?.endTime || emp.shiftEnd || '17:30',
      gracePeriodMinutes: emp.workSchedule?.gracePeriodMinutes ?? 15,
      createLogin: false,
      temporaryPassword: '',
    });
    setFormError('');
    setFormOpen(true);
  };

  const handleSaveStaff = async (e) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      const payload = {
        empId: form.empId.trim(),
        name: form.name.trim(),
        email: form.email.trim(),
        phoneNumber: form.phoneNumber.trim(),
        whatsappNumber: form.whatsappNumber.trim() || form.phoneNumber.trim(),
        department: form.department,
        designation: form.designation.trim(),
        joiningDate: form.joiningDate,
        employmentType: form.employmentType,
        status: form.status,
        workSchedule: {
          startTime: form.startTime || '09:30',
          endTime: form.endTime || '17:30',
          gracePeriodMinutes: Number(form.gracePeriodMinutes) || 15,
        },
      };

      if (!editingEmp) {
        payload.createLogin = form.createLogin;
        if (form.createLogin) {
          payload.temporaryPassword = form.temporaryPassword;
        }
        await api.createEmployee(payload);
        showToast('Staff member added successfully');
      } else {
        await api.updateEmployee(editingEmp.empId, payload);
        showToast('Staff profile updated');
      }
      setFormOpen(false);
      await loadStaff();
    } catch (err) {
      setFormError(err.message || 'Unable to save staff profile');
    } finally {
      setSaving(false);
    }
  };

  const openAccountModal = (emp) => {
    setAccountEmp(emp);
    setAccountEmail(emp.loginEmail || emp.email || '');
    setAccountPassword('');
    setAccountError('');
  };

  const handleSaveAccount = async (e) => {
    e.preventDefault();
    if (!accountEmp) return;
    setAccountError('');
    if (accountPassword.length < 8) {
      setAccountError('Temporary password must be at least 8 characters');
      return;
    }
    setAccountSaving(true);
    try {
      const res = await api.createOrResetEmployeeAccount(accountEmp.empId, {
        email: accountEmail.trim(),
        temporaryPassword: accountPassword,
      });
      showToast(
        res.mode === 'reset'
          ? `Temporary password reset for ${res.email}`
          : `Portal login created for ${res.email}`
      );
      setAccountEmp(null);
      await loadStaff();
    } catch (err) {
      setAccountError(err.message || 'Failed to update login account');
    } finally {
      setAccountSaving(false);
    }
  };

  const handleConfirmStatusToggle = async () => {
    if (!statusTarget) return;
    setStatusUpdating(true);
    const nextStatus = statusTarget.status === 'Active' ? 'Inactive' : 'Active';
    try {
      await api.updateEmployee(statusTarget.empId, { status: nextStatus });
      showToast(`${statusTarget.name} marked as ${nextStatus}`);
      setStatusTarget(null);
      await loadStaff();
    } catch (err) {
      showToast(err.message || 'Failed to update employee status', 'error');
    } finally {
      setStatusUpdating(false);
    }
  };

  const activeCount = employees.filter((e) => e.status === 'Active').length;

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-[#151515] border border-[#292929] rounded-xl p-4">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-[#A1A1AA] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, ID, email, designation..."
              className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white placeholder:text-[#A1A1AA] focus:outline-none focus:border-[#DBE11F]"
            />
          </div>

          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className="h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
          >
            <option value="all">All Departments</option>
            {departments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
          >
            <option value="all">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Inactive">Inactive</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-[#A1A1AA] px-2.5 py-1 rounded-lg bg-[#1C1C1C] border border-[#292929]">
            {activeCount} active / {employees.length} total
          </span>
          <button
            type="button"
            onClick={loadStaff}
            className="h-9 px-3 rounded-lg bg-[#1C1C1C] hover:bg-[#292929] border border-[#292929] text-[#A1A1AA] hover:text-white transition-colors cursor-pointer"
            title="Refresh staff list"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="h-9 px-4 rounded-lg bg-[#DBE11F] hover:bg-[#c8ce1a] text-[#0B0B0B] text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            Add Staff
          </button>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <SkeletonTable rows={6} cols={6} />
      ) : error ? (
        <div className="bg-[#151515] border border-[#EF4444]/40 rounded-xl p-6 text-center space-y-3">
          <p className="text-sm text-[#EF4444]">{error}</p>
          <button
            type="button"
            onClick={loadStaff}
            className="h-9 px-4 rounded-lg bg-[#1C1C1C] hover:bg-[#292929] text-white text-sm border border-[#292929] cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : employees.length === 0 ? (
        <div className="bg-[#151515] border border-[#292929] rounded-xl p-12 text-center space-y-3">
          <p className="text-white font-medium">No matching staff records found</p>
          <p className="text-sm text-[#A1A1AA]">
            Adjust your filters or add a new staff member to map their WhatsApp attendance.
          </p>
        </div>
      ) : (
        <div className="bg-[#151515] border border-[#292929] rounded-xl overflow-hidden">
          {/* Mobile Card List */}
          <div className="md:hidden divide-y divide-[#292929]">
            {employees.map((emp) => {
              const initials = (emp.name || 'S')
                .split(' ')
                .map((n) => n[0])
                .join('')
                .slice(0, 2)
                .toUpperCase();
              return (
                <div key={emp.empId} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-lg bg-[#1C1C1C] border border-[#292929] flex items-center justify-center text-xs font-semibold text-[#DBE11F] shrink-0">
                        {initials}
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-white text-sm truncate">{emp.name}</p>
                        <p className="text-xs text-[#A1A1AA] truncate">
                          <span className="font-mono text-[#DBE11F]">{emp.empId}</span> • {emp.department}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border shrink-0 ${
                        emp.status === 'Active'
                          ? 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/30'
                          : 'bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/30'
                      }`}
                    >
                      {emp.status}
                    </span>
                  </div>

                  <div className="text-xs text-[#A1A1AA] flex flex-wrap gap-x-4 gap-y-1">
                    <span>{emp.designation || emp.role}</span>
                    <span>
                      Shift: {emp.workSchedule?.startTime || emp.shiftStart || '09:30'} –{' '}
                      {emp.workSchedule?.endTime || emp.shiftEnd || '17:30'}
                    </span>
                    <span>Portal: {emp.hasLogin ? 'Enabled' : 'Not Created'}</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setProfileEmp(emp)}
                      className="h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-xs text-white inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Profile
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedEmpId(emp.empId);
                        setCurrentView('individual');
                      }}
                      className="h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-xs text-[#DBE11F] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      Report
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(emp)}
                      className="h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-xs text-white inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Edit
                    </button>
                    {(!emp.hasLogin || isSuperAdmin) && (
                      <button
                        type="button"
                        onClick={() => openAccountModal(emp)}
                        className="h-9 px-3 rounded-lg bg-[#DBE11F] text-[#0B0B0B] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ml-auto"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        {emp.hasLogin ? 'Reset Login' : 'Create Login'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[#101010] border-b border-[#292929] text-[11px] uppercase tracking-wider text-[#A1A1AA]">
                <tr>
                  <th className="py-3 px-4 font-semibold">Employee</th>
                  <th className="py-3 px-4 font-semibold">Employee ID</th>
                  <th className="py-3 px-4 font-semibold">Department & Role</th>
                  <th className="py-3 px-4 font-semibold">Shift Schedule</th>
                  <th className="py-3 px-4 font-semibold">Portal Account</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#292929] text-sm">
                {employees.map((emp) => {
                  const initials = (emp.name || 'S')
                    .split(' ')
                    .map((n) => n[0])
                    .join('')
                    .slice(0, 2)
                    .toUpperCase();
                  return (
                    <tr key={emp.empId} className="hover:bg-[#1C1C1C]/50 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-lg bg-[#1C1C1C] border border-[#292929] flex items-center justify-center text-xs font-semibold text-[#DBE11F] shrink-0">
                            {initials}
                          </div>
                          <div className="min-w-0">
                            <p className="font-medium text-white truncate">{emp.name}</p>
                            <p className="text-xs text-[#A1A1AA] truncate">
                              {emp.email || 'No email assigned'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-white whitespace-nowrap">
                        {emp.empId}
                      </td>
                      <td className="py-3 px-4">
                        <p className="text-white text-sm">{emp.department}</p>
                        <p className="text-xs text-[#A1A1AA]">
                          {emp.designation || emp.role} • {emp.employmentType || 'Full-time'}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#A1A1AA] whitespace-nowrap">
                        {emp.workSchedule?.startTime || emp.shiftStart || '09:30'} –{' '}
                        {emp.workSchedule?.endTime || emp.shiftEnd || '17:30'}
                      </td>
                      <td className="py-3 px-4">
                        {emp.hasLogin ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs bg-[#22C55E]/15 text-[#22C55E] border border-[#22C55E]/30">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            Enabled
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs bg-[#1C1C1C] text-[#A1A1AA] border border-[#292929]">
                            Not Created
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                            emp.status === 'Active'
                              ? 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/30'
                              : 'bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/30'
                          }`}
                        >
                          {emp.status}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setProfileEmp(emp)}
                            title="View full profile & WhatsApp number"
                            className="p-2 rounded-lg bg-[#1C1C1C] hover:bg-[#292929] text-[#A1A1AA] hover:text-white border border-[#292929] transition-colors cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedEmpId(emp.empId);
                              setCurrentView('individual');
                            }}
                            title="Open individual attendance report"
                            className="p-2 rounded-lg bg-[#1C1C1C] hover:bg-[#292929] text-[#A1A1AA] hover:text-[#DBE11F] border border-[#292929] transition-colors cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(emp)}
                            title="Edit staff profile"
                            className="p-2 rounded-lg bg-[#1C1C1C] hover:bg-[#292929] text-[#A1A1AA] hover:text-white border border-[#292929] transition-colors cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          {(!emp.hasLogin || isSuperAdmin) && (
                            <button
                              type="button"
                              onClick={() => openAccountModal(emp)}
                              title={emp.hasLogin ? 'Reset portal password' : 'Create staff login'}
                              className="p-2 rounded-lg bg-[#1C1C1C] hover:bg-[#292929] text-[#A1A1AA] hover:text-[#DBE11F] border border-[#292929] transition-colors cursor-pointer"
                            >
                              <KeyRound className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {isSuperAdmin && (
                            <button
                              type="button"
                              onClick={() => setStatusTarget(emp)}
                              title={emp.status === 'Active' ? 'Deactivate staff' : 'Activate staff'}
                              className={`p-2 rounded-lg bg-[#1C1C1C] hover:bg-[#292929] border border-[#292929] transition-colors cursor-pointer ${
                                emp.status === 'Active'
                                  ? 'text-[#A1A1AA] hover:text-[#EF4444]'
                                  : 'text-[#A1A1AA] hover:text-[#22C55E]'
                              }`}
                            >
                              {emp.status === 'Active' ? (
                                <UserX className="w-3.5 h-3.5" />
                              ) : (
                                <UserCheck className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Staff Modal */}
      <Modal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingEmp ? `Edit Staff: ${editingEmp.name}` : 'Add New Staff Member'}
        subtitle="WhatsApp number is used to map live group punch-ins and punch-outs."
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSaveStaff} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/30 text-xs text-[#EF4444]">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Muhammed Shafi"
                className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                Employee ID {editingEmp ? '' : '(auto-generated if blank)'}
              </label>
              <input
                type="text"
                disabled={Boolean(editingEmp)}
                value={form.empId}
                onChange={(e) => setForm({ ...form, empId: e.target.value })}
                placeholder="e.g. ZYN-105"
                className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white disabled:opacity-60 focus:outline-none focus:border-[#DBE11F]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                WhatsApp Number * (with country code)
              </label>
              <input
                type="text"
                required
                value={form.whatsappNumber}
                onChange={(e) => setForm({ ...form, whatsappNumber: e.target.value })}
                placeholder="e.g. 919876543210"
                className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white font-mono focus:outline-none focus:border-[#DBE11F]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                Contact Phone Number
              </label>
              <input
                type="text"
                value={form.phoneNumber}
                onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })}
                placeholder="Same as WhatsApp if blank"
                className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white font-mono focus:outline-none focus:border-[#DBE11F]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                Work Email
              </label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="staff@zaynlo.com"
                className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                Department
              </label>
              <select
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
                className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
              >
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                Designation
              </label>
              <input
                type="text"
                value={form.designation}
                onChange={(e) => setForm({ ...form, designation: e.target.value })}
                className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                Employment Type
              </label>
              <select
                value={form.employmentType}
                onChange={(e) => setForm({ ...form, employmentType: e.target.value })}
                className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
              >
                {EMPLOYMENT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                Joining Date
              </label>
              <input
                type="date"
                value={form.joiningDate}
                onChange={(e) => setForm({ ...form, joiningDate: e.target.value })}
                className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">Start</label>
                <input
                  type="time"
                  value={form.startTime}
                  onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                  className="w-full h-9 px-2 rounded-lg bg-[#1C1C1C] border border-[#292929] text-xs text-white focus:outline-none focus:border-[#DBE11F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">End</label>
                <input
                  type="time"
                  value={form.endTime}
                  onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                  className="w-full h-9 px-2 rounded-lg bg-[#1C1C1C] border border-[#292929] text-xs text-white focus:outline-none focus:border-[#DBE11F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">Grace (m)</label>
                <input
                  type="number"
                  min={0}
                  max={120}
                  value={form.gracePeriodMinutes}
                  onChange={(e) => setForm({ ...form, gracePeriodMinutes: e.target.value })}
                  className="w-full h-9 px-2 rounded-lg bg-[#1C1C1C] border border-[#292929] text-xs text-white focus:outline-none focus:border-[#DBE11F]"
                />
              </div>
            </div>
          </div>

          {!editingEmp && (
            <div className="p-3.5 rounded-xl bg-[#101010] border border-[#292929] space-y-3">
              <label className="flex items-center gap-2.5 text-sm text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.createLogin}
                  onChange={(e) => setForm({ ...form, createLogin: e.target.checked })}
                  className="rounded border-[#292929] accent-[#DBE11F]"
                />
                Create Staff Self-Service Portal login immediately
              </label>

              {form.createLogin && (
                <div>
                  <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                    Temporary Password * (min 8 chars, forced reset on first login)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={form.temporaryPassword}
                    onChange={(e) => setForm({ ...form, temporaryPassword: e.target.value })}
                    placeholder="Enter temporary password"
                    className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
                  />
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-[#292929]">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="h-9 px-4 rounded-lg bg-[#1C1C1C] hover:bg-[#292929] text-white text-sm border border-[#292929] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-9 px-5 rounded-lg bg-[#DBE11F] hover:bg-[#c8ce1a] text-[#0B0B0B] text-sm font-semibold cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Saving...' : editingEmp ? 'Save Changes' : 'Create Staff'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Authorized Profile Details Modal (displays private phone/WhatsApp cleanly) */}
      <Modal
        isOpen={Boolean(profileEmp)}
        onClose={() => setProfileEmp(null)}
        title={profileEmp?.name || 'Staff Profile'}
        subtitle={profileEmp ? `${profileEmp.empId} • ${profileEmp.department}` : ''}
      >
        {profileEmp && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3 rounded-lg bg-[#101010] border border-[#292929] space-y-1">
                <span className="text-xs text-[#A1A1AA] flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5 text-[#DBE11F]" /> WhatsApp Number
                </span>
                <p className="font-mono text-white">{profileEmp.whatsappNumber || profileEmp.phoneNumber || '—'}</p>
              </div>
              <div className="p-3 rounded-lg bg-[#101010] border border-[#292929] space-y-1">
                <span className="text-xs text-[#A1A1AA] flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-[#A1A1AA]" /> Phone Number
                </span>
                <p className="font-mono text-white">{profileEmp.phoneNumber || '—'}</p>
              </div>
              <div className="p-3 rounded-lg bg-[#101010] border border-[#292929] space-y-1">
                <span className="text-xs text-[#A1A1AA] flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5" /> Work Email
                </span>
                <p className="text-white break-all">{profileEmp.email || '—'}</p>
              </div>
              <div className="p-3 rounded-lg bg-[#101010] border border-[#292929] space-y-1">
                <span className="text-xs text-[#A1A1AA] flex items-center gap-1.5">
                  <Briefcase className="w-3.5 h-3.5" /> Designation
                </span>
                <p className="text-white">{profileEmp.designation || profileEmp.role || '—'}</p>
              </div>
              <div className="p-3 rounded-lg bg-[#101010] border border-[#292929] space-y-1">
                <span className="text-xs text-[#A1A1AA] flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5" /> Employment Type
                </span>
                <p className="text-white">{profileEmp.employmentType || 'Full-time'}</p>
              </div>
              <div className="p-3 rounded-lg bg-[#101010] border border-[#292929] space-y-1">
                <span className="text-xs text-[#A1A1AA] flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5" /> Joining Date
                </span>
                <p className="text-white">{profileEmp.joinedDate || '—'}</p>
              </div>
              <div className="p-3 rounded-lg bg-[#101010] border border-[#292929] space-y-1 sm:col-span-2">
                <span className="text-xs text-[#A1A1AA] flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" /> Shift Schedule & Grace Period
                </span>
                <p className="text-white">
                  {profileEmp.workSchedule?.startTime || profileEmp.shiftStart || '09:30'} –{' '}
                  {profileEmp.workSchedule?.endTime || profileEmp.shiftEnd || '17:30'} (Grace:{' '}
                  {profileEmp.workSchedule?.gracePeriodMinutes ?? 15} mins)
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#292929]">
              <button
                type="button"
                onClick={() => {
                  const id = profileEmp.empId;
                  setProfileEmp(null);
                  setSelectedEmpId(id);
                  setCurrentView('individual');
                }}
                className="h-9 px-4 rounded-lg bg-[#DBE11F] hover:bg-[#c8ce1a] text-[#0B0B0B] font-semibold cursor-pointer"
              >
                View Attendance Report
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Staff Login Creation / Reset Modal */}
      <Modal
        isOpen={Boolean(accountEmp)}
        onClose={() => setAccountEmp(null)}
        title={accountEmp?.hasLogin ? 'Reset Staff Portal Password' : 'Create Staff Portal Login'}
        subtitle={accountEmp ? `${accountEmp.name} (${accountEmp.empId})` : ''}
      >
        <form onSubmit={handleSaveAccount} className="space-y-4">
          {accountError && (
            <div className="p-3 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/30 text-xs text-[#EF4444]">
              {accountError}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
              Portal Login Email *
            </label>
            <input
              type="email"
              required
              disabled={Boolean(accountEmp?.hasLogin)}
              value={accountEmail}
              onChange={(e) => setAccountEmail(e.target.value)}
              placeholder="staff@zaynlo.com"
              className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white disabled:opacity-60 focus:outline-none focus:border-[#DBE11F]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
              Temporary Password * (min 8 characters)
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={accountPassword}
              onChange={(e) => setAccountPassword(e.target.value)}
              placeholder="Enter temporary password"
              className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
            />
            <p className="text-[11px] text-[#A1A1AA] mt-1.5">
              The staff member will be forced to change this password on their next login.
            </p>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#292929]">
            <button
              type="button"
              onClick={() => setAccountEmp(null)}
              className="h-9 px-4 rounded-lg bg-[#1C1C1C] hover:bg-[#292929] text-white text-sm border border-[#292929] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={accountSaving}
              className="h-9 px-4 rounded-lg bg-[#DBE11F] hover:bg-[#c8ce1a] text-[#0B0B0B] text-sm font-semibold cursor-pointer disabled:opacity-60"
            >
              {accountSaving ? 'Saving...' : accountEmp?.hasLogin ? 'Reset Password' : 'Create Login'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Soft Deactivate / Activate Confirmation (Super Admin Only) */}
      <ConfirmDialog
        isOpen={Boolean(statusTarget)}
        onClose={() => setStatusTarget(null)}
        onConfirm={handleConfirmStatusToggle}
        danger={statusTarget?.status === 'Active'}
        loading={statusUpdating}
        title={
          statusTarget?.status === 'Active'
            ? `Deactivate ${statusTarget?.name}?`
            : `Reactivate ${statusTarget?.name}?`
        }
        message={
          statusTarget?.status === 'Active'
            ? 'Historical attendance records will be preserved safely. Deactivated staff will be excluded from active headcounts and portal login.'
            : 'Reactivating will restore this employee to active headcounts and attendance tracking.'
        }
        confirmLabel={statusTarget?.status === 'Active' ? 'Deactivate Staff' : 'Activate Staff'}
      />
    </div>
  );
}
