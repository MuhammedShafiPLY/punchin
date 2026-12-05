# Zaynlo — WhatsApp Attendance Admin Panel (Sheet Model)

An Admin-only Attendance Management Portal built directly on top of the **MongoDB Atlas** database populated by your **`WhatsApp_Automation`** bot (`D:\Zaynlo\Zaynlo Website\WhatsApp_Automation`).

---

## ✨ Key Admin Features

1. **Attendance Sheet (Daily Sheet + Monthly Matrix)**
   - **Daily Sheet**: Excel-like grid showing `#`, `Staff Name`, `WhatsApp Number`, `Date`, `Sign In`, `Sign Out`, `Sessions`, `Worked Hours`, inline `Status` (`Present`, `Signed-Out`, `Late`, `Leave`), and `WhatsApp Note`.
   - **Monthly Matrix Sheet**: Full month register (`01`..`31` × Staff) with color-coded status cells (`P`, `SO`, `L`, `LV`) and monthly worked hours. Click any cell to inspect timestamps and notes.
   - **Expandable Multi-Session Logs**: View every Sign-In / Sign-Out session and break duration recorded via WhatsApp.
   - **One-Click CSV Export**: Export Daily Sheet or Monthly Matrix directly for Excel / Google Sheets.

2. **Add Staff & Roster Management**
   - Add new employees with their WhatsApp Phone Number (including country code), Department, Role, and Shift timings.
   - Automatically discovers any WhatsApp sender present in the MongoDB `attendances` collection.

3. **Individual Data Sheet**
   - Select any staff member and month to inspect their daily attendance sheet, multi-session breakdown, hours worked, daily average, late/leave counts, and Print/PDF or CSV export.

---

## ⚙️ Local Setup & Run

1. Copy `server/.env.example` to `server/.env` and set your `MONGODB_URI` (same MongoDB Atlas URI used in `WhatsApp_Automation`):
   ```env
   MONGODB_URI="mongodb+srv://<user>:<password>@cluster0.mongodb.net/attendance_db"
   TIMEZONE="Asia/Kolkata"
   PORT=5000
   ```
   *(Locally, `server/index.js` also checks `../../WhatsApp_Automation/.env` as a fallback.)*

2. Start both the API server and Admin Panel together:
   ```bash
   npm run dev:all
   ```
   Open [http://localhost:3000](http://localhost:3000).
