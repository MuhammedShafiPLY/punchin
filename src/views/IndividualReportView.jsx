import React, { useCallback, useEffect, useState } from 'react';
import {
  Download,
  Printer,
  Clock,
  CheckCircle2,
  AlertTriangle,
  CalendarOff,
  Edit3,
  History,
  UserCheck,
} from 'lucide-react';
import { api } from '../utils/api';
import { useAttendance } from '../context/AttendanceContext';
import { exportToCSV } from '../utils/csvExport';
import { AttendanceStatusBadge, SessionStatusBadge } from '../components/ui/StatusBadge';
import { SkeletonCard, SkeletonTable } from '../components/ui/Skeleton';
import {
  AttendanceEditModal,
  AttendanceEditHistoryModal,
} from '../components/AttendanceEditModal';

export default function IndividualReportView() {
  const { user, selectedEmpId, setSelectedEmpId, showToast } = useAttendance();
  const isSuperAdmin = user?.role === 'super_admin';

  const [employees, setEmployees] = useState([]);
  const [monthFilter, setMonthFilter] = useState(() => new Date().toISOString().slice(0, 7));
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [editingRecord, setEditingRecord] = useState(null);
  const [historyRecord, setHistoryRecord] = useState(null);

  useEffect(() => {
    let mounted = true;
    api
      .getEmployees({ status: 'all' })
      .then((res) => {
        if (!mounted) return;
        const list = res.employees || [];
        setEmployees(list);
        if (!selectedEmpId && list.length > 0) {
          setSelectedEmpId(list[0].empId);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [selectedEmpId, setSelectedEmpId]);

  const loadReport = useCallback(async () => {
    if (!selectedEmpId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const data = await api.getEmployeeReport(selectedEmpId, { month: monthFilter });
      setReport(data);
    } catch (err) {
      setError(err.message || 'Failed to load individual employee report');
    } finally {
      setLoading(false);
    }
  }, [selectedEmpId, monthFilter]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const handleExport = () => {
    if (!report) return;
    const rows = (report.records || []).map((r) => ({
      'Employee ID': report.employee.empId,
      'Employee Name': report.employee.name,
      Department: report.employee.department,
      Date: r.date,
      'First Punch-In': r.firstPunchIn || '—',
      'Last Punch-Out': r.lastPunchOut || '—',
      Sessions: r.sessionCount,
      'Break Duration': r.breakDurationStr,
      'Worked Hours': r.totalWorkedStr,
      Overtime: r.overtimeStr,
      'Attendance Status': r.attendanceStatus,
      'Session Status': r.liveSessionStatus,
      'WhatsApp Note': r.note || '',
    }));
    exportToCSV(
      `Zaynlo_Report_${report.employee.empId}_${monthFilter}.csv`,
      rows
    );
    showToast('Individual report exported to CSV');
  };

  return (
    <div className="space-y-6">
      {/* Control Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-[#151515] border border-[#292929] rounded-xl p-4 no-print">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label className="block text-[11px] uppercase tracking-wider text-[#A1A1AA] mb-1">
              Employee
            </label>
            <select
              value={selectedEmpId || ''}
              onChange={(e) => setSelectedEmpId(e.target.value)}
              className="h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white min-w-[220px] focus:outline-none focus:border-[#DBE11F]"
            >
              {employees.map((e) => (
                <option key={e.empId} value={e.empId}>
                  {e.name} ({e.empId})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] uppercase tracking-wider text-[#A1A1AA] mb-1">
              Reporting Month
            </label>
            <div className="flex items-center gap-2">
              <input
                type="month"
                disabled={monthFilter === 'all'}
                value={monthFilter === 'all' ? '' : monthFilter}
                onChange={(e) => setMonthFilter(e.target.value || 'all')}
                className="h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white disabled:opacity-40 focus:outline-none focus:border-[#DBE11F]"
              />
              <button
                type="button"
                onClick={() =>
                  setMonthFilter((prev) =>
                    prev === 'all' ? new Date().toISOString().slice(0, 7) : 'all'
                  )
                }
                className={`h-9 px-3 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                  monthFilter === 'all'
                    ? 'bg-[#DBE11F] text-[#0B0B0B] border-[#DBE11F] font-semibold'
                    : 'bg-[#1C1C1C] text-[#A1A1AA] border-[#292929] hover:text-white'
                }`}
              >
                All Recorded
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            disabled={!report}
            className="h-9 px-4 rounded-lg bg-[#1C1C1C] hover:bg-[#292929] text-white text-sm font-medium border border-[#292929] inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-4 h-4 text-[#DBE11F]" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            disabled={!report}
            className="h-9 px-4 rounded-lg bg-[#DBE11F] hover:bg-[#c8ce1a] text-[#0B0B0B] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <Printer className="w-4 h-4" />
            Print / PDF
          </button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <SkeletonCard key={i} />
            ))}
          </div>
          <SkeletonTable rows={6} cols={7} />
        </div>
      ) : error ? (
        <div className="bg-[#151515] border border-[#EF4444]/40 rounded-xl p-6 text-center space-y-3">
          <p className="text-sm text-[#EF4444]">{error}</p>
          <button
            type="button"
            onClick={loadReport}
            className="h-9 px-4 rounded-lg bg-[#1C1C1C] text-white text-sm border border-[#292929] cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : !report ? (
        <div className="bg-[#151515] border border-[#292929] rounded-xl p-12 text-center text-[#A1A1AA]">
          Select an employee to view their individual attendance report.
        </div>
      ) : (
        <>
          {/* Employee Profile Summary */}
          <div className="bg-[#151515] border border-[#292929] rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-xl bg-[#DBE11F] text-[#0B0B0B] flex items-center justify-center text-lg font-bold shrink-0">
                {(report.employee.name || 'Z')
                  .split(' ')
                  .map((p) => p[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase()}
              </div>
              <div>
                <div className="flex items-center gap-2.5">
                  <h2 className="text-lg font-semibold text-white">{report.employee.name}</h2>
                  <span className="px-2 py-0.5 rounded bg-[#1C1C1C] border border-[#292929] font-mono text-xs text-[#DBE11F]">
                    {report.employee.empId}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-xs border ${
                      report.employee.status === 'Active'
                        ? 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/30'
                        : 'bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/30'
                    }`}
                  >
                    {report.employee.status}
                  </span>
                </div>
                <p className="text-sm text-[#A1A1AA] mt-0.5">
                  {report.employee.designation} • {report.employee.department} •{' '}
                  {report.employee.employmentType || 'Full-time'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-4 text-xs text-[#A1A1AA]">
              <div>
                <span className="block text-[10px] uppercase tracking-wider">WhatsApp</span>
                <span className="text-white font-mono">
                  {report.employee.whatsappNumber || report.employee.phoneNumber || '—'}
                </span>
              </div>
              <div>
                <span className="block text-[10px] uppercase tracking-wider">Joined</span>
                <span className="text-white">{report.employee.joinedDate || '—'}</span>
              </div>
              <div>
                <span className="block text-[10px] uppercase tracking-wider">Period</span>
                <span className="text-white">
                  {monthFilter === 'all' ? 'All Recorded Dates' : monthFilter}
                </span>
              </div>
            </div>
          </div>

          {/* KPI Cards */}
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
            <div className="bg-[#151515] border border-[#292929] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
                <span>Days Attended</span>
                <UserCheck className="w-4 h-4 text-[#DBE11F]" />
              </div>
              <p className="text-2xl font-bold text-white mt-2 tabular-nums">
                {report.stats.daysWorked}
              </p>
            </div>
            <div className="bg-[#151515] border border-[#292929] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
                <span>On-Time Present</span>
                <CheckCircle2 className="w-4 h-4 text-[#22C55E]" />
              </div>
              <p className="text-2xl font-bold text-[#22C55E] mt-2 tabular-nums">
                {report.stats.presentDays}
              </p>
            </div>
            <div className="bg-[#151515] border border-[#292929] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
                <span>Late Arrivals</span>
                <AlertTriangle className="w-4 h-4 text-[#F59E0B]" />
              </div>
              <p className="text-2xl font-bold text-[#F59E0B] mt-2 tabular-nums">
                {report.stats.lateDays}
              </p>
            </div>
            <div className="bg-[#151515] border border-[#292929] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
                <span>Approved Leave</span>
                <CalendarOff className="w-4 h-4 text-sky-400" />
              </div>
              <p className="text-2xl font-bold text-sky-400 mt-2 tabular-nums">
                {report.stats.leaveDays}
              </p>
            </div>
            <div className="bg-[#151515] border border-[#292929] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
                <span>Total Worked</span>
                <Clock className="w-4 h-4 text-[#DBE11F]" />
              </div>
              <p className="text-2xl font-bold text-white mt-2 tabular-nums">
                {report.stats.totalShort}
              </p>
              <p className="text-[11px] text-[#A1A1AA] mt-0.5">
                Overtime: {report.stats.overtimeShort}
              </p>
            </div>
            <div className="bg-[#151515] border border-[#292929] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
                <span>Avg Daily Hours</span>
                <Clock className="w-4 h-4 text-[#A1A1AA]" />
              </div>
              <p className="text-2xl font-bold text-white mt-2 tabular-nums">
                {report.stats.avgDailyHours}h
              </p>
            </div>
          </div>

          {/* Daily Breakdown Table */}
          <div className="bg-[#151515] border border-[#292929] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 bg-[#101010] border-b border-[#292929] flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Daily Attendance Log</h3>
              <span className="text-xs text-[#A1A1AA]">
                {report.records.length} recorded days
              </span>
            </div>

            {report.records.length === 0 ? (
              <div className="p-10 text-center text-sm text-[#A1A1AA]">
                No attendance logs found for this period.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-[#101010] border-b border-[#292929] text-[11px] uppercase tracking-wider text-[#A1A1AA]">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Date</th>
                      <th className="py-3 px-4 font-semibold">First Punch-In</th>
                      <th className="py-3 px-4 font-semibold">Last Punch-Out</th>
                      <th className="py-3 px-4 font-semibold">Sessions</th>
                      <th className="py-3 px-4 font-semibold">Break</th>
                      <th className="py-3 px-4 font-semibold">Total Hours</th>
                      <th className="py-3 px-4 font-semibold">Attendance</th>
                      <th className="py-3 px-4 font-semibold">Session</th>
                      <th className="py-3 px-4 font-semibold">Note</th>
                      {isSuperAdmin && (
                        <th className="py-3 px-4 font-semibold text-right no-print">Actions</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#292929] text-sm">
                    {report.records.map((rec) => (
                      <tr key={rec._id || rec.date} className="hover:bg-[#1C1C1C]/50">
                        <td className="py-3 px-4 font-mono text-xs text-white whitespace-nowrap">
                          {rec.date}
                          {rec.isManuallyEdited && (
                            <span
                              title={`Edited by ${rec.lastEditedBy || 'Admin'}: ${rec.editReason || ''}`}
                              className="ml-2 px-1.5 py-0.5 rounded bg-[#DBE11F]/15 text-[#DBE11F] text-[10px] font-sans"
                            >
                              Edited
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-white tabular-nums whitespace-nowrap">
                          {rec.firstPunchIn || '—'}
                        </td>
                        <td className="py-3 px-4 text-white tabular-nums whitespace-nowrap">
                          {rec.lastPunchOut || '—'}
                        </td>
                        <td className="py-3 px-4 text-[#A1A1AA] text-xs">
                          <div className="space-y-0.5">
                            {(rec.sessions || []).length === 0 ? (
                              <span>—</span>
                            ) : (
                              rec.sessions.map((s, idx) => (
                                <div key={idx} className="tabular-nums whitespace-nowrap">
                                  #{idx + 1}: {s.signInTimeStr || '—'} → {s.signOutTimeStr || 'Active'}
                                </div>
                              ))
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-[#A1A1AA] tabular-nums whitespace-nowrap">
                          {rec.breakDurationStr || '0m'}
                        </td>
                        <td className="py-3 px-4 text-white font-medium tabular-nums whitespace-nowrap">
                          {rec.totalWorkedStr || '0m'}
                        </td>
                        <td className="py-3 px-4">
                          <AttendanceStatusBadge status={rec.attendanceStatus} />
                        </td>
                        <td className="py-3 px-4">
                          <SessionStatusBadge status={rec.liveSessionStatus} />
                        </td>
                        <td className="py-3 px-4 text-xs text-[#A1A1AA] max-w-[200px] truncate">
                          {rec.note || '—'}
                        </td>
                        {isSuperAdmin && (
                          <td className="py-3 px-4 text-right no-print">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setEditingRecord(rec)}
                                title="Edit attendance"
                                className="p-1.5 rounded-lg bg-[#1C1C1C] hover:bg-[#292929] text-[#A1A1AA] hover:text-[#DBE11F] border border-[#292929] cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              {rec._id && (
                                <button
                                  type="button"
                                  onClick={() => setHistoryRecord(rec)}
                                  title="View edit history"
                                  className="p-1.5 rounded-lg bg-[#1C1C1C] hover:bg-[#292929] text-[#A1A1AA] hover:text-white border border-[#292929] cursor-pointer"
                                >
                                  <History className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {editingRecord && (
        <AttendanceEditModal
          record={editingRecord}
          isOpen={Boolean(editingRecord)}
          onClose={() => setEditingRecord(null)}
          onSaved={() => {
            setEditingRecord(null);
            loadReport();
          }}
        />
      )}

      {historyRecord && (
        <AttendanceEditHistoryModal
          record={historyRecord}
          isOpen={Boolean(historyRecord)}
          onClose={() => setHistoryRecord(null)}
        />
      )}
    </div>
  );
}
