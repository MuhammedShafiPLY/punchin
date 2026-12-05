import React, { useEffect, useState } from 'react';
import { AttendanceProvider, useAttendance } from './context/AttendanceContext';
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import MobileBottomNav from './components/MobileBottomNav';
import ChangePasswordModal from './components/ChangePasswordModal';
import LoginView from './views/LoginView';
import DashboardView from './views/DashboardView';
import AttendanceSheetView from './views/AttendanceSheetView';
import MonthlyMatrixView from './views/MonthlyMatrixView';
import StaffDirectoryView from './views/StaffDirectoryView';
import IndividualReportView from './views/IndividualReportView';
import ManagerManagementView from './views/ManagerManagementView';
import LeaveManagementView from './views/LeaveManagementView';
import HolidaysView from './views/HolidaysView';
import CorrectionRequestsView from './views/CorrectionRequestsView';
import ActivityLogsView from './views/ActivityLogsView';
import SettingsView from './views/SettingsView';
import StaffPortalView from './views/StaffPortalView';

const ROLE_ALLOWED_VIEWS = {
  super_admin: new Set([
    'dashboard',
    'sheet',
    'monthly',
    'staff',
    'individual',
    'managers',
    'leaves',
    'holidays',
    'corrections',
    'logs',
    'settings',
  ]),
  manager: new Set([
    'dashboard',
    'sheet',
    'monthly',
    'staff',
    'individual',
    'leaves',
    'holidays',
  ]),
  staff: new Set([
    'staff-dashboard',
    'staff-attendance',
    'staff-monthly',
    'staff-leaves',
    'staff-corrections',
    'staff-profile',
  ]),
};

function ToastBanner() {
  const { toast } = useAttendance();
  if (!toast?.visible) return null;

  const tone =
    toast.type === 'error'
      ? 'border-[#EF4444]/60 bg-[#151515] text-[#EF4444]'
      : toast.type === 'warning'
      ? 'border-[#F59E0B]/60 bg-[#151515] text-[#F59E0B]'
      : toast.type === 'success'
      ? 'border-[#22C55E]/60 bg-[#151515] text-[#22C55E]'
      : 'border-[#DBE11F]/60 bg-[#151515] text-[#DBE11F]';

  return (
    <div className="fixed bottom-5 right-5 z-50 no-print">
      <div
        className={`px-4 py-3 rounded-xl border text-sm font-medium shadow-lg flex items-center gap-2.5 max-w-md ${tone}`}
      >
        <span className="w-2 h-2 rounded-full bg-current shrink-0"></span>
        <span className="text-white">{toast.message}</span>
      </div>
    </div>
  );
}

function AuthenticatedShell() {
  const { authLoading, user, currentView, setCurrentView } = useAttendance();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  // Enforce safe default route when switching users/roles or navigating
  useEffect(() => {
    if (!user) return;
    const allowed = ROLE_ALLOWED_VIEWS[user.role] || ROLE_ALLOWED_VIEWS.staff;
    if (!allowed.has(currentView)) {
      setCurrentView(user.role === 'staff' ? 'staff-dashboard' : 'dashboard');
    }
  }, [user, currentView, setCurrentView]);

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#0B0B0B] text-white flex flex-col items-center justify-center gap-4">
        <img
          src="/zaynlo-icon.png"
          alt="Zaynlo"
          className="w-12 h-12 object-contain animate-pulse"
        />
        <p className="text-sm text-[#A1A1AA]">Verifying secure Zaynlo session...</p>
      </div>
    );
  }

  if (!user) {
    return <LoginView />;
  }

  // Mandatory first-login or admin-reset temporary password gate
  if (user.mustChangePassword) {
    return <ChangePasswordModal forced={true} />;
  }

  const renderMainContent = () => {
    if (user.role === 'staff') {
      return <StaffPortalView />;
    }

    const allowed = ROLE_ALLOWED_VIEWS[user.role] || new Set();
    const safeView = allowed.has(currentView) ? currentView : 'dashboard';

    switch (safeView) {
      case 'dashboard':
        return <DashboardView />;
      case 'sheet':
        return <AttendanceSheetView />;
      case 'monthly':
        return <MonthlyMatrixView />;
      case 'staff':
        return <StaffDirectoryView />;
      case 'individual':
        return <IndividualReportView />;
      case 'managers':
        return user.role === 'super_admin' ? <ManagerManagementView /> : <DashboardView />;
      case 'leaves':
        return <LeaveManagementView />;
      case 'holidays':
        return <HolidaysView />;
      case 'corrections':
        return user.role === 'super_admin' ? <CorrectionRequestsView /> : <DashboardView />;
      case 'logs':
        return user.role === 'super_admin' ? <ActivityLogsView /> : <DashboardView />;
      case 'settings':
        return user.role === 'super_admin' ? <SettingsView /> : <DashboardView />;
      default:
        return <DashboardView />;
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0B0B] text-white flex overflow-x-clip">
      <Sidebar
        collapsed={sidebarCollapsed}
        mobileOpen={mobileDrawerOpen}
        onCloseMobile={() => setMobileDrawerOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <Header
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
          onOpenMobile={() => setMobileDrawerOpen(true)}
        />

        <main className="flex-1 min-w-0 p-4 sm:p-6 pb-24 md:pb-6 max-w-[1600px] w-full mx-auto">
          {renderMainContent()}
        </main>
      </div>

      <MobileBottomNav onOpenMore={() => setMobileDrawerOpen(true)} />
      <ChangePasswordModal forced={false} />
    </div>
  );
}

export default function App() {
  return (
    <AttendanceProvider>
      <AuthenticatedShell />
      <ToastBanner />
    </AttendanceProvider>
  );
}
