import React, { useState, useEffect } from 'react';
import {
  Lock,
  Mail,
  Eye,
  EyeOff,
  ArrowRight,
  ShieldCheck,
  KeyRound,
  CheckCircle2,
} from 'lucide-react';
import { useAttendance } from '../context/AttendanceContext';
import { api } from '../utils/api';
import Modal from '../components/ui/Modal';

export default function LoginView() {
  const { login, health, showToast } = useAttendance();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Forgot / Reset Password Modal
  const [resetOpen, setResetOpen] = useState(false);
  const [recoveryOpts, setRecoveryOpts] = useState({
    adminRecoveryEnabled: false,
    emailOtpEnabled: false,
  });
  const [resetTab, setResetTab] = useState('admin'); // 'admin' | 'otp'
  const [resetEmail, setResetEmail] = useState('');
  const [recoveryKey, setRecoveryKey] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [resetError, setResetError] = useState('');
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    if (!resetOpen) return;
    api
      .getRecoveryOptions()
      .then((opts) => {
        setRecoveryOpts(opts);
        if (!opts.adminRecoveryEnabled && opts.emailOtpEnabled) {
          setResetTab('otp');
        }
      })
      .catch(() => {});
  }, [resetOpen]);

  const openResetModal = () => {
    setResetEmail(email);
    setRecoveryKey('');
    setOtpCode('');
    setOtpSent(false);
    setNewPassword('');
    setConfirmNewPassword('');
    setResetError('');
    setResetOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setLoading(true);
    try {
      await login(email, password);
    } catch (err) {
      setError(err.message || 'Sign in failed');
    } finally {
      setLoading(false);
    }
  };

  const handleAdminRecovery = async (e) => {
    e.preventDefault();
    setResetError('');
    if (newPassword.length < 8) {
      setResetError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setResetError('Passwords do not match.');
      return;
    }

    setResetting(true);
    try {
      const res = await api.adminRecoveryReset({
        email: resetEmail.trim(),
        recoveryKey: recoveryKey.trim(),
        newPassword,
      });
      setEmail(resetEmail.trim());
      setPassword('');
      setError('');
      setSuccessMsg(res.message || 'Password reset and account unlocked. Please sign in.');
      showToast('Super Admin password reset and unlocked', 'success');
      setResetOpen(false);
    } catch (err) {
      setResetError(err.message || 'Recovery failed');
    } finally {
      setResetting(false);
    }
  };

  const handleSendOtp = async (e) => {
    e.preventDefault();
    setResetError('');
    setResetting(true);
    try {
      const res = await api.forgotPassword(resetEmail.trim());
      setOtpSent(true);
      showToast(res.message || 'Reset code sent if account exists', 'info');
    } catch (err) {
      setResetError(err.message || 'Could not send reset code');
    } finally {
      setResetting(false);
    }
  };

  const handleResetWithOtp = async (e) => {
    e.preventDefault();
    setResetError('');
    if (newPassword.length < 8) {
      setResetError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setResetError('Passwords do not match.');
      return;
    }

    setResetting(true);
    try {
      const res = await api.resetPasswordWithOtp({
        email: resetEmail.trim(),
        otp: otpCode.trim(),
        newPassword,
      });
      setEmail(resetEmail.trim());
      setPassword('');
      setError('');
      setSuccessMsg(res.message || 'Password reset and account unlocked. Please sign in.');
      showToast('Password reset successfully', 'success');
      setResetOpen(false);
    } catch (err) {
      setResetError(err.message || 'Failed to verify reset code');
    } finally {
      setResetting(false);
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
        <div className="rounded-lg bg-[#1C1C1C] border border-[#292929] px-3 py-2 space-y-1 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-[#A1A1AA] flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#DBE11F]" />
              Role-Based Access
            </span>
            <span className={health.connected ? 'text-[#22C55E] font-medium' : 'text-[#EF4444] font-medium'}>
              {health.connected ? 'Atlas Connected' : 'DB Offline'}
            </span>
          </div>
          {!health.connected && health.error && (
            <p className="text-[11px] text-[#F59E0B] break-words leading-snug pt-0.5 border-t border-[#292929]">
              {health.error}
            </p>
          )}
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-[#EF4444]/15 border border-[#EF4444]/30 text-xs text-[#EF4444]">
            {error}
          </div>
        )}

        {successMsg && (
          <div className="p-3 rounded-lg bg-[#22C55E]/15 border border-[#22C55E]/30 text-xs text-[#22C55E] flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{successMsg}</span>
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
            <div className="flex items-center justify-between">
              <label className="block text-xs font-medium text-[#A1A1AA]" htmlFor="login-password">
                Password
              </label>
              <button
                type="button"
                onClick={openResetModal}
                className="text-xs text-[#DBE11F] hover:underline font-medium cursor-pointer"
              >
                Forgot / Reset Password?
              </button>
            </div>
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

      {/* Forgot / Reset Password & Account Unlock Modal */}
      <Modal
        isOpen={resetOpen}
        onClose={() => setResetOpen(false)}
        title="Forgot / Reset Password"
        subtitle="Reset your password and clear temporary account lockouts securely."
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setResetTab('admin');
                setResetError('');
              }}
              className={`h-9 rounded-lg text-xs font-semibold border cursor-pointer flex items-center justify-center gap-1.5 ${
                resetTab === 'admin'
                  ? 'bg-[#DBE11F] text-[#0B0B0B] border-[#DBE11F]'
                  : 'bg-[#1C1C1C] text-[#A1A1AA] border-[#292929]'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              Super Admin Recovery
            </button>
            <button
              type="button"
              onClick={() => {
                setResetTab('otp');
                setResetError('');
              }}
              className={`h-9 rounded-lg text-xs font-semibold border cursor-pointer flex items-center justify-center gap-1.5 ${
                resetTab === 'otp'
                  ? 'bg-[#DBE11F] text-[#0B0B0B] border-[#DBE11F]'
                  : 'bg-[#1C1C1C] text-[#A1A1AA] border-[#292929]'
              }`}
            >
              <Mail className="w-3.5 h-3.5" />
              Email Reset Code
            </button>
          </div>

          {resetError && (
            <div className="p-3 rounded-lg bg-[#EF4444]/15 border border-[#EF4444]/30 text-xs text-[#EF4444]">
              {resetError}
            </div>
          )}

          {resetTab === 'admin' ? (
            <form onSubmit={handleAdminRecovery} className="space-y-3">
              {!recoveryOpts.adminRecoveryEnabled && (
                <div className="p-3 rounded-lg bg-[#F59E0B]/10 border border-[#F59E0B]/30 text-[11px] text-[#F59E0B] leading-relaxed">
                  <strong>ADMIN_RECOVERY_KEY</strong> is not set in server environment variables yet. Add it in Vercel / <code className="text-white">server/.env</code>, or run <code className="text-white">npm run reset:admin</code> locally to unlock &amp; reset Super Admin.
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#A1A1AA] mb-1">
                  Super Admin Email *
                </label>
                <input
                  type="email"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="admin@yourcompany.com"
                  className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#A1A1AA] mb-1">
                  Admin Recovery Key * (from server env)
                </label>
                <input
                  type="password"
                  required
                  value={recoveryKey}
                  onChange={(e) => setRecoveryKey(e.target.value)}
                  placeholder="Enter ADMIN_RECOVERY_KEY"
                  className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#A1A1AA] mb-1">
                  New Password * (min 8 chars)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new password"
                  className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#A1A1AA] mb-1">
                  Confirm New Password *
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#292929]">
                <button
                  type="button"
                  onClick={() => setResetOpen(false)}
                  className="h-9 px-4 rounded-lg bg-[#1C1C1C] text-white text-xs border border-[#292929] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={resetting}
                  className="h-9 px-4 rounded-lg bg-[#DBE11F] hover:bg-[#c8ce1a] text-[#0B0B0B] text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  {resetting ? 'Resetting...' : 'Reset & Unlock Admin'}
                </button>
              </div>
            </form>
          ) : !otpSent ? (
            <form onSubmit={handleSendOtp} className="space-y-3">
              <div className="p-3 rounded-lg bg-[#101010] border border-[#292929] text-[11px] text-[#A1A1AA] leading-relaxed space-y-1">
                <p>
                  Email OTP delivery is strictly restricted to the <strong className="text-white">authorized Super Admin email</strong>. Managers and Staff must request a password reset from their Super Admin.
                </p>
                {!recoveryOpts.emailOtpEnabled && (
                  <p className="text-[#F59E0B]">
                    Configure <code className="text-white">SMTP_USER</code> &amp; <code className="text-white">SMTP_PASS</code> (Gmail App Password) or <code className="text-white">RESEND_API_KEY</code> on the server to enable Email OTP.
                  </p>
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-[#A1A1AA] mb-1">
                  Authorized Super Admin Email *
                </label>
                <input
                  type="email"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-[#292929]">
                <button
                  type="button"
                  onClick={() => setResetOpen(false)}
                  className="h-9 px-4 rounded-lg bg-[#1C1C1C] text-white text-xs border border-[#292929] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={resetting}
                  className="h-9 px-4 rounded-lg bg-[#DBE11F] hover:bg-[#c8ce1a] text-[#0B0B0B] text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  {resetting ? 'Sending...' : 'Send 6-Digit Code'}
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleResetWithOtp} className="space-y-3">
              <div className="p-2.5 rounded-lg bg-[#22C55E]/10 border border-[#22C55E]/30 text-xs text-[#22C55E]">
                Check your inbox for a 6-digit verification code (valid for 10 minutes).
              </div>
              <div>
                <label className="block text-xs font-medium text-[#A1A1AA] mb-1">
                  6-Digit Reset Code *
                </label>
                <input
                  type="text"
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="123456"
                  className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm font-mono tracking-widest text-white focus:outline-none focus:border-[#DBE11F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#A1A1AA] mb-1">
                  New Password * (min 8 chars)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#A1A1AA] mb-1">
                  Confirm New Password *
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-[#292929]">
                <button
                  type="button"
                  onClick={() => setOtpSent(false)}
                  className="h-9 px-3 rounded-lg bg-[#1C1C1C] text-white text-xs border border-[#292929] cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={resetting}
                  className="h-9 px-4 rounded-lg bg-[#DBE11F] hover:bg-[#c8ce1a] text-[#0B0B0B] text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  {resetting ? 'Verifying...' : 'Reset & Unlock'}
                </button>
              </div>
            </form>
          )}
        </div>
      </Modal>
    </main>
  );
}
