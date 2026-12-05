import React, { useState, useEffect } from 'react';
import { useAttendance } from '../context/AttendanceContext';

export default function Header() {
  const {
    currentView,
    setCurrentView,
    logout,
    dbStatus,
    isSyncing,
    syncFromServer,
    selectedDate,
    selectedMonth,
  } = useAttendance();
  const [timeStr, setTimeStr] = useState('');
  const [dateStr, setDateStr] = useState('');

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setTimeStr(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      setDateStr(now.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }));
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  const navItems = [
    { id: 'sheet', label: 'Attendance Sheet' },
    { id: 'staff', label: 'Add Staff' },
    { id: 'individual', label: 'Individual Data' },
  ];

  return (
    <header className="fixed top-0 left-0 right-0 h-16 z-50 bg-surface-container-lowest/95 backdrop-blur-xl shadow-[0_1px_8px_rgba(0,0,0,0.04)] border-b border-surface-container no-print">
      <div className="h-16 w-full px-4 sm:px-gutter flex items-center justify-between gap-2 sm:gap-space-md">
        <div className="flex items-center gap-space-sm sm:gap-space-lg">
          <button
            onClick={() => setCurrentView('sheet')}
            className="flex items-center gap-space-xs sm:gap-space-sm hover:opacity-90 transition-opacity text-left cursor-pointer"
          >
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-primary-container text-on-primary flex items-center justify-center shadow-sm">
              <span className="material-symbols-outlined text-xl sm:text-2xl">fact_check</span>
            </div>
            <div className="flex flex-col">
              <span className="font-headline-md text-base sm:text-headline-md tracking-tight text-on-surface">
                Zaynlo <span className="text-primary font-bold">Attendance</span>
              </span>
            </div>
          </button>

          <nav className="hidden xl:flex items-center gap-space-xs p-1 bg-surface-container-low rounded-lg">
            {navItems.map((item) => {
              const isActive = currentView === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setCurrentView(item.id)}
                  className={`px-space-md py-1.5 rounded font-label-md text-label-md transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-primary-container text-on-primary font-semibold shadow-sm'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-space-md">
          <button
            onClick={() => syncFromServer(selectedDate, selectedMonth, false)}
            disabled={isSyncing}
            title={
              dbStatus.connected
                ? `Connected to MongoDB Atlas (${dbStatus.database}) • Click to refresh`
                : dbStatus.error || 'Not Connected • Click to retry MongoDB connection'
            }
            className={`hidden sm:flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
              dbStatus.connected
                ? 'bg-secondary-container/70 text-on-secondary-container border-secondary/30 hover:bg-secondary-container'
                : 'bg-error-container/70 text-on-error-container border-error/30 hover:bg-error-container'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                dbStatus.connected ? 'bg-secondary animate-pulse' : 'bg-error'
              }`}
            ></span>
            <span>
              {dbStatus.connected
                ? 'MongoDB Atlas Live'
                : dbStatus.apiReachable
                ? 'DB Not Connected'
                : 'Server Offline'}
            </span>
            <span className={`material-symbols-outlined text-sm ${isSyncing ? 'animate-spin' : ''}`}>
              sync
            </span>
          </button>

          <div className="hidden lg:flex items-center gap-space-xs px-space-md py-1 bg-surface-container-low rounded-lg text-on-surface-variant">
            <span className="material-symbols-outlined text-sm text-primary">schedule</span>
            <span className="font-numeric-data text-numeric-data font-semibold text-on-surface">{timeStr}</span>
            <span className="text-outline-variant">•</span>
            <span className="font-body-sm text-body-sm">{dateStr}</span>
          </div>

          <div className="flex items-center gap-space-sm pl-space-sm">
            <div className="flex items-center gap-space-xs">
              <div className="w-8 h-8 rounded-full bg-primary-container text-on-primary flex items-center justify-center font-bold text-xs shadow-sm">
                ZA
              </div>
              <div className="hidden sm:flex flex-col text-left">
                <span className="font-label-md text-label-md leading-none text-on-surface">Zaynlo Admin</span>
                <span className="font-label-sm text-label-sm leading-tight text-on-surface-variant">
                  Admin Panel
                </span>
              </div>
            </div>
            <button
              onClick={logout}
              title="Sign Out"
              className="inline-flex items-center gap-1 ml-space-xs px-2.5 py-1.5 rounded-lg text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface font-label-md text-label-md transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-base">logout</span>
              <span className="hidden lg:inline">Logout</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
