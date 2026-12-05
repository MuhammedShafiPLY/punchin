import React, { useState } from 'react';
import { useAttendance } from '../context/AttendanceContext';

export default function LoginView() {
  const { login } = useAttendance();
  const [email, setEmail] = useState('admin@zaynlo.com');
  const [password, setPassword] = useState('••••••••••••');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    setIsLoading(true);
    setTimeout(() => {
      setIsLoading(false);
      login();
    }, 500);
  };

  return (
    <main className="min-h-screen w-full flex items-center justify-center p-space-md bg-background">
      <div className="w-full max-w-[440px] bg-surface-container-lowest rounded-2xl shadow-xl p-8 flex flex-col gap-6 border border-surface-container">
        <div className="flex flex-col items-center text-center gap-2">
          <div className="w-14 h-14 rounded-xl bg-primary-container text-white flex items-center justify-center shadow-sm">
            <span className="material-symbols-outlined text-3xl">fact_check</span>
          </div>
          <h1 className="font-headline-lg text-headline-lg text-on-surface mt-1">Zaynlo Attendance Admin</h1>
          <p className="font-body-sm text-on-surface-variant">
            Sign in to view WhatsApp Sign-In / Sign-Out sheets, staff roster, and individual reports.
          </p>
        </div>

        <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
          <div className="flex flex-col gap-1.5">
            <label className="font-label-md text-xs text-on-surface" htmlFor="admin-identity">
              Admin Email
            </label>
            <input
              id="admin-identity"
              className="w-full h-11 bg-surface-container-low px-3.5 rounded-lg text-sm text-on-surface border border-outline-variant/60 focus:outline-none focus:bg-white focus:border-primary"
              required
              type="text"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="font-label-md text-xs text-on-surface" htmlFor="admin-password">
              Password
            </label>
            <div className="relative flex items-center">
              <input
                id="admin-password"
                className="w-full h-11 bg-surface-container-low px-3.5 pr-10 rounded-lg text-sm text-on-surface border border-outline-variant/60 focus:outline-none focus:bg-white focus:border-primary"
                required
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-2.5 text-outline hover:text-on-surface cursor-pointer"
              >
                <span className="material-symbols-outlined text-xl">
                  {showPassword ? 'visibility_off' : 'visibility'}
                </span>
              </button>
            </div>
          </div>

          <button
            disabled={isLoading}
            className="w-full h-11 mt-1 bg-primary hover:bg-primary-container text-on-primary font-label-md text-sm rounded-lg shadow-md flex items-center justify-center gap-2 cursor-pointer"
            type="submit"
          >
            <span className="material-symbols-outlined text-lg">login</span>
            <span>{isLoading ? 'Signing In...' : 'Open Admin Panel'}</span>
          </button>
        </form>
      </div>
    </main>
  );
}
