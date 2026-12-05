import React from 'react';
import { useAttendance } from '../context/AttendanceContext';

export default function MobileNav() {
  const { currentView, setCurrentView } = useAttendance();

  const navItems = [
    { id: 'sheet', label: 'Sheet', icon: 'table_view' },
    { id: 'staff', label: 'Add Staff', icon: 'group_add' },
    { id: 'individual', label: 'Individual', icon: 'assignment_ind' },
  ];

  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-surface-container-lowest/95 backdrop-blur-xl border-t border-surface-container shadow-[0_-2px_10px_rgba(0,0,0,0.05)] px-2 py-1.5 flex items-center justify-around no-print">
      {navItems.map((item) => {
        const isActive = currentView === item.id;
        return (
          <button
            key={item.id}
            onClick={() => setCurrentView(item.id)}
            className={`flex flex-col items-center justify-center py-1.5 px-3 rounded-xl transition-all cursor-pointer min-w-[76px] ${
              isActive
                ? 'text-primary font-bold bg-primary-fixed/50 scale-105'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <span
              className={`material-symbols-outlined text-2xl ${
                isActive ? 'text-primary' : 'text-on-surface-variant'
              }`}
              style={isActive ? { fontVariationSettings: "'FILL' 1" } : {}}
            >
              {item.icon}
            </span>
            <span className="text-[11px] leading-tight mt-0.5 tracking-tight font-medium">
              {item.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
