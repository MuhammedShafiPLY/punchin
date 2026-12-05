import React, { useState, useEffect, useRef } from 'react';
import {
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Bell,
  Database,
  MessageSquare,
  RefreshCw,
  ChevronDown,
  KeyRound,
  LogOut,
  Clock,
} from 'lucide-react';
import { useAttendance } from '../context/AttendanceContext';
import { VIEW_META } from './Sidebar';

export default function Header({ collapsed, onToggleCollapse, onOpenMobile }) {
  const {
    user,
    health,
    currentView,
    setCurrentView,
    pendingNotifications,
    triggerManualSync,
    setIsChangePasswordOpen,
    logout,
  } = useAttendance();

  const [nowText, setNowText] = useState({ date: '', time: '' });
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const notifRef = useRef(null);
  const profileRef = useRef(null);

  useEffect(() => {
    const tick = () => {
      const now = new Date();
      setNowText({
        date: now.toLocaleDateString('en-IN', {
          timeZone: 'Asia/Kolkata',
          weekday: 'short',
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        }),
        time: now.toLocaleTimeString('en-IN', {
          timeZone: 'Asia/Kolkata',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: true,
        }),
      });
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const onDocClick = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) setNotifOpen(false);
      if (profileRef.current && !profileRef.current.contains(e.target)) setProfileOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const meta = VIEW_META[currentView] || { title: 'Zaynlo Attendance', breadcrumb: 'Portal' };
  const totalAlerts = pendingNotifications.leaves + pendingNotifications.corrections;
  const roleLabel =
    user?.role === 'super_admin'
      ? 'Super Admin'
      : user?.role === 'manager'
      ? 'Manager'
      : 'Staff';

  const initials = (user?.name || 'Z')
    .split(/[\s.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');

  const handleSync = async () => {
    setSyncing(true);
    try {
      await triggerManualSync();
    } finally {
      setSyncing(false);
    }
  };

  const lastSyncLabel = health.lastSyncAt
    ? new Date(health.lastSyncAt).toLocaleTimeString('en-IN', {
        timeZone: 'Asia/Kolkata',
        hour: '2-digit',
        minute: '2-digit',
      })
    : 'Pending';

  return (
    <header
      className="sticky top-0 h-16 shrink-0 z-30 bg-[#101010]/95 backdrop-blur-md border-b border-[#292929] px-4 sm:px-6 flex items-center justify-between gap-4 transition-all duration-200 no-print"
    >
      {/* Left: Drawer / Collapse + Breadcrumb & Page Title */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onOpenMobile}
          className="md:hidden p-2 rounded-lg text-[#A1A1AA] hover:text-white hover:bg-[#1C1C1C] cursor-pointer"
          aria-label="Open menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <img
          src="/zaynlo-icon.png"
          alt="Zaynlo"
          className="md:hidden w-6 h-6 object-contain shrink-0"
        />

        <button
          onClick={onToggleCollapse}
          className="hidden md:flex p-2 rounded-lg text-[#A1A1AA] hover:text-white hover:bg-[#1C1C1C] cursor-pointer"
          aria-label="Toggle sidebar"
        >
          {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
        </button>

        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] text-[#A1A1AA]">
            <span>Zaynlo</span>
            <span>/</span>
            <span className="text-[#DBE11F] font-medium truncate">{meta.breadcrumb}</span>
          </div>
          <h1 className="text-base sm:text-lg font-semibold text-white leading-tight truncate">
            {meta.title}
          </h1>
        </div>
      </div>

      {/* Right: Live Clock, DB & WhatsApp Status, Sync Time, Notifications, Profile Dropdown */}
      <div className="flex items-center gap-2 sm:gap-3">
        {/* Live Date & Time */}
        <div className="hidden xl:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#151515] border border-[#292929] text-xs">
          <Clock className="w-3.5 h-3.5 text-[#DBE11F]" />
          <span className="text-white font-medium tabular-nums">{nowText.time}</span>
          <span className="text-[#292929]">|</span>
          <span className="text-[#A1A1AA]">{nowText.date}</span>
        </div>

        {/* MongoDB + WhatsApp Status */}
        <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#151515] border border-[#292929] text-xs">
          <span className="flex items-center gap-1.5" title="MongoDB Atlas status">
            <Database className={`w-3.5 h-3.5 ${health.connected ? 'text-[#22C55E]' : 'text-[#EF4444]'}`} />
            <span className={health.connected ? 'text-[#22C55E]' : 'text-[#EF4444]'}>
              {health.connected ? 'DB Live' : 'DB Offline'}
            </span>
          </span>
          <span className="text-[#292929]">•</span>
          <span className="flex items-center gap-1.5" title="WhatsApp automation status">
            <MessageSquare className={`w-3.5 h-3.5 ${health.connected ? 'text-[#DBE11F]' : 'text-[#A1A1AA]'}`} />
            <span className="text-[#A1A1AA]">
              WA: {health.whatsappStatus} ({lastSyncLabel})
            </span>
          </span>
          {user?.role === 'super_admin' && (
            <button
              onClick={handleSync}
              disabled={syncing}
              title="Manually synchronize WhatsApp attendance"
              className="ml-1 p-1 rounded hover:bg-[#1C1C1C] text-[#DBE11F] cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            </button>
          )}
        </div>

        {/* Notifications */}
        {user?.role !== 'staff' && (
          <div className="relative" ref={notifRef}>
            <button
              onClick={() => setNotifOpen((p) => !p)}
              aria-label="Notifications"
              className="relative p-2 rounded-lg bg-[#151515] border border-[#292929] text-[#A1A1AA] hover:text-white hover:bg-[#1C1C1C] cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {totalAlerts > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#DBE11F] text-[#0B0B0B] text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {totalAlerts}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-2 w-72 bg-[#151515] border border-[#292929] rounded-xl shadow-2xl p-3 space-y-2 z-50">
                <div className="text-xs font-semibold text-white pb-2 border-b border-[#292929]">
                  Pending Approvals
                </div>
                <button
                  onClick={() => {
                    setCurrentView('leaves');
                    setNotifOpen(false);
                  }}
                  className="w-full flex items-center justify-between p-2 rounded-lg hover:bg-[#1C1C1C] text-xs cursor-pointer"
                >
                  <span className="text-[#A1A1AA]">Leave Requests</span>
                  <span className="px-2 py-0.5 rounded-full bg-[#1C1C1C] text-[#DBE11F] font-semibold tabular-nums">
                    {pendingNotifications.leaves}
                  </span>
                </button>
                {user?.role === 'super_admin' && (
                  <button
                    onClick={() => {
                      setCurrentView('corrections');
                      setNotifOpen(false);
                    }}
                    className="w-full flex items-center justify-between p-2 rounded-lg hover:bg-[#1C1C1C] text-xs cursor-pointer"
                  >
                    <span className="text-[#A1A1AA]">Correction Requests</span>
                    <span className="px-2 py-0.5 rounded-full bg-[#1C1C1C] text-[#DBE11F] font-semibold tabular-nums">
                      {pendingNotifications.corrections}
                    </span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* User Profile Dropdown */}
        <div className="relative" ref={profileRef}>
          <button
            onClick={() => setProfileOpen((p) => !p)}
            className="flex items-center gap-2.5 pl-2 pr-2.5 py-1.5 rounded-lg bg-[#151515] border border-[#292929] hover:bg-[#1C1C1C] transition-colors cursor-pointer"
          >
            <div className="w-7 h-7 rounded-full bg-[#DBE11F] text-[#0B0B0B] flex items-center justify-center text-xs font-bold">
              {initials}
            </div>
            <div className="hidden sm:flex flex-col text-left">
              <span className="text-xs font-semibold text-white leading-none">{user?.name}</span>
              <span className="text-[10px] text-[#A1A1AA] mt-0.5 leading-none">{roleLabel}</span>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-[#A1A1AA]" />
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-56 bg-[#151515] border border-[#292929] rounded-xl shadow-2xl p-1.5 z-50">
              <div className="px-3 py-2 border-b border-[#292929]">
                <div className="text-xs font-semibold text-white truncate">{user?.name}</div>
                <div className="text-[11px] text-[#A1A1AA] truncate">{user?.email}</div>
              </div>
              <button
                onClick={() => {
                  setProfileOpen(false);
                  setIsChangePasswordOpen(true);
                }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-[#A1A1AA] hover:text-white hover:bg-[#1C1C1C] cursor-pointer mt-1"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Change Password</span>
              </button>
              <button
                onClick={() => {
                  setProfileOpen(false);
                  logout();
                }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-[#EF4444] hover:bg-[#EF4444]/10 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Secure Logout</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
