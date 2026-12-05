import React from 'react';
import { Calendar, RotateCcw } from 'lucide-react';
import { useAttendance } from '../context/AttendanceContext';

export default function PeriodFilterBar({ showPresetSelector = true }) {
  const { periodFilter, setPeriodFilter, resetPeriodFilters } = useAttendance();

  const update = (patch) => setPeriodFilter((prev) => ({ ...prev, ...patch }));

  return (
    <div className="bg-[#151515] border border-[#292929] rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 no-print">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-2 text-xs text-[#A1A1AA] pr-1">
          <Calendar className="w-4 h-4 text-[#DBE11F]" />
          <span className="font-medium text-white">Period:</span>
        </div>

        {showPresetSelector && (
          <select
            value={periodFilter.datePreset}
            onChange={(e) => update({ datePreset: e.target.value })}
            className="h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-xs font-medium text-white focus:outline-none focus:border-[#DBE11F] cursor-pointer"
          >
            <option value="today">Today</option>
            <option value="yesterday">Yesterday</option>
            <option value="this_week">This Week</option>
            <option value="last_week">Last Week</option>
            <option value="this_month">This Month</option>
            <option value="last_month">Last Month</option>
            <option value="specific">Specific Date</option>
            <option value="custom">Custom Date Range</option>
            <option value="month">Select Month</option>
            <option value="year">Select Year</option>
            <option value="all">All Recorded Dates</option>
          </select>
        )}

        {periodFilter.datePreset === 'specific' && (
          <input
            type="date"
            value={periodFilter.date}
            onChange={(e) => update({ date: e.target.value })}
            className="h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-xs text-white focus:outline-none focus:border-[#DBE11F]"
          />
        )}

        {periodFilter.datePreset === 'custom' && (
          <div className="flex items-center gap-1.5">
            <input
              type="date"
              value={periodFilter.startDate}
              onChange={(e) => update({ startDate: e.target.value })}
              className="h-9 px-2.5 rounded-lg bg-[#1C1C1C] border border-[#292929] text-xs text-white focus:outline-none focus:border-[#DBE11F]"
            />
            <span className="text-xs text-[#A1A1AA]">to</span>
            <input
              type="date"
              value={periodFilter.endDate}
              onChange={(e) => update({ endDate: e.target.value })}
              className="h-9 px-2.5 rounded-lg bg-[#1C1C1C] border border-[#292929] text-xs text-white focus:outline-none focus:border-[#DBE11F]"
            />
          </div>
        )}

        {periodFilter.datePreset === 'month' && (
          <input
            type="month"
            value={periodFilter.month}
            onChange={(e) => update({ month: e.target.value })}
            className="h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-xs text-white focus:outline-none focus:border-[#DBE11F]"
          />
        )}

        {periodFilter.datePreset === 'year' && (
          <select
            value={periodFilter.year}
            onChange={(e) => update({ year: e.target.value })}
            className="h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-xs text-white focus:outline-none focus:border-[#DBE11F]"
          >
            {[2024, 2025, 2026, 2027].map((yr) => (
              <option key={yr} value={String(yr)}>
                {yr}
              </option>
            ))}
          </select>
        )}
      </div>

      <button
        type="button"
        onClick={resetPeriodFilters}
        className="h-9 px-3 rounded-lg bg-[#1C1C1C] hover:bg-[#292929] border border-[#292929] text-xs font-medium text-[#A1A1AA] hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer"
      >
        <RotateCcw className="w-3.5 h-3.5" />
        <span>Reset Filters</span>
      </button>
    </div>
  );
}
