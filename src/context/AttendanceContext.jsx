import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { getLocalTodayStr } from '../data/mockData';
import { api } from '../utils/api';

const AttendanceContext = createContext(null);

function normalizeEmployee(emp) {
  return {
    ...emp,
    id: emp.empId || emp.id || `ZYN-${String(emp.phoneNumber || '').slice(-3)}`,
    empId: emp.empId || emp.id || `ZYN-${String(emp.phoneNumber || '').slice(-3)}`,
  };
}

export function AttendanceProvider({ children }) {
  const [staffList, setStaffList] = useState([]);
  const [attendanceRecords, setAttendanceRecords] = useState([]);
  const [monthlyRecords, setMonthlyRecords] = useState([]);
  const [availableDates, setAvailableDates] = useState([]);
  // Default to 'all' so all historical + today's WhatsApp records in MongoDB Atlas show immediately
  const [selectedDate, setSelectedDate] = useState('all');
  const [selectedMonth, setSelectedMonth] = useState(() => getLocalTodayStr().slice(0, 7));
  const hasAutoAlignedMonthRef = useRef(false);

  const [isSyncing, setIsSyncing] = useState(false);
  const [dbStatus, setDbStatus] = useState({
    loading: true,
    apiReachable: false,
    connected: false,
    database: null,
    timezone: 'Asia/Kolkata',
    attendanceCount: 0,
    error: null,
    lastSyncedAt: null,
  });

  // Admin Panel Navigation: 'sheet' (default), 'staff', 'individual', 'login'
  const [isAuthenticated, setIsAuthenticated] = useState(true);
  const [currentView, setCurrentView] = useState('sheet');
  const [selectedStaffPhone, setSelectedStaffPhone] = useState('');

  const [toast, setToast] = useState({
    visible: false,
    message: '',
    icon: 'info',
  });

  const showToast = useCallback((message, icon = 'info', duration = 4000) => {
    setToast({ visible: true, message, icon });
    setTimeout(() => {
      setToast((prev) => ({ ...prev, visible: false }));
    }, duration);
  }, []);

  const syncFromServer = useCallback(
    async (targetDate = selectedDate, targetMonth = selectedMonth, silent = true) => {
      setIsSyncing(true);
      try {
        const health = await api.getHealth();

        if (!health.connected) {
          setStaffList([]);
          setAttendanceRecords([]);
          setMonthlyRecords([]);
          setAvailableDates([]);
          setDbStatus({
            loading: false,
            apiReachable: true,
            connected: false,
            database: null,
            timezone: health.timezone || 'Asia/Kolkata',
            attendanceCount: 0,
            error: health.error || 'MONGODB_URI is not configured on backend server.',
            lastSyncedAt: new Date().toLocaleTimeString(),
          });
          if (!silent) {
            showToast(health.error || 'Backend is running, but MongoDB Atlas is not connected.', 'warning');
          }
          return;
        }

        const [empRes, dateRes] = await Promise.all([api.getEmployees(), api.getDates()]);

        const dates = Array.isArray(dateRes.dates) ? dateRes.dates : [];
        setAvailableDates(dates);

        // Auto-align selectedMonth on initial load if current month has no data in DB
        let effectiveMonth = targetMonth;
        if (!hasAutoAlignedMonthRef.current && dates.length > 0) {
          hasAutoAlignedMonthRef.current = true;
          const hasCurrentMonthData = dates.some((d) => d.startsWith(targetMonth));
          if (!hasCurrentMonthData) {
            effectiveMonth = dates[0].slice(0, 7);
            setSelectedMonth(effectiveMonth);
          }
        }

        const [dayRes, monthRes] = await Promise.all([
          targetDate === 'all'
            ? api.getAttendance({ limit: 2000 })
            : api.getTodayAttendance(targetDate),
          api.getAttendance({ month: effectiveMonth, limit: 2000 }),
        ]);

        if (Array.isArray(empRes.employees)) {
          const normalized = empRes.employees.map(normalizeEmployee);
          setStaffList(normalized);
          setSelectedStaffPhone((prev) =>
            normalized.some((e) => e.phoneNumber === prev)
              ? prev
              : normalized[0]?.phoneNumber || ''
          );
        }

        const dayRecords = dayRes.records || [];
        setAttendanceRecords(dayRecords);
        setMonthlyRecords(monthRes.records || []);

        setDbStatus({
          loading: false,
          apiReachable: true,
          connected: true,
          database: health.database,
          timezone: health.timezone || 'Asia/Kolkata',
          attendanceCount: health.attendanceCount || dayRecords.length,
          error: null,
          lastSyncedAt: new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          }),
        });

        if (!silent) {
          showToast(
            `Synced ${dayRecords.length} attendance records from MongoDB (${health.database}).`,
            'check_circle'
          );
        }
      } catch (err) {
        setStaffList([]);
        setAttendanceRecords([]);
        setMonthlyRecords([]);
        setDbStatus((prev) => ({
          ...prev,
          loading: false,
          apiReachable: false,
          connected: false,
          error: 'Backend API server is not running on port 5000. Run "npm run dev" to start both frontend and backend.',
          lastSyncedAt: new Date().toLocaleTimeString(),
        }));
        if (!silent) {
          showToast('Backend API server is offline on port 5000. Start it with "npm run dev".', 'error');
        }
      } finally {
        setIsSyncing(false);
      }
    },
    [selectedDate, selectedMonth, showToast]
  );

  useEffect(() => {
    syncFromServer(selectedDate, selectedMonth, true);
    const interval = setInterval(() => {
      syncFromServer(selectedDate, selectedMonth, true);
    }, 15000);
    return () => clearInterval(interval);
  }, [selectedDate, selectedMonth, syncFromServer]);

  const connectMongoUri = async (mongoUri) => {
    try {
      const res = await api.connectMongo(mongoUri);
      showToast(`Connected to MongoDB Atlas (${res.database})! Loading records...`, 'check_circle');
      hasAutoAlignedMonthRef.current = false;
      await syncFromServer(selectedDate, selectedMonth, true);
      return { success: true };
    } catch (err) {
      showToast(err.message || 'MongoDB connection failed', 'error');
      return { success: false, error: err.message };
    }
  };

  const login = () => {
    setIsAuthenticated(true);
    setCurrentView('sheet');
    showToast('Admin signed in.', 'verified_user');
  };

  const logout = () => {
    setIsAuthenticated(false);
    setCurrentView('login');
    showToast('Admin signed out.', 'logout');
  };

  const addStaff = async (newMember) => {
    const cleanPhone = String(newMember.phoneNumber || '').replace(/[^0-9]/g, '');
    if (!dbStatus.connected) {
      showToast('Connect to MongoDB Atlas first to add staff.', 'error');
      return null;
    }
    try {
      const res = await api.saveEmployee({ ...newMember, phoneNumber: cleanPhone });
      const norm = normalizeEmployee(res.employee);
      setStaffList((prev) => [norm, ...prev.filter((p) => p.phoneNumber !== norm.phoneNumber)]);
      showToast(`${norm.name} saved to MongoDB Atlas.`, 'person_add');
      return norm;
    } catch (err) {
      showToast(`Failed to save staff: ${err.message}`, 'error');
      return null;
    }
  };

  const updateStaff = async (phoneNumber, updatedFields) => {
    if (!dbStatus.connected) {
      showToast('Connect to MongoDB Atlas first to update staff.', 'error');
      return;
    }
    try {
      await api.updateEmployee(phoneNumber, updatedFields);
      setStaffList((prev) =>
        prev.map((s) =>
          s.phoneNumber === phoneNumber || s.id === phoneNumber ? { ...s, ...updatedFields } : s
        )
      );
      showToast('Staff details updated in MongoDB Atlas.', 'check');
    } catch (err) {
      showToast(`Failed to update staff: ${err.message}`, 'error');
    }
  };

  const deleteStaff = async (phoneNumber) => {
    if (!dbStatus.connected) {
      showToast('Connect to MongoDB Atlas first to delete staff.', 'error');
      return;
    }
    try {
      await api.deleteEmployee(phoneNumber);
      setStaffList((prev) =>
        prev.filter((s) => s.phoneNumber !== phoneNumber && s.id !== phoneNumber)
      );
      showToast('Staff member removed from MongoDB Atlas.', 'delete');
    } catch (err) {
      showToast(`Failed to remove staff: ${err.message}`, 'error');
    }
  };

  const updateAttendanceStatus = async (recordId, payload) => {
    if (!dbStatus.connected) {
      showToast('Connect to MongoDB Atlas first to edit attendance.', 'error');
      return;
    }
    try {
      await api.updateAttendanceRecord(recordId, payload);
      await syncFromServer(selectedDate, selectedMonth, true);
      showToast('Attendance entry updated in MongoDB Atlas.', 'check_circle');
    } catch (err) {
      showToast(`Update error: ${err.message}`, 'error');
    }
  };

  const totalStaffCount = staffList.length;
  const presentCount = attendanceRecords.filter((r) => r.status === 'Present').length;
  const signedOutCount = attendanceRecords.filter((r) => r.status === 'Signed-Out').length;
  const lateCount = attendanceRecords.filter((r) => r.status === 'Late').length;
  const leaveCount = attendanceRecords.filter((r) => r.status === 'Leave').length;

  const workedRecords = attendanceRecords.filter((r) => (r.effectiveTotalMinutes || 0) > 0);
  const avgWorkedHours =
    workedRecords.length > 0
      ? (
          workedRecords.reduce((acc, r) => acc + (r.effectiveTotalMinutes || 0), 0) /
          workedRecords.length /
          60
        ).toFixed(1)
      : '0.0';

  const value = {
    staffList,
    attendanceRecords,
    monthlyRecords,
    availableDates,
    selectedDate,
    setSelectedDate,
    selectedMonth,
    setSelectedMonth,
    isSyncing,
    dbStatus,
    syncFromServer,
    connectMongoUri,
    isAuthenticated,
    currentView,
    setCurrentView,
    selectedStaffPhone,
    setSelectedStaffPhone,
    toast,
    totalStaffCount,
    presentCount,
    signedOutCount,
    lateCount,
    leaveCount,
    avgWorkedHours,
    login,
    logout,
    addStaff,
    updateStaff,
    deleteStaff,
    updateAttendanceStatus,
    showToast,
  };

  return <AttendanceContext.Provider value={value}>{children}</AttendanceContext.Provider>;
}

export function useAttendance() {
  const context = useContext(AttendanceContext);
  if (!context) {
    throw new Error('useAttendance must be used within an AttendanceProvider');
  }
  return context;
}
