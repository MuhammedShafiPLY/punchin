import React, { useState, useEffect, useCallback } from 'react';
import {
  Users,
  UserCheck,
  Activity,
  ClockAlert,
  UserX,
  CalendarOff,
  CheckCircle2,
  Timer,
  ArrowRight,
  AlertCircle,
} from 'lucide-react';
import { api } from '../utils/api';
import { useAttendance } from '../context/AttendanceContext';
import PeriodFilterBar from '../components/PeriodFilterBar';
import { SkeletonCard } from '../components/ui/Skeleton';
import { AttendanceStatusBadge, SessionStatusBadge } from '../components/ui/StatusBadge';

export default function DashboardView() {
  const { periodFilter, setCurrentView, setSelectedEmpId } = useAttendance();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getDashboard(periodFilter);
      setData(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [periodFilter]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const kpis = data?.todayKpis || {};
  const todayCards = [
    { label: 'Total Active Staff', value: kpis.totalActiveStaff ?? 0, sub: 'Enrolled Roster', icon: Users, accent: 'text-[#DBE11F]' },
    { label: 'Present Today', value: kpis.presentToday ?? 0, sub: `Today • ${data?.todayDate || ''}`, icon: UserCheck, accent: 'text-[#22C55E]' },
    { label: 'Currently Working', value: kpis.currentlyWorking ?? 0, sub: 'Live Open Sessions', icon: Activity, accent: 'text-[#22C55E]' },
    { label: 'Late Arrivals Today', value: kpis.lateArrivalsToday ?? 0, sub: `Today • ${data?.todayDate || ''}`, icon: ClockAlert, accent: 'text-[#F59E0B]' },
    { label: 'Absent Today', value: kpis.absentToday ?? 0, sub: `Today • ${data?.todayDate || ''}`, icon: UserX, accent: 'text-[#EF4444]' },
    { label: 'On Leave Today', value: kpis.onLeaveToday ?? 0, sub: 'Approved Leave', icon: CalendarOff, accent: 'text-sky-400' },
    { label: 'Completed Sessions', value: kpis.completedWorkSessions ?? 0, sub: `Today • ${data?.todayDate || ''}`, icon: CheckCircle2, accent: 'text-[#DBE11F]' },
    { label: 'Avg Worked Hours', value: `${kpis.avgWorkedHoursToday ?? 0}h`, sub: `Today • ${data?.todayDate || ''}`, icon: Timer, accent: 'text-white' },
  ];

  const weekly = data?.weeklyOverview || [];
  const maxWeekly = Math.max(1, ...weekly.map((w) => w.present + w.late + w.absent + w.leave));
  const empHours = data?.employeeWorkingHours || [];
  const maxEmpHours = Math.max(1, ...empHours.map((e) => e.totalHours));

  return (
    <div className="space-y-6">
      {/* Shared Period Filter */}
      <PeriodFilterBar />

      {error && (
        <div className="p-4 rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/30 flex items-center justify-between text-xs text-[#EF4444]">
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4" />
            {error}
          </span>
          <button
            onClick={loadDashboard}
            className="px-3 py-1 rounded bg-[#1C1C1C] text-white border border-[#292929] cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* 8 Today KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {loading
          ? Array.from({ length: 8 }).map((_, i) => <SkeletonCard key={i} />)
          : todayCards.map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.label}
                  className="bg-[#151515] border border-[#292929] rounded-xl p-4 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#A1A1AA]">{card.label}</span>
                    <div className="w-8 h-8 rounded-lg bg-[#1C1C1C] border border-[#292929] flex items-center justify-center">
                      <Icon className={`w-4 h-4 ${card.accent}`} />
                    </div>
                  </div>
                  <div>
                    <div className="text-2xl font-bold text-white tabular-nums">{card.value}</div>
                    <div className="text-[11px] text-[#A1A1AA] mt-0.5">{card.sub}</div>
                  </div>
                </div>
              );
            })}
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Weekly Attendance Overview */}
        <div className="lg:col-span-7 min-w-0 bg-[#151515] border border-[#292929] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-white">Weekly Attendance Overview</h2>
              <p className="text-xs text-[#A1A1AA]">
                7-day breakdown ending {data?.reportingPeriod?.endDate || data?.todayDate}
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-[#A1A1AA]">
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#22C55E]"></span>Present</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#F59E0B]"></span>Late</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#EF4444]"></span>Absent</span>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-3 pt-2 items-end h-44">
            {weekly.map((day) => {
              const pH = Math.round((day.present / maxWeekly) * 100);
              const lH = Math.round((day.late / maxWeekly) * 100);
              const aH = Math.round((day.absent / maxWeekly) * 100);
              return (
                <div key={day.date} className="flex flex-col items-center gap-2 h-full justify-end">
                  <div className="w-full max-w-[34px] h-32 bg-[#1C1C1C] rounded-lg overflow-hidden flex flex-col-reverse p-0.5 gap-0.5">
                    {day.present > 0 && (
                      <div style={{ height: `${pH}%` }} className="w-full bg-[#22C55E] rounded-sm" title={`Present: ${day.present}`} />
                    )}
                    {day.late > 0 && (
                      <div style={{ height: `${lH}%` }} className="w-full bg-[#F59E0B] rounded-sm" title={`Late: ${day.late}`} />
                    )}
                    {day.absent > 0 && (
                      <div style={{ height: `${aH}%` }} className="w-full bg-[#EF4444] rounded-sm" title={`Absent: ${day.absent}`} />
                    )}
                  </div>
                  <div className="text-center">
                    <div className="text-xs font-medium text-white">{day.label}</div>
                    <div className="text-[10px] text-[#A1A1AA] tabular-nums">{day.date.slice(5)}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Employee Working Hours */}
        <div className="lg:col-span-5 min-w-0 bg-[#151515] border border-[#292929] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-white">Employee Working Hours</h2>
              <p className="text-xs text-[#A1A1AA]">Period: {data?.reportingPeriod?.label || 'Today'}</p>
            </div>
            <button
              onClick={() => setCurrentView('monthly')}
              className="text-xs text-[#DBE11F] hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>Matrix</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          {empHours.length === 0 ? (
            <div className="h-36 flex items-center justify-center text-xs text-[#A1A1AA]">
              No logged working hours in selected period.
            </div>
          ) : (
            <div className="space-y-3 max-h-44 overflow-y-auto pr-1">
              {empHours.slice(0, 6).map((emp) => {
                const pct = Math.max(6, Math.round((emp.totalHours / maxEmpHours) * 100));
                return (
                  <div key={emp.empId} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-white font-medium truncate">{emp.name}</span>
                      <span className="text-[#DBE11F] font-semibold tabular-nums">{emp.totalHours}h</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-[#1C1C1C] overflow-hidden">
                      <div style={{ width: `${pct}%` }} className="h-full bg-[#DBE11F] rounded-full" />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Grid: Late Arrival Summary + Recent Attendance Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 min-w-0 bg-[#151515] border border-[#292929] rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-white">
            Late Arrival Summary — {data?.reportingPeriod?.label || 'Today'}
          </h2>
          {(data?.lateArrivalSummary || []).length === 0 ? (
            <p className="text-xs text-[#A1A1AA] py-6 text-center">No late arrivals in this reporting period.</p>
          ) : (
            <div className="divide-y divide-[#292929]">
              {data.lateArrivalSummary.map((item, idx) => (
                <div key={idx} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="text-white font-medium truncate">{item.name}</div>
                    <div className="text-[#A1A1AA] truncate">
                      {item.date} • {item.note || 'Late arrival'}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-[#F59E0B]/15 text-[#F59E0B] font-semibold tabular-nums shrink-0">
                    {item.firstPunchIn || 'Late'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-7 min-w-0 bg-[#151515] border border-[#292929] rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">Recent Attendance Activity</h2>
            <button
              onClick={() => setCurrentView('sheet')}
              className="text-xs text-[#DBE11F] hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>Open Full Sheet</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="text-[#A1A1AA] border-b border-[#292929]">
                  <th className="py-2 pr-3 font-medium">Employee</th>
                  <th className="py-2 px-3 font-medium">Date</th>
                  <th className="py-2 px-3 font-medium">In / Out</th>
                  <th className="py-2 px-3 font-medium">Attendance</th>
                  <th className="py-2 pl-3 font-medium text-right">Session</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#292929]">
                {(data?.recentActivity || []).map((row) => (
                  <tr key={row._id} className="hover:bg-[#1C1C1C]/60">
                    <td className="py-2.5 pr-3">
                      <button
                        onClick={() => {
                          setSelectedEmpId(row.empId);
                          setCurrentView('individual');
                        }}
                        className="text-white font-medium hover:text-[#DBE11F] text-left cursor-pointer"
                      >
                        {row.name}
                      </button>
                    </td>
                    <td className="py-2.5 px-3 text-[#A1A1AA] tabular-nums">{row.date}</td>
                    <td className="py-2.5 px-3 text-white tabular-nums">
                      {row.firstPunchIn || '—'} → {row.lastPunchOut || '—'}
                    </td>
                    <td className="py-2.5 px-3">
                      <AttendanceStatusBadge status={row.attendanceStatus} />
                    </td>
                    <td className="py-2.5 pl-3 text-right">
                      <SessionStatusBadge status={row.liveSessionStatus} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
