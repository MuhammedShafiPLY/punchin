import React, { useCallback, useEffect, useState } from 'react';
import { Save, RefreshCw, MessageSquare, Clock, ShieldCheck } from 'lucide-react';
import { api } from '../utils/api';
import { useAttendance } from '../context/AttendanceContext';
import { SkeletonCard } from '../components/ui/Skeleton';

const WEEKDAYS = [
  { id: 0, label: 'Sun' },
  { id: 1, label: 'Mon' },
  { id: 2, label: 'Tue' },
  { id: 3, label: 'Wed' },
  { id: 4, label: 'Thu' },
  { id: 5, label: 'Fri' },
  { id: 6, label: 'Sat' },
];

export default function SettingsView() {
  const { showToast, triggerManualSync, refreshHealth } = useAttendance();

  const [form, setForm] = useState(null);
  const [syncLogs, setSyncLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState('');

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [setRes, syncRes] = await Promise.all([api.getSettings(), api.getSyncLogs()]);
      setForm(setRes.settings || {});
      setSyncLogs(syncRes.logs || []);
    } catch (err) {
      setError(err.message || 'Failed to load company policy settings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const toggleDay = (dayId) => {
    if (!form) return;
    const currentWorking = new Set(form.workingDays || [1, 2, 3, 4, 5, 6]);
    if (currentWorking.has(dayId)) {
      currentWorking.delete(dayId);
    } else {
      currentWorking.add(dayId);
    }
    const workingDays = Array.from(currentWorking).sort();
    const weeklyOffDays = WEEKDAYS.map((d) => d.id).filter((id) => !currentWorking.has(id));
    setForm({ ...form, workingDays, weeklyOffDays });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    try {
      const res = await api.updateSettings({
        companyName: form.companyName,
        officeStartTime: form.officeStartTime,
        officeEndTime: form.officeEndTime,
        timezone: form.timezone,
        workingDays: form.workingDays,
        weeklyOffDays: form.weeklyOffDays,
        secondSaturdayHoliday: Boolean(form.secondSaturdayHoliday),
        gracePeriodMinutes: Number(form.gracePeriodMinutes) || 0,
        standardDailyHours: Number(form.standardDailyHours) || 8,
        halfDayThresholdHours: Number(form.halfDayThresholdHours) || 4,
        breakDeductionPolicy: form.breakDeductionPolicy || 'actual_gaps',
        fixedBreakMinutes: Number(form.fixedBreakMinutes) || 0,
        overtimeEnabled: Boolean(form.overtimeEnabled),
        overtimeThresholdHours: Number(form.overtimeThresholdHours) || 8.5,
        allowOvernightSessions: Boolean(form.allowOvernightSessions),
        absenceCutoffTime: form.absenceCutoffTime || '18:00',
        whatsappGroupName: form.whatsappGroupName,
        whatsappAutoSync: Boolean(form.whatsappAutoSync),
      });
      setForm(res.settings);
      showToast('Company attendance policies saved');
      refreshHealth?.();
    } catch (err) {
      showToast(err.message || 'Failed to save settings', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleManualSync = async () => {
    setSyncing(true);
    try {
      await triggerManualSync();
      const syncRes = await api.getSyncLogs();
      setSyncLogs(syncRes.logs || []);
    } finally {
      setSyncing(false);
    }
  };

  if (loading) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  if (error || !form) {
    return (
      <div className="bg-[#151515] border border-[#EF4444]/40 rounded-xl p-6 text-center space-y-3">
        <p className="text-sm text-[#EF4444]">{error || 'Unable to load settings'}</p>
        <button
          type="button"
          onClick={loadSettings}
          className="h-9 px-4 rounded-lg bg-[#1C1C1C] text-white text-sm border border-[#292929] cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <form onSubmit={handleSave} className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Office Timings & Working Days */}
          <div className="bg-[#151515] border border-[#292929] rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-[#292929]">
              <Clock className="w-4 h-4 text-[#DBE11F]" />
              <h2 className="text-base font-semibold text-white">
                Office Timings & Working Schedule
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                  Company Name
                </label>
                <input
                  type="text"
                  value={form.companyName || ''}
                  onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                  Timezone
                </label>
                <input
                  type="text"
                  value={form.timezone || 'Asia/Kolkata'}
                  onChange={(e) => setForm({ ...form, timezone: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                  Office Start Time
                </label>
                <input
                  type="time"
                  value={form.officeStartTime || '09:30'}
                  onChange={(e) => setForm({ ...form, officeStartTime: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                  Office End Time
                </label>
                <input
                  type="time"
                  value={form.officeEndTime || '17:30'}
                  onChange={(e) => setForm({ ...form, officeEndTime: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                  Late Grace Period (minutes)
                </label>
                <input
                  type="number"
                  min={0}
                  max={180}
                  value={form.gracePeriodMinutes ?? 15}
                  onChange={(e) => setForm({ ...form, gracePeriodMinutes: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                  Absence Cutoff Time (today switches Pending → Absent)
                </label>
                <input
                  type="time"
                  value={form.absenceCutoffTime || '18:00'}
                  onChange={(e) => setForm({ ...form, absenceCutoffTime: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-2">
                Working Days (Unchecked days become Weekly Off)
              </label>
              <div className="flex flex-wrap gap-2">
                {WEEKDAYS.map((d) => {
                  const active = (form.workingDays || []).includes(d.id);
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => toggleDay(d.id)}
                      className={`h-8 px-3 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#DBE11F] text-[#0B0B0B] border-[#DBE11F] font-semibold'
                          : 'bg-[#1C1C1C] text-[#A1A1AA] border-[#292929]'
                      }`}
                    >
                      {d.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-sm text-white cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={Boolean(form.secondSaturdayHoliday)}
                onChange={(e) =>
                  setForm({ ...form, secondSaturdayHoliday: e.target.checked })
                }
                className="accent-[#DBE11F]"
              />
              Mark 2nd Saturday of every month as a Holiday automatically
            </label>
          </div>

          {/* Calculation, Break & Overtime Rules */}
          <div className="bg-[#151515] border border-[#292929] rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-[#292929]">
              <ShieldCheck className="w-4 h-4 text-[#DBE11F]" />
              <h2 className="text-base font-semibold text-white">
                Attendance & Overtime Rules
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                  Standard Daily Hours
                </label>
                <input
                  type="number"
                  step="0.5"
                  min={1}
                  max={24}
                  value={form.standardDailyHours ?? 8}
                  onChange={(e) => setForm({ ...form, standardDailyHours: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                  Half-Day Threshold (Hours)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min={1}
                  max={12}
                  value={form.halfDayThresholdHours ?? 4}
                  onChange={(e) => setForm({ ...form, halfDayThresholdHours: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                  Break Deduction Policy
                </label>
                <select
                  value={form.breakDeductionPolicy || 'actual_gaps'}
                  onChange={(e) => setForm({ ...form, breakDeductionPolicy: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
                >
                  <option value="actual_gaps">Actual Gaps Between Sessions</option>
                  <option value="fixed_deduction">Fixed Daily Break Deduction</option>
                  <option value="none">No Automatic Deduction</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                  Fixed Break Minutes (if selected)
                </label>
                <input
                  type="number"
                  min={0}
                  max={240}
                  value={form.fixedBreakMinutes ?? 0}
                  onChange={(e) => setForm({ ...form, fixedBreakMinutes: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                  Overtime Threshold (Hours)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min={4}
                  max={24}
                  value={form.overtimeThresholdHours ?? 8.5}
                  onChange={(e) => setForm({ ...form, overtimeThresholdHours: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
                />
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <label className="flex items-center gap-2.5 text-sm text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form.overtimeEnabled)}
                  onChange={(e) => setForm({ ...form, overtimeEnabled: e.target.checked })}
                  className="accent-[#DBE11F]"
                />
                Track Overtime Hours beyond threshold
              </label>

              <label className="flex items-center gap-2.5 text-sm text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form.allowOvernightSessions)}
                  onChange={(e) =>
                    setForm({ ...form, allowOvernightSessions: e.target.checked })
                  }
                  className="accent-[#DBE11F]"
                />
                Allow Overnight Sessions (sign-out past midnight counts cleanly)
              </label>
            </div>
          </div>
        </div>

        {/* WhatsApp Automation Integration Settings */}
        <div className="bg-[#151515] border border-[#292929] rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#292929]">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#DBE11F]" />
              <h2 className="text-base font-semibold text-white">
                WhatsApp Automation & Synchronization
              </h2>
            </div>

            <button
              type="button"
              onClick={handleManualSync}
              disabled={syncing}
              className="h-9 px-4 rounded-lg bg-[#1C1C1C] hover:bg-[#292929] text-white text-xs font-medium border border-[#292929] inline-flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#DBE11F] ${syncing ? 'animate-spin' : ''}`} />
              {syncing ? 'Synchronizing...' : 'Run Manual WhatsApp Sync'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                Monitored WhatsApp Group Name
              </label>
              <input
                type="text"
                value={form.whatsappGroupName || ''}
                onChange={(e) => setForm({ ...form, whatsappGroupName: e.target.value })}
                className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
              />
            </div>

            <label className="flex items-center gap-2.5 text-sm text-white cursor-pointer sm:mt-5">
              <input
                type="checkbox"
                checked={Boolean(form.whatsappAutoSync)}
                onChange={(e) => setForm({ ...form, whatsappAutoSync: e.target.checked })}
                className="accent-[#DBE11F]"
              />
              Accept automated WhatsApp group webhook & MongoDB sync events
            </label>
          </div>

          <div className="flex justify-end pt-3 border-t border-[#292929]">
            <button
              type="submit"
              disabled={saving}
              className="h-10 px-6 rounded-lg bg-[#DBE11F] hover:bg-[#c8ce1a] text-[#0B0B0B] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving Policy...' : 'Save Attendance Settings'}
            </button>
          </div>
        </div>
      </form>

      {/* Sync Logs */}
      <div className="bg-[#151515] border border-[#292929] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 bg-[#101010] border-b border-[#292929] flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white">Recent Synchronization History</h3>
          <span className="text-xs text-[#A1A1AA]">Last 50 sync events</span>
        </div>
        {syncLogs.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#A1A1AA]">
            No sync events recorded yet. Click "Run Manual WhatsApp Sync" above to verify.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[#101010] border-b border-[#292929] text-[11px] uppercase tracking-wider text-[#A1A1AA]">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Time</th>
                  <th className="py-2.5 px-4 font-semibold">Source</th>
                  <th className="py-2.5 px-4 font-semibold">Status</th>
                  <th className="py-2.5 px-4 font-semibold">Records</th>
                  <th className="py-2.5 px-4 font-semibold">Triggered By</th>
                  <th className="py-2.5 px-4 font-semibold">Message</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#292929] text-xs">
                {syncLogs.slice(0, 15).map((log) => (
                  <tr key={log._id} className="hover:bg-[#1C1C1C]/50">
                    <td className="py-2.5 px-4 font-mono text-[#A1A1AA] whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString('en-IN')}
                    </td>
                    <td className="py-2.5 px-4 text-white">{log.source}</td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full border ${
                          log.status === 'success'
                            ? 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/30'
                            : 'bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/30'
                        }`}
                      >
                        {log.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 tabular-nums text-white">{log.recordsProcessed}</td>
                    <td className="py-2.5 px-4 text-[#A1A1AA]">{log.triggeredBy || 'system'}</td>
                    <td className="py-2.5 px-4 text-[#A1A1AA] max-w-md truncate">{log.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
