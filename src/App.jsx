import React from 'react';
import { AttendanceProvider, useAttendance } from './context/AttendanceContext';
import Header from './components/Header';
import Sidebar from './components/Sidebar';
import MobileNav from './components/MobileNav';
import LoginView from './views/LoginView';
import DashboardView from './views/DashboardView';
import StaffDirectoryView from './views/StaffDirectoryView';
import IndividualReportView from './views/IndividualReportView';

function AppContent() {
  const { currentView, isAuthenticated, toast } = useAttendance();

  if (currentView === 'login' || !isAuthenticated) {
    return (
      <>
        <LoginView />
        <ToastBanner toast={toast} />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-background text-on-surface">
      <Header />
      <Sidebar />

      <div className="md:pl-64">
        <main className="w-full min-h-screen pt-16 pb-24 md:pb-space-xl bg-background px-4 sm:px-gutter py-space-md sm:py-space-xl">
          {currentView === 'sheet' && <DashboardView />}
          {currentView === 'staff' && <StaffDirectoryView />}
          {currentView === 'individual' && <IndividualReportView />}
        </main>
      </div>

      <MobileNav />
      <ToastBanner toast={toast} />
    </div>
  );
}

function ToastBanner({ toast }) {
  return (
    <div
      className={`fixed bottom-6 right-6 z-50 transition-all duration-300 flex items-center gap-3 bg-surface-container-highest text-on-surface px-5 py-3.5 rounded-xl shadow-2xl border border-surface-container ${
        toast.visible ? 'translate-y-0 opacity-100' : 'translate-y-16 opacity-0 pointer-events-none'
      }`}
    >
      <span className="material-symbols-outlined text-primary text-2xl">{toast.icon || 'info'}</span>
      <span className="font-label-md text-label-md font-medium">{toast.message}</span>
    </div>
  );
}

export default function App() {
  return (
    <AttendanceProvider>
      <AppContent />
    </AttendanceProvider>
  );
}
