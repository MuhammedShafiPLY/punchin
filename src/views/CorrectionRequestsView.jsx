import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  X,
  RefreshCw,
  ClipboardCheck,
  Edit3,
  Plus,
  Trash2,
  Clock,
} from 'lucide-react';
import { api } from '../utils/api';
import { useAttendance } from '../context/AttendanceContext';
import Modal from '../components/ui/Modal';
import { SkeletonTable } from '../components/ui/Skeleton';

const STATUS_OPTIONS = [
  'Present',
  'Late',
  'Half Day',
  'Leave',
  'Absent',
  'Holiday',
  'Weekly Off',
];

export default function CorrectionRequestsView() {
  const { showToast, refreshNotifications } = useAttendance();

  const [corrections, setCorrections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Rich review + edit modal state
  const [reviewItem, setReviewItem] = useState(null);
  const [decision, setDecision] = useState('Approved'); // 'Approved' | 'Rejected'
  const [editDate, setEditDate] = useState('');
  const [editStatus, setEditStatus] = useState('Present');
  const [editSessions, setEditSessions] = useState([]);
  const [editStatement, setEditStatement] = useState('');
  const [reviewNote, setReviewNote] = useState('');
  const [reviewError, setReviewError] = useState('');
  const [reviewing, setReviewing] = useState(false);

  const loadCorrections = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.getCorrections();
      setCorrections(data.corrections || []);
    } catch (err) {
      setError(err.message || 'Failed to load correction requests');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCorrections();
  }, [loadCorrections]);

  const openReviewModal = (item, initialDecision = 'Approved') => {
    setReviewItem(item);
    setDecision(initialDecision);
    setEditDate(item.date || '');
    setEditStatus(item.requestedStatus || 'Present');
    setEditSessions(
      item.requestedPunchIn || item.requestedPunchOut
        ? [
            {
              signInTimeStr: item.requestedPunchIn || '09:30 AM',
              signOutTimeStr: item.requestedPunchOut || '',
              note: item.reason || '',
            },
          ]
        : []
    );
    setEditStatement(item.reason || '');
    setReviewNote('');
    setReviewError('');
  };

  const addSession = () => {
    setEditSessions((prev) => [
      ...prev,
      { signInTimeStr: '09:30 AM', signOutTimeStr: '05:30 PM', note: '' },
    ]);
  };

  const removeSession = (idx) => {
    setEditSessions((prev) => prev.filter((_, i) => i !== idx));
  };

  const updateSession = (idx, field, val) => {
    setEditSessions((prev) =>
      prev.map((s, i) => (i === idx ? { ...s, [field]: val } : s))
    );
  };

  const handleConfirmReview = async (e) => {
    e.preventDefault();
    if (!reviewItem) return;
    setReviewError('');

    if (decision === 'Approved' && !reviewNote.trim() && !editStatement.trim()) {
      setReviewError('Provide an attendance statement or admin review note.');
      return;
    }

    setReviewing(true);
    try {
      const payload = {
        status: decision,
        reviewNote: reviewNote.trim(),
      };

      if (decision === 'Approved') {
        payload.date = editDate;
        payload.approvedStatus = editStatus;
        payload.approvedNote = editStatement.trim();
        payload.sessions = editSessions;
      }

      await api.reviewCorrection(reviewItem._id, payload);
      showToast(
        decision === 'Approved'
          ? `Appeal approved & custom attendance applied for ${reviewItem.employeeName}`
          : `Appeal rejected for ${reviewItem.employeeName}`,
        decision === 'Approved' ? 'success' : 'info'
      );
      setReviewItem(null);
      await loadCorrections();
      refreshNotifications?.();
    } catch (err) {
      setReviewError(err.message || 'Failed to apply correction review');
    } finally {
      setReviewing(false);
    }
  };

  const statusBadgeClass = (status) =>
    status === 'Approved'
      ? 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/30'
      : status === 'Rejected'
      ? 'bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/30'
      : 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/30';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#151515] border border-[#292929] rounded-xl p-4">
        <div>
          <h2 className="text-base font-semibold text-white">
            Staff Attendance Appeals & Correction Requests
          </h2>
          <p className="text-xs text-[#A1A1AA] mt-0.5">
            Review employee appeals and adjust date, punch-in/punch-out timings, multi-session breaks, status, or attendance statement before applying.
          </p>
        </div>
        <button
          type="button"
          onClick={loadCorrections}
          className="h-9 px-3 rounded-lg bg-[#1C1C1C] hover:bg-[#292929] border border-[#292929] text-[#A1A1AA] hover:text-white self-start sm:self-auto cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {loading ? (
        <SkeletonTable rows={5} cols={6} />
      ) : error ? (
        <div className="bg-[#151515] border border-[#EF4444]/40 rounded-xl p-6 text-center space-y-3">
          <p className="text-sm text-[#EF4444]">{error}</p>
          <button
            type="button"
            onClick={loadCorrections}
            className="h-9 px-4 rounded-lg bg-[#1C1C1C] text-white text-sm border border-[#292929] cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : corrections.length === 0 ? (
        <div className="bg-[#151515] border border-[#292929] rounded-xl p-12 text-center space-y-3">
          <ClipboardCheck className="w-8 h-8 text-[#DBE11F] mx-auto" />
          <p className="text-white font-medium">No Correction Appeals Pending</p>
          <p className="text-sm text-[#A1A1AA]">
            Staff members can submit missed punch-out or timing appeals from their portal.
          </p>
        </div>
      ) : (
        <>
          {/* Mobile Card View */}
          <div className="md:hidden space-y-3">
            {corrections.map((c) => (
              <div
                key={c._id}
                className="bg-[#151515] border border-[#292929] rounded-xl p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-white">{c.employeeName}</p>
                    <p className="text-xs text-[#A1A1AA] font-mono">
                      {c.empId} • {c.date}
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${statusBadgeClass(
                      c.status
                    )}`}
                  >
                    {c.status}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 p-2.5 rounded-lg bg-[#101010] border border-[#292929] text-xs">
                  <div>
                    <span className="text-[#A1A1AA] block">Requested In / Out</span>
                    <span className="text-white tabular-nums">
                      {c.requestedPunchIn || '—'} → {c.requestedPunchOut || '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#A1A1AA] block">Requested Status</span>
                    <span className="text-[#DBE11F] font-medium">{c.requestedStatus}</span>
                  </div>
                </div>

                <p className="text-xs text-[#A1A1AA]">{c.reason}</p>
                {c.reviewNote && (
                  <p className="text-xs text-[#DBE11F]">Admin Note: {c.reviewNote}</p>
                )}

                {c.status === 'Pending' && (
                  <div className="flex items-center gap-2 pt-2 border-t border-[#292929]">
                    <button
                      type="button"
                      onClick={() => openReviewModal(c, 'Approved')}
                      className="flex-1 h-10 px-3 rounded-lg bg-[#DBE11F] text-[#0B0B0B] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Review & Edit Appeal
                    </button>
                    <button
                      type="button"
                      onClick={() => openReviewModal(c, 'Rejected')}
                      className="h-10 px-3 rounded-lg bg-[#EF4444]/15 text-[#EF4444] border border-[#EF4444]/30 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Desktop Table View */}
          <div className="hidden md:block bg-[#151515] border border-[#292929] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-[#101010] border-b border-[#292929] text-[11px] uppercase tracking-wider text-[#A1A1AA]">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Employee</th>
                    <th className="py-3 px-4 font-semibold">Date</th>
                    <th className="py-3 px-4 font-semibold">Requested Timing</th>
                    <th className="py-3 px-4 font-semibold">Requested Status</th>
                    <th className="py-3 px-4 font-semibold">Staff Statement</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold text-right sticky right-0 bg-[#101010] border-l border-[#292929]">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#292929] text-sm">
                  {corrections.map((c) => (
                    <tr key={c._id} className="hover:bg-[#1C1C1C]/50">
                      <td className="py-3 px-4">
                        <p className="font-medium text-white">{c.employeeName}</p>
                        <p className="text-xs text-[#A1A1AA] font-mono">{c.empId}</p>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-white whitespace-nowrap">
                        {c.date}
                      </td>
                      <td className="py-3 px-4 text-xs text-white tabular-nums whitespace-nowrap">
                        {c.requestedPunchIn || '—'} → {c.requestedPunchOut || '—'}
                      </td>
                      <td className="py-3 px-4 text-xs text-white">{c.requestedStatus}</td>
                      <td className="py-3 px-4 text-xs text-[#A1A1AA] max-w-xs">
                        <p className="line-clamp-2">{c.reason}</p>
                        {c.reviewNote && (
                          <p className="text-[11px] text-[#DBE11F] mt-0.5">
                            Admin Note: {c.reviewNote}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${statusBadgeClass(
                            c.status
                          )}`}
                        >
                          {c.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap sticky right-0 bg-[#151515] border-l border-[#292929]">
                        {c.status === 'Pending' ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openReviewModal(c, 'Approved')}
                              className="h-8 px-2.5 rounded-lg bg-[#DBE11F] hover:bg-[#c8ce1a] text-[#0B0B0B] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              Review &amp; Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => openReviewModal(c, 'Rejected')}
                              className="h-8 px-2.5 rounded-lg bg-[#EF4444]/15 hover:bg-[#EF4444]/25 text-[#EF4444] border border-[#EF4444]/30 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-[#A1A1AA]">
                            {c.reviewedBy ? `By ${c.reviewedBy.split('@')[0]}` : 'Reviewed'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Rich Appeal Review & Point-by-Point Editor Modal */}
      <Modal
        isOpen={Boolean(reviewItem)}
        onClose={() => setReviewItem(null)}
        title={
          decision === 'Approved'
            ? 'Review Appeal & Edit Attendance Points'
            : 'Reject Correction Appeal'
        }
        subtitle={
          reviewItem ? `${reviewItem.employeeName} (${reviewItem.empId}) • Appeal for ${reviewItem.date}` : ''
        }
        maxWidth="max-w-2xl"
      >
        {reviewItem && (
          <form onSubmit={handleConfirmReview} className="space-y-4">
            {reviewError && (
              <div className="p-3 rounded-lg bg-[#EF4444]/15 border border-[#EF4444]/30 text-xs text-[#EF4444]">
                {reviewError}
              </div>
            )}

            {/* Original Staff Appeal Summary */}
            <div className="p-3 rounded-lg bg-[#101010] border border-[#292929] space-y-1.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[#A1A1AA] font-medium">Staff Original Appeal</span>
                <span className="text-[#DBE11F] tabular-nums">
                  {reviewItem.requestedPunchIn || '—'} → {reviewItem.requestedPunchOut || '—'} ({reviewItem.requestedStatus})
                </span>
              </div>
              <p className="text-white">{reviewItem.reason}</p>
            </div>

            {/* Decision Selector */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDecision('Approved')}
                className={`h-9 rounded-lg text-xs font-semibold border cursor-pointer flex items-center justify-center gap-1.5 ${
                  decision === 'Approved'
                    ? 'bg-[#22C55E]/20 border-[#22C55E] text-[#22C55E]'
                    : 'bg-[#1C1C1C] border-[#292929] text-[#A1A1AA]'
                }`}
              >
                <Check className="w-3.5 h-3.5" />
                Approve &amp; Apply Custom Values
              </button>
              <button
                type="button"
                onClick={() => setDecision('Rejected')}
                className={`h-9 rounded-lg text-xs font-semibold border cursor-pointer flex items-center justify-center gap-1.5 ${
                  decision === 'Rejected'
                    ? 'bg-[#EF4444]/20 border-[#EF4444] text-[#EF4444]'
                    : 'bg-[#1C1C1C] border-[#292929] text-[#A1A1AA]'
                }`}
              >
                <X className="w-3.5 h-3.5" />
                Reject Appeal
              </button>
            </div>

            {decision === 'Approved' && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[#A1A1AA]">
                      Final Attendance Date
                    </label>
                    <input
                      type="date"
                      required
                      value={editDate}
                      onChange={(e) => setEditDate(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-xs text-white focus:outline-none focus:border-[#DBE11F]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[#A1A1AA]">
                      Final Attendance Status
                    </label>
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-xs text-white focus:outline-none focus:border-[#DBE11F]"
                    >
                      {STATUS_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Editable Sessions */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#DBE11F]" />
                      Edit Punch-In / Punch-Out Timings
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

                  {editSessions.length === 0 ? (
                    <p className="text-xs text-[#A1A1AA] p-3 rounded-lg bg-[#101010] border border-[#292929]">
                      No punch sessions configured. Click &quot;Add Session&quot; to set punch-in and punch-out times.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {editSessions.map((sess, idx) => (
                        <div
                          key={idx}
                          className="p-3 rounded-lg bg-[#101010] border border-[#292929] grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                        >
                          <div className="sm:col-span-3">
                            <label className="text-[10px] text-[#A1A1AA] block mb-1">
                              Punch-In #{idx + 1}
                            </label>
                            <input
                              type="text"
                              required
                              value={sess.signInTimeStr}
                              onChange={(e) =>
                                updateSession(idx, 'signInTimeStr', e.target.value)
                              }
                              placeholder="09:30 AM"
                              className="w-full h-8 px-2.5 rounded bg-[#1C1C1C] border border-[#292929] text-xs text-white focus:outline-none focus:border-[#DBE11F]"
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <label className="text-[10px] text-[#A1A1AA] block mb-1">
                              Punch-Out #{idx + 1}
                            </label>
                            <input
                              type="text"
                              value={sess.signOutTimeStr}
                              onChange={(e) =>
                                updateSession(idx, 'signOutTimeStr', e.target.value)
                              }
                              placeholder="05:30 PM"
                              className="w-full h-8 px-2.5 rounded bg-[#1C1C1C] border border-[#292929] text-xs text-white focus:outline-none focus:border-[#DBE11F]"
                            />
                          </div>
                          <div className="sm:col-span-5">
                            <label className="text-[10px] text-[#A1A1AA] block mb-1">
                              Session Statement
                            </label>
                            <input
                              type="text"
                              value={sess.note}
                              onChange={(e) => updateSession(idx, 'note', e.target.value)}
                              placeholder="Optional session note"
                              className="w-full h-8 px-2.5 rounded bg-[#1C1C1C] border border-[#292929] text-xs text-white focus:outline-none focus:border-[#DBE11F]"
                            />
                          </div>
                          <div className="sm:col-span-1 flex justify-end pt-3 sm:pt-4">
                            <button
                              type="button"
                              onClick={() => removeSession(idx)}
                              className="p-1.5 rounded text-[#A1A1AA] hover:text-[#EF4444] hover:bg-[#EF4444]/10 cursor-pointer"
                              aria-label="Remove session"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#A1A1AA]">
                    Attendance Statement / Sheet Note
                  </label>
                  <input
                    type="text"
                    value={editStatement}
                    onChange={(e) => setEditStatement(e.target.value)}
                    placeholder="Statement shown on Attendance Sheet..."
                    className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-xs text-white focus:outline-none focus:border-[#DBE11F]"
                  />
                </div>
              </>
            )}

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#DBE11F]">
                Admin Review Note / Audit Reason
              </label>
              <textarea
                rows={2}
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
                placeholder={
                  decision === 'Approved'
                    ? 'Describe adjustments made to the staff appeal...'
                    : 'Explain why this appeal is rejected...'
                }
                className="w-full p-2.5 rounded-lg bg-[#1C1C1C] border border-[#292929] text-xs text-white focus:outline-none focus:border-[#DBE11F]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#292929]">
              <button
                type="button"
                onClick={() => setReviewItem(null)}
                className="h-9 px-4 rounded-lg bg-[#1C1C1C] text-white text-xs border border-[#292929] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={reviewing}
                className={`h-9 px-5 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-60 ${
                  decision === 'Rejected'
                    ? 'bg-[#EF4444] text-white'
                    : 'bg-[#DBE11F] text-[#0B0B0B]'
                }`}
              >
                {reviewing
                  ? 'Applying...'
                  : decision === 'Approved'
                  ? 'Approve & Apply Changes'
                  : 'Confirm Reject'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
