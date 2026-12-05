import React, { useCallback, useEffect, useState } from 'react';
import {
  CalendarPlus,
  Check,
  X,
  RefreshCw,
  CalendarOff,
} from 'lucide-react';
import { api } from '../utils/api';
import { useAttendance } from '../context/AttendanceContext';
import Modal from '../components/ui/Modal';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { SkeletonTable } from '../components/ui/Skeleton';

const LEAVE_TYPES = ['Casual', 'Sick', 'Annual', 'Unpaid', 'Emergency'];

export default function LeaveManagementView() {
  const { showToast, refreshNotifications } = useAttendance();

  const [leaves, setLeaves] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Create Leave Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    empId: '',
    leaveType: 'Casual',
    fromDate: new Date().toISOString().slice(0, 10),
    toDate: new Date().toISOString().slice(0, 10),
    reason: '',
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // Approve / Reject confirmation
  const [reviewAction, setReviewAction] = useState(null); // { leave, status }
  const [reviewNote, setReviewNote] = useState('');
  const [reviewing, setReviewing] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [leaveRes, staffRes] = await Promise.all([
        api.getLeaves({ status: statusFilter }),
        api.getEmployees({ status: 'Active' }),
      ]);
      setLeaves(leaveRes.leaves || []);
      const emps = staffRes.employees || [];
      setEmployees(emps);
      setForm((prev) => ({
        ...prev,
        empId: prev.empId || emps[0]?.empId || '',
      }));
    } catch (err) {
      setError(err.message || 'Failed to load leave requests');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateLeave = async (e) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      await api.requestLeave(form);
      showToast('Leave entry recorded');
      setCreateOpen(false);
      setForm((p) => ({ ...p, reason: '' }));
      await loadData();
      refreshNotifications?.();
    } catch (err) {
      setFormError(err.message || 'Failed to submit leave request');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmReview = async () => {
    if (!reviewAction) return;
    setReviewing(true);
    try {
      await api.reviewLeave(reviewAction.leave._id, {
        status: reviewAction.status,
        reviewNote,
      });
      showToast(
        `Leave request ${reviewAction.status.toLowerCase()} for ${reviewAction.leave.employeeName}`
      );
      setReviewAction(null);
      setReviewNote('');
      await loadData();
      refreshNotifications?.();
    } catch (err) {
      showToast(err.message || 'Failed to review leave request', 'error');
    } finally {
      setReviewing(false);
    }
  };

  const pendingCount = leaves.filter((l) => l.status === 'Pending').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#151515] border border-[#292929] rounded-xl p-4">
        <div className="flex flex-wrap items-center gap-2">
          {['all', 'Pending', 'Approved', 'Rejected'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`h-9 px-3.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                statusFilter === st
                  ? 'bg-[#DBE11F] text-[#0B0B0B] border-[#DBE11F] font-semibold'
                  : 'bg-[#1C1C1C] text-[#A1A1AA] border-[#292929] hover:text-white'
              }`}
            >
              {st === 'all' ? 'All Requests' : st}
              {st === 'Pending' && pendingCount > 0 ? ` (${pendingCount})` : ''}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadData}
            className="h-9 px-3 rounded-lg bg-[#1C1C1C] hover:bg-[#292929] border border-[#292929] text-[#A1A1AA] hover:text-white cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => {
              setFormError('');
              setCreateOpen(true);
            }}
            className="h-9 px-4 rounded-lg bg-[#DBE11F] hover:bg-[#c8ce1a] text-[#0B0B0B] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <CalendarPlus className="w-4 h-4" />
            Record Leave
          </button>
        </div>
      </div>

      {loading ? (
        <SkeletonTable rows={6} cols={6} />
      ) : error ? (
        <div className="bg-[#151515] border border-[#EF4444]/40 rounded-xl p-6 text-center space-y-3">
          <p className="text-sm text-[#EF4444]">{error}</p>
          <button
            type="button"
            onClick={loadData}
            className="h-9 px-4 rounded-lg bg-[#1C1C1C] text-white text-sm border border-[#292929] cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : leaves.length === 0 ? (
        <div className="bg-[#151515] border border-[#292929] rounded-xl p-12 text-center space-y-3">
          <CalendarOff className="w-8 h-8 text-[#A1A1AA] mx-auto" />
          <p className="text-white font-medium">No leave requests match this filter</p>
          <p className="text-sm text-[#A1A1AA]">
            Staff leave portal submissions and WhatsApp leave notes appear here for approval.
          </p>
        </div>
      ) : (
        <div className="bg-[#151515] border border-[#292929] rounded-xl overflow-hidden">
          {/* Mobile Cards */}
          <div className="md:hidden divide-y divide-[#292929]">
            {leaves.map((lv) => (
              <div key={lv._id} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-white text-sm">{lv.employeeName}</p>
                    <p className="text-xs text-[#A1A1AA] font-mono">
                      {lv.empId || 'Staff'} • {lv.leaveType} ({lv.daysCount}d)
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                      lv.status === 'Approved'
                        ? 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/30'
                        : lv.status === 'Rejected'
                        ? 'bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/30'
                        : 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/30'
                    }`}
                  >
                    {lv.status}
                  </span>
                </div>
                <p className="text-xs font-mono text-[#DBE11F]">
                  {lv.fromDate} → {lv.toDate}
                </p>
                <p className="text-xs text-[#A1A1AA]">{lv.reason}</p>
                {lv.status === 'Pending' && (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setReviewAction({ leave: lv, status: 'Approved' });
                        setReviewNote('');
                      }}
                      className="flex-1 h-9 px-3 rounded-lg bg-[#22C55E]/15 text-[#22C55E] border border-[#22C55E]/30 text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setReviewAction({ leave: lv, status: 'Rejected' });
                        setReviewNote('');
                      }}
                      className="flex-1 h-9 px-3 rounded-lg bg-[#EF4444]/15 text-[#EF4444] border border-[#EF4444]/30 text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[#101010] border-b border-[#292929] text-[11px] uppercase tracking-wider text-[#A1A1AA]">
                <tr>
                  <th className="py-3 px-4 font-semibold">Employee</th>
                  <th className="py-3 px-4 font-semibold">Leave Type</th>
                  <th className="py-3 px-4 font-semibold">Dates</th>
                  <th className="py-3 px-4 font-semibold">Days</th>
                  <th className="py-3 px-4 font-semibold">Reason</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#292929] text-sm">
                {leaves.map((lv) => (
                  <tr key={lv._id} className="hover:bg-[#1C1C1C]/50">
                    <td className="py-3 px-4">
                      <p className="font-medium text-white">{lv.employeeName}</p>
                      <p className="text-xs text-[#A1A1AA] font-mono">
                        {lv.empId || 'Staff'} • {lv.source === 'portal' ? 'Portal' : 'Admin'}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-white">{lv.leaveType}</td>
                    <td className="py-3 px-4 font-mono text-xs text-white whitespace-nowrap">
                      {lv.fromDate} → {lv.toDate}
                    </td>
                    <td className="py-3 px-4 tabular-nums text-white">{lv.daysCount}d</td>
                    <td className="py-3 px-4 text-xs text-[#A1A1AA] max-w-xs">
                      <p className="line-clamp-2">{lv.reason}</p>
                      {lv.reviewNote && (
                        <p className="text-[11px] text-[#DBE11F] mt-0.5">
                          Note: {lv.reviewNote}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                          lv.status === 'Approved'
                            ? 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/30'
                            : lv.status === 'Rejected'
                            ? 'bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/30'
                            : 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/30'
                        }`}
                      >
                        {lv.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {lv.status === 'Pending' ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setReviewAction({ leave: lv, status: 'Approved' });
                              setReviewNote('');
                            }}
                            className="h-8 px-2.5 rounded-lg bg-[#22C55E]/15 hover:bg-[#22C55E]/25 text-[#22C55E] border border-[#22C55E]/30 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setReviewAction({ leave: lv, status: 'Rejected' });
                              setReviewNote('');
                            }}
                            className="h-8 px-2.5 rounded-lg bg-[#EF4444]/15 hover:bg-[#EF4444]/25 text-[#EF4444] border border-[#EF4444]/30 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-[#A1A1AA]">
                          {lv.reviewedBy ? `By ${lv.reviewedBy.split('@')[0]}` : 'Reviewed'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create Leave Modal */}
      <Modal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Record Staff Leave Request"
        subtitle="Approved leaves automatically mark the date as Leave without marking staff absent."
      >
        <form onSubmit={handleCreateLeave} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/30 text-xs text-[#EF4444]">
              {formError}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
              Employee *
            </label>
            <select
              required
              value={form.empId}
              onChange={(e) => setForm({ ...form, empId: e.target.value })}
              className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
            >
              {employees.map((e) => (
                <option key={e.empId} value={e.empId}>
                  {e.name} ({e.empId})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
              Leave Type
            </label>
            <select
              value={form.leaveType}
              onChange={(e) => setForm({ ...form, leaveType: e.target.value })}
              className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
            >
              {LEAVE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                From Date *
              </label>
              <input
                type="date"
                required
                value={form.fromDate}
                onChange={(e) => setForm({ ...form, fromDate: e.target.value })}
                className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                To Date *
              </label>
              <input
                type="date"
                required
                value={form.toDate}
                onChange={(e) => setForm({ ...form, toDate: e.target.value })}
                className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">Reason *</label>
            <textarea
              required
              rows={3}
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              placeholder="Provide reason for leave..."
              className="w-full p-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#292929]">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="h-9 px-4 rounded-lg bg-[#1C1C1C] text-white text-sm border border-[#292929] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-9 px-5 rounded-lg bg-[#DBE11F] hover:bg-[#c8ce1a] text-[#0B0B0B] text-sm font-semibold cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Submitting...' : 'Submit Leave'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Review Confirm Modal */}
      <Modal
        isOpen={Boolean(reviewAction)}
        onClose={() => setReviewAction(null)}
        title={`${reviewAction?.status || ''} Leave Request`}
        subtitle={
          reviewAction
            ? `${reviewAction.leave.employeeName} (${reviewAction.leave.fromDate} → ${reviewAction.leave.toDate})`
            : ''
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-[#A1A1AA]">
            {reviewAction?.status === 'Approved'
              ? 'Approving this leave will mark those dates as Leave in attendance calculations without marking the employee absent.'
              : 'Rejecting this leave request will keep standard attendance rules active for those dates.'}
          </p>
          <div>
            <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
              Review Note (Optional)
            </label>
            <input
              type="text"
              value={reviewNote}
              onChange={(e) => setReviewNote(e.target.value)}
              placeholder="Add an internal note or comment..."
              className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#292929]">
            <button
              type="button"
              onClick={() => setReviewAction(null)}
              className="h-9 px-4 rounded-lg bg-[#1C1C1C] text-white text-sm border border-[#292929] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={reviewing}
              onClick={handleConfirmReview}
              className={`h-9 px-4 rounded-lg text-sm font-semibold cursor-pointer disabled:opacity-60 ${
                reviewAction?.status === 'Rejected'
                  ? 'bg-[#EF4444] text-white'
                  : 'bg-[#DBE11F] text-[#0B0B0B]'
              }`}
            >
              {reviewing ? 'Saving...' : `Confirm ${reviewAction?.status}`}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
