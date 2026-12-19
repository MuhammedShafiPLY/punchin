// Complete RBAC API client with HTTP-only cookie + resilient Bearer fallback

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const TOKEN_KEY = 'zaynlo_session_token';

let unauthorizedHandler = null;
export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = fn;
}

export function getSessionToken() {
  try {
    return window.sessionStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setSessionToken(token) {
  try {
    if (token) window.sessionStorage.setItem(TOKEN_KEY, token);
    else window.sessionStorage.removeItem(TOKEN_KEY);
  } catch {}
}

async function request(path, options = {}) {
  const url = `${API_BASE}${path}`;
  const token = getSessionToken();
  const res = await fetch(url, {
    credentials: 'include',
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/api/auth/login') && !path.startsWith('/api/auth/me')) {
      setSessionToken('');
      unauthorizedHandler?.(data.error || 'Session expired. Please sign in again.');
    }
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

function qs(params = {}) {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') sp.set(k, String(v));
  });
  const str = sp.toString();
  return str ? `?${str}` : '';
}

export const api = {
  getHealth: () => request('/api/health'),

  // Auth
  login: (email, password) =>
    request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  logout: () => request('/api/auth/logout', { method: 'POST' }),
  me: () => request('/api/auth/me'),
  changePassword: (currentPassword, newPassword) =>
    request('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),
  getRecoveryOptions: () => request('/api/auth/recovery-options'),
  adminRecoveryReset: (payload) =>
    request('/api/auth/admin-recovery', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  forgotPassword: (email) =>
    request('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
  resetPasswordWithOtp: (payload) =>
    request('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Managers (Super Admin only)
  getManagers: (params) => request(`/api/managers${qs(params)}`),
  createManager: (payload) =>
    request('/api/managers', { method: 'POST', body: JSON.stringify(payload) }),
  updateManager: (id, payload) =>
    request(`/api/managers/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  resetManagerPassword: (id, temporaryPassword) =>
    request(`/api/managers/${encodeURIComponent(id)}/reset-password`, {
      method: 'POST',
      body: JSON.stringify({ temporaryPassword }),
    }),

  // Staff / Employees
  getEmployees: (params) => request(`/api/employees${qs(params)}`),
  getEmployee: (id) => request(`/api/employees/${encodeURIComponent(id)}`),
  createEmployee: (payload) =>
    request('/api/employees', { method: 'POST', body: JSON.stringify(payload) }),
  updateEmployee: (id, payload) =>
    request(`/api/employees/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  createOrResetEmployeeAccount: (id, payload) =>
    request(`/api/employees/${encodeURIComponent(id)}/account`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Attendance
  getDashboard: (params) => request(`/api/attendance/dashboard${qs(params)}`),
  getSheet: (params) => request(`/api/attendance/sheet${qs(params)}`),
  getMatrix: (params) => request(`/api/attendance/matrix${qs(params)}`),
  getMyAttendance: (params) => request(`/api/attendance/my${qs(params)}`),
  getEmployeeReport: (empId, params) =>
    request(`/api/attendance/employee/${encodeURIComponent(empId)}${qs(params)}`),
  getAttendanceHistory: (id) =>
    request(`/api/attendance/${encodeURIComponent(id)}/history`),
  editAttendance: (id, payload) =>
    request(`/api/attendance/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  createManualAttendance: (payload) =>
    request('/api/attendance/manual', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Leaves & Holidays
  getLeaves: (params) => request(`/api/leaves${qs(params)}`),
  requestLeave: (payload) =>
    request('/api/leaves', { method: 'POST', body: JSON.stringify(payload) }),
  reviewLeave: (id, payload) =>
    request(`/api/leaves/${encodeURIComponent(id)}/review`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  getHolidays: () => request('/api/holidays'),
  createHoliday: (payload) =>
    request('/api/holidays', { method: 'POST', body: JSON.stringify(payload) }),
  updateHoliday: (id, payload) =>
    request(`/api/holidays/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  // Attendance Correction Requests
  getCorrections: () => request('/api/corrections'),
  submitCorrection: (payload) =>
    request('/api/corrections', { method: 'POST', body: JSON.stringify(payload) }),
  reviewCorrection: (id, payload) =>
    request(`/api/corrections/${encodeURIComponent(id)}/review`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  // Admin Settings, Audit Logs & WhatsApp Sync
  getSettings: () => request('/api/settings'),
  updateSettings: (payload) =>
    request('/api/settings', { method: 'PUT', body: JSON.stringify(payload) }),
  getAuditLogs: (params) => request(`/api/audit-logs${qs(params)}`),
  getSyncLogs: () => request('/api/sync-logs'),
  triggerWhatsappSync: () => request('/api/whatsapp/sync', { method: 'POST' }),
};
