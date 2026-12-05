import React, { useState } from 'react';
import { Lock, Mail, Eye, EyeOff, ArrowRight, ShieldCheck } from 'lucide-react';
import { useAttendance } from '../context/AttendanceContext';

export default function LoginView() {
  const { login, health } = useAttendance();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email, password);
    } catch (err) {
      setError(err.message || 'Sign in failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen w-full bg-[#0B0B0B] flex items-center justify-center p-4">
      <div className="w-full max-w-[420px] bg-[#151515] border border-[#292929] rounded-xl p-6 sm:p-8 space-y-6">
        {/* Brand Mark */}
        <div className="flex flex-col items-center text-center space-y-2.5">
          <img
            src="/zaynlo-logo.png"
            alt="Zaynlo"
            className="h-9 w-auto object-contain"
          />
          <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#A1A1AA]">
            Attendance Management System
          </span>
          <p className="text-xs text-[#A1A1AA]">
            Sign in with your authorized Admin, Manager, or Staff account.
          </p>
        </div>

        {/* Status Indicator */}
        <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#1C1C1C] border border-[#292929] text-xs">
          <span className="text-[#A1A1AA] flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#DBE11F]" />
            Role-Based Access
          </span>
          <span className={health.connected ? 'text-[#22C55E] font-medium' : 'text-[#EF4444] font-medium'}>
            {health.connected ? 'Atlas Connected' : 'DB Offline'}
          </span>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-[#EF4444]/15 border border-[#EF4444]/30 text-xs text-[#EF4444]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#A1A1AA]" htmlFor="login-email">
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#A1A1AA] absolute left-3 top-3" />
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                className="w-full h-10 pl-9 pr-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white placeholder:text-[#A1A1AA]/50 focus:outline-none focus:border-[#DBE11F]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#A1A1AA]" htmlFor="login-password">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#A1A1AA] absolute left-3 top-3" />
              <input
                id="login-password"
                type={showPwd ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full h-10 pl-9 pr-10 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white placeholder:text-[#A1A1AA]/50 focus:outline-none focus:border-[#DBE11F]"
              />
              <button
                type="button"
                onClick={() => setShowPwd((p) => !p)}
                aria-label="Toggle password visibility"
                className="absolute right-2.5 top-2.5 text-[#A1A1AA] hover:text-white cursor-pointer"
              >
                {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full h-10 bg-[#DBE11F] hover:bg-[#c8ce1a] text-[#0B0B0B] font-semibold text-sm rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
          >
            <span>{loading ? 'Authenticating...' : 'Sign In'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <p className="text-[11px] text-center text-[#A1A1AA]">
          Public registration is disabled. Accounts are provisioned by your Administrator.
        </p>
      </div>
    </main>
  );
}
