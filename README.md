# Zaynlo Attendance Management System (v3.0)

An enterprise-grade, dark-mode SaaS **Employee Attendance Management System** integrated with **WhatsApp Automation** and **MongoDB Atlas**, featuring strict Role-Based Access Control (Super Admin, Manager, Staff), audit-logged manual attendance editing, and a staff self-service portal.

---

## Core Architecture & Roles

### 1. Super Admin
- Complete system control: Dashboard KPIs, Daily Attendance Sheet, Monthly Attendance Matrix, Staff Management, Manager Management, Individual Reports, Leave Approval, Holiday Calendar, Correction Requests, Activity/Audit Logs, and Company Policy Settings.
- Exclusive privileges: Edit punch-in/punch-out timestamps & statuses (mandatory reason logged to immutable `AuditLog`), create/manage Manager accounts, activate/deactivate staff, reset passwords, trigger manual WhatsApp sync, configure office timings/break/overtime rules.

### 2. Manager (Restricted Admin)
- View attendance dashboards, daily sheets, monthly matrices, and individual reports.
- Add/edit staff information and create new staff portal accounts.
- Review (approve/reject) staff leave requests and export CSV reports.
- Explicitly blocked on the backend from editing attendance timestamps, managing managers, altering system settings, viewing audit logs, or deactivating employees.

### 3. Staff Self-Service Portal
- Strict per-employee data isolation enforced on every endpoint.
- View personal today status, attendance history, monthly calendar, daily/monthly worked hours, late arrivals, and leave records.
- Submit leave applications, submit attendance correction requests, download personal CSV reports, and change password.

---

## Attendance Engine Rules

- **Attendance Status**: `Present`, `Late`, `Absent`, `Leave`, `Half Day`, `Holiday`, `Weekly Off`, `Pending`.
- **Live Session Status** (independent from attendance classification): `Working`, `On Break`, `Completed`, `Missing Punch-Out`, `Not Started`.
- Completed workdays remain `Present` or `Late` (never overwritten to `Signed-Out`), while future dates, approved leaves, active holidays, 2nd Saturdays (configurable), weekly offs, and in-progress shifts before cutoff are never falsely marked `Absent`.
- Manual admin overrides (`isManuallyEdited: true`) are preserved safely when incoming WhatsApp events arrive.

---

## Environment Setup (`server/.env`)

Copy `server/.env.example` to `server/.env` and configure:

```env
MONGODB_URI="mongodb+srv://<username>:<password>@cluster0.example.mongodb.net/?retryWrites=true&w=majority"
TIMEZONE="Asia/Kolkata"
PORT=5000
JWT_SECRET="replace-with-a-strong-64-char-random-secret"
INITIAL_ADMIN_EMAIL="admin@yourcompany.com"
INITIAL_ADMIN_PASSWORD="temporary-password-change-me"
WHATSAPP_WEBHOOK_SECRET="optional-webhook-secret"
CORS_ORIGIN="http://localhost:3000"
```

---

## Scripts & Local Development

- **Initialize Super Admin once** (idempotent — skipped if a `super_admin` already exists):
  ```bash
  npm run setup:admin
  ```
- **Run unit & API integration tests**:
  ```bash
  npm test
  ```
- **Start Backend + Frontend in development**:
  ```bash
  npm run dev:all
  ```
  - Frontend: `http://localhost:3000`
  - Express API: `http://localhost:5000`
- **Build production frontend bundle**:
  ```bash
  npm run build
  ```

---

## Vercel Production Deployment

1. Push the repository to GitHub (`vercel.json` routes `/api/*` to `api/index.js` and builds static assets to `dist/`).
2. In Vercel **Project Settings → Environment Variables**, configure:
   - `MONGODB_URI`
   - `JWT_SECRET`
   - `TIMEZONE` (`Asia/Kolkata`)
   - `INITIAL_ADMIN_EMAIL`
   - `INITIAL_ADMIN_PASSWORD`
   - `WHATSAPP_WEBHOOK_SECRET` (optional)
   - `CORS_ORIGIN` (your Vercel production URL)
3. Deploy and sign in using your configured Super Admin credentials. You will be prompted to change the temporary password immediately on first login.
