import React, { useState } from 'react';
import { useAttendance } from '../context/AttendanceContext';
import { exportToCSV } from '../utils/csvExport';

function StatusBadge({ status }) {
  if (status === 'Present') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-label-sm text-xs bg-secondary-container text-on-secondary-container font-semibold">
        <span className="w-1.5 h-1.5 rounded-full bg-secondary animate-pulse"></span>
        Present
      </span>
    );
  }
  if (status === 'Signed-Out') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-label-sm text-xs bg-primary-fixed text-on-primary-fixed-variant font-semibold">
        <span className="w-1.5 h-1.5 rounded-full bg-primary"></span>
        Signed-Out
      </span>
    );
  }
  if (status === 'Late') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-label-sm text-xs bg-tertiary-fixed text-on-tertiary-fixed-variant font-semibold">
        <span className="w-1.5 h-1.5 rounded-full bg-tertiary"></span>
        Late
      </span>
    );
  }
  if (status === 'Leave') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-label-sm text-xs bg-error-container text-on-error-container font-semibold">
        <span className="w-1.5 h-1.5 rounded-full bg-error"></span>
        Leave
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-label-sm text-xs bg-surface-container-high text-on-surface-variant font-medium">
      Not Signed In
    </span>
  );
}

function getMatrixCode(status) {
  if (status === 'Present') return { code: 'P', cls: 'bg-secondary-container text-on-secondary-container' };
  if (status === 'Signed-Out') return { code: 'SO', cls: 'bg-primary-fixed text-on-primary-fixed-variant' };
  if (status === 'Late') return { code: 'L', cls: 'bg-tertiary-fixed text-on-tertiary-fixed-variant' };
  if (status === 'Leave') return { code: 'LV', cls: 'bg-error-container text-on-error-container' };
  return { code: '–', cls: 'text-outline-variant' };
}

