// API Client for Zaynlo WhatsApp Attendance Admin Panel

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

async function request(path, options = {}) {
  const url = `${API_BASE}${path}`;
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  getHealth: () => request('/api/health'),
  connectMongo: (mongoUri) =>
    request('/api/connect', {
      method: 'POST',
      body: JSON.stringify({ mongoUri }),
    }),
  getEmployees: () => request('/api/employees'),
  saveEmployee: (payload) =>
    request('/api/employees', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateEmployee: (phoneNumber, payload) =>
    request(`/api/employees/${encodeURIComponent(phoneNumber)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteEmployee: (phoneNumber) =>
    request(`/api/employees/${encodeURIComponent(phoneNumber)}`, {
      method: 'DELETE',
    }),
  getDates: () => request('/api/attendance/dates'),
  getTodayAttendance: (date) =>
    request(`/api/attendance/today${date ? `?date=${encodeURIComponent(date)}` : ''}`),
  getAttendance: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, v);
    });
    const q = qs.toString();
    return request(`/api/attendance${q ? `?${q}` : ''}`);
  },
  getEmployeeHistory: (phoneNumber, month) =>
    request(
      `/api/attendance/employee/${encodeURIComponent(phoneNumber)}${
        month ? `?month=${encodeURIComponent(month)}` : ''
      }`
    ),
  updateAttendanceRecord: (id, payload) =>
    request(`/api/attendance/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
};
