import React from 'react';
import {
  LayoutDashboard,
  Table2,
  CalendarDays,
  Users,
  FileBarChart2,
  ShieldCheck,
  CalendarOff,
  CalendarHeart,
  FileCheck2,
  History,
  Settings,
  LogOut,
  UserCircle,
  KeyRound,
  X,
} from 'lucide-react';
import { useAttendance } from '../context/AttendanceContext';

export const VIEW_META = {
  dashboard: { title: 'Dashboard', breadcrumb: 'Overview' },
  sheet: { title: 'Attendance Sheet', breadcrumb: 'Daily Operations' },
  monthly: { title: 'Monthly Attendance', breadcrumb: 'Matrix Register' },
  staff: { title: 'Staff Management', breadcrumb: 'Directory' },
  individual: { title: 'Individual Reports', breadcrumb: 'Employee Analytics' },
  managers: { title: 'Manager Management', breadcrumb: 'Admin Only' },
  leaves: { title: 'Leave Management', breadcrumb: 'Time Off' },
  holidays: { title: 'Holidays', breadcrumb: 'Calendar Policy' },
  corrections: { title: 'Correction Requests', breadcrumb: 'Admin Review' },
  logs: { title: 'Activity Logs', breadcrumb: 'Audit Trail' },
  settings: { title: 'Settings', breadcrumb: 'Company Policy' },
  'staff-dashboard': { title: 'My Dashboard', breadcrumb: 'Staff Portal' },
  'staff-attendance': { title: 'My Attendance', breadcrumb: 'Daily Logs' },
  'staff-monthly': { title: 'Monthly Report', breadcrumb: 'Calendar' },
  'staff-leaves': { title: 'Leave Requests', breadcrumb: 'Time Off' },
  'staff-corrections': { title: 'Attendance Corrections', breadcrumb: 'Requests' },
  'staff-profile': { title: 'My Profile', breadcrumb: 'Account' },
};

