import React, { useCallback, useEffect, useState } from 'react';
import { CalendarPlus, Edit3, RefreshCw, CalendarDays, EyeOff, Eye } from 'lucide-react';
import { api } from '../utils/api';
import { useAttendance } from '../context/AttendanceContext';
import Modal from '../components/ui/Modal';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { SkeletonTable } from '../components/ui/Skeleton';

const HOLIDAY_TYPES = ['Public', 'Company', 'Optional'];

export default function HolidaysView() {
  const { user, showToast } = useAttendance();
  const isSuperAdmin = user?.role === 'super_admin';

  const [holidays, setHolidays] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    name: '',
    date: '',
    type: 'Public',
    description: '',
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [toggleTarget, setToggleTarget] = useState(null);
  const [toggling, setToggling] = useState(false);

  const loadHolidays = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.getHolidays();
      setHolidays(data.holidays || []);
    } catch (err) {
      setError(err.message || 'Failed to load holidays');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHolidays();
  }, [loadHolidays]);

  const openAdd = () => {
    setEditing(null);
    setForm({
      name: '',
      date: new Date().toISOString().slice(0, 10),
      type: 'Public',
      description: '',
    });
    setFormError('');
    setFormOpen(true);
  };

  const openEdit = (h) => {
    setEditing(h);
    setForm({
      name: h.name || '',
      date: h.date || '',
      type: h.type || 'Public',
      description: h.description || '',
    });
    setFormError('');
    setFormOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      if (editing) {
        await api.updateHoliday(editing._id, form);
        showToast('Holiday updated');
      } else {
        await api.createHoliday(form);
        showToast('Holiday added to company calendar');
      }
      setFormOpen(false);
      await loadHolidays();
    } catch (err) {
      setFormError(err.message || 'Failed to save holiday');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async () => {
    if (!toggleTarget) return;
    setToggling(true);
    try {
      await api.updateHoliday(toggleTarget._id, { isActive: !toggleTarget.isActive });
      showToast(
        toggleTarget.isActive
          ? `${toggleTarget.name} disabled`
          : `${toggleTarget.name} enabled`
      );
      setToggleTarget(null);
      await loadHolidays();
    } catch (err) {
      showToast(err.message || 'Failed to update holiday', 'error');
    } finally {
      setToggling(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#151515] border border-[#292929] rounded-xl p-4">
        <div>
          <h2 className="text-base font-semibold text-white">Company Holiday Calendar</h2>
          <p className="text-xs text-[#A1A1AA] mt-0.5">
            Active holidays are automatically excluded from absent classifications across sheets and monthly matrices.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadHolidays}
            className="h-9 px-3 rounded-lg bg-[#1C1C1C] hover:bg-[#292929] border border-[#292929] text-[#A1A1AA] hover:text-white cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          {isSuperAdmin && (
            <button
              type="button"
              onClick={openAdd}
              className="h-9 px-4 rounded-lg bg-[#DBE11F] hover:bg-[#c8ce1a] text-[#0B0B0B] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <CalendarPlus className="w-4 h-4" />
              Add Holiday
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <SkeletonTable rows={5} cols={5} />
      ) : error ? (
        <div className="bg-[#151515] border border-[#EF4444]/40 rounded-xl p-6 text-center space-y-3">
          <p className="text-sm text-[#EF4444]">{error}</p>
          <button
            type="button"
            onClick={loadHolidays}
            className="h-9 px-4 rounded-lg bg-[#1C1C1C] text-white text-sm border border-[#292929] cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : holidays.length === 0 ? (
        <div className="bg-[#151515] border border-[#292929] rounded-xl p-12 text-center space-y-3">
          <CalendarDays className="w-8 h-8 text-[#DBE11F] mx-auto" />
          <p className="text-white font-medium">No Holidays Scheduled</p>
          <p className="text-sm text-[#A1A1AA]">
            {isSuperAdmin
              ? 'Add public or company holidays so employees are marked Holiday instead of Absent.'
              : 'No company holidays have been configured yet.'}
          </p>
        </div>
      ) : (
        <div className="bg-[#151515] border border-[#292929] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[#101010] border-b border-[#292929] text-[11px] uppercase tracking-wider text-[#A1A1AA]">
                <tr>
                  <th className="py-3 px-4 font-semibold">Holiday Name</th>
                  <th className="py-3 px-4 font-semibold">Date</th>
                  <th className="py-3 px-4 font-semibold">Category</th>
                  <th className="py-3 px-4 font-semibold">Description</th>
                  <th className="py-3 px-4 font-semibold">State</th>
                  {isSuperAdmin && (
                    <th className="py-3 px-4 font-semibold text-right">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#292929] text-sm">
                {holidays.map((h) => (
                  <tr key={h._id} className="hover:bg-[#1C1C1C]/50">
                    <td className="py-3 px-4 font-medium text-white">{h.name}</td>
                    <td className="py-3 px-4 font-mono text-xs text-[#DBE11F] whitespace-nowrap">
                      {h.date}
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2.5 py-0.5 rounded-full text-xs bg-[#1C1C1C] border border-[#292929] text-white">
                        {h.type}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#A1A1AA]">
                      {h.description || '—'}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs border ${
                          h.isActive !== false
                            ? 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/30'
                            : 'bg-[#1C1C1C] text-[#A1A1AA] border-[#292929]'
                        }`}
                      >
                        {h.isActive !== false ? 'Active' : 'Disabled'}
                      </span>
                    </td>
                    {isSuperAdmin && (
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEdit(h)}
                            title="Edit holiday"
                            className="p-2 rounded-lg bg-[#1C1C1C] hover:bg-[#292929] text-[#A1A1AA] hover:text-white border border-[#292929] cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setToggleTarget(h)}
                            title={h.isActive !== false ? 'Disable holiday' : 'Enable holiday'}
                            className="p-2 rounded-lg bg-[#1C1C1C] hover:bg-[#292929] text-[#A1A1AA] hover:text-[#DBE11F] border border-[#292929] cursor-pointer"
                          >
                            {h.isActive !== false ? (
                              <EyeOff className="w-3.5 h-3.5" />
                            ) : (
                              <Eye className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit Holiday: ${editing.name}` : 'Add Company Holiday'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/30 text-xs text-[#EF4444]">
              {formError}
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
              Holiday Name *
            </label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Independence Day"
              className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">Date *</label>
              <input
                type="date"
                required
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">Type</label>
              <select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value })}
                className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
              >
                {HOLIDAY_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">Description</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Optional note about holiday..."
              className="w-full p-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
            />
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
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Add Holiday'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(toggleTarget)}
        onClose={() => setToggleTarget(null)}
        onConfirm={handleToggleActive}
        danger={toggleTarget?.isActive !== false}
        loading={toggling}
        title={
          toggleTarget?.isActive !== false
            ? `Disable holiday "${toggleTarget?.name}"?`
            : `Enable holiday "${toggleTarget?.name}"?`
        }
        message={
          toggleTarget?.isActive !== false
            ? 'Disabling a holiday restores standard working-day attendance rules for that date.'
            : 'Enabling this holiday marks the date as Holiday across all sheets and reports.'
        }
        confirmLabel={toggleTarget?.isActive !== false ? 'Disable' : 'Enable'}
      />
    </div>
  );
}
