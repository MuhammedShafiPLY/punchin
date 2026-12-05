import React, { useState, useEffect, useCallback } from 'react';
import {
  Search,
  Download,
  Printer,
  Columns3,
  MoreVertical,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  Edit3,
  History,
  FileBarChart2,
  User,
  Eye,
} from 'lucide-react';
import { api } from '../utils/api';
import { useAttendance } from '../context/AttendanceContext';
import { exportToCSV } from '../utils/csvExport';
import PeriodFilterBar from '../components/PeriodFilterBar';
import { SkeletonTable } from '../components/ui/Skeleton';
import { AttendanceStatusBadge, SessionStatusBadge } from '../components/ui/StatusBadge';
import { AttendanceEditModal, AttendanceEditHistoryModal } from '../components/AttendanceEditModal';
import Modal from '../components/ui/Modal';

const ALL_COLUMNS = [
  { id: 'sno', label: 'S.No' },
  { id: 'name', label: 'Employee Name' },
  { id: 'empId', label: 'Employee ID' },
  { id: 'department', label: 'Department' },
  { id: 'date', label: 'Date' },
  { id: 'firstPunchIn', label: 'First Punch-In' },
  { id: 'lastPunchOut', label: 'Last Punch-Out' },
  { id: 'sessions', label: 'Sessions' },
  { id: 'breakDuration', label: 'Break Duration' },
  { id: 'totalWorked', label: 'Total Worked' },
  { id: 'attendanceStatus', label: 'Attendance Status' },
  { id: 'liveSessionStatus', label: 'Live Session' },
  { id: 'note', label: 'WhatsApp Note' },
];

