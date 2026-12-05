import React from 'react';
import {
  LayoutDashboard,
  Table2,
  CalendarDays,
  Users,
  CalendarOff,
  FileCheck2,
  Menu,
} from 'lucide-react';
import { useAttendance } from '../context/AttendanceContext';

export default function MobileBottomNav({ onOpenMore }) {
  const { user, currentView, setCurrentView, pendingNotifications } = useAttendance();
  const role = user?.role || 'staff';

  const tabs =
    role === 'staff'
      ? [
          { id: 'staff-dashboard', label: 'Home', icon: LayoutDashboard },
          { id: 'staff-attendance', label: 'History', icon: Table2 },
          { id: 'staff-monthly', label: 'Calendar', icon: CalendarDays },
          { id: 'staff-leaves', label: 'Leaves', icon: CalendarOff },
          { id: 'staff-corrections', label: 'Appeals', icon: FileCheck2 },
        ]
      : [
          { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
          { id: 'sheet', label: 'Sheet', icon: Table2 },
          { id: 'monthly', label: 'Matrix', icon: CalendarDays },
          { id: 'staff', label: 'Staff', icon: Users },
          {
            id: '__more__',
            label: 'More',
            icon: Menu,
            badge:
              (pendingNotifications?.leaves || 0) +
              (pendingNotifications?.corrections || 0),
          },
        ];

  return (
    <nav
      aria-label="Mobile quick navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#101010]/95 backdrop-blur-md border-t border-[#292929] px-1.5 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] no-print"
    >
      <div className="grid grid-cols-5 gap-1">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = tab.id !== '__more__' && currentView === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                if (tab.id === '__more__') {
                  onOpenMore?.();
                } else {
                  setCurrentView(tab.id);
                }
              }}
              className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-lg text-[10px] font-medium transition-colors cursor-pointer ${
                active
                  ? 'text-[#0B0B0B] bg-[#DBE11F] font-semibold'
                  : 'text-[#A1A1AA] hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate max-w-full">{tab.label}</span>
              {tab.badge > 0 && (
                <span className="absolute top-1 right-2.5 w-4 h-4 rounded-full bg-[#DBE11F] text-[#0B0B0B] text-[9px] font-bold flex items-center justify-center tabular-nums">
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
