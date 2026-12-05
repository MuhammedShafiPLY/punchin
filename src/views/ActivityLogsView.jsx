import React, { useCallback, useEffect, useState } from 'react';
import {
  Search,
  RefreshCw,
  ShieldAlert,
  ChevronLeft,
  ChevronRight,
  Eye,
} from 'lucide-react';
import { api } from '../utils/api';
import Modal from '../components/ui/Modal';
import { SkeletonTable } from '../components/ui/Skeleton';

const ACTION_FILTERS = [
  { value: 'all', label: 'All Actions' },
  { value: 'LOGIN_SUCCESS', label: 'Login Success' },
  { value: 'LOGIN_FAILED', label: 'Login Failed' },
  { value: 'PASSWORD_CHANGED', label: 'Password Changed' },
  { value: 'ATTENDANCE_EDITED', label: 'Attendance Edited' },
  { value: 'ATTENDANCE_CREATED', label: 'Attendance Created' },
  { value: 'STAFF_CREATED', label: 'Staff Created' },
  { value: 'STAFF_UPDATED', label: 'Staff Updated' },
  { value: 'MANAGER_CREATED', label: 'Manager Created' },
  { value: 'MANAGER_UPDATED', label: 'Manager Updated' },
  { value: 'LEAVE_APPROVED', label: 'Leave Approved' },
  { value: 'LEAVE_REJECTED', label: 'Leave Rejected' },
  { value: 'HOLIDAY_CREATED', label: 'Holiday Created' },
  { value: 'SETTINGS_UPDATED', label: 'Settings Updated' },
  { value: 'WHATSAPP_SYNC', label: 'WhatsApp Sync' },
];

