import React from 'react';
import { useAttendance } from '../context/AttendanceContext';

export default function Sidebar() {
  const { currentView, setCurrentView, dbStatus } = useAttendance();

  const menuItems = [
    { id: 'sheet', label: 'Attendance Sheet', icon: 'table_view' },
    { id: 'staff', label: 'Add Staff', icon: 'group_add' },
    { id: 'individual', label: 'Individual Data', icon: 'assignment_ind' },
  ];

  return (
    <aside className="fixed left-0 top-16 bottom-0 w-64 bg-surface-container-lowest shadow-[0_1px_8px_rgba(0,0,0,0.02)] z-40 hidden md:flex flex-col justify-between p-space-md border-r border-surface-container no-print">
      <div className="flex flex-col gap-space-md">
        <div className="px-space-sm pt-2">
          <span className="font-label-sm text-label-sm uppercase tracking-wider text-outline">
            Admin Workspace
          </span>
        </div>

        <nav className="flex flex-col gap-1.5">
          {menuItems.map((item) => {
            const isActive = currentView === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setCurrentView(item.id)}
                className={`flex items-center gap-space-sm px-space-md py-2.5 rounded-lg font-label-md text-label-md transition-all text-left cursor-pointer ${
                  isActive
                    ? 'bg-primary-container text-on-primary shadow-sm font-semibold'
                    : 'text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
                }`}
              >
                <span
                  className={`material-symbols-outlined text-xl ${
                    isActive ? 'text-on-primary' : 'text-primary'
                  }`}
                >
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* MongoDB Atlas & WhatsApp Sync Card */}
      <div className="p-space-sm bg-surface-container-low rounded-xl flex flex-col gap-2 border border-surface-container">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-space-xs">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                dbStatus.connected ? 'bg-secondary animate-pulse' : 'bg-error'
              }`}
            ></span>
            <span className="font-label-sm text-label-sm text-on-surface font-semibold">
              {dbStatus.connected
                ? 'MongoDB Atlas Live'
                : dbStatus.apiReachable
                ? 'DB Not Connected'
                : 'API Server Offline'}
            </span>
          </div>
        </div>
        <div className="text-[11px] text-on-surface-variant flex items-center justify-between">
          <span>WhatsApp Sync</span>
          <span className="font-semibold text-primary">{dbStatus.lastSyncedAt || 'Pending'}</span>
        </div>
      </div>
    </aside>
  );
}