export default function Sidebar({ collapsed, mobileOpen, onCloseMobile }) {
  const { user, currentView, setCurrentView, logout, pendingNotifications, setIsChangePasswordOpen } =
    useAttendance();

  const role = user?.role || 'staff';

  let items = [];
  if (role === 'super_admin') {
    items = [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'sheet', label: 'Attendance Sheet', icon: Table2 },
      { id: 'monthly', label: 'Monthly Attendance', icon: CalendarDays },
      { id: 'staff', label: 'Staff Management', icon: Users },
      { id: 'individual', label: 'Individual Reports', icon: FileBarChart2 },
      { id: 'managers', label: 'Manager Management', icon: ShieldCheck, badge: 'Admin' },
      {
        id: 'leaves',
        label: 'Leave Management',
        icon: CalendarOff,
        count: pendingNotifications.leaves,
      },
      { id: 'holidays', label: 'Holidays', icon: CalendarHeart },
      {
        id: 'corrections',
        label: 'Correction Requests',
        icon: FileCheck2,
        count: pendingNotifications.corrections,
      },
      { id: 'logs', label: 'Activity Logs', icon: History },
      { id: 'settings', label: 'Settings', icon: Settings },
    ];
  } else if (role === 'manager') {
    items = [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'sheet', label: 'Attendance Sheet', icon: Table2 },
      { id: 'monthly', label: 'Monthly Attendance', icon: CalendarDays },
      { id: 'staff', label: 'Staff Management', icon: Users },
      { id: 'individual', label: 'Individual Reports', icon: FileBarChart2 },
      {
        id: 'leaves',
        label: 'Leave Management',
        icon: CalendarOff,
        count: pendingNotifications.leaves,
      },
      { id: 'holidays', label: 'Holidays', icon: CalendarHeart },
    ];
  } else {
    items = [
      { id: 'staff-dashboard', label: 'My Dashboard', icon: LayoutDashboard },
      { id: 'staff-attendance', label: 'My Attendance', icon: Table2 },
      { id: 'staff-monthly', label: 'Monthly Report', icon: CalendarDays },
      { id: 'staff-leaves', label: 'Leave Requests', icon: CalendarOff },
      { id: 'staff-corrections', label: 'Correction Requests', icon: FileCheck2 },
      { id: 'staff-profile', label: 'My Profile', icon: UserCircle },
      { id: 'change-password-trigger', label: 'Change Password', icon: KeyRound },
    ];
  }

  const handleSelect = (id) => {
    if (id === 'change-password-trigger') {
      setIsChangePasswordOpen(true);
    } else {
      setCurrentView(id);
    }
    onCloseMobile?.();
  };

  const renderNavContent = (isCompact) => (
    <div className="flex flex-col h-full justify-between p-3">
      <div className="space-y-4">
        {/* Brand Logo */}
        <div className={`flex items-center ${isCompact ? 'justify-center' : 'justify-between px-2'} min-h-12 py-1`}>
          <div className="flex items-center gap-2.5 min-w-0">
            {isCompact ? (
              <img
                src="/zaynlo-icon.png"
                alt="Zaynlo"
                className="w-8 h-8 object-contain shrink-0"
              />
            ) : (
              <div className="flex flex-col min-w-0 gap-0.5">
                <img
                  src="/zaynlo-logo.png"
                  alt="Zaynlo"
                  className="h-6 w-auto max-w-[130px] object-contain object-left"
                />
                <span className="text-[10px] text-[#A1A1AA] uppercase tracking-wider truncate">
                  Attendance • {role === 'super_admin' ? 'Super Admin' : role === 'manager' ? 'Manager' : 'Staff Portal'}
                </span>
              </div>
            )}
          </div>
          {mobileOpen && (
            <button
              onClick={onCloseMobile}
              className="md:hidden p-1.5 rounded-lg text-[#A1A1AA] hover:text-white hover:bg-[#1C1C1C]"
              aria-label="Close navigation drawer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Navigation Links */}
        <nav className="space-y-1">
          {items.map((item) => {
            const Icon = item.icon;
            const active = currentView === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleSelect(item.id)}
                title={isCompact ? item.label : undefined}
                className={`w-full flex items-center ${
                  isCompact ? 'justify-center px-2' : 'justify-between px-3'
                } h-10 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#DBE11F] text-[#0B0B0B] font-semibold'
                    : 'text-[#A1A1AA] hover:text-white hover:bg-[#1C1C1C]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  {!isCompact && <span className="truncate">{item.label}</span>}
                </div>
                {!isCompact && item.count > 0 && (
                  <span
                    className={`px-1.5 py-0.5 text-[10px] font-bold rounded-full tabular-nums ${
                      active ? 'bg-[#0B0B0B] text-[#DBE11F]' : 'bg-[#DBE11F] text-[#0B0B0B]'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Logout */}
      <div className="pt-3 border-t border-[#292929]">
        <button
          onClick={logout}
          title={isCompact ? 'Logout' : undefined}
          className={`w-full flex items-center ${
            isCompact ? 'justify-center px-2' : 'gap-2.5 px-3'
          } h-10 rounded-lg text-sm font-medium text-[#A1A1AA] hover:text-[#EF4444] hover:bg-[#EF4444]/10 transition-colors cursor-pointer`}
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {!isCompact && <span>Logout</span>}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar (sticky in flex flow so main content is never clipped) */}
      <aside
        className={`hidden md:flex md:sticky md:top-0 md:h-screen shrink-0 z-40 bg-[#101010] border-r border-[#292929] flex-col transition-all duration-200 no-print overflow-y-auto ${
          collapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        {renderNavContent(collapsed)}
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex no-print"
          onClick={onCloseMobile}
        >
          <aside
            className="w-64 bg-[#101010] border-r border-[#292929] h-full overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {renderNavContent(false)}
          </aside>
        </div>
      )}
    </>
  );
}
