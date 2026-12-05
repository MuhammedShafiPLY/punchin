import React, { useCallback, useEffect, useState } from 'react';
import {
  Clock,
  CheckCircle2,
  AlertTriangle,
  CalendarOff,
  Download,
  CalendarPlus,
  ClipboardEdit,
  KeyRound,
  UserCheck,
  RefreshCw,
} from 'lucide-react';
import { api } from '../utils/api';
import { useAttendance } from '../context/AttendanceContext';
import { exportToCSV } from '../utils/csvExport';
import { AttendanceStatusBadge, SessionStatusBadge } from '../components/ui/StatusBadge';
import Modal from '../components/ui/Modal';
import { SkeletonCard, SkeletonTable } from '../components/ui/Skeleton';

const LEAVE_TYPES = ['Casual', 'Sick', 'Annual', 'Unpaid', 'Emergency'];

export default function StaffPortalView() {
  const {
    currentView,
    setCurrentView,
    setIsChangePasswordOpen,
    showToast,
  } = useAttendance();

  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [myData, setMyData] = useState(null);
  const [leaves, setLeaves] = useState([]);
  const [corrections, setCorrections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Submit Leave Modal
  const [leaveModalOpen, setLeaveModalOpen] = useState(false);
  const [leaveForm, setLeaveForm] = useState({
    leaveType: 'Casual',
    fromDate: new Date().toISOString().slice(0, 10),
    toDate: new Date().toISOString().slice(0, 10),
    reason: '',
  });
  const [submittingLeave, setSubmittingLeave] = useState(false);

  // Submit Correction Modal
  const [corrModalOpen, setCorrModalOpen] = useState(false);
  const [corrForm, setCorrForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    requestedPunchIn: '09:30 AM',
    requestedPunchOut: '05:30 PM',
    requestedStatus: 'Present',
    reason: '',
  });
  const [submittingCorr, setSubmittingCorr] = useState(false);

  const loadPortalData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [attRes, lvRes, corrRes] = await Promise.all([
        api.getMyAttendance({ month }),
        api.getLeaves(),
        api.getCorrections(),
      ]);
      setMyData(attRes);
      setLeaves(lvRes.leaves || []);
      setCorrections(corrRes.corrections || []);
    } catch (err) {
      setError(err.message || 'Failed to load your attendance portal');
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    loadPortalData();
  }, [loadPortalData]);

  const handleDownloadOwnCSV = () => {
    if (!myData) return;
    const rows = (myData.records || []).map((r) => ({
      Date: r.date,
      'First Punch-In': r.firstPunchIn || '—',
      'Last Punch-Out': r.lastPunchOut || '—',
      Sessions: r.sessionCount,
      'Break Duration': r.breakDurationStr,
      'Worked Hours': r.totalWorkedStr,
      'Attendance Status': r.attendanceStatus,
      'Session Status': r.liveSessionStatus,
      Note: r.note || '',
    }));
    exportToCSV(`My_Attendance_${myData.employee.empId}_${month}.csv`, rows);
    showToast('Personal attendance report downloaded');
  };

  const handleSubmitLeave = async (e) => {
    e.preventDefault();
    setSubmittingLeave(true);
    try {
      await api.requestLeave(leaveForm);
      showToast('Leave request submitted for approval');
      setLeaveModalOpen(false);
      setLeaveForm((p) => ({ ...p, reason: '' }));
      await loadPortalData();
    } catch (err) {
      showToast(err.message || 'Failed to submit leave request', 'error');
    } finally {
      setSubmittingLeave(false);
    }
  };

  const handleSubmitCorrection = async (e) => {
    e.preventDefault();
    setSubmittingCorr(true);
    try {
      await api.submitCorrection(corrForm);
      showToast('Attendance correction request sent to Super Admin');
      setCorrModalOpen(false);
      setCorrForm((p) => ({ ...p, reason: '' }));
      await loadPortalData();
    } catch (err) {
      showToast(err.message || 'Failed to submit correction request', 'error');
    } finally {
      setSubmittingCorr(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
        <SkeletonTable rows={6} cols={5} />
      </div>
    );
  }

  if (error || !myData) {
    return (
      <div className="bg-[#151515] border border-[#EF4444]/40 rounded-xl p-6 text-center space-y-3">
        <p className="text-sm text-[#EF4444]">{error || 'Unable to load portal data'}</p>
        <button
          type="button"
          onClick={loadPortalData}
          className="h-9 px-4 rounded-lg bg-[#1C1C1C] text-white text-sm border border-[#292929] cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  const { employee, today, monthlySummary, records } = myData;

  return (
    <div className="space-y-6">
      {/* Top Action Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#151515] border border-[#292929] rounded-xl p-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#DBE11F] text-[#0B0B0B] font-bold flex items-center justify-center shrink-0">
            {(employee.name || 'S')
              .split(' ')
              .map((n) => n[0])
              .join('')
              .slice(0, 2)
              .toUpperCase()}
          </div>
          <div>
            <p className="text-sm font-semibold text-white">{employee.name}</p>
            <p className="text-xs text-[#A1A1AA]">
              {employee.empId} • {employee.department} • {employee.designation}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-xs text-white focus:outline-none focus:border-[#DBE11F]"
          />
          <button
            type="button"
            onClick={loadPortalData}
            className="h-9 px-3 rounded-lg bg-[#1C1C1C] hover:bg-[#292929] border border-[#292929] text-[#A1A1AA] hover:text-white cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleDownloadOwnCSV}
            className="h-9 px-3.5 rounded-lg bg-[#1C1C1C] hover:bg-[#292929] border border-[#292929] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#DBE11F]" />
            Download Report
          </button>
        </div>
      </div>

      {/* Dashboard View */}
      {currentView === 'staff-dashboard' && (
        <div className="space-y-6">
          {/* Today Live Card */}
          <div className="bg-[#151515] border border-[#292929] rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <span className="text-xs uppercase tracking-wider text-[#A1A1AA]">
                Today&apos;s Attendance ({myData.todayDate})
              </span>
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <AttendanceStatusBadge status={today.attendanceStatus} />
                <SessionStatusBadge status={today.liveSessionStatus} />
              </div>
              <p className="text-xs text-[#A1A1AA] pt-1">
                First Punch-In:{' '}
                <span className="text-white font-medium">{today.firstPunchIn || '—'}</span> •
                Last Punch-Out:{' '}
                <span className="text-white font-medium">{today.lastPunchOut || '—'}</span> •
                Worked Today:{' '}
                <span className="text-[#DBE11F] font-semibold">{today.totalWorkedStr}</span>
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setLeaveModalOpen(true)}
                className="h-9 px-3.5 rounded-lg bg-[#DBE11F] hover:bg-[#c8ce1a] text-[#0B0B0B] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CalendarPlus className="w-3.5 h-3.5" />
                Apply Leave
              </button>
              <button
                type="button"
                onClick={() => setCorrModalOpen(true)}
                className="h-9 px-3.5 rounded-lg bg-[#1C1C1C] hover:bg-[#292929] text-white border border-[#292929] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ClipboardEdit className="w-3.5 h-3.5 text-[#DBE11F]" />
                Request Correction
              </button>
            </div>
          </div>

          {/* Monthly KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-[#151515] border border-[#292929] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
                <span>Days Attended ({month})</span>
                <UserCheck className="w-4 h-4 text-[#22C55E]" />
              </div>
              <p className="text-2xl font-bold text-white mt-2 tabular-nums">
                {monthlySummary.presentDays}
              </p>
              <p className="text-[11px] text-[#A1A1AA] mt-0.5">
                {monthlySummary.onTimePresentDays} on time
              </p>
            </div>
            <div className="bg-[#151515] border border-[#292929] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
                <span>Late Arrivals</span>
                <AlertTriangle className="w-4 h-4 text-[#F59E0B]" />
              </div>
              <p className="text-2xl font-bold text-[#F59E0B] mt-2 tabular-nums">
                {monthlySummary.lateDays}
              </p>
            </div>
            <div className="bg-[#151515] border border-[#292929] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
                <span>Approved Leaves</span>
                <CalendarOff className="w-4 h-4 text-sky-400" />
              </div>
              <p className="text-2xl font-bold text-sky-400 mt-2 tabular-nums">
                {monthlySummary.leaveDays}
              </p>
            </div>
            <div className="bg-[#151515] border border-[#292929] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
                <span>Total Worked Hours</span>
                <Clock className="w-4 h-4 text-[#DBE11F]" />
              </div>
              <p className="text-2xl font-bold text-white mt-2 tabular-nums">
                {monthlySummary.totalWorkedStr}
              </p>
            </div>
          </div>

          {/* Quick Preview of Latest 7 Days */}
          <div className="bg-[#151515] border border-[#292929] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 bg-[#101010] border-b border-[#292929] flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Recent Attendance Logs</h3>
              <button
                type="button"
                onClick={() => setCurrentView('staff-attendance')}
                className="text-xs text-[#DBE11F] hover:underline cursor-pointer"
              >
                View Full History
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead className="bg-[#101010] border-b border-[#292929] text-[11px] uppercase text-[#A1A1AA]">
                  <tr>
                    <th className="py-2.5 px-4">Date</th>
                    <th className="py-2.5 px-4">Punch-In</th>
                    <th className="py-2.5 px-4">Punch-Out</th>
                    <th className="py-2.5 px-4">Hours</th>
                    <th className="py-2.5 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#292929]">
                  {records.slice(0, 7).map((r) => (
                    <tr key={r.date} className="hover:bg-[#1C1C1C]/40">
                      <td className="py-2.5 px-4 font-mono text-xs text-white">{r.date}</td>
                      <td className="py-2.5 px-4 tabular-nums text-white">{r.firstPunchIn || '—'}</td>
                      <td className="py-2.5 px-4 tabular-nums text-white">{r.lastPunchOut || '—'}</td>
                      <td className="py-2.5 px-4 tabular-nums text-white">{r.totalWorkedStr}</td>
                      <td className="py-2.5 px-4">
                        <AttendanceStatusBadge status={r.attendanceStatus} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Full Attendance History View */}
      {currentView === 'staff-attendance' && (
        <div className="bg-[#151515] border border-[#292929] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 bg-[#101010] border-b border-[#292929] flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">
              My Attendance History ({month})
            </h3>
            <span className="text-xs text-[#A1A1AA]">
              Total Worked: {monthlySummary.totalWorkedStr}
            </span>
          </div>
          {/* Mobile Cards */}
          <div className="md:hidden divide-y divide-[#292929]">
            {records.map((r) => (
              <div key={r.date} className="p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-white">{r.date}</span>
                  <div className="flex items-center gap-1.5">
                    <AttendanceStatusBadge status={r.attendanceStatus} />
                    <SessionStatusBadge status={r.liveSessionStatus} />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-[#101010] border border-[#292929] text-xs">
                  <div>
                    <span className="text-[10px] text-[#A1A1AA] block">Punch-In</span>
                    <span className="text-[#22C55E] tabular-nums">{r.firstPunchIn || '—'}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#A1A1AA] block">Punch-Out</span>
                    <span className="text-white tabular-nums">{r.lastPunchOut || '—'}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#A1A1AA] block">Worked</span>
                    <span className="text-[#DBE11F] font-semibold tabular-nums">{r.totalWorkedStr}</span>
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setCorrForm((p) => ({
                        ...p,
                        date: r.date,
                        requestedPunchIn: r.firstPunchIn || '09:30 AM',
                        requestedPunchOut: r.lastPunchOut || '05:30 PM',
                      }));
                      setCorrModalOpen(true);
                    }}
                    className="h-8 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-xs text-[#DBE11F] font-medium cursor-pointer"
                  >
                    Request Fix / Appeal
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead className="bg-[#101010] border-b border-[#292929] text-[11px] uppercase text-[#A1A1AA]">
                <tr>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">First In</th>
                  <th className="py-3 px-4">Last Out</th>
                  <th className="py-3 px-4">Sessions</th>
                  <th className="py-3 px-4">Break</th>
                  <th className="py-3 px-4">Worked Hours</th>
                  <th className="py-3 px-4">Attendance</th>
                  <th className="py-3 px-4">Session</th>
                  <th className="py-3 px-4">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#292929]">
                {records.map((r) => (
                  <tr key={r.date} className="hover:bg-[#1C1C1C]/40">
                    <td className="py-3 px-4 font-mono text-xs text-white whitespace-nowrap">{r.date}</td>
                    <td className="py-3 px-4 tabular-nums text-white whitespace-nowrap">
                      {r.firstPunchIn || '—'}
                    </td>
                    <td className="py-3 px-4 tabular-nums text-white whitespace-nowrap">
                      {r.lastPunchOut || '—'}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#A1A1AA]">{r.sessionCount}</td>
                    <td className="py-3 px-4 text-xs text-[#A1A1AA] tabular-nums">
                      {r.breakDurationStr}
                    </td>
                    <td className="py-3 px-4 font-medium text-white tabular-nums">
                      {r.totalWorkedStr}
                    </td>
                    <td className="py-3 px-4">
                      <AttendanceStatusBadge status={r.attendanceStatus} />
                    </td>
                    <td className="py-3 px-4">
                      <SessionStatusBadge status={r.liveSessionStatus} />
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => {
                          setCorrForm((p) => ({
                            ...p,
                            date: r.date,
                            requestedPunchIn: r.firstPunchIn || '09:30 AM',
                            requestedPunchOut: r.lastPunchOut || '05:30 PM',
                          }));
                          setCorrModalOpen(true);
                        }}
                        className="text-xs text-[#DBE11F] hover:underline cursor-pointer whitespace-nowrap"
                      >
                        Request Fix
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Monthly Calendar View */}
      {currentView === 'staff-monthly' && (
        <div className="bg-[#151515] border border-[#292929] rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-semibold text-white">
              Monthly Attendance Calendar ({month})
            </h3>
            <div className="flex flex-wrap gap-3 text-xs text-[#A1A1AA]">
              <span className="text-[#22C55E]">Present: {monthlySummary.onTimePresentDays}</span>
              <span className="text-[#F59E0B]">Late: {monthlySummary.lateDays}</span>
              <span className="text-[#EF4444]">Absent: {monthlySummary.absentDays}</span>
              <span className="text-sky-400">Leave: {monthlySummary.leaveDays}</span>
              <span className="text-white">Total: {monthlySummary.totalWorkedStr}</span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2.5">
            {[...records].reverse().map((r) => (
              <div
                key={r.date}
                className="p-3 rounded-lg bg-[#101010] border border-[#292929] space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold text-white">
                    {r.date.slice(8)}
                  </span>
                  <span className="text-[11px] text-[#A1A1AA] tabular-nums">
                    {r.totalWorkedStr !== '0m' ? r.totalWorkedStr : ''}
                  </span>
                </div>
                <AttendanceStatusBadge status={r.attendanceStatus} />
                {r.firstPunchIn && (
                  <p className="text-[10px] text-[#A1A1AA] truncate">
                    {r.firstPunchIn} – {r.lastPunchOut || 'Live'}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* My Leaves View */}
      {currentView === 'staff-leaves' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between bg-[#151515] border border-[#292929] rounded-xl p-4">
            <div>
              <h3 className="text-base font-semibold text-white">My Leave Requests</h3>
              <p className="text-xs text-[#A1A1AA]">
                Submit leave applications and track approval status.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLeaveModalOpen(true)}
              className="h-9 px-4 rounded-lg bg-[#DBE11F] hover:bg-[#c8ce1a] text-[#0B0B0B] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <CalendarPlus className="w-4 h-4" />
              Request Leave
            </button>
          </div>

          <div className="bg-[#151515] border border-[#292929] rounded-xl overflow-hidden">
            {leaves.length === 0 ? (
              <div className="p-10 text-center text-sm text-[#A1A1AA]">
                You have not submitted any leave requests yet.
              </div>
            ) : (
              <>
                <div className="md:hidden divide-y divide-[#292929]">
                  {leaves.map((lv) => (
                    <div key={lv._id} className="p-4 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-white">{lv.leaveType} ({lv.daysCount}d)</span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs border ${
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
                      <p className="font-mono text-xs text-[#DBE11F]">
                        {lv.fromDate} → {lv.toDate}
                      </p>
                      <p className="text-xs text-[#A1A1AA]">{lv.reason}</p>
                    </div>
                  ))}
                </div>
                <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead className="bg-[#101010] border-b border-[#292929] text-[11px] uppercase text-[#A1A1AA]">
                    <tr>
                      <th className="py-3 px-4">Type</th>
                      <th className="py-3 px-4">From → To</th>
                      <th className="py-3 px-4">Days</th>
                      <th className="py-3 px-4">Reason</th>
                      <th className="py-3 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#292929]">
                    {leaves.map((lv) => (
                      <tr key={lv._id}>
                        <td className="py-3 px-4 text-white">{lv.leaveType}</td>
                        <td className="py-3 px-4 font-mono text-xs text-white">
                          {lv.fromDate} → {lv.toDate}
                        </td>
                        <td className="py-3 px-4 text-white">{lv.daysCount}d</td>
                        <td className="py-3 px-4 text-xs text-[#A1A1AA]">{lv.reason}</td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-xs border ${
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
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* My Attendance Correction Requests */}
      {currentView === 'staff-corrections' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between bg-[#151515] border border-[#292929] rounded-xl p-4">
            <div>
              <h3 className="text-base font-semibold text-white">
                Attendance Correction Requests
              </h3>
              <p className="text-xs text-[#A1A1AA]">
                Forgot to punch out on WhatsApp? Request an admin timing adjustment here.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCorrModalOpen(true)}
              className="h-9 px-4 rounded-lg bg-[#DBE11F] hover:bg-[#c8ce1a] text-[#0B0B0B] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <ClipboardEdit className="w-4 h-4" />
              New Request
            </button>
          </div>

          <div className="bg-[#151515] border border-[#292929] rounded-xl overflow-hidden">
            {corrections.length === 0 ? (
              <div className="p-10 text-center text-sm text-[#A1A1AA]">
                No attendance correction requests submitted.
              </div>
            ) : (
              <>
                <div className="md:hidden divide-y divide-[#292929]">
                  {corrections.map((c) => (
                    <div key={c._id} className="p-4 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-white">{c.date}</span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs border ${
                            c.status === 'Approved'
                              ? 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/30'
                              : c.status === 'Rejected'
                              ? 'bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/30'
                              : 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/30'
                          }`}
                        >
                          {c.status}
                        </span>
                      </div>
                      <p className="text-xs text-[#DBE11F] tabular-nums">
                        {c.requestedPunchIn || '—'} → {c.requestedPunchOut || '—'} ({c.requestedStatus})
                      </p>
                      <p className="text-xs text-[#A1A1AA]">{c.reason}</p>
                      {c.reviewNote && (
                        <p className="text-xs text-white bg-[#101010] p-2 rounded border border-[#292929]">
                          Admin Note: {c.reviewNote}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
                <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead className="bg-[#101010] border-b border-[#292929] text-[11px] uppercase text-[#A1A1AA]">
                    <tr>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Requested Timing</th>
                      <th className="py-3 px-4">Reason</th>
                      <th className="py-3 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#292929]">
                    {corrections.map((c) => (
                      <tr key={c._id}>
                        <td className="py-3 px-4 font-mono text-xs text-white">{c.date}</td>
                        <td className="py-3 px-4 text-xs text-white tabular-nums">
                          {c.requestedPunchIn || '—'} → {c.requestedPunchOut || '—'}
                        </td>
                        <td className="py-3 px-4 text-xs text-[#A1A1AA]">
                          <p>{c.reason}</p>
                          {c.reviewNote && (
                            <p className="text-[11px] text-[#DBE11F] mt-0.5">Admin Note: {c.reviewNote}</p>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-xs border ${
                              c.status === 'Approved'
                                ? 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/30'
                                : c.status === 'Rejected'
                                ? 'bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/30'
                                : 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/30'
                            }`}
                          >
                            {c.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* My Profile View */}
      {currentView === 'staff-profile' && (
        <div className="bg-[#151515] border border-[#292929] rounded-xl p-6 max-w-2xl space-y-5">
          <div className="flex items-center justify-between pb-4 border-b border-[#292929]">
            <div>
              <h3 className="text-base font-semibold text-white">My Profile & Shift Details</h3>
              <p className="text-xs text-[#A1A1AA]">
                Contact your Manager or Super Admin to update department or WhatsApp details.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsChangePasswordOpen(true)}
              className="h-9 px-4 rounded-lg bg-[#DBE11F] hover:bg-[#c8ce1a] text-[#0B0B0B] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              Change Password
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <span className="text-xs text-[#A1A1AA] block">Employee ID</span>
              <span className="font-mono text-white">{employee.empId}</span>
            </div>
            <div>
              <span className="text-xs text-[#A1A1AA] block">Email</span>
              <span className="text-white">{employee.email || '—'}</span>
            </div>
            <div>
              <span className="text-xs text-[#A1A1AA] block">Department</span>
              <span className="text-white">{employee.department}</span>
            </div>
            <div>
              <span className="text-xs text-[#A1A1AA] block">Designation</span>
              <span className="text-white">{employee.designation}</span>
            </div>
            <div>
              <span className="text-xs text-[#A1A1AA] block">Employment Type</span>
              <span className="text-white">{employee.employmentType || 'Full-time'}</span>
            </div>
            <div>
              <span className="text-xs text-[#A1A1AA] block">Joining Date</span>
              <span className="text-white">{employee.joinedDate || '—'}</span>
            </div>
            <div>
              <span className="text-xs text-[#A1A1AA] block">Shift Schedule</span>
              <span className="text-white">
                {employee.workSchedule?.startTime || '09:30'} –{' '}
                {employee.workSchedule?.endTime || '17:30'}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Submit Leave Modal */}
      <Modal
        isOpen={leaveModalOpen}
        onClose={() => setLeaveModalOpen(false)}
        title="Apply for Leave"
      >
        <form onSubmit={handleSubmitLeave} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">Leave Type</label>
            <select
              value={leaveForm.leaveType}
              onChange={(e) => setLeaveForm({ ...leaveForm, leaveType: e.target.value })}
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
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">From Date *</label>
              <input
                type="date"
                required
                value={leaveForm.fromDate}
                onChange={(e) => setLeaveForm({ ...leaveForm, fromDate: e.target.value })}
                className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">To Date *</label>
              <input
                type="date"
                required
                value={leaveForm.toDate}
                onChange={(e) => setLeaveForm({ ...leaveForm, toDate: e.target.value })}
                className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">Reason *</label>
            <textarea
              required
              rows={3}
              value={leaveForm.reason}
              onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })}
              placeholder="Explain why you need leave..."
              className="w-full p-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#292929]">
            <button
              type="button"
              onClick={() => setLeaveModalOpen(false)}
              className="h-9 px-4 rounded-lg bg-[#1C1C1C] text-white text-sm border border-[#292929] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submittingLeave}
              className="h-9 px-5 rounded-lg bg-[#DBE11F] hover:bg-[#c8ce1a] text-[#0B0B0B] text-sm font-semibold cursor-pointer disabled:opacity-60"
            >
              {submittingLeave ? 'Submitting...' : 'Submit Leave'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Submit Correction Modal */}
      <Modal
        isOpen={corrModalOpen}
        onClose={() => setCorrModalOpen(false)}
        title="Submit Attendance Correction Request"
      >
        <form onSubmit={handleSubmitCorrection} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">Date *</label>
              <input
                type="date"
                required
                value={corrForm.date}
                onChange={(e) => setCorrForm({ ...corrForm, date: e.target.value })}
                className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                Requested Status
              </label>
              <select
                value={corrForm.requestedStatus}
                onChange={(e) => setCorrForm({ ...corrForm, requestedStatus: e.target.value })}
                className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
              >
                <option value="Present">Present</option>
                <option value="Late">Late</option>
                <option value="Half Day">Half Day</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                Punch-In (e.g. 09:30 AM)
              </label>
              <input
                type="text"
                value={corrForm.requestedPunchIn}
                onChange={(e) => setCorrForm({ ...corrForm, requestedPunchIn: e.target.value })}
                className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                Punch-Out (e.g. 05:30 PM)
              </label>
              <input
                type="text"
                value={corrForm.requestedPunchOut}
                onChange={(e) => setCorrForm({ ...corrForm, requestedPunchOut: e.target.value })}
                className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
              Explanation Reason *
            </label>
            <textarea
              required
              rows={3}
              value={corrForm.reason}
              onChange={(e) => setCorrForm({ ...corrForm, reason: e.target.value })}
              placeholder="Explain missed WhatsApp sign-in/sign-out or timing discrepancy..."
              className="w-full p-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#292929]">
            <button
              type="button"
              onClick={() => setCorrModalOpen(false)}
              className="h-9 px-4 rounded-lg bg-[#1C1C1C] text-white text-sm border border-[#292929] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submittingCorr}
              className="h-9 px-5 rounded-lg bg-[#DBE11F] hover:bg-[#c8ce1a] text-[#0B0B0B] text-sm font-semibold cursor-pointer disabled:opacity-60"
            >
              {submittingCorr ? 'Sending...' : 'Submit Correction'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
