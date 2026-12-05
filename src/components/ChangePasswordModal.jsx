import React, { useState } from 'react';
import { KeyRound, Eye, EyeOff, ShieldAlert } from 'lucide-react';
import { useAttendance } from '../context/AttendanceContext';
import Modal from './ui/Modal';

export default function ChangePasswordModal({ forced = false }) {
  const { isChangePasswordOpen, setIsChangePasswordOpen, changePassword, logout, showToast } =
    useAttendance();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!forced && !isChangePasswordOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(err.message);
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const formBody = (
    <form onSubmit={handleSubmit} className="space-y-4">
      {forced && (
        <div className="p-3 rounded-lg bg-[#F59E0B]/15 border border-[#F59E0B]/30 flex items-start gap-2.5 text-xs text-[#F59E0B]">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            You are signed in with a temporary password. You must set a new personal password before accessing the dashboard.
          </span>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-lg bg-[#EF4444]/15 border border-[#EF4444]/30 text-xs text-[#EF4444]">
          {error}
        </div>
      )}

      <div className="space-y-1.5">
        <label className="block text-xs font-medium text-[#A1A1AA]">Current / Temporary Password</label>
        <div className="relative">
          <input
            type={showPwd ? 'text' : 'password'}
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="w-full h-10 px-3 pr-10 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
            placeholder="Enter current password"
          />
          <button
            type="button"
            onClick={() => setShowPwd((p) => !p)}
            className="absolute right-2.5 top-2.5 text-[#A1A1AA] hover:text-white cursor-pointer"
          >
            {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
      </div>

      <div className="space-y-1.5">
        <label className="block text-xs font-medium text-[#A1A1AA]">New Password (min 8 chars)</label>
        <input
          type={showPwd ? 'text' : 'password'}
          required
          minLength={8}
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          className="w-full h-10 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
          placeholder="Enter strong new password"
        />
      </div>

      <div className="space-y-1.5">
        <label className="block text-xs font-medium text-[#A1A1AA]">Confirm New Password</label>
        <input
          type={showPwd ? 'text' : 'password'}
          required
          minLength={8}
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          className="w-full h-10 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
          placeholder="Re-enter new password"
        />
      </div>

      <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#292929]">
        {forced ? (
          <button
            type="button"
            onClick={logout}
            className="h-9 px-4 rounded-lg bg-[#1C1C1C] border border-[#292929] text-xs font-medium text-[#A1A1AA] hover:text-white cursor-pointer"
          >
            Logout
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setIsChangePasswordOpen(false)}
            className="h-9 px-4 rounded-lg bg-[#1C1C1C] border border-[#292929] text-xs font-medium text-[#A1A1AA] hover:text-white cursor-pointer"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="h-9 px-4 rounded-lg bg-[#DBE11F] hover:bg-[#c8ce1a] text-[#0B0B0B] text-xs font-semibold cursor-pointer disabled:opacity-60"
        >
          {submitting ? 'Updating...' : 'Update Password'}
        </button>
      </div>
    </form>
  );

  if (forced) {
    return (
      <div className="min-h-screen w-full bg-[#0B0B0B] flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-[#151515] border border-[#292929] rounded-xl p-6 space-y-5">
          <div className="flex flex-col gap-3">
            <img
              src="/zaynlo-logo.png"
              alt="Zaynlo"
              className="h-7 w-auto object-contain object-left"
            />
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-[#DBE11F]/15 border border-[#DBE11F]/30 text-[#DBE11F] flex items-center justify-center shrink-0">
                <KeyRound className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-white">Change Temporary Password</h2>
                <p className="text-xs text-[#A1A1AA]">Required security step on first login</p>
              </div>
            </div>
          </div>
          {formBody}
        </div>
      </div>
    );
  }

  return (
    <Modal
      isOpen={isChangePasswordOpen}
      onClose={() => setIsChangePasswordOpen(false)}
      title="Change Password"
      subtitle="Update your account credentials"
      maxWidth="max-w-md"
    >
      {formBody}
    </Modal>
  );
}
