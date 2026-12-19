import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api, setSessionToken, setUnauthorizedHandler } from '../utils/api';
import { getLocalTodayStr } from '../data/mockData';

const AuthAttendanceContext = createContext(null);

export function AttendanceProvider({ children }) {
  const [authLoading, setAuthLoading] = useState(true);
  const [user, setUser] = useState(null);

  const [health, setHealth] = useState({
    connected: false,
    whatsappStatus: 'Checking...',
    lastSyncAt: null,
    today: getLocalTodayStr(),
    timezone: 'Asia/Kolkata',
    error: null,
  });

  const [currentView, setCurrentView] = useState('dashboard');
  const [selectedEmpId, setSelectedEmpId] = useState('');
  const [pendingNotifications, setPendingNotifications] = useState({ leaves: 0, corrections: 0 });
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);

  // Shared reporting period filter across Dashboard & Attendance Sheet
  const [periodFilter, setPeriodFilter] = useState(() => ({
    datePreset: 'today',
    date: getLocalTodayStr(),
    startDate: getLocalTodayStr(),
    endDate: getLocalTodayStr(),
    month: getLocalTodayStr().slice(0, 7),
    year: getLocalTodayStr().slice(0, 4),
  }));

  const [toast, setToast] = useState({
    visible: false,
    type: 'info', // 'success' | 'error' | 'warning' | 'info'
    message: '',
  });

  const showToast = useCallback((message, type = 'info', duration = 4000) => {
    setToast({ visible: true, type, message });
    setTimeout(() => {
      setToast((prev) => ({ ...prev, visible: false }));
    }, duration);
  }, []);

  const refreshHealth = useCallback(async () => {
    try {
      const h = await api.getHealth();
      setHealth({
        connected: Boolean(h.connected),
        whatsappStatus: h.whatsappStatus || (h.connected ? 'Connected' : 'Disconnected'),
        lastSyncAt: h.lastSyncAt || new Date().toISOString(),
        today: h.today || getLocalTodayStr(),
        timezone: h.timezone || 'Asia/Kolkata',
        error: h.error || null,
      });
    } catch (err) {
      setHealth((prev) => ({
        ...prev,
        connected: false,
        whatsappStatus: 'Offline',
        error: err.message,
      }));
    }
  }, []);

  const refreshNotifications = useCallback(async (activeUser) => {
    if (!activeUser || activeUser.mustChangePassword) return;
    if (activeUser.role === 'staff') {
      setPendingNotifications({ leaves: 0, corrections: 0 });
      return;
    }
    try {
      const leavesRes = await api.getLeaves({ status: 'Pending' });
      let corrCount = 0;
      if (activeUser.role === 'super_admin') {
        const corrRes = await api.getCorrections();
        corrCount = (corrRes.corrections || []).filter((c) => c.status === 'Pending').length;
      }
      setPendingNotifications({
        leaves: (leavesRes.leaves || []).length,
        corrections: corrCount,
      });
    } catch {
      // Ignore notification fetch failure
    }
  }, []);

  const restoreSession = useCallback(async () => {
    setAuthLoading(true);
    try {
      await refreshHealth();
      const meRes = await api.me();
      setUser(meRes.user);
      setCurrentView(meRes.user.role === 'staff' ? 'staff-dashboard' : 'dashboard');
      await refreshNotifications(meRes.user);
    } catch {
      setSessionToken('');
      setUser(null);
    } finally {
      setAuthLoading(false);
    }
  }, [refreshHealth, refreshNotifications]);

  useEffect(() => {
    setUnauthorizedHandler((msg) => {
      setUser((prev) => {
        if (prev) showToast(msg || 'Session expired. Please sign in again.', 'warning');
        return null;
      });
    });
    return () => setUnauthorizedHandler(null);
  }, [showToast]);

  useEffect(() => {
    restoreSession();
    const timer = setInterval(refreshHealth, 30000);
    return () => clearInterval(timer);
  }, [restoreSession, refreshHealth]);

  const login = async (email, password) => {
    const res = await api.login(email, password);
    if (res.token) setSessionToken(res.token);
    setUser(res.user);
    if (!res.user.mustChangePassword) {
      setCurrentView(res.user.role === 'staff' ? 'staff-dashboard' : 'dashboard');
      await refreshNotifications(res.user);
    }
    showToast(`Welcome back, ${res.user.name}`, 'success');
    return res.user;
  };

  const logout = async () => {
    try {
      await api.logout();
    } catch {}
    setSessionToken('');
    setUser(null);
    setCurrentView('dashboard');
    setPendingNotifications({ leaves: 0, corrections: 0 });
    showToast('Signed out securely.', 'info');
  };

  const changePassword = async (currentPassword, newPassword) => {
    const res = await api.changePassword(currentPassword, newPassword);
    if (res.token) setSessionToken(res.token);
    setUser(res.user);
    setCurrentView(res.user.role === 'staff' ? 'staff-dashboard' : 'dashboard');
    await refreshNotifications(res.user);
    setIsChangePasswordOpen(false);
    showToast('Password updated successfully.', 'success');
    return res.user;
  };

  const triggerManualSync = async () => {
    try {
      const res = await api.triggerWhatsappSync();
      await refreshHealth();
      showToast(`Synchronized ${res.recordsProcessed} attendance records.`, 'success');
      return res;
    } catch (err) {
      showToast(err.message || 'Sync failed', 'error');
      throw err;
    }
  };

  const resetPeriodFilters = () => {
    const today = health.today || getLocalTodayStr();
    setPeriodFilter({
      datePreset: 'today',
      date: today,
      startDate: today,
      endDate: today,
      month: today.slice(0, 7),
      year: today.slice(0, 4),
    });
  };

  const value = {
    authLoading,
    user,
    health,
    currentView,
    setCurrentView,
    selectedEmpId,
    setSelectedEmpId,
    pendingNotifications,
    refreshNotifications: () => refreshNotifications(user),
    refreshHealth,
    triggerManualSync,
    periodFilter,
    setPeriodFilter,
    resetPeriodFilters,
    isChangePasswordOpen,
    setIsChangePasswordOpen,
    toast,
    showToast,
    login,
    logout,
    changePassword,
  };

  return (
    <AuthAttendanceContext.Provider value={value}>
      {children}
    </AuthAttendanceContext.Provider>
  );
}

export function useAttendance() {
  const ctx = useContext(AuthAttendanceContext);
  if (!ctx) throw new Error('useAttendance must be used within AttendanceProvider');
  return ctx;
}
