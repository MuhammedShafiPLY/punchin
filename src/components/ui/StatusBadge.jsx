import React from 'react';

const ATTENDANCE_STYLES = {
  Present: 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/30',
  Late: 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/30',
  Absent: 'bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/30',
  Leave: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
  'Half Day': 'bg-orange-500/15 text-orange-400 border-orange-500/30',
  Holiday: 'bg-[#DBE11F]/15 text-[#DBE11F] border-[#DBE11F]/30',
  'Weekly Off': 'bg-[#1C1C1C] text-[#A1A1AA] border-[#292929]',
  Pending: 'bg-[#1C1C1C] text-[#A1A1AA] border-[#292929]',
};

const SESSION_STYLES = {
  Working: 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/30',
  'On Break': 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/30',
  Completed: 'bg-[#1C1C1C] text-white border-[#292929]',
  'Missing Punch-Out': 'bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/30',
  'Not Started': 'bg-[#1C1C1C] text-[#A1A1AA] border-[#292929]',
};

export function AttendanceStatusBadge({ status }) {
  const cls = ATTENDANCE_STYLES[status] || ATTENDANCE_STYLES.Pending;
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap ${cls}`}>
      <span className="w-1.5 h-1.5 rounded-full bg-current"></span>
      {status}
    </span>
  );
}

export function SessionStatusBadge({ status }) {
  const cls = SESSION_STYLES[status] || SESSION_STYLES['Not Started'];
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap ${cls}`}>
      {status === 'Working' && <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E] animate-pulse"></span>}
      {status}
    </span>
  );
}
