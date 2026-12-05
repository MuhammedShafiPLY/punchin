import React, { useState, useEffect, useCallback } from 'react';
import { ChevronLeft, ChevronRight, Download, Edit3 } from 'lucide-react';
import { api } from '../utils/api';
import { useAttendance } from '../context/AttendanceContext';
import { exportToCSV } from '../utils/csvExport';
import { SkeletonTable } from '../components/ui/Skeleton';
import Modal from '../components/ui/Modal';
import { AttendanceStatusBadge, SessionStatusBadge } from '../components/ui/StatusBadge';
import { AttendanceEditModal } from '../components/AttendanceEditModal';

const CODE_MAP = {
  Present: { code: 'P', cls: 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/30' },
  Late: { code: 'L', cls: 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/30' },
  Absent: { code: 'A', cls: 'bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/30' },
  Leave: { code: 'LV', cls: 'bg-sky-500/15 text-sky-400 border-sky-500/30' },
  'Half Day': { code: 'HD', cls: 'bg-orange-500/15 text-orange-400 border-orange-500/30' },
  Holiday: { code: 'H', cls: 'bg-[#DBE11F]/15 text-[#DBE11F] border-[#DBE11F]/30' },
  'Weekly Off': { code: 'WO', cls: 'bg-[#1C1C1C] text-[#A1A1AA] border-[#292929]' },
  Pending: { code: '•', cls: 'bg-[#151515] text-[#A1A1AA] border-[#292929]' },
};

export default function MonthlyMatrixView() {
  const { user, health, showToast } = useAttendance();
  const isSuperAdmin = user?.role === 'super_admin';

  const [month, setMonth] = useState(() => (health.today || new Date().toISOString().slice(0, 10)).slice(0, 7));
  const [department, setDepartment] = useState('all');
  const [matrix, setMatrix] = useState(null);
  const [loading, setLoading] = useState(true);

  const [selectedCell, setSelectedCell] = useState(null);
  const [editRecord, setEditRecord] = useState(null);

  const loadMatrix = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getMatrix({ month, department });
      setMatrix(res);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [month, department, showToast]);

  useEffect(() => {
    loadMatrix();
  }, [loadMatrix]);

  const shiftMonth = (delta) => {
    const [y, m] = month.split('-').map(Number);
    const d = new Date(Date.UTC(y, m - 1 + delta, 1));
    setMonth(d.toISOString().slice(0, 7));
  };

  const handleExportCSV = () => {
    if (!matrix?.rows?.length) {
      showToast('No monthly records to export.', 'warning');
      return;
    }
    const csvRows = matrix.rows.map((r) => {
      const obj = {
        'Emp ID': r.empId,
        Name: r.name,
        Department: r.department,
      };
      matrix.days.forEach((d) => {
        const cell = r.cells[d.date];
        obj[d.day] = (CODE_MAP[cell?.status] || CODE_MAP.Pending).code;
      });
      obj['Working Days'] = r.summary.totalWorkingDays;
      obj['Present'] = r.summary.presentDays;
      obj['Late'] = r.summary.lateDays;
      obj['Absent'] = r.summary.absentDays;
      obj['Leave'] = r.summary.leaveDays;
      obj['Half Day'] = r.summary.halfDays;
      obj['Total Hours'] = r.summary.totalWorkedHours;
      obj['Overtime Hours'] = r.summary.overtimeHours;
      return obj;
    });
    exportToCSV(`Zaynlo_Monthly_Matrix_${month}.csv`, csvRows);
    showToast(`Exported Monthly Matrix (${month}) to CSV.`, 'success');
  };

  const days = matrix?.days || [];
  const rows = matrix?.rows || [];
  const departments = Array.from(new Set(rows.map((r) => r.department).filter(Boolean)));

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-[#151515] border border-[#292929] rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => shiftMonth(-1)}
            className="h-9 px-2.5 rounded-lg bg-[#1C1C1C] hover:bg-[#292929] border border-[#292929] text-white cursor-pointer"
            title="Previous month"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <input
            type="month"
            value={month}
            onChange={(e) => e.target.value && setMonth(e.target.value)}
            className="h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-xs font-semibold text-white focus:outline-none focus:border-[#DBE11F]"
          />
          <button
            onClick={() => shiftMonth(1)}
            className="h-9 px-2.5 rounded-lg bg-[#1C1C1C] hover:bg-[#292929] border border-[#292929] text-white cursor-pointer"
            title="Next month"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <select
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            className="h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-xs text-white cursor-pointer"
          >
            <option value="all">All Departments</option>
            {departments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>

        <button
          onClick={handleExportCSV}
          className="h-9 px-3.5 rounded-lg bg-[#DBE11F] hover:bg-[#c8ce1a] text-[#0B0B0B] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export Matrix CSV</span>
        </button>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-2 text-[11px]">
        {Object.entries(CODE_MAP).map(([label, cfg]) => (
          <span key={label} className={`px-2 py-0.5 rounded border font-medium ${cfg.cls}`}>
            {cfg.code} = {label}
          </span>
        ))}
      </div>

      {/* Matrix Table */}
      {loading ? (
        <SkeletonTable rows={6} cols={14} />
      ) : (
        <div className="bg-[#151515] border border-[#292929] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[11px]">
              <thead className="bg-[#101010] border-b border-[#292929] text-[#A1A1AA]">
                <tr>
                  <th className="sticky left-0 z-20 bg-[#101010] py-2.5 px-3 border-r border-[#292929] min-w-[170px] font-semibold">
                    Employee
                  </th>
                  {days.map((d) => (
                    <th
                      key={d.date}
                      title={d.holidayName || d.weekday}
                      className={`py-2 px-1.5 text-center border-r border-[#292929] min-w-[34px] tabular-nums ${
                        d.isToday
                          ? 'bg-[#DBE11F]/20 text-[#DBE11F] font-bold'
                          : d.calendarType === 'Holiday'
                          ? 'bg-[#DBE11F]/10 text-[#DBE11F]'
                          : d.isWeekend
                          ? 'bg-[#1C1C1C]/70 text-[#A1A1AA]'
                          : ''
                      }`}
                    >
                      <div>{d.day}</div>
                      <div className="text-[9px] font-normal opacity-75">{d.weekday.slice(0, 2)}</div>
                    </th>
                  ))}
                  <th className="py-2 px-2 text-center border-r border-[#292929] bg-[#1C1C1C]">WD</th>
                  <th className="py-2 px-2 text-center border-r border-[#292929] bg-[#1C1C1C] text-[#22C55E]">P</th>
                  <th className="py-2 px-2 text-center border-r border-[#292929] bg-[#1C1C1C] text-[#F59E0B]">L</th>
                  <th className="py-2 px-2 text-center border-r border-[#292929] bg-[#1C1C1C] text-[#EF4444]">A</th>
                  <th className="py-2 px-2 text-center border-r border-[#292929] bg-[#1C1C1C] text-sky-400">LV</th>
                  <th className="py-2 px-2 text-center border-r border-[#292929] bg-[#1C1C1C] text-orange-400">HD</th>
                  <th className="py-2 px-2 text-center border-r border-[#292929] bg-[#1C1C1C] text-white">Hrs</th>
                  <th className="py-2 px-2 text-center bg-[#1C1C1C] text-[#DBE11F]">OT</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#292929]">
                {rows.map((r) => (
                  <tr key={r.empId} className="hover:bg-[#1C1C1C]/40">
                    <td className="sticky left-0 z-10 bg-[#151515] py-2 px-3 border-r border-[#292929]">
                      <div className="font-medium text-white truncate">{r.name}</div>
                      <div className="text-[10px] text-[#A1A1AA]">{r.empId}</div>
                    </td>
                    {days.map((d) => {
                      const cell = r.cells[d.date];
                      const cfg = CODE_MAP[cell?.status] || CODE_MAP.Pending;
                      return (
                        <td
                          key={d.date}
                          onClick={() => setSelectedCell(cell.record)}
                          className={`py-1.5 px-1 text-center border-r border-[#292929] cursor-pointer hover:bg-[#1C1C1C] ${
                            d.isToday ? 'bg-[#DBE11F]/5' : ''
                          }`}
                          title={`${r.name} (${d.date}): ${cell?.status} • ${cell?.totalWorkedStr}`}
                        >
                          <span className={`inline-block px-1 py-0.5 rounded border text-[10px] font-semibold ${cfg.cls}`}>
                            {cfg.code}
                          </span>
                        </td>
                      );
                    })}
                    <td className="py-2 px-2 text-center border-r border-[#292929] tabular-nums text-[#A1A1AA]">
                      {r.summary.totalWorkingDays}
                    </td>
                    <td className="py-2 px-2 text-center border-r border-[#292929] tabular-nums font-semibold text-[#22C55E]">
                      {r.summary.presentDays}
                    </td>
                    <td className="py-2 px-2 text-center border-r border-[#292929] tabular-nums font-semibold text-[#F59E0B]">
                      {r.summary.lateDays}
                    </td>
                    <td className="py-2 px-2 text-center border-r border-[#292929] tabular-nums font-semibold text-[#EF4444]">
                      {r.summary.absentDays}
                    </td>
                    <td className="py-2 px-2 text-center border-r border-[#292929] tabular-nums font-semibold text-sky-400">
                      {r.summary.leaveDays}
                    </td>
                    <td className="py-2 px-2 text-center border-r border-[#292929] tabular-nums font-semibold text-orange-400">
                      {r.summary.halfDays}
                    </td>
                    <td className="py-2 px-2 text-center border-r border-[#292929] tabular-nums font-semibold text-white whitespace-nowrap">
                      {r.summary.totalWorkedHours}h
                    </td>
                    <td className="py-2 px-2 text-center tabular-nums font-semibold text-[#DBE11F] whitespace-nowrap">
                      {r.summary.overtimeHours}h
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Cell Detail Modal */}
      <Modal
        isOpen={Boolean(selectedCell)}
        onClose={() => setSelectedCell(null)}
        title={selectedCell ? `${selectedCell.name} (${selectedCell.empId})` : ''}
        subtitle={selectedCell?.date}
      >
        {selectedCell && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <AttendanceStatusBadge status={selectedCell.attendanceStatus} />
              <SessionStatusBadge status={selectedCell.liveSessionStatus} />
            </div>
            <div className="grid grid-cols-3 gap-2 p-3 rounded-lg bg-[#101010] border border-[#292929] text-center">
              <div>
                <span className="text-[#A1A1AA] block">First In</span>
                <span className="text-[#22C55E] font-semibold tabular-nums">{selectedCell.firstPunchIn || '—'}</span>
              </div>
              <div>
                <span className="text-[#A1A1AA] block">Last Out</span>
                <span className="text-white font-semibold tabular-nums">{selectedCell.lastPunchOut || '—'}</span>
              </div>
              <div>
                <span className="text-[#A1A1AA] block">Worked</span>
                <span className="text-[#DBE11F] font-semibold tabular-nums">{selectedCell.totalWorkedStr}</span>
              </div>
            </div>
            {selectedCell.note && (
              <div className="p-3 rounded-lg bg-[#101010] border border-[#292929] text-[#A1A1AA]">
                Note: <span className="text-white">{selectedCell.note}</span>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2 border-t border-[#292929]">
              {isSuperAdmin && (
                <button
                  onClick={() => {
                    setEditRecord(selectedCell);
                    setSelectedCell(null);
                  }}
                  className="h-9 px-3.5 rounded-lg bg-[#DBE11F] text-[#0B0B0B] font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{selectedCell.isSynthetic ? 'Add Manual Entry' : 'Edit Attendance'}</span>
                </button>
              )}
              <button
                onClick={() => setSelectedCell(null)}
                className="h-9 px-3.5 rounded-lg bg-[#1C1C1C] text-white border border-[#292929] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>

      <AttendanceEditModal
        isOpen={Boolean(editRecord)}
        onClose={() => setEditRecord(null)}
        record={editRecord}
        onSaved={loadMatrix}
      />
    </div>
  );
}
