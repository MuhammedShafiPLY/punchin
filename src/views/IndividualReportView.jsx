import React, { useState, useEffect } from 'react';
import { useAttendance } from '../context/AttendanceContext';
import { api } from '../utils/api';
import { exportToCSV } from '../utils/csvExport';

function getDayName(dateStr) {
  try {
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'short' });
  } catch {
    return '';
  }
}

export default function IndividualReportView() {
  const {
    staffList,
    selectedStaffPhone,
    setSelectedStaffPhone,
    availableDates,
    dbStatus,
    setCurrentView,
    showToast,
  } = useAttendance();

  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedMonth, setSelectedMonth] = useState('all');
  const [historyData, setHistoryData] = useState(null);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const currentStaff =
    staffList.find((s) => s.phoneNumber === selectedStaffPhone) || staffList[0] || null;

  useEffect(() => {
    let active = true;
    async function loadHistory() {
      if (!currentStaff?.phoneNumber || !dbStatus.connected) {
        setHistoryData(null);
        return;
      }

      setLoadingHistory(true);
      try {
        const res = await api.getEmployeeHistory(currentStaff.phoneNumber, selectedMonth);
        if (active) setHistoryData(res);
      } catch (err) {
        console.error(err);
      } finally {
        if (active) setLoadingHistory(false);
      }
    }
    loadHistory();
    return () => {
      active = false;
    };
  }, [currentStaff?.phoneNumber, selectedMonth, dbStatus.connected, dbStatus.lastSyncedAt]);

  const records = historyData?.records || [];
  const stats = historyData?.stats || {
    daysWorked: 0,
    lateDays: 0,
    leaveDays: 0,
    totalMinutes: 0,
    totalHoursNum: 0,
    avgDailyHours: 0,
  };

  const filteredLedger = records.filter((row) => {
    if (statusFilter === 'all') return true;
    return (row.status || '').toLowerCase() === statusFilter.toLowerCase();
  });

  const monthOptions = React.useMemo(() => {
    const monthsSet = new Set();
    availableDates.forEach((d) => {
      if (d && d.length >= 7) monthsSet.add(d.slice(0, 7));
    });
    const now = new Date();
    for (let i = 0; i < 6; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      monthsSet.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }
    return Array.from(monthsSet)
      .sort((a, b) => b.localeCompare(a))
      .map((val) => {
        const [y, m] = val.split('-').map(Number);
        const label = new Date(y, m - 1, 1).toLocaleDateString('en-US', {
          month: 'long',
          year: 'numeric',
        });
        return { val, label };
      });
  }, [availableDates]);

  if (!currentStaff) {
    return (
      <div className="bg-white rounded-xl p-8 text-center border border-outline-variant/60 space-y-3">
        <span className="material-symbols-outlined text-4xl text-outline">cloud_off</span>
        <h2 className="font-headline-md text-lg font-bold text-on-surface">
          No MongoDB Staff Data Loaded
        </h2>
        <p className="text-sm text-on-surface-variant">
          Connect your MongoDB Atlas database on the Attendance Sheet tab to inspect individual staff attendance.
        </p>
        <button
          onClick={() => setCurrentView('sheet')}
          className="px-4 py-2 rounded-lg bg-primary text-white text-sm font-semibold cursor-pointer"
        >
          Go to Attendance Sheet
        </button>
      </div>
    );
  }

  const handleExportIndividualCSV = () => {
    const csvRows = filteredLedger.map((row, idx) => ({
      '#': idx + 1,
      Date: row.date,
      Day: getDayName(row.date),
      Name: currentStaff.name,
      WhatsApp: currentStaff.phoneNumber,
      'First Sign-In': row.firstSignInTimeStr || '--',
      'Last Sign-Out': row.lastSignOutTimeStr || (row.hasOpenSession ? 'Active' : '--'),
      Sessions: (row.sessions || [])
        .map((s) => `#${s.sessionNumber}: ${s.signInTimeStr} - ${s.signOutTimeStr || 'Active'}`)
        .join(' | '),
      'Total Worked': row.effectiveTotalShort || row.totalHours || '0h 00m',
      Status: row.status,
      Note: row.note || '',
    }));
    exportToCSV(`Individual_Sheet_${currentStaff.name.replace(/\s+/g, '_')}_${selectedMonth}.csv`, csvRows);
    showToast(`Exported attendance sheet for ${currentStaff.name}`, 'download');
  };

  return (
    <div className="flex flex-col w-full gap-space-lg">
      {/* Header & Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-space-md no-print">
        <div className="flex items-center gap-space-sm">
          <button
            onClick={() => setCurrentView('sheet')}
            className="p-2 rounded-lg bg-surface-container-low text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors cursor-pointer border border-surface-container"
            title="Back to Attendance Sheet"
          >
            <span className="material-symbols-outlined text-xl">arrow_back</span>
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-label-sm text-xs uppercase tracking-wider text-outline font-semibold">
                Zaynlo Admin Panel
              </span>
              <span className="text-outline-variant">/</span>
              <span className="text-xs text-primary font-semibold">Individual Data Sheet</span>
            </div>
            <h1 className="font-headline-lg text-headline-lg text-on-surface">{currentStaff.name}</h1>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={currentStaff.phoneNumber}
            onChange={(e) => setSelectedStaffPhone(e.target.value)}
            className="px-3 py-2 rounded-lg bg-white shadow-sm text-on-surface font-label-md text-sm cursor-pointer border border-outline-variant/60"
          >
            {staffList.map((s) => (
              <option key={s.phoneNumber} value={s.phoneNumber}>
                {s.name} (+{s.phoneNumber})
              </option>
            ))}
          </select>

          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="px-3 py-2 rounded-lg bg-white shadow-sm text-on-surface font-label-md text-sm cursor-pointer border border-outline-variant/60"
          >
            <option value="all">All Recorded Months</option>
            {monthOptions.map((m) => (
              <option key={m.val} value={m.val}>
                {m.label}
              </option>
            ))}
          </select>

          <button
            onClick={handleExportIndividualCSV}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white shadow-sm text-on-surface text-sm font-semibold hover:bg-surface-container-low cursor-pointer border border-outline-variant/60"
          >
            <span className="material-symbols-outlined text-lg text-secondary">download</span>
            <span>Export CSV</span>
          </button>

          <button
            onClick={() => window.print()}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-primary-container text-white text-sm font-semibold shadow-sm hover:bg-primary cursor-pointer"
          >
            <span className="material-symbols-outlined text-lg">print</span>
            <span>Print / PDF</span>
          </button>
        </div>
      </div>

      {/* Staff Summary Strip */}
      <div className="bg-white rounded-xl p-4 shadow-sm border border-outline-variant/60 grid grid-cols-2 sm:grid-cols-6 gap-4 items-center">
        <div className="col-span-2">
          <div className="text-xs text-outline">Employee Info</div>
          <div className="font-bold text-base text-on-surface">{currentStaff.name}</div>
          <div className="text-xs text-on-surface-variant font-numeric-data">
            +{currentStaff.phoneNumber} • {currentStaff.department} • {currentStaff.role}
          </div>
        </div>
        <div>
          <span className="text-[11px] uppercase text-outline font-semibold block">Days Worked</span>
          <span className="text-xl font-bold text-secondary font-numeric-data">{stats.daysWorked}</span>
        </div>
        <div>
          <span className="text-[11px] uppercase text-outline font-semibold block">Total Hours</span>
          <span className="text-xl font-bold text-primary font-numeric-data">{stats.totalHoursNum}h</span>
        </div>
        <div>
          <span className="text-[11px] uppercase text-outline font-semibold block">Daily Avg</span>
          <span className="text-xl font-bold text-on-surface font-numeric-data">{stats.avgDailyHours}h</span>
        </div>
        <div>
          <span className="text-[11px] uppercase text-outline font-semibold block">Late / Leave</span>
          <span className="text-xl font-bold text-error font-numeric-data">
            {stats.lateDays} / {stats.leaveDays}
          </span>
        </div>
      </div>

      {/* Individual Spreadsheet Table */}
      <div className="bg-white rounded-xl shadow-sm overflow-hidden border border-outline-variant/60">
        <div className="p-3 bg-surface-container-low flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-outline-variant/50 no-print">
          <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
            Individual Attendance Sheet ({filteredLedger.length} days)
          </span>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1 rounded-lg bg-white text-xs font-semibold border border-outline-variant/60 cursor-pointer"
          >
            <option value="all">All Statuses ({records.length})</option>
            <option value="Present">Present</option>
            <option value="Signed-Out">Signed-Out</option>
            <option value="Late">Late</option>
            <option value="Leave">Leave</option>
          </select>
        </div>

        <div className="w-full overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-surface-container text-on-surface-variant border-b border-outline-variant/60 font-label-sm text-[11px] uppercase tracking-wider">
                <th className="py-2.5 px-3 border-r border-outline-variant/40 text-center w-10">#</th>
                <th className="py-2.5 px-3 border-r border-outline-variant/40">Date</th>
                <th className="py-2.5 px-3 border-r border-outline-variant/40">Day</th>
                <th className="py-2.5 px-3 border-r border-outline-variant/40">First Sign-In</th>
                <th className="py-2.5 px-3 border-r border-outline-variant/40">Last Sign-Out</th>
                <th className="py-2.5 px-3 border-r border-outline-variant/40">WhatsApp Sessions</th>
                <th className="py-2.5 px-3 border-r border-outline-variant/40">Total Worked</th>
                <th className="py-2.5 px-3 border-r border-outline-variant/40">Status</th>
                <th className="py-2.5 px-3">WhatsApp Note</th>
              </tr>
            </thead>
            <tbody className="text-sm divide-y divide-outline-variant/40">
              {loadingHistory ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-on-surface-variant">
                    Loading records from MongoDB Atlas...
                  </td>
                </tr>
              ) : filteredLedger.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-on-surface-variant">
                    No attendance records found for {currentStaff.name} in this period.
                  </td>
                </tr>
              ) : (
                filteredLedger.map((row, idx) => (
                  <tr key={row._id || idx} className="hover:bg-surface-container-low/60">
                    <td className="py-2.5 px-3 text-center font-numeric-data text-xs text-outline bg-surface-container-low/40 border-r border-outline-variant/40">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-3 font-numeric-data text-xs font-medium border-r border-outline-variant/40 whitespace-nowrap">
                      {row.date}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-on-surface-variant border-r border-outline-variant/40">
                      {getDayName(row.date)}
                    </td>
                    <td className="py-2.5 px-3 font-numeric-data text-xs font-semibold text-secondary border-r border-outline-variant/40 whitespace-nowrap">
                      {row.firstSignInTimeStr || '—'}
                    </td>
                    <td className="py-2.5 px-3 font-numeric-data text-xs border-r border-outline-variant/40 whitespace-nowrap">
                      {row.hasOpenSession ? (
                        <span className="text-primary font-semibold">Active</span>
                      ) : (
                        row.lastSignOutTimeStr || '—'
                      )}
                    </td>
                    <td className="py-2.5 px-3 border-r border-outline-variant/40">
                      {Array.isArray(row.sessions) && row.sessions.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {row.sessions.map((s) => (
                            <span
                              key={s.sessionNumber}
                              className="text-[11px] font-numeric-data text-on-surface-variant bg-surface-container-low px-2 py-0.5 rounded border border-outline-variant/40"
                            >
                              #{s.sessionNumber}: {s.signInTimeStr} → {s.signOutTimeStr || 'Active'} (
                              {s.liveDurationStr || s.durationStr || '0m'})
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-xs text-outline">—</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-numeric-data text-xs font-bold border-r border-outline-variant/40 whitespace-nowrap">
                      {row.effectiveTotalShort || row.totalHours || '0h 00m'}
                    </td>
                    <td className="py-2.5 px-3 border-r border-outline-variant/40">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          row.status === 'Present'
                            ? 'bg-secondary-container text-on-secondary-container'
                            : row.status === 'Signed-Out'
                            ? 'bg-primary-fixed text-on-primary-fixed-variant'
                            : row.status === 'Late'
                            ? 'bg-tertiary-fixed text-on-tertiary-fixed-variant'
                            : 'bg-error-container text-on-error-container'
                        }`}
                      >
                        {row.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-xs text-on-surface-variant max-w-[240px] truncate" title={row.note || ''}>
                      {row.note || '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
