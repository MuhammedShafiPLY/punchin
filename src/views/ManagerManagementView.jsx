import React, { useCallback, useEffect, useState } from 'react';
import {
  UserPlus,
  Search,
  Edit3,
  KeyRound,
  UserCheck,
  UserX,
  RefreshCw,
  Shield,
} from 'lucide-react';
import { api } from '../utils/api';
import { useAttendance } from '../context/AttendanceContext';
import Modal from '../components/ui/Modal';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { SkeletonTable } from '../components/ui/Skeleton';

const INITIAL_FORM = {
  name: '',
  email: '',
  phoneNumber: '',
  designation: 'Operations Manager',
  department: 'Operations',
  temporaryPassword: '',
  status: 'Active',
};

export default function ManagerManagementView() {
  const { showToast } = useAttendance();

  const [managers, setManagers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [formOpen, setFormOpen] = useState(false);
  const [editingManager, setEditingManager] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [resetTarget, setResetTarget] = useState(null);
  const [newTempPassword, setNewTempPassword] = useState('');
  const [resetSaving, setResetSaving] = useState(false);
  const [resetError, setResetError] = useState('');

  const [toggleTarget, setToggleTarget] = useState(null);
  const [toggleSaving, setToggleSaving] = useState(false);

  const loadManagers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.getManagers({ search, status: statusFilter });
      setManagers(data.managers || []);
    } catch (err) {
      setError(err.message || 'Failed to load managers');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    const t = setTimeout(loadManagers, 200);
    return () => clearTimeout(t);
  }, [loadManagers]);

  const openAdd = () => {
    setEditingManager(null);
    setForm(INITIAL_FORM);
    setFormError('');
    setFormOpen(true);
  };

  const openEdit = (mgr) => {
    setEditingManager(mgr);
    setForm({
      name: mgr.name || '',
      email: mgr.email || '',
      phoneNumber: mgr.phoneNumber || '',
      designation: mgr.designation || 'Manager',
      department: mgr.department || 'Operations',
      temporaryPassword: '',
      status: mgr.status || 'Active',
    });
    setFormError('');
    setFormOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      if (editingManager) {
        await api.updateManager(editingManager._id, {
          name: form.name.trim(),
          phoneNumber: form.phoneNumber.trim(),
          designation: form.designation.trim(),
          department: form.department.trim(),
          status: form.status,
        });
        showToast('Manager account updated');
      } else {
        if (form.temporaryPassword.length < 8) {
          setFormError('Temporary password must be at least 8 characters');
          setSaving(false);
          return;
        }
        await api.createManager({
          name: form.name.trim(),
          email: form.email.trim(),
          phoneNumber: form.phoneNumber.trim(),
          designation: form.designation.trim(),
          department: form.department.trim(),
          temporaryPassword: form.temporaryPassword,
          status: form.status,
        });
        showToast('Manager account created (password reset required on first login)');
      }
      setFormOpen(false);
      await loadManagers();
    } catch (err) {
      setFormError(err.message || 'Failed to save manager');
    } finally {
      setSaving(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (!resetTarget) return;
    setResetError('');
    if (newTempPassword.length < 8) {
      setResetError('Temporary password must be at least 8 characters');
      return;
    }
    setResetSaving(true);
    try {
      await api.resetManagerPassword(resetTarget._id, newTempPassword);
      showToast(`Temporary password reset for ${resetTarget.email}`);
      setResetTarget(null);
      setNewTempPassword('');
    } catch (err) {
      setResetError(err.message || 'Failed to reset password');
    } finally {
      setResetSaving(false);
    }
  };

  const handleConfirmToggle = async () => {
    if (!toggleTarget) return;
    setToggleSaving(true);
    const nextStatus = toggleTarget.status === 'Active' ? 'Inactive' : 'Active';
    try {
      await api.updateManager(toggleTarget._id, { status: nextStatus });
      showToast(`${toggleTarget.name} is now ${nextStatus}`);
      setToggleTarget(null);
      await loadManagers();
    } catch (err) {
      showToast(err.message || 'Failed to update manager status', 'error');
    } finally {
      setToggleSaving(false);
    }
  };

  const formatDateTime = (dt) => {
    if (!dt) return 'Never logged in';
    return new Date(dt).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-[#151515] border border-[#292929] rounded-xl p-4">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-[#A1A1AA] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search manager name, email, department..."
              className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white placeholder:text-[#A1A1AA] focus:outline-none focus:border-[#DBE11F]"
            />
          </div>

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
          <button
            type="button"
            onClick={loadManagers}
            className="h-9 px-3 rounded-lg bg-[#1C1C1C] hover:bg-[#292929] border border-[#292929] text-[#A1A1AA] hover:text-white cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={openAdd}
            className="h-9 px-4 rounded-lg bg-[#DBE11F] hover:bg-[#c8ce1a] text-[#0B0B0B] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            Add New Manager
          </button>
        </div>
      </div>

      {loading ? (
        <SkeletonTable rows={5} cols={6} />
      ) : error ? (
        <div className="bg-[#151515] border border-[#EF4444]/40 rounded-xl p-6 text-center space-y-3">
          <p className="text-sm text-[#EF4444]">{error}</p>
          <button
            type="button"
            onClick={loadManagers}
            className="h-9 px-4 rounded-lg bg-[#1C1C1C] text-white text-sm border border-[#292929] cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : managers.length === 0 ? (
        <div className="bg-[#151515] border border-[#292929] rounded-xl p-12 text-center space-y-3">
          <Shield className="w-8 h-8 text-[#DBE11F] mx-auto" />
          <p className="text-white font-medium">No Manager Accounts Found</p>
          <p className="text-sm text-[#A1A1AA]">
            Super Admin can create restricted Manager accounts to oversee staff attendance and leaves.
          </p>
        </div>
      ) : (
        <div className="bg-[#151515] border border-[#292929] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[#101010] border-b border-[#292929] text-[11px] uppercase tracking-wider text-[#A1A1AA]">
                <tr>
                  <th className="py-3 px-4 font-semibold">Manager</th>
                  <th className="py-3 px-4 font-semibold">Department & Title</th>
                  <th className="py-3 px-4 font-semibold">Phone</th>
                  <th className="py-3 px-4 font-semibold">Created Date</th>
                  <th className="py-3 px-4 font-semibold">Last Login</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#292929] text-sm">
                {managers.map((m) => (
                  <tr key={m._id} className="hover:bg-[#1C1C1C]/50">
                    <td className="py-3 px-4">
                      <p className="font-medium text-white">{m.name}</p>
                      <p className="text-xs text-[#A1A1AA]">{m.email}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="text-white">{m.department || '—'}</p>
                      <p className="text-xs text-[#A1A1AA]">{m.designation || 'Manager'}</p>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#A1A1AA]">
                      {m.phoneNumber || '—'}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#A1A1AA] whitespace-nowrap">
                      {m.createdAt ? new Date(m.createdAt).toLocaleDateString('en-IN') : '—'}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#A1A1AA] whitespace-nowrap">
                      {formatDateTime(m.lastLoginAt)}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                          m.status === 'Active'
                            ? 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/30'
                            : 'bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/30'
                        }`}
                      >
                        {m.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(m)}
                          title="Edit Manager"
                          className="p-2 rounded-lg bg-[#1C1C1C] hover:bg-[#292929] text-[#A1A1AA] hover:text-white border border-[#292929] cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setResetTarget(m);
                            setNewTempPassword('');
                            setResetError('');
                          }}
                          title="Reset Password"
                          className="p-2 rounded-lg bg-[#1C1C1C] hover:bg-[#292929] text-[#A1A1AA] hover:text-[#DBE11F] border border-[#292929] cursor-pointer"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setToggleTarget(m)}
                          title={m.status === 'Active' ? 'Deactivate Manager' : 'Activate Manager'}
                          className={`p-2 rounded-lg bg-[#1C1C1C] hover:bg-[#292929] border border-[#292929] cursor-pointer ${
                            m.status === 'Active'
                              ? 'text-[#A1A1AA] hover:text-[#EF4444]'
                              : 'text-[#A1A1AA] hover:text-[#22C55E]'
                          }`}
                        >
                          {m.status === 'Active' ? (
                            <UserX className="w-3.5 h-3.5" />
                          ) : (
                            <UserCheck className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create / Edit Manager Modal */}
      <Modal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingManager ? `Edit Manager: ${editingManager.name}` : 'Create Manager Account'}
        subtitle="Managers can oversee attendance, staff profiles, and leaves without system-level access."
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/30 text-xs text-[#EF4444]">
              {formError}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">Full Name *</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                Email Address *
              </label>
              <input
                type="email"
                required
                disabled={Boolean(editingManager)}
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white disabled:opacity-60 focus:outline-none focus:border-[#DBE11F]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                Phone Number
              </label>
              <input
                type="text"
                value={form.phoneNumber}
                onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })}
                className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
              />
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
                Department
              </label>
              <input
                type="text"
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
                className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
              />
            </div>
          </div>

          {!editingManager && (
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                Temporary Password * (min 8 chars — forced change after first login)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={form.temporaryPassword}
                onChange={(e) => setForm({ ...form, temporaryPassword: e.target.value })}
                className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
              Account Status
            </label>
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
              className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
            >
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#292929]">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="h-9 px-4 rounded-lg bg-[#1C1C1C] text-white text-sm border border-[#292929] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-9 px-5 rounded-lg bg-[#DBE11F] hover:bg-[#c8ce1a] text-[#0B0B0B] text-sm font-semibold cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Saving...' : editingManager ? 'Save Changes' : 'Create Manager'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Reset Manager Password Modal */}
      <Modal
        isOpen={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        title="Reset Manager Password"
        subtitle={resetTarget ? `${resetTarget.name} (${resetTarget.email})` : ''}
      >
        <form onSubmit={handleResetPassword} className="space-y-4">
          {resetError && (
            <div className="p-3 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/30 text-xs text-[#EF4444]">
              {resetError}
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
              New Temporary Password * (min 8 chars)
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={newTempPassword}
              onChange={(e) => setNewTempPassword(e.target.value)}
              className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#292929]">
            <button
              type="button"
              onClick={() => setResetTarget(null)}
              className="h-9 px-4 rounded-lg bg-[#1C1C1C] text-white text-sm border border-[#292929] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={resetSaving}
              className="h-9 px-4 rounded-lg bg-[#DBE11F] hover:bg-[#c8ce1a] text-[#0B0B0B] text-sm font-semibold cursor-pointer disabled:opacity-60"
            >
              {resetSaving ? 'Resetting...' : 'Reset Password'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Activate / Deactivate Confirm Dialog */}
      <ConfirmDialog
        isOpen={Boolean(toggleTarget)}
        onClose={() => setToggleTarget(null)}
        onConfirm={handleConfirmToggle}
        danger={toggleTarget?.status === 'Active'}
        loading={toggleSaving}
        title={
          toggleTarget?.status === 'Active'
            ? `Deactivate Manager ${toggleTarget?.name}?`
            : `Activate Manager ${toggleTarget?.name}?`
        }
        message={
          toggleTarget?.status === 'Active'
            ? 'This manager will immediately lose login access to the dashboard.'
            : 'This manager will regain access to their dashboard workspace.'
        }
        confirmLabel={toggleTarget?.status === 'Active' ? 'Deactivate' : 'Activate'}
      />
    </div>
  );
}