export default function ActivityLogsView() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [actionFilter, setActionFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const [detailLog, setDetailLog] = useState(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.getAuditLogs({
        action: actionFilter,
        search,
        page,
        limit: 25,
      });
      setLogs(data.logs || []);
      setTotalPages(data.totalPages || 1);
      setTotalCount(data.totalCount || 0);
    } catch (err) {
      setError(err.message || 'Failed to load audit logs');
    } finally {
      setLoading(false);
    }
  }, [actionFilter, search, page]);

  useEffect(() => {
    const t = setTimeout(loadLogs, 200);
    return () => clearTimeout(t);
  }, [loadLogs]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-[#151515] border border-[#292929] rounded-xl p-4">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-[#A1A1AA] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search actor email, target, reason..."
              className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white placeholder:text-[#A1A1AA] focus:outline-none focus:border-[#DBE11F]"
            />
          </div>

          <select
            value={actionFilter}
            onChange={(e) => {
              setActionFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 px-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#DBE11F]"
          >
            {ACTION_FILTERS.map((a) => (
              <option key={a.value} value={a.value}>
                {a.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-[#A1A1AA] px-2.5 py-1 rounded-lg bg-[#1C1C1C] border border-[#292929]">
            {totalCount} audit events
          </span>
          <button
            type="button"
            onClick={loadLogs}
            className="h-9 px-3 rounded-lg bg-[#1C1C1C] hover:bg-[#292929] border border-[#292929] text-[#A1A1AA] hover:text-white cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {loading ? (
        <SkeletonTable rows={8} cols={6} />
      ) : error ? (
        <div className="bg-[#151515] border border-[#EF4444]/40 rounded-xl p-6 text-center space-y-3">
          <p className="text-sm text-[#EF4444]">{error}</p>
          <button
            type="button"
            onClick={loadLogs}
            className="h-9 px-4 rounded-lg bg-[#1C1C1C] text-white text-sm border border-[#292929] cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : logs.length === 0 ? (
        <div className="bg-[#151515] border border-[#292929] rounded-xl p-12 text-center space-y-3">
          <ShieldAlert className="w-8 h-8 text-[#DBE11F] mx-auto" />
          <p className="text-white font-medium">No Audit Events Found</p>
          <p className="text-sm text-[#A1A1AA]">
            Security-critical actions, logins, attendance edits, and configuration updates are logged immutably here.
          </p>
        </div>
      ) : (
        <div className="bg-[#151515] border border-[#292929] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[#101010] border-b border-[#292929] text-[11px] uppercase tracking-wider text-[#A1A1AA]">
                <tr>
                  <th className="py-3 px-4 font-semibold">Timestamp</th>
                  <th className="py-3 px-4 font-semibold">Action</th>
                  <th className="py-3 px-4 font-semibold">Actor</th>
                  <th className="py-3 px-4 font-semibold">Target</th>
                  <th className="py-3 px-4 font-semibold">Reason / Details</th>
                  <th className="py-3 px-4 font-semibold text-right">Diff</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#292929] text-sm">
                {logs.map((log) => (
                  <tr key={log._id} className="hover:bg-[#1C1C1C]/50">
                    <td className="py-3 px-4 text-xs text-[#A1A1AA] whitespace-nowrap font-mono">
                      {new Date(log.createdAt).toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-mono border ${
                          log.action?.includes('FAILED') || log.action?.includes('REJECTED')
                            ? 'bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/30'
                            : log.action?.includes('EDITED') || log.action?.includes('SETTINGS')
                            ? 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/30'
                            : 'bg-[#1C1C1C] text-[#DBE11F] border-[#292929]'
                        }`}
                      >
                        {log.action}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <p className="text-white text-xs">{log.actorEmail || 'system'}</p>
                      <p className="text-[11px] text-[#A1A1AA] uppercase">{log.actorRole || 'system'}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="text-white text-xs">{log.targetLabel || '—'}</p>
                      <p className="text-[11px] text-[#A1A1AA]">{log.targetType}</p>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#A1A1AA] max-w-xs truncate">
                      {log.reason || '—'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setDetailLog(log)}
                        className="p-1.5 rounded-lg bg-[#1C1C1C] hover:bg-[#292929] text-[#A1A1AA] hover:text-white border border-[#292929] cursor-pointer"
                        title="Inspect audit snapshot"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3 bg-[#101010] border-t border-[#292929] flex items-center justify-between text-xs text-[#A1A1AA]">
            <span>
              Page {page} of {totalPages}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="h-8 px-2.5 rounded-lg bg-[#1C1C1C] border border-[#292929] text-white disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="h-8 px-2.5 rounded-lg bg-[#1C1C1C] border border-[#292929] text-white disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      <Modal
        isOpen={Boolean(detailLog)}
        onClose={() => setDetailLog(null)}
        title={`Audit Snapshot: ${detailLog?.action || ''}`}
        subtitle={detailLog ? new Date(detailLog.createdAt).toLocaleString('en-IN') : ''}
        maxWidth="max-w-2xl"
      >
        {detailLog && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 p-3 rounded-lg bg-[#101010] border border-[#292929]">
              <div>
                <span className="text-[#A1A1AA] block">Actor</span>
                <span className="text-white">{detailLog.actorEmail} ({detailLog.actorRole})</span>
              </div>
              <div>
                <span className="text-[#A1A1AA] block">IP Address</span>
                <span className="text-white font-mono">{detailLog.ipAddress || '—'}</span>
              </div>
              <div className="col-span-2">
                <span className="text-[#A1A1AA] block">Target</span>
                <span className="text-white">
                  {detailLog.targetType}: {detailLog.targetLabel} ({detailLog.targetId})
                </span>
              </div>
              {detailLog.reason && (
                <div className="col-span-2">
                  <span className="text-[#A1A1AA] block">Reason</span>
                  <span className="text-[#DBE11F]">{detailLog.reason}</span>
                </div>
              )}
            </div>

            {detailLog.previousValues && (
              <div>
                <p className="text-[#A1A1AA] font-semibold mb-1.5 uppercase tracking-wider">
                  Previous Values
                </p>
                <pre className="p-3 rounded-lg bg-[#0B0B0B] border border-[#292929] text-[#EF4444] overflow-x-auto max-h-48">
                  {JSON.stringify(detailLog.previousValues, null, 2)}
                </pre>
              </div>
            )}

            {detailLog.newValues && (
              <div>
                <p className="text-[#A1A1AA] font-semibold mb-1.5 uppercase tracking-wider">
                  New Values
                </p>
                <pre className="p-3 rounded-lg bg-[#0B0B0B] border border-[#292929] text-[#22C55E] overflow-x-auto max-h-48">
                  {JSON.stringify(detailLog.newValues, null, 2)}
                </pre>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