export default function DashboardView() {
  const {
    staffList,
    attendanceRecords,
    monthlyRecords,
    availableDates,
    selectedDate,
    setSelectedDate,
    selectedMonth,
    setSelectedMonth,
    isSyncing,
    dbStatus,
    syncFromServer,
    connectMongoUri,
    totalStaffCount,
    presentCount,
    signedOutCount,
    lateCount,
    leaveCount,
    avgWorkedHours,
    setCurrentView,
    setSelectedStaffPhone,
    updateAttendanceStatus,
    showToast,
  } = useAttendance();

  const [sheetMode, setSheetMode] = useState('daily'); // 'daily' | 'matrix'
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedRows, setExpandedRows] = useState({});
  const [selectedCellDetail, setSelectedCellDetail] = useState(null);
  const [mongoInput, setMongoInput] = useState('');
  const [connectingMongo, setConnectingMongo] = useState(false);

  const handleConnectMongo = async (e) => {
    e.preventDefault();
    if (!mongoInput.trim()) return;
    setConnectingMongo(true);
    const res = await connectMongoUri(mongoInput.trim());
    setConnectingMongo(false);
    if (res.success) setMongoInput('');
  };

  const toggleExpand = (key) => {
    setExpandedRows((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Build Daily Sheet rows
  const displayRows = React.useMemo(() => {
    if (selectedDate === 'all') {
      return attendanceRecords.map((rec) => {
        const emp = staffList.find((s) => s.phoneNumber === rec.phoneNumber);
        return {
          rowKey: rec._id || `${rec.phoneNumber}-${rec.date}`,
          emp,
          record: rec,
          name: rec.name || emp?.name || 'Team Member',
          phoneNumber: rec.phoneNumber,
          department: emp?.department || 'Operations',
          date: rec.date,
          status: rec.status || 'Present',
        };
      });
    }

    const byPhone = new Map();
    attendanceRecords.forEach((rec) => byPhone.set(rec.phoneNumber, rec));

    const rows = [];
    attendanceRecords.forEach((rec) => {
      const emp = staffList.find((s) => s.phoneNumber === rec.phoneNumber);
      rows.push({
        rowKey: rec._id || `${rec.phoneNumber}-${rec.date}`,
        emp,
        record: rec,
        name: rec.name || emp?.name || 'Team Member',
        phoneNumber: rec.phoneNumber,
        department: emp?.department || 'Operations',
        date: rec.date,
        status: rec.status || 'Present',
      });
    });

    staffList.forEach((emp) => {
      if (!byPhone.has(emp.phoneNumber)) {
        rows.push({
          rowKey: `pending-${emp.phoneNumber}`,
          emp,
          record: null,
          name: emp.name,
          phoneNumber: emp.phoneNumber,
          department: emp.department,
          date: selectedDate,
          status: 'Pending',
        });
      }
    });

    return rows;
  }, [attendanceRecords, staffList, selectedDate]);

  const filteredRows = displayRows.filter((row) => {
    const matchesStatus = statusFilter === 'all' || row.status === statusFilter;
    const term = searchTerm.toLowerCase();
    const matchesSearch =
      !searchTerm ||
      row.name.toLowerCase().includes(term) ||
      (row.phoneNumber || '').includes(term) ||
      (row.department || '').toLowerCase().includes(term) ||
      (row.record?.note || '').toLowerCase().includes(term);

    return matchesStatus && matchesSearch;
  });

  const filterTabs = [
    { id: 'all', label: 'All', count: displayRows.length },
    { id: 'Present', label: 'Present', count: displayRows.filter((r) => r.status === 'Present').length },
    { id: 'Signed-Out', label: 'Signed-Out', count: displayRows.filter((r) => r.status === 'Signed-Out').length },
    { id: 'Late', label: 'Late', count: displayRows.filter((r) => r.status === 'Late').length },
    { id: 'Leave', label: 'Leave', count: displayRows.filter((r) => r.status === 'Leave').length },
  ];

  // Days in selectedMonth for Monthly Matrix Sheet
  const monthDays = React.useMemo(() => {
    const [y, m] = selectedMonth.split('-').map(Number);
    if (!y || !m) return [];
    const totalDays = new Date(y, m, 0).getDate();
    return Array.from({ length: totalDays }, (_, i) => {
      const dayNum = String(i + 1).padStart(2, '0');
      return {
        dayNum,
        dateStr: `${selectedMonth}-${dayNum}`,
      };
    });
  }, [selectedMonth]);

  // Map monthly records by phoneNumber -> dateStr
  const matrixMap = React.useMemo(() => {
    const map = new Map();
    monthlyRecords.forEach((rec) => {
      if (!map.has(rec.phoneNumber)) map.set(rec.phoneNumber, new Map());
      map.get(rec.phoneNumber).set(rec.date, rec);
    });
    return map;
  }, [monthlyRecords]);

  const handleExportCSV = () => {
    if (sheetMode === 'matrix') {
      if (staffList.length === 0) {
        showToast('No staff records to export yet.', 'info');
        return;
      }
      const matrixCsv = staffList.map((emp, i) => {
        const empDays = matrixMap.get(emp.phoneNumber) || new Map();
        const rowObj = {
          '#': i + 1,
          Name: emp.name,
          'WhatsApp Number': emp.phoneNumber,
          Department: emp.department,
        };
        let totalMins = 0;
        monthDays.forEach((d) => {
          const rec = empDays.get(d.dateStr);
          rowObj[d.dayNum] = rec ? getMatrixCode(rec.status).code : '-';
          if (rec) totalMins += rec.effectiveTotalMinutes || 0;
        });
        rowObj['Total Hours'] = (totalMins / 60).toFixed(1);
        return rowObj;
      });
      exportToCSV(`Zaynlo_Monthly_Matrix_${selectedMonth}.csv`, matrixCsv);
      showToast('Monthly Matrix Sheet exported to CSV.', 'download');
      return;
    }

    if (filteredRows.length === 0) {
      showToast('No attendance rows to export yet.', 'info');
      return;
    }

    const csvRows = filteredRows.map((row, idx) => ({
      '#': idx + 1,
      Date: row.date,
      Name: row.name,
      'WhatsApp Number': row.phoneNumber,
      Department: row.department,
      'First Sign-In': row.record?.firstSignInTimeStr || '--',
      'Last Sign-Out': row.record?.lastSignOutTimeStr || (row.status === 'Present' ? 'Active' : '--'),
      Sessions: row.record?.sessionCount || 0,
      'Total Worked': row.record?.effectiveTotalShort || '0h 00m',
      Status: row.status,
      'WhatsApp Note': row.record?.note || '',
    }));

    exportToCSV(`Zaynlo_Attendance_Sheet_${selectedDate}.csv`, csvRows);
    showToast('Attendance Sheet exported to CSV.', 'download');
  };

  const handleViewIndividual = (phoneNumber) => {
    setSelectedStaffPhone(phoneNumber);
    setCurrentView('individual');
  };

  return (
    <div className="flex flex-col w-full gap-space-lg">
      {/* Admin Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-space-md">
        <div>
          <div className="flex items-center gap-space-xs text-on-surface-variant font-label-sm text-label-sm uppercase tracking-wider mb-1">
            <span>Zaynlo Admin Panel</span>
            <span className="text-outline-variant">/</span>
            <span className="text-primary font-semibold">WhatsApp Sign-In &amp; Sign-Out</span>
          </div>
          <h1 className="font-headline-lg text-headline-lg text-on-surface tracking-tight">
            Attendance Sheet
          </h1>
        </div>

        {/* Sheet Switcher, Date/Month Picker, Sync & Export */}
        <div className="flex flex-wrap items-center gap-space-sm">
          {/* Sheet View Mode Switcher */}
          <div className="flex items-center bg-surface-container-low p-1 rounded-lg border border-surface-container">
            <button
              onClick={() => setSheetMode('daily')}
              className={`px-3 py-1.5 rounded font-label-sm text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                sheetMode === 'daily'
                  ? 'bg-primary-container text-white shadow-sm'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-base">table_rows</span>
              <span>Daily Sheet</span>
            </button>
            <button
              onClick={() => setSheetMode('matrix')}
              className={`px-3 py-1.5 rounded font-label-sm text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                sheetMode === 'matrix'
                  ? 'bg-primary-container text-white shadow-sm'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-base">calendar_view_month</span>
              <span>Monthly Matrix</span>
            </button>
          </div>

          {sheetMode === 'daily' ? (
            <div className="flex items-center gap-space-xs bg-surface-container-lowest px-3 py-2 rounded-lg shadow-sm border border-surface-container">
              <span className="material-symbols-outlined text-primary text-lg">calendar_today</span>
              <select
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="bg-transparent font-label-md text-sm text-on-surface font-semibold focus:outline-none cursor-pointer"
              >
                <option value="all">All Recorded Dates ({availableDates.length})</option>
                {availableDates.map((d) => (
                  <option key={d} value={d}>
                    {d === availableDates[0] ? `Latest: ${d}` : d}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={selectedDate === 'all' ? '' : selectedDate}
                onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                className="text-xs text-on-surface-variant bg-surface-container-low rounded px-1.5 py-0.5 border border-surface-container cursor-pointer"
              />
            </div>
          ) : (
            <div className="flex items-center gap-space-xs bg-surface-container-lowest px-3 py-2 rounded-lg shadow-sm border border-surface-container">
              <span className="material-symbols-outlined text-primary text-lg">date_range</span>
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => e.target.value && setSelectedMonth(e.target.value)}
                className="bg-transparent font-label-md text-sm text-on-surface font-semibold focus:outline-none cursor-pointer"
              />
            </div>
          )}

          <button
            onClick={() => syncFromServer(selectedDate, selectedMonth, false)}
            disabled={isSyncing}
            className="flex items-center gap-1.5 bg-surface-container-lowest text-on-surface hover:bg-surface-container-high px-3.5 py-2 rounded-lg font-label-md text-sm transition-all shadow-sm border border-surface-container cursor-pointer disabled:opacity-60"
          >
            <span className={`material-symbols-outlined text-primary text-lg ${isSyncing ? 'animate-spin' : ''}`}>
              sync
            </span>
            <span>{isSyncing ? 'Syncing...' : 'Sync'}</span>
          </button>

          <button
            onClick={handleExportCSV}
            className="flex items-center gap-1.5 bg-primary-container hover:bg-primary text-on-primary px-4 py-2 rounded-lg font-label-md text-sm transition-all shadow-sm cursor-pointer font-semibold"
          >
            <span className="material-symbols-outlined text-lg">download</span>
            <span>Export Sheet (CSV)</span>
          </button>
        </div>
      </div>

      {/* MongoDB Atlas Connection Banner */}
      {!dbStatus.loading && !dbStatus.connected && (
        <div className="p-4 rounded-xl bg-error-container/40 border border-error/30 flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="material-symbols-outlined text-error text-2xl mt-0.5">cloud_off</span>
              <div>
                <p className="font-label-md text-sm text-on-surface font-bold">
                  {dbStatus.apiReachable
                    ? 'Backend Running — Connect MongoDB Atlas to Load Your WhatsApp Data'
                    : 'Backend API Server Offline (Port 5000)'}
                </p>
                <p className="font-body-sm text-xs text-on-surface-variant mt-0.5">
                  {dbStatus.error}
                </p>
              </div>
            </div>
            <button
              onClick={() => syncFromServer(selectedDate, selectedMonth, false)}
              disabled={isSyncing}
              className="px-4 py-2 rounded-lg bg-white text-on-surface font-label-sm text-xs shadow-sm hover:bg-surface-container-low cursor-pointer shrink-0 font-semibold border border-outline-variant/40"
            >
              {isSyncing ? 'Checking...' : 'Retry Sync'}
            </button>
          </div>

          {dbStatus.apiReachable && (
            <form onSubmit={handleConnectMongo} className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-error/15">
              <input
                type="text"
                value={mongoInput}
                onChange={(e) => setMongoInput(e.target.value)}
                placeholder="Paste your MongoDB Atlas URI (mongodb+srv://...) from WhatsApp_Automation/.env"
                className="flex-1 px-3 py-2 rounded-lg bg-white text-xs font-mono text-on-surface border border-outline-variant/60 focus:outline-none focus:border-primary"
                required
              />
              <button
                type="submit"
                disabled={connectingMongo}
                className="px-4 py-2 rounded-lg bg-primary text-white text-xs font-semibold hover:bg-primary-container cursor-pointer shrink-0"
              >
                {connectingMongo ? 'Connecting...' : 'Connect & Save MongoDB URI'}
              </button>
            </form>
          )}
        </div>
      )}

      {/* Compact Admin Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="bg-surface-container-lowest p-3.5 rounded-xl border border-surface-container flex items-center justify-between">
          <div>
            <span className="text-[11px] uppercase tracking-wider text-outline font-semibold block">Total Staff</span>
            <span className="text-2xl font-display-lg font-bold text-on-surface">{totalStaffCount}</span>
          </div>
          <span className="material-symbols-outlined text-primary bg-surface-container-high p-2 rounded-lg">groups</span>
        </div>

        <div className="bg-surface-container-lowest p-3.5 rounded-xl border border-surface-container flex items-center justify-between">
          <div>
            <span className="text-[11px] uppercase tracking-wider text-outline font-semibold block">Present</span>
            <span className="text-2xl font-display-lg font-bold text-secondary">{presentCount}</span>
          </div>
          <span className="material-symbols-outlined text-on-secondary-container bg-secondary-container p-2 rounded-lg">
            how_to_reg
          </span>
        </div>

        <div className="bg-surface-container-lowest p-3.5 rounded-xl border border-surface-container flex items-center justify-between">
          <div>
            <span className="text-[11px] uppercase tracking-wider text-outline font-semibold block">Signed-Out</span>
            <span className="text-2xl font-display-lg font-bold text-primary">{signedOutCount}</span>
          </div>
          <span className="material-symbols-outlined text-primary bg-primary-fixed p-2 rounded-lg">task_alt</span>
        </div>

        <div className="bg-surface-container-lowest p-3.5 rounded-xl border border-surface-container flex items-center justify-between">
          <div>
            <span className="text-[11px] uppercase tracking-wider text-outline font-semibold block">Late / Leave</span>
            <span className="text-2xl font-display-lg font-bold text-error">{lateCount + leaveCount}</span>
          </div>
          <span className="material-symbols-outlined text-on-error-container bg-error-container p-2 rounded-lg">
            event_busy
          </span>
        </div>

        <div className="bg-surface-container-lowest p-3.5 rounded-xl border border-surface-container flex items-center justify-between col-span-2 sm:col-span-1">
          <div>
            <span className="text-[11px] uppercase tracking-wider text-outline font-semibold block">Avg Worked</span>
            <span className="text-2xl font-display-lg font-bold text-on-surface">{avgWorkedHours}h</span>
          </div>
          <span className="material-symbols-outlined text-primary bg-surface-container-high p-2 rounded-lg">
            timelapse
          </span>
        </div>
      </div>

      {/* SHEET MODEL CONTAINER */}
      {sheetMode === 'daily' ? (
        <div className="bg-white rounded-xl shadow-sm flex flex-col overflow-hidden border border-outline-variant/60">
          {/* Sheet Filter Toolbar */}
          <div className="p-3 bg-surface-container-low flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-outline-variant/50">
            <div className="flex items-center overflow-x-auto gap-1 bg-white p-1 rounded-lg border border-surface-container">
              {filterTabs.map((tab) => {
                const isActive = statusFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setStatusFilter(tab.id)}
                    className={`px-3 py-1 rounded font-label-sm text-xs transition-all whitespace-nowrap cursor-pointer ${
                      isActive
                        ? 'bg-primary-container text-white font-semibold'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    {tab.label} ({tab.count})
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 w-full md:w-auto">
              <div className="relative flex-1 md:w-72">
                <span className="material-symbols-outlined absolute left-3 top-2 text-outline text-lg">search</span>
                <input
                  className="w-full h-9 pl-9 pr-3 bg-white rounded-lg font-body-sm text-sm text-on-surface placeholder:text-outline border border-outline-variant/60 focus:outline-none focus:border-primary"
                  placeholder="Filter by name, phone, or WhatsApp note..."
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
              <button
                onClick={() => setCurrentView('staff')}
                className="px-3 h-9 rounded-lg bg-primary text-white hover:bg-primary-container font-label-sm text-xs font-semibold flex items-center gap-1 cursor-pointer shrink-0"
              >
                <span className="material-symbols-outlined text-base">person_add</span>
                <span>Add Staff</span>
              </button>
            </div>
          </div>

          {/* Spreadsheet Grid Table */}
          <div className="w-full overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-container text-on-surface-variant border-b border-outline-variant/60">
                  <th className="py-2.5 px-3 font-label-sm text-[11px] uppercase tracking-wider border-r border-outline-variant/40 w-10 text-center">
                    #
                  </th>
                  <th className="py-2.5 px-3 font-label-sm text-[11px] uppercase tracking-wider border-r border-outline-variant/40">
                    Staff Name
                  </th>
                  <th className="py-2.5 px-3 font-label-sm text-[11px] uppercase tracking-wider border-r border-outline-variant/40">
                    WhatsApp Number
                  </th>
                  <th className="py-2.5 px-3 font-label-sm text-[11px] uppercase tracking-wider border-r border-outline-variant/40">
                    Date
                  </th>
                  <th className="py-2.5 px-3 font-label-sm text-[11px] uppercase tracking-wider border-r border-outline-variant/40">
                    Sign In
                  </th>
                  <th className="py-2.5 px-3 font-label-sm text-[11px] uppercase tracking-wider border-r border-outline-variant/40">
                    Sign Out
                  </th>
                  <th className="py-2.5 px-3 font-label-sm text-[11px] uppercase tracking-wider border-r border-outline-variant/40">
                    Sessions
                  </th>
                  <th className="py-2.5 px-3 font-label-sm text-[11px] uppercase tracking-wider border-r border-outline-variant/40">
                    Worked Hours
                  </th>
                  <th className="py-2.5 px-3 font-label-sm text-[11px] uppercase tracking-wider border-r border-outline-variant/40">
                    Status
                  </th>
                  <th className="py-2.5 px-3 font-label-sm text-[11px] uppercase tracking-wider border-r border-outline-variant/40">
                    WhatsApp Note
                  </th>
                  <th className="py-2.5 px-3 font-label-sm text-[11px] uppercase tracking-wider text-right">
                    Individual
                  </th>
                </tr>
              </thead>
              <tbody className="text-sm text-on-surface divide-y divide-outline-variant/40">
                {filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="py-10 text-center text-on-surface-variant">
                      No WhatsApp attendance rows match the current filter.
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((row, idx) => {
                    const rec = row.record;
                    const sessions = rec?.sessions || [];
                    const isExpanded = Boolean(expandedRows[row.rowKey]);

                    return (
                      <React.Fragment key={row.rowKey}>
                        <tr className="hover:bg-surface-container-low/60 transition-colors">
                          <td className="py-2.5 px-3 text-center font-numeric-data text-xs text-outline bg-surface-container-low/40 border-r border-outline-variant/40">
                            {idx + 1}
                          </td>
                          <td className="py-2.5 px-3 border-r border-outline-variant/40">
                            <div className="flex flex-col">
                              <span className="font-semibold text-on-surface">{row.name}</span>
                              <span className="text-[11px] text-outline">{row.department}</span>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 font-numeric-data text-xs border-r border-outline-variant/40">
                            +{row.phoneNumber}
                          </td>
                          <td className="py-2.5 px-3 font-numeric-data text-xs text-on-surface-variant border-r border-outline-variant/40 whitespace-nowrap">
                            {row.date}
                          </td>
                          <td className="py-2.5 px-3 font-numeric-data text-xs font-semibold text-secondary border-r border-outline-variant/40 whitespace-nowrap">
                            {rec?.firstSignInTimeStr || '—'}
                          </td>
                          <td className="py-2.5 px-3 font-numeric-data text-xs border-r border-outline-variant/40 whitespace-nowrap">
                            {rec?.hasOpenSession ? (
                              <span className="text-primary font-semibold">Active</span>
                            ) : (
                              rec?.lastSignOutTimeStr || '—'
                            )}
                          </td>
                          <td className="py-2.5 px-3 border-r border-outline-variant/40">
                            {sessions.length > 0 ? (
                              <button
                                onClick={() => toggleExpand(row.rowKey)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-surface-container-low hover:bg-surface-container text-primary text-xs font-semibold border border-outline-variant/40 cursor-pointer"
                              >
                                <span className="material-symbols-outlined text-sm">
                                  {isExpanded ? 'expand_less' : 'expand_more'}
                                </span>
                                <span>{sessions.length}</span>
                              </button>
                            ) : (
                              <span className="text-xs text-outline">0</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 font-numeric-data text-xs font-bold border-r border-outline-variant/40 whitespace-nowrap">
                            {rec?.effectiveTotalShort || '0h 00m'}
                          </td>
                          <td className="py-2.5 px-3 border-r border-outline-variant/40">
                            {rec?._id ? (
                              <select
                                value={row.status}
                                onChange={(e) =>
                                  updateAttendanceStatus(rec._id, { status: e.target.value })
                                }
                                className="text-xs font-semibold rounded-full px-2 py-0.5 bg-surface-container-low border border-outline-variant/50 cursor-pointer focus:outline-none"
                              >
                                <option value="Present">Present</option>
                                <option value="Signed-Out">Signed-Out</option>
                                <option value="Late">Late</option>
                                <option value="Leave">Leave</option>
                              </select>
                            ) : (
                              <StatusBadge status={row.status} />
                            )}
                          </td>
                          <td
                            className="py-2.5 px-3 text-xs text-on-surface-variant border-r border-outline-variant/40 max-w-[240px] truncate"
                            title={rec?.note || ''}
                          >
                            {rec?.note || '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <button
                              onClick={() => handleViewIndividual(row.phoneNumber)}
                              className="px-2.5 py-1 rounded bg-surface-container-low hover:bg-primary hover:text-white text-primary font-label-sm text-xs font-semibold transition-colors cursor-pointer border border-outline-variant/40"
                            >
                              Open Sheet
                            </button>
                          </td>
                        </tr>

                        {/* Expanded Multi-Session Sheet Sub-rows */}
                        {isExpanded && sessions.length > 0 && (
                          <tr className="bg-surface-container-low/50">
                            <td colSpan={11} className="px-6 py-3">
                              <div className="text-[11px] font-bold uppercase tracking-wider text-outline mb-2">
                                WhatsApp Multi-Session Breakdown — {row.name} ({row.date})
                              </div>
                              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                                {sessions.map((sess) => (
                                  <div
                                    key={sess.sessionNumber}
                                    className="bg-white p-2.5 rounded-lg border border-outline-variant/50 flex flex-col gap-1 text-xs"
                                  >
                                    <div className="flex items-center justify-between font-bold text-primary">
                                      <span>Session #{sess.sessionNumber}</span>
                                      <span>{sess.liveDurationStr || sess.durationStr || '0m'}</span>
                                    </div>
                                    <div className="flex items-center justify-between font-numeric-data">
                                      <span className="text-secondary font-semibold">
                                        In: {sess.signInTimeStr}
                                      </span>
                                      <span>→</span>
                                      <span className={sess.isOpen ? 'text-primary font-semibold' : 'text-error font-semibold'}>
                                        Out: {sess.signOutTimeStr || 'Active'}
                                      </span>
                                    </div>
                                    {sess.note && (
                                      <div className="text-[11px] text-on-surface-variant italic border-t border-surface-container-low pt-1">
                                        Note: &ldquo;{sess.note}&rdquo;
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Sheet Footer */}
          <div className="px-4 py-2.5 bg-surface-container-low border-t border-outline-variant/50 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-on-surface-variant">
            <span>
              Rows: <strong>{filteredRows.length}</strong> • Synced from MongoDB Atlas ({dbStatus.lastSyncedAt || 'Ready'})
            </span>
            <span>WhatsApp messages automatically populate Sign-In, Sign-Out, Late &amp; Leave entries.</span>
          </div>
        </div>
      ) : (
        /* MONTHLY MATRIX SHEET MODEL (Excel / Google Sheets Register) */
        <div className="bg-white rounded-xl shadow-sm flex flex-col overflow-hidden border border-outline-variant/60">
          <div className="p-3 bg-surface-container-low border-b border-outline-variant/50 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-on-surface">
              <span>Monthly Attendance Register ({selectedMonth})</span>
              <span className="text-outline font-normal">• Click any cell to inspect day details</span>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-semibold">
              <span className="px-2 py-0.5 rounded bg-secondary-container text-on-secondary-container">P = Present</span>
              <span className="px-2 py-0.5 rounded bg-primary-fixed text-on-primary-fixed-variant">SO = Signed-Out</span>
              <span className="px-2 py-0.5 rounded bg-tertiary-fixed text-on-tertiary-fixed-variant">L = Late</span>
              <span className="px-2 py-0.5 rounded bg-error-container text-on-error-container">LV = Leave</span>
            </div>
          </div>

          <div className="w-full overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-surface-container text-on-surface-variant border-b border-outline-variant/60">
                  <th className="py-2 px-2.5 border-r border-outline-variant/40 text-center w-8">#</th>
                  <th className="py-2 px-3 border-r border-outline-variant/40 min-w-[160px]">Staff Name</th>
                  {monthDays.map((d) => (
                    <th
                      key={d.dayNum}
                      className="py-2 px-1.5 border-r border-outline-variant/40 text-center font-numeric-data min-w-[30px]"
                    >
                      {d.dayNum}
                    </th>
                  ))}
                  <th className="py-2 px-2.5 border-r border-outline-variant/40 text-center bg-surface-container-high">
                    Days
                  </th>
                  <th className="py-2 px-2.5 text-center bg-surface-container-high">Total Hrs</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/40">
                {staffList.map((emp, idx) => {
                  const empDays = matrixMap.get(emp.phoneNumber) || new Map();
                  let workedDays = 0;
                  let totalMins = 0;

                  return (
                    <tr key={emp.phoneNumber} className="hover:bg-surface-container-low/50">
                      <td className="py-2 px-2 text-center font-numeric-data text-outline border-r border-outline-variant/40 bg-surface-container-low/40">
                        {idx + 1}
                      </td>
                      <td className="py-2 px-3 border-r border-outline-variant/40">
                        <button
                          onClick={() => handleViewIndividual(emp.phoneNumber)}
                          className="font-semibold text-on-surface hover:text-primary text-left cursor-pointer"
                        >
                          {emp.name}
                        </button>
                      </td>
                      {monthDays.map((d) => {
                        const rec = empDays.get(d.dateStr);
                        if (rec) {
                          if (rec.status === 'Present' || rec.status === 'Signed-Out' || rec.status === 'Late') {
                            workedDays += 1;
                          }
                          totalMins += rec.effectiveTotalMinutes || 0;
                        }
                        const badge = getMatrixCode(rec?.status);
                        return (
                          <td
                            key={d.dayNum}
                            onClick={() => rec && setSelectedCellDetail({ emp, rec })}
                            title={
                              rec
                                ? `${emp.name} (${d.dateStr}): ${rec.status} • In: ${rec.firstSignInTimeStr || '--'} • Out: ${rec.lastSignOutTimeStr || '--'} • ${rec.effectiveTotalShort}`
                                : `${d.dateStr}: No record`
                            }
                            className={`py-1.5 px-1 border-r border-outline-variant/40 text-center font-bold ${
                              rec ? 'cursor-pointer hover:opacity-80' : ''
                            }`}
                          >
                            <span className={`inline-block px-1 py-0.5 rounded text-[10px] ${badge.cls}`}>
                              {badge.code}
                            </span>
                          </td>
                        );
                      })}
                      <td className="py-2 px-2 text-center font-numeric-data font-bold border-r border-outline-variant/40 bg-surface-container-low/50">
                        {workedDays}
                      </td>
                      <td className="py-2 px-2 text-center font-numeric-data font-bold text-primary bg-surface-container-low/50 whitespace-nowrap">
                        {(totalMins / 60).toFixed(1)}h
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Cell Inspection Popup for Monthly Matrix */}
      {selectedCellDetail && (
        <div
          onClick={() => setSelectedCellDetail(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-inverse-surface/60 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-2xl shadow-2xl p-6 border border-surface-container space-y-4"
          >
            <div className="flex items-center justify-between border-b border-surface-container pb-3">
              <div>
                <h3 className="font-headline-md text-lg font-bold text-on-surface">
                  {selectedCellDetail.emp.name}
                </h3>
                <p className="text-xs text-outline font-numeric-data">
                  {selectedCellDetail.rec.date} • +{selectedCellDetail.emp.phoneNumber}
                </p>
              </div>
              <StatusBadge status={selectedCellDetail.rec.status} />
            </div>

            <div className="grid grid-cols-3 gap-2 text-center bg-surface-container-low p-3 rounded-xl">
              <div>
                <span className="text-[10px] uppercase text-outline block">First In</span>
                <span className="text-sm font-bold font-numeric-data text-secondary">
                  {selectedCellDetail.rec.firstSignInTimeStr || '—'}
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase text-outline block">Last Out</span>
                <span className="text-sm font-bold font-numeric-data text-error">
                  {selectedCellDetail.rec.lastSignOutTimeStr || 'Active'}
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase text-outline block">Total</span>
                <span className="text-sm font-bold font-numeric-data text-primary">
                  {selectedCellDetail.rec.effectiveTotalShort}
                </span>
              </div>
            </div>

            {selectedCellDetail.rec.note && (
              <div className="text-xs bg-surface-container-low p-3 rounded-lg text-on-surface-variant">
                <strong>WhatsApp Note:</strong> {selectedCellDetail.rec.note}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => {
                  handleViewIndividual(selectedCellDetail.emp.phoneNumber);
                  setSelectedCellDetail(null);
                }}
                className="px-4 py-2 rounded-lg bg-primary text-white text-xs font-semibold cursor-pointer"
              >
                Open Full Individual Sheet
              </button>
              <button
                onClick={() => setSelectedCellDetail(null)}
                className="px-4 py-2 rounded-lg bg-surface-container text-on-surface text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
