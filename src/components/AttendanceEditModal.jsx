import React, { useState, useEffect } from 'react';
import { Plus, Trash2, Clock, History } from 'lucide-react';
import Modal from './ui/Modal';
import { api } from '../utils/api';
import { useAttendance } from '../context/AttendanceContext';

export function AttendanceEditModal({ isOpen, onClose, record, onSaved }) {
  const { showToast } = useAttendance();

  const [date, setDate] = useState('');
  const [status, setStatus] = useState('Present');
  const [note, setNote] = useState('');
  const [reason, setReason] = useState('');
  const [sessions, setSessions] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen && record) {
      setDate(record.date || '');
      setStatus(record.attendanceStatus || 'Present');
      setNote(record.note || '');
      setReason('');
      setError('');

      if (Array.isArray(record.sessions) && record.sessions.length > 0) {
        setSessions(
          record.sessions.map((s) => ({
            signInTimeStr: s.signInTimeStr || '09:30 AM',
            signOutTimeStr: s.signOutTimeStr || '',
            note: s.note || '',
          }))
        );
      } else if (record.firstPunchIn) {
        setSessions([
          {
            signInTimeStr: record.firstPunchIn,
            signOutTimeStr: record.lastPunchOut || '',
            note: record.note || '',
          },
        ]);
      } else {
        setSessions([{ signInTimeStr: '09:30 AM', signOutTimeStr: '05:30 PM', note: '' }]);
      }
    }
  }, [isOpen, record]);

  if (!record) return null;

  const addSession = () => {
    setSessions((prev) => [...prev, { signInTimeStr: '02:00 PM', signOutTimeStr: '05:30 PM', note: '' }]);
  };

  const removeSession = (idx) => {
    setSessions((prev) => prev.filter((_, i) => i !== idx));
  };

  const updateSession = (idx, field, val) => {
    setSessions((prev) => prev.map((s, i) => (i === idx ? { ...s, [field]: val } : s)));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    if (!reason.trim()) {
      setError('Reason for modification is mandatory.');
      return;
    }

    setSaving(true);
    try {
      if (record.isSynthetic) {
        await api.createManualAttendance({
          empId: record.empId,
          date,
          sessions,
          status,
          note,
          reason: reason.trim(),
        });
        showToast('Manual attendance record created and logged.', 'success');
      } else {
        await api.editAttendance(record._id, {
          date,
          sessions,
          status,
          note,
          reason: reason.trim(),
        });
        showToast('Attendance updated and audit log recorded.', 'success');
      }
      onSaved?.();
      onClose();
    } catch (err) {
      setError(err.message);
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={record.isSynthetic ? 'Create Manual Attendance Entry' : 'Edit Attendance Record'}
      subtitle={`${record.name} (${record.empId}) • Original: ${record.firstPunchIn || 'No Punch'} → ${
        record.lastPunchOut || 'No Out'
      }`}
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSave} className="space-y-4">
        {error && (
          <div className="p-3 rounded-lg bg-[#EF4444]/15 border border-[#EF4444]/30 text-xs text-[#EF4444]">
            {error}
          </div>
        )}

        {/* Original vs New Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-lg bg-[#101010] border border-[#292929] text-xs">
          <div>
            <span className="text-[#A1A1AA] block">Original Sign-In / Out</span>
            <span className="text-white font-medium tabular-nums">
              {record.firstPunchIn || '—'} → {record.lastPunchOut || '—'}
            </span>
          </div>
          <div>
            <span className="text-[#A1A1AA] block">Original Worked</span>
            <span className="text-white font-medium tabular-nums">{record.totalWorkedStr || '0h 00m'}</span>
          </div>
          <div>
            <span className="text-[#A1A1AA] block">Current Status</span>
            <span className="text-[#DBE11F] font-semibold">{record.attendanceStatus}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-medium text-[#A1A1AA]">Attendance Date</label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-xs text-white focus:outline-none focus:border-[#DBE11F]"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-[#A1A1AA]">Attendance Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-xs text-white focus:outline-none focus:border-[#DBE11F]"
            >
              <option value="Present">Present</option>
              <option value="Late">Late</option>
              <option value="Half Day">Half Day</option>
              <option value="Leave">Leave</option>
              <option value="Absent">Absent</option>
              <option value="Holiday">Holiday</option>
              <option value="Weekly Off">Weekly Off</option>
            </select>
          </div>
        </div>

        {/* Sessions Editor */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-white flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#DBE11F]" />
              Work Sessions (e.g. 09:30 AM or 17:30)
            </span>
            <button
              type="button"
              onClick={addSession}
              className="h-7 px-2.5 rounded-md bg-[#1C1C1C] hover:bg-[#292929] border border-[#292929] text-xs text-[#DBE11F] font-medium flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Session
            </button>
          </div>

          <div className="space-y-2">
            {sessions.map((sess, idx) => (
              <div
                key={idx}
                className="grid grid-cols-12 gap-2 items-center p-2.5 rounded-lg bg-[#101010] border border-[#292929]"
              >
                <div className="col-span-12 sm:col-span-3">
                  <label className="text-[10px] text-[#A1A1AA] block mb-1">Punch In #{idx + 1}</label>
                  <input
                    type="text"
                    required
                    value={sess.signInTimeStr}
                    onChange={(e) => updateSession(idx, 'signInTimeStr', e.target.value)}
                    placeholder="09:30 AM"
                    className="w-full h-8 px-2.5 rounded bg-[#1C1C1C] border border-[#292929] text-xs text-white tabular-nums focus:outline-none focus:border-[#DBE11F]"
                  />
                </div>
                <div className="col-span-12 sm:col-span-3">
                  <label className="text-[10px] text-[#A1A1AA] block mb-1">Punch Out</label>
                  <input
                    type="text"
                    value={sess.signOutTimeStr}
                    onChange={(e) => updateSession(idx, 'signOutTimeStr', e.target.value)}
                    placeholder="05:30 PM"
                    className="w-full h-8 px-2.5 rounded bg-[#1C1C1C] border border-[#292929] text-xs text-white tabular-nums focus:outline-none focus:border-[#DBE11F]"
                  />
                </div>
                <div className="col-span-10 sm:col-span-5">
                  <label className="text-[10px] text-[#A1A1AA] block mb-1">Session Note</label>
                  <input
                    type="text"
                    value={sess.note}
                    onChange={(e) => updateSession(idx, 'note', e.target.value)}
                    placeholder="Optional note"
                    className="w-full h-8 px-2.5 rounded bg-[#1C1C1C] border border-[#292929] text-xs text-white focus:outline-none focus:border-[#DBE11F]"
                  />
                </div>
                <div className="col-span-2 sm:col-span-1 flex justify-end pt-4">
                  <button
                    type="button"
                    onClick={() => removeSession(idx)}
                    className="p-1.5 rounded text-[#A1A1AA] hover:text-[#EF4444] hover:bg-[#EF4444]/10 cursor-pointer"
                    title="Remove session"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-medium text-[#A1A1AA]">Attendance Note</label>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="General attendance note"
            className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-xs text-white focus:outline-none focus:border-[#DBE11F]"
          />
        </div>

        <div className="space-y-1">
          <label className="text-xs font-semibold text-[#DBE11F]">
            Reason for Modification * (Required for Audit Log)
          </label>
          <textarea
            required
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Explain why this attendance record is being modified or manually entered..."
            className="w-full p-2.5 rounded-lg bg-[#1C1C1C] border border-[#292929] text-xs text-white focus:outline-none focus:border-[#DBE11F]"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#292929]">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-lg bg-[#1C1C1C] hover:bg-[#292929] border border-[#292929] text-xs font-medium text-white cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="h-9 px-4 rounded-lg bg-[#DBE11F] hover:bg-[#c8ce1a] text-[#0B0B0B] text-xs font-semibold cursor-pointer disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save & Recalculate Hours'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function AttendanceEditHistoryModal({ isOpen, onClose, record }) {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen || !record || record.isSynthetic) {
      setLogs([]);
      return;
    }
    setLoading(true);
    api
      .getAttendanceHistory(record._id)
      .then((res) => setLogs(res.logs || []))
      .catch(() => setLogs([]))
      .finally(() => setLoading(false));
  }, [isOpen, record]);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Attendance Edit History"
      subtitle={record ? `${record.name} (${record.date})` : ''}
      maxWidth="max-w-xl"
    >
      {loading ? (
        <div className="py-8 text-center text-xs text-[#A1A1AA]">Loading audit trail...</div>
      ) : logs.length === 0 ? (
        <div className="py-8 text-center space-y-2">
          <History className="w-8 h-8 text-[#A1A1AA] mx-auto opacity-50" />
          <p className="text-xs text-[#A1A1AA]">No manual edits have been made to this record.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {logs.map((log) => (
            <div key={log._id} className="p-3 rounded-lg bg-[#101010] border border-[#292929] space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#DBE11F]">{log.action}</span>
                <span className="text-[#A1A1AA] tabular-nums">
                  {new Date(log.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                </span>
              </div>
              <div className="text-[#A1A1AA]">
                Edited by: <span className="text-white">{log.actorEmail}</span>
              </div>
              {log.reason && (
                <div className="p-2 rounded bg-[#151515] text-white border border-[#292929]">
                  Reason: {log.reason}
                </div>
              )}
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="p-2 rounded bg-[#151515] border border-[#292929]">
                  <span className="text-[#A1A1AA] block mb-1">Previous</span>
                  <div className="text-white">
                    {log.previousValues
                      ? `${log.previousValues.status} • ${log.previousValues.firstSignInTimeStr || '—'} → ${
                          log.previousValues.lastSignOutTimeStr || '—'
                        }`
                      : 'New Entry'}
                  </div>
                </div>
                <div className="p-2 rounded bg-[#151515] border border-[#292929]">
                  <span className="text-[#A1A1AA] block mb-1">Updated</span>
                  <div className="text-[#22C55E]">
                    {log.newValues
                      ? `${log.newValues.status} • ${log.newValues.firstSignInTimeStr || '—'} → ${
                          log.newValues.lastSignOutTimeStr || '—'
                        }`
                      : '—'}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