export default function AttendanceSheetView() {
  const { user, periodFilter, setCurrentView, setSelectedEmpId, showToast } = useAttendance();
  const isSuperAdmin = user?.role === 'super_admin';

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [deptFilter, setDeptFilter] = useState('all');
  const [empFilter, setEmpFilter] = useState('all');
  const [sortBy, setSortBy] = useState('date');
  const [sortDir, setSortDir] = useState('desc');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);

  const [employees, setEmployees] = useState([]);
  const [sheetData, setSheetData] = useState({ records: [], totalCount: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);

  const [visibleCols, setVisibleCols] = useState(() =>
    ALL_COLUMNS.reduce((acc, c) => ({ ...acc, [c.id]: true }), {})
  );
  const [colMenuOpen, setColMenuOpen] = useState(false);
  const [expandedRows, setExpandedRows] = useState({});
  const [openMenuRowId, setOpenMenuRowId] = useState(null);

  const [detailRow, setDetailRow] = useState(null);
  const [editRow, setEditRow] = useState(null);
  const [historyRow, setHistoryRow] = useState(null);

  // Debounce search input
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    api
      .getEmployees()
      .then((res) => setEmployees(res.employees || []))
      .catch(() => {});
  }, []);

  const loadSheet = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getSheet({
        ...periodFilter,
        search: debouncedSearch,
        status: statusFilter,
        department: deptFilter,
        empId: empFilter,
        sortBy,
        sortDir,
        page,
        limit,
      });
      setSheetData(res);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [periodFilter, debouncedSearch, statusFilter, deptFilter, empFilter, sortBy, sortDir, page, limit, showToast]);

  useEffect(() => {
    loadSheet();
  }, [loadSheet]);

  const toggleSort = (col) => {
    if (sortBy === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir('asc');
    }
  };

  const handleExportCSV = async () => {
    try {
      const res = await api.getSheet({
        ...periodFilter,
        search: debouncedSearch,
        status: statusFilter,
        department: deptFilter,
        empId: empFilter,
        sortBy,
        sortDir,
        page: 1,
        limit: 200,
      });
      const rows = (res.records || []).map((r, i) => ({
        'S.No': i + 1,
        'Employee ID': r.empId,
        'Employee Name': r.name,
        Department: r.department,
        Date: r.date,
        'First Punch-In': r.firstPunchIn || '--',
        'Last Punch-Out': r.lastPunchOut || '--',
        Sessions: r.sessionCount,
        'Break Duration': r.breakDurationStr,
        'Total Worked': r.totalWorkedStr,
        'Attendance Status': r.attendanceStatus,
        'Live Session': r.liveSessionStatus,
        'WhatsApp Note': r.note || '',
      }));
      if (rows.length === 0) {
        showToast('No attendance records to export.', 'warning');
        return;
      }
      exportToCSV(`Zaynlo_Attendance_Sheet_${periodFilter.datePreset}.csv`, rows);
      showToast(`Exported ${rows.length} rows to CSV.`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const departments = Array.from(new Set(employees.map((e) => e.department).filter(Boolean)));

  return (
    <div className="space-y-4">
      <PeriodFilterBar />

      {/* Toolbar */}
      <div className="bg-[#151515] border border-[#292929] rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-[#A1A1AA] absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search name or Employee ID..."
              className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-xs text-white placeholder:text-[#A1A1AA] focus:outline-none focus:border-[#DBE11F]"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-xs text-white cursor-pointer"
          >
            <option value="all">All Statuses</option>
            <option value="Present">Present</option>
            <option value="Late">Late</option>
            <option value="Absent">Absent</option>
            <option value="Leave">Leave</option>
            <option value="Half Day">Half Day</option>
            <option value="Holiday">Holiday</option>
            <option value="Weekly Off">Weekly Off</option>
            <option value="Pending">Pending</option>
          </select>

          <select
            value={deptFilter}
            onChange={(e) => {
              setDeptFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-xs text-white cursor-pointer"
          >
            <option value="all">All Departments</option>
            {departments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <select
            value={empFilter}
            onChange={(e) => {
              setEmpFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-xs text-white cursor-pointer"
          >
            <option value="all">All Employees</option>
            {employees.map((e) => (
              <option key={e.empId} value={e.empId}>
                {e.name} ({e.empId})
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <button
              onClick={() => setColMenuOpen((p) => !p)}
              className="h-9 px-3 rounded-lg bg-[#1C1C1C] hover:bg-[#292929] border border-[#292929] text-xs text-white flex items-center gap-1.5 cursor-pointer"
            >
              <Columns3 className="w-3.5 h-3.5 text-[#DBE11F]" />
              <span>Columns</span>
            </button>
            {colMenuOpen && (
              <div className="absolute right-0 mt-2 w-52 bg-[#151515] border border-[#292929] rounded-xl p-2 shadow-2xl z-30 space-y-1">
                {ALL_COLUMNS.map((c) => (
                  <label
                    key={c.id}
                    className="flex items-center gap-2 px-2 py-1.5 rounded hover:bg-[#1C1C1C] text-xs text-white cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={visibleCols[c.id]}
                      onChange={() => setVisibleCols((prev) => ({ ...prev, [c.id]: !prev[c.id] }))}
                      className="accent-[#DBE11F]"
                    />
                    <span>{c.label}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          <button
            onClick={() => window.print()}
            className="h-9 px-3 rounded-lg bg-[#1C1C1C] hover:bg-[#292929] border border-[#292929] text-xs text-white flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>

          <button
            onClick={handleExportCSV}
            className="h-9 px-3.5 rounded-lg bg-[#DBE11F] hover:bg-[#c8ce1a] text-[#0B0B0B] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Sheet Table + Mobile Cards */}
      {loading ? (
        <SkeletonTable rows={8} cols={9} />
      ) : (
        <div className="bg-[#151515] border border-[#292929] rounded-xl overflow-hidden">
          {/* Mobile App Card List */}
          <div className="md:hidden divide-y divide-[#292929]">
            {sheetData.records.length === 0 ? (
              <div className="p-10 text-center text-xs text-[#A1A1AA]">
                No attendance records match your selected period and filters.
              </div>
            ) : (
              sheetData.records.map((row, idx) => {
                const serial = (page - 1) * limit + idx + 1;
                const isExpanded = Boolean(expandedRows[row._id]);
                return (
                  <div key={row._id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[11px] font-mono text-[#A1A1AA]">#{serial}</span>
                          <span className="text-sm font-semibold text-white truncate">
                            {row.name}
                          </span>
                          {row.isManuallyEdited && (
                            <span className="px-1.5 py-0.5 rounded bg-[#DBE11F]/15 text-[#DBE11F] text-[10px] font-semibold">
                              Edited
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#A1A1AA] mt-0.5">
                          <span className="text-[#DBE11F] font-mono">{row.empId}</span> • {row.department} •{' '}
                          <span className="text-white tabular-nums">{row.date}</span>
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <AttendanceStatusBadge status={row.attendanceStatus} />
                        <SessionStatusBadge status={row.liveSessionStatus} />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-[#101010] border border-[#292929] text-xs">
                      <div>
                        <span className="text-[10px] text-[#A1A1AA] block">Punch-In</span>
                        <span className="text-[#22C55E] font-medium tabular-nums">
                          {row.firstPunchIn || '—'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-[#A1A1AA] block">Punch-Out</span>
                        <span className="text-white font-medium tabular-nums">
                          {row.lastPunchOut || '—'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-[#A1A1AA] block">Worked</span>
                        <span className="text-[#DBE11F] font-semibold tabular-nums">
                          {row.totalWorkedStr}
                        </span>
                      </div>
                    </div>

                    {row.note && (
                      <p className="text-xs text-[#A1A1AA] bg-[#101010] px-2.5 py-1.5 rounded border border-[#292929]">
                        {row.note}
                      </p>
                    )}

                    {isExpanded && row.sessions.length > 0 && (
                      <div className="space-y-1.5">
                        {row.sessions.map((s) => (
                          <div
                            key={s.sessionNumber}
                            className="p-2.5 rounded-lg bg-[#101010] border border-[#292929] text-xs flex items-center justify-between"
                          >
                            <span className="text-[#DBE11F] font-medium">#{s.sessionNumber}</span>
                            <span className="text-white tabular-nums">
                              {s.signInTimeStr || '—'} → {s.signOutTimeStr || (s.isOpen ? 'Working' : 'Missing')}
                            </span>
                            <span className="text-[#A1A1AA] tabular-nums">{s.liveDurationStr}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {row.sessionCount > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedRows((p) => ({ ...p, [row._id]: !p[row._id] }))
                          }
                          className="h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-xs text-white inline-flex items-center gap-1 cursor-pointer"
                        >
                          {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          Sessions ({row.sessionCount})
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setDetailRow(row)}
                        className="h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-xs text-white inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 text-[#DBE11F]" />
                        Details
                      </button>
                      {isSuperAdmin && (
                        <button
                          type="button"
                          onClick={() => setEditRow(row)}
                          className="h-9 px-3 rounded-lg bg-[#DBE11F] text-[#0B0B0B] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ml-auto"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          {row.isSynthetic ? 'Add Entry' : 'Edit'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop Table View with Sticky Right Actions */}
          <div className="hidden md:block overflow-x-auto max-h-[65vh]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 z-20 bg-[#101010] border-b border-[#292929] text-[#A1A1AA]">
                <tr>
                  {visibleCols.sno && <th className="py-3 px-3 font-semibold text-center w-12">#</th>}
                  {visibleCols.name && (
                    <th className="py-3 px-3 font-semibold cursor-pointer" onClick={() => toggleSort('name')}>
                      <span className="inline-flex items-center gap-1">
                        Employee Name <ArrowUpDown className="w-3 h-3" />
                      </span>
                    </th>
                  )}
                  {visibleCols.empId && (
                    <th className="py-3 px-3 font-semibold cursor-pointer" onClick={() => toggleSort('empId')}>
                      <span className="inline-flex items-center gap-1">
                        Employee ID <ArrowUpDown className="w-3 h-3" />
                      </span>
                    </th>
                  )}
                  {visibleCols.department && (
                    <th className="py-3 px-3 font-semibold cursor-pointer" onClick={() => toggleSort('department')}>
                      Department
                    </th>
                  )}
                  {visibleCols.date && (
                    <th className="py-3 px-3 font-semibold cursor-pointer" onClick={() => toggleSort('date')}>
                      <span className="inline-flex items-center gap-1">
                        Date <ArrowUpDown className="w-3 h-3" />
                      </span>
                    </th>
                  )}
                  {visibleCols.firstPunchIn && <th className="py-3 px-3 font-semibold">First Punch-In</th>}
                  {visibleCols.lastPunchOut && <th className="py-3 px-3 font-semibold">Last Punch-Out</th>}
                  {visibleCols.sessions && <th className="py-3 px-3 font-semibold">Sessions</th>}
                  {visibleCols.breakDuration && <th className="py-3 px-3 font-semibold">Break</th>}
                  {visibleCols.totalWorked && (
                    <th className="py-3 px-3 font-semibold cursor-pointer" onClick={() => toggleSort('totalWorkedMinutes')}>
                      <span className="inline-flex items-center gap-1">
                        Total Worked <ArrowUpDown className="w-3 h-3" />
                      </span>
                    </th>
                  )}
                  {visibleCols.attendanceStatus && <th className="py-3 px-3 font-semibold">Attendance Status</th>}
                  {visibleCols.liveSessionStatus && <th className="py-3 px-3 font-semibold">Live Session</th>}
                  {visibleCols.note && <th className="py-3 px-3 font-semibold">WhatsApp Note</th>}
                  <th className="py-3 px-3 font-semibold text-right sticky right-0 z-20 bg-[#101010] border-l border-[#292929] no-print">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#292929]">
                {sheetData.records.length === 0 ? (
                  <tr>
                    <td colSpan={14} className="py-12 text-center text-[#A1A1AA]">
                      No attendance records match your selected period and filters.
                    </td>
                  </tr>
                ) : (
                  sheetData.records.map((row, idx) => {
                    const serial = (page - 1) * limit + idx + 1;
                    const isExpanded = Boolean(expandedRows[row._id]);
                    const initials = (row.name || 'Z')
                      .split(/[\s.]+/)
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((p) => p[0].toUpperCase())
                      .join('');

                    return (
                      <React.Fragment key={row._id}>
                        <tr className="hover:bg-[#1C1C1C]/70 transition-colors">
                          {visibleCols.sno && (
                            <td className="py-3 px-3 text-center text-[#A1A1AA] tabular-nums">{serial}</td>
                          )}
                          {visibleCols.name && (
                            <td className="py-3 px-3">
                              <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-full bg-[#1C1C1C] border border-[#292929] text-[#DBE11F] flex items-center justify-center font-bold text-[11px] shrink-0">
                                  {initials}
                                </div>
                                <div className="min-w-0">
                                  <div className="text-white font-medium truncate flex items-center gap-1.5">
                                    <span>{row.name}</span>
                                    {row.isManuallyEdited && (
                                      <span className="px-1.5 py-0.2 rounded bg-[#DBE11F]/15 text-[#DBE11F] text-[9px] font-semibold">
                                        Edited
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[11px] text-[#A1A1AA] truncate">{row.department}</div>
                                </div>
                              </div>
                            </td>
                          )}
                          {visibleCols.empId && (
                            <td className="py-3 px-3 font-medium text-[#DBE11F] tabular-nums whitespace-nowrap">
                              {row.empId}
                            </td>
                          )}
                          {visibleCols.department && (
                            <td className="py-3 px-3 text-[#A1A1AA] whitespace-nowrap">{row.department}</td>
                          )}
                          {visibleCols.date && (
                            <td className="py-3 px-3 text-white tabular-nums whitespace-nowrap">{row.date}</td>
                          )}
                          {visibleCols.firstPunchIn && (
                            <td className="py-3 px-3 text-[#22C55E] font-medium tabular-nums whitespace-nowrap">
                              {row.firstPunchIn || '—'}
                            </td>
                          )}
                          {visibleCols.lastPunchOut && (
                            <td className="py-3 px-3 text-white tabular-nums whitespace-nowrap">
                              {row.lastPunchOut || '—'}
                            </td>
                          )}
                          {visibleCols.sessions && (
                            <td className="py-3 px-3">
                              {row.sessionCount > 0 ? (
                                <button
                                  onClick={() =>
                                    setExpandedRows((p) => ({ ...p, [row._id]: !p[row._id] }))
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#1C1C1C] hover:bg-[#292929] border border-[#292929] text-[#DBE11F] font-medium cursor-pointer"
                                >
                                  {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                                  <span>{row.sessionCount}</span>
                                </button>
                              ) : (
                                <span className="text-[#A1A1AA]">0</span>
                              )}
                            </td>
                          )}
                          {visibleCols.breakDuration && (
                            <td className="py-3 px-3 text-[#A1A1AA] tabular-nums whitespace-nowrap">
                              {row.breakDurationStr}
                            </td>
                          )}
                          {visibleCols.totalWorked && (
                            <td className="py-3 px-3 text-white font-semibold tabular-nums whitespace-nowrap">
                              {row.totalWorkedStr}
                            </td>
                          )}
                          {visibleCols.attendanceStatus && (
                            <td className="py-3 px-3">
                              <AttendanceStatusBadge status={row.attendanceStatus} />
                            </td>
                          )}
                          {visibleCols.liveSessionStatus && (
                            <td className="py-3 px-3">
                              <SessionStatusBadge status={row.liveSessionStatus} />
                            </td>
                          )}
                          {visibleCols.note && (
                            <td className="py-3 px-3 text-[#A1A1AA] max-w-[180px] truncate" title={row.note}>
                              {row.note || '—'}
                            </td>
                          )}
                          <td className="py-3 px-3 text-right sticky right-0 z-10 bg-[#151515] border-l border-[#292929] whitespace-nowrap no-print">
                            <div className="inline-flex items-center gap-1">
                              {isSuperAdmin && (
                                <button
                                  type="button"
                                  onClick={() => setEditRow(row)}
                                  title={row.isSynthetic ? 'Add manual attendance entry' : 'Edit punch-in, punch-out, status & statement'}
                                  className="p-1.5 rounded-lg bg-[#1C1C1C] hover:bg-[#292929] border border-[#292929] text-[#DBE11F] cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                onClick={() => setOpenMenuRowId(openMenuRowId === row._id ? null : row._id)}
                                className="p-1.5 rounded-lg text-[#A1A1AA] hover:text-white hover:bg-[#1C1C1C] cursor-pointer"
                                aria-label="Row actions"
                              >
                                <MoreVertical className="w-4 h-4" />
                              </button>
                            </div>

                            {openMenuRowId === row._id && (
                              <div
                                onMouseLeave={() => setOpenMenuRowId(null)}
                                className="absolute right-3 mt-1 w-48 bg-[#151515] border border-[#292929] rounded-xl shadow-2xl p-1 z-30 text-left"
                              >
                                <button
                                  onClick={() => {
                                    setDetailRow(row);
                                    setOpenMenuRowId(null);
                                  }}
                                  className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-white hover:bg-[#1C1C1C] cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5 text-[#DBE11F]" />
                                  <span>View Attendance Details</span>
                                </button>
                                <button
                                  onClick={() => {
                                    setSelectedEmpId(row.empId);
                                    setCurrentView('staff');
                                    setOpenMenuRowId(null);
                                  }}
                                  className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-white hover:bg-[#1C1C1C] cursor-pointer"
                                >
                                  <User className="w-3.5 h-3.5 text-[#A1A1AA]" />
                                  <span>View Employee Profile</span>
                                </button>
                                <button
                                  onClick={() => {
                                    setSelectedEmpId(row.empId);
                                    setCurrentView('individual');
                                    setOpenMenuRowId(null);
                                  }}
                                  className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-white hover:bg-[#1C1C1C] cursor-pointer"
                                >
                                  <FileBarChart2 className="w-3.5 h-3.5 text-[#A1A1AA]" />
                                  <span>Open Individual Report</span>
                                </button>
                                {isSuperAdmin && (
                                  <>
                                    <div className="my-1 border-t border-[#292929]" />
                                    <button
                                      onClick={() => {
                                        setEditRow(row);
                                        setOpenMenuRowId(null);
                                      }}
                                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-[#DBE11F] hover:bg-[#1C1C1C] cursor-pointer"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                      <span>{row.isSynthetic ? 'Add Manual Entry' : 'Edit Attendance'}</span>
                                    </button>
                                    {!row.isSynthetic && (
                                      <button
                                        onClick={() => {
                                          setHistoryRow(row);
                                          setOpenMenuRowId(null);
                                        }}
                                        className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-[#A1A1AA] hover:text-white hover:bg-[#1C1C1C] cursor-pointer"
                                      >
                                        <History className="w-3.5 h-3.5" />
                                        <span>View Edit History</span>
                                      </button>
                                    )}
                                  </>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>

                        {isExpanded && row.sessions.length > 0 && (
                          <tr className="bg-[#101010]">
                            <td colSpan={14} className="px-6 py-3">
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                                {row.sessions.map((s) => (
                                  <div
                                    key={s.sessionNumber}
                                    className="p-3 rounded-lg bg-[#151515] border border-[#292929] space-y-1"
                                  >
                                    <div className="flex items-center justify-between text-xs font-semibold">
                                      <span className="text-[#DBE11F]">Session #{s.sessionNumber}</span>
                                      <span className="text-white tabular-nums">{s.liveDurationStr}</span>
                                    </div>
                                    <div className="flex items-center justify-between text-xs tabular-nums text-[#A1A1AA]">
                                      <span className="text-[#22C55E]">In: {s.signInTimeStr || '—'}</span>
                                      <span>→</span>
                                      <span className={s.isOpen ? 'text-[#DBE11F]' : 'text-white'}>
                                        Out: {s.signOutTimeStr || (s.isOpen ? 'Working' : 'Missing')}
                                      </span>
                                    </div>
                                    {s.note && <div className="text-[11px] text-[#A1A1AA] italic">{s.note}</div>}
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

          {/* Pagination Footer */}
          <div className="px-4 py-3 bg-[#101010] border-t border-[#292929] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#A1A1AA] no-print">
            <div className="flex items-center gap-3">
              <span>
                Showing <strong className="text-white tabular-nums">{sheetData.records.length}</strong> of{' '}
                <strong className="text-white tabular-nums">{sheetData.totalCount}</strong> records
              </span>
              <select
                value={limit}
                onChange={(e) => {
                  setLimit(Number(e.target.value));
                  setPage(1);
                }}
                className="h-8 px-2 rounded bg-[#1C1C1C] border border-[#292929] text-white text-xs cursor-pointer"
              >
                {[10, 25, 50, 100].map((n) => (
                  <option key={n} value={n}>
                    {n} / page
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="h-8 px-2.5 rounded bg-[#1C1C1C] border border-[#292929] text-white disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2 tabular-nums text-white">
                Page {page} of {sheetData.totalPages}
              </span>
              <button
                disabled={page >= sheetData.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="h-8 px-2.5 rounded bg-[#1C1C1C] border border-[#292929] text-white disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Details Modal */}
      <Modal
        isOpen={Boolean(detailRow)}
        onClose={() => setDetailRow(null)}
        title="Attendance Details"
        subtitle={detailRow ? `${detailRow.name} (${detailRow.empId}) • ${detailRow.date}` : ''}
      >
        {detailRow && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-lg bg-[#101010] border border-[#292929]">
                <span className="text-[#A1A1AA] block mb-1">Attendance Status</span>
                <AttendanceStatusBadge status={detailRow.attendanceStatus} />
              </div>
              <div className="p-3 rounded-lg bg-[#101010] border border-[#292929]">
                <span className="text-[#A1A1AA] block mb-1">Live Session</span>
                <SessionStatusBadge status={detailRow.liveSessionStatus} />
              </div>
              <div className="p-3 rounded-lg bg-[#101010] border border-[#292929]">
                <span className="text-[#A1A1AA] block">First In / Last Out</span>
                <span className="text-white font-semibold tabular-nums">
                  {detailRow.firstPunchIn || '—'} → {detailRow.lastPunchOut || '—'}
                </span>
              </div>
              <div className="p-3 rounded-lg bg-[#101010] border border-[#292929]">
                <span className="text-[#A1A1AA] block">Worked / Break / OT</span>
                <span className="text-[#DBE11F] font-semibold tabular-nums">
                  {detailRow.totalWorkedStr} / {detailRow.breakDurationStr} / {detailRow.overtimeStr}
                </span>
              </div>
            </div>
            {detailRow.note && (
              <div className="p-3 rounded-lg bg-[#101010] border border-[#292929]">
                <span className="text-[#A1A1AA] block mb-1">WhatsApp / Admin Note</span>
                <p className="text-white">{detailRow.note}</p>
              </div>
            )}
            {isSuperAdmin && (
              <div className="flex justify-end pt-2 border-t border-[#292929]">
                <button
                  type="button"
                  onClick={() => {
                    const target = detailRow;
                    setDetailRow(null);
                    setEditRow(target);
                  }}
                  className="h-9 px-4 rounded-lg bg-[#DBE11F] hover:bg-[#c8ce1a] text-[#0B0B0B] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Edit Timings / Statement
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>

      <AttendanceEditModal
        isOpen={Boolean(editRow)}
        onClose={() => setEditRow(null)}
        record={editRow}
        onSaved={loadSheet}
      />

      <AttendanceEditHistoryModal
        isOpen={Boolean(historyRow)}
        onClose={() => setHistoryRow(null)}
        record={historyRow}
      />
    </div>
  );
}
