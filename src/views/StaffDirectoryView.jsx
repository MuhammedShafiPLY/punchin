import React, { useState } from 'react';
import { useAttendance } from '../context/AttendanceContext';
import { exportToCSV } from '../utils/csvExport';

export default function StaffDirectoryView() {
  const {
    staffList,
    addStaff,
    updateStaff,
    deleteStaff,
    setSelectedStaffPhone,
    setCurrentView,
    showToast,
  } = useAttendance();

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedDept, setSelectedDept] = useState('all');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  // Add Staff form state
  const [formName, setFormName] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formDept, setFormDept] = useState('Engineering');
  const [formRole, setFormRole] = useState('Software Engineer');
  const [formEmail, setFormEmail] = useState('');
  const [formShiftStart, setFormShiftStart] = useState('09:30 AM');
  const [formShiftEnd, setFormShiftEnd] = useState('05:30 PM');

  const handleSaveNewStaff = async (e) => {
    e.preventDefault();
    const cleanPhone = formPhone.replace(/[^0-9]/g, '');
    if (!formName.trim() || !cleanPhone) {
      showToast('Please enter staff name and WhatsApp phone number.', 'error');
      return;
    }

    await addStaff({
      name: formName.trim(),
      phoneNumber: cleanPhone,
      department: formDept,
      role: formRole.trim() || 'Team Member',
      email: formEmail.trim(),
      shiftStart: formShiftStart,
      shiftEnd: formShiftEnd,
      status: 'Active',
    });

    setFormName('');
    setFormPhone('');
    setFormEmail('');
    setIsAddModalOpen(false);
  };

  const handleExportStaffCSV = () => {
    const rows = staffList.map((s, idx) => ({
      '#': idx + 1,
      'Emp ID': s.empId || s.id,
      Name: s.name,
      'WhatsApp Phone': s.phoneNumber,
      Department: s.department,
      Role: s.role,
      Email: s.email || '',
      Shift: `${s.shiftStart || '09:30 AM'} - ${s.shiftEnd || '05:30 PM'}`,
      Status: s.status || 'Active',
    }));
    exportToCSV(`Zaynlo_Staff_Roster_${new Date().toISOString().slice(0, 10)}.csv`, rows);
    showToast('Staff roster exported to CSV.', 'download');
  };

  const filteredStaff = staffList.filter((staff) => {
    const term = searchTerm.toLowerCase();
    const matchesSearch =
      !searchTerm ||
      staff.name.toLowerCase().includes(term) ||
      (staff.empId || staff.id || '').toLowerCase().includes(term) ||
      (staff.phoneNumber || '').includes(term) ||
      (staff.role || '').toLowerCase().includes(term);

    const matchesDept = selectedDept === 'all' || staff.department === selectedDept;
    return matchesSearch && matchesDept;
  });

  return (
    <div className="flex flex-col gap-space-lg w-full">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-space-md">
        <div>
          <div className="flex items-center gap-2 text-on-surface-variant font-label-sm text-xs uppercase tracking-wider mb-1">
            <span>Zaynlo Admin Panel</span>
            <span className="text-outline-variant">/</span>
            <span className="text-primary font-semibold">Team Configuration</span>
          </div>
          <div className="flex items-center gap-2.5">
            <h1 className="font-headline-lg text-headline-lg text-on-surface">Staff Management</h1>
            <span className="px-2.5 py-0.5 rounded-full font-label-sm text-xs bg-surface-container-high text-primary font-semibold">
              {staffList.length} Members
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleExportStaffCSV}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-surface-container-lowest text-on-surface hover:bg-surface-container shadow-sm font-label-md text-sm cursor-pointer border border-surface-container"
          >
            <span className="material-symbols-outlined text-lg">download</span>
            <span>Export CSV</span>
          </button>
          <button
            onClick={() => setIsAddModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary-container text-white hover:bg-primary shadow-md font-label-md text-sm cursor-pointer font-semibold"
          >
            <span className="material-symbols-outlined text-lg">person_add</span>
            <span>Add Staff</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-3 rounded-xl shadow-sm flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 border border-outline-variant/50">
        <div className="relative flex-1 max-w-md">
          <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-outline text-lg">
            search
          </span>
          <input
            className="w-full pl-9 pr-3 py-2 bg-surface-container-low rounded-lg text-sm text-on-surface placeholder:text-outline border border-outline-variant/50 focus:outline-none focus:bg-white"
            placeholder="Search by name, WhatsApp number, or role..."
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        <div className="flex items-center gap-2">
          <select
            className="px-3 py-2 bg-surface-container-low rounded-lg text-sm text-on-surface font-medium border border-outline-variant/50 focus:outline-none cursor-pointer"
            value={selectedDept}
            onChange={(e) => setSelectedDept(e.target.value)}
          >
            <option value="all">All Departments</option>
            <option value="Engineering">Engineering</option>
            <option value="Product & Design">Product &amp; Design</option>
            <option value="Operations">Operations</option>
            <option value="Executive">Executive</option>
            <option value="Growth">Growth</option>
          </select>
        </div>
      </div>

      {/* Staff Sheet Table */}
      <div className="bg-white rounded-xl shadow-sm overflow-hidden border border-outline-variant/60">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-surface-container text-on-surface-variant border-b border-outline-variant/60 uppercase font-label-sm text-[11px] tracking-wider">
                <th className="py-2.5 px-3 border-r border-outline-variant/40 text-center w-10">#</th>
                <th className="py-2.5 px-3 border-r border-outline-variant/40">Emp ID</th>
                <th className="py-2.5 px-3 border-r border-outline-variant/40">Staff Name</th>
                <th className="py-2.5 px-3 border-r border-outline-variant/40">WhatsApp Number</th>
                <th className="py-2.5 px-3 border-r border-outline-variant/40">Department</th>
                <th className="py-2.5 px-3 border-r border-outline-variant/40">Role</th>
                <th className="py-2.5 px-3 border-r border-outline-variant/40">Shift</th>
                <th className="py-2.5 px-3 border-r border-outline-variant/40">Status</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="text-sm text-on-surface divide-y divide-outline-variant/40">
              {filteredStaff.map((staff, idx) => (
                <tr key={staff.phoneNumber || staff.id} className="hover:bg-surface-container-low/60 transition-colors">
                  <td className="py-2.5 px-3 text-center font-numeric-data text-xs text-outline bg-surface-container-low/40 border-r border-outline-variant/40">
                    {idx + 1}
                  </td>
                  <td className="py-2.5 px-3 font-numeric-data text-xs font-semibold text-primary border-r border-outline-variant/40">
                    {staff.empId || staff.id}
                  </td>
                  <td className="py-2.5 px-3 border-r border-outline-variant/40">
                    <button
                      onClick={() => {
                        setSelectedStaffPhone(staff.phoneNumber);
                        setCurrentView('individual');
                      }}
                      className="font-semibold text-on-surface hover:text-primary text-left cursor-pointer"
                    >
                      {staff.name}
                    </button>
                  </td>
                  <td className="py-2.5 px-3 font-numeric-data text-xs border-r border-outline-variant/40">
                    +{staff.phoneNumber}
                  </td>
                  <td className="py-2.5 px-3 text-xs border-r border-outline-variant/40">{staff.department}</td>
                  <td className="py-2.5 px-3 text-xs text-on-surface-variant border-r border-outline-variant/40">
                    {staff.role}
                  </td>
                  <td className="py-2.5 px-3 font-numeric-data text-xs text-on-surface-variant border-r border-outline-variant/40 whitespace-nowrap">
                    {staff.shiftStart || '09:30 AM'} – {staff.shiftEnd || '05:30 PM'}
                  </td>
                  <td className="py-2.5 px-3 border-r border-outline-variant/40">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-secondary-container/50 text-on-secondary-container">
                      <span className="w-1.5 h-1.5 rounded-full bg-secondary"></span>
                      {staff.status || 'Active'}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        onClick={() => {
                          setSelectedStaffPhone(staff.phoneNumber);
                          setCurrentView('individual');
                        }}
                        className="px-2 py-1 rounded bg-surface-container-low hover:bg-primary hover:text-white text-primary text-xs font-semibold cursor-pointer"
                        title="View Individual Sheet"
                      >
                        Sheet
                      </button>
                      <button
                        onClick={() => {
                          const newRole = prompt(`Edit role for ${staff.name}:`, staff.role);
                          if (newRole) updateStaff(staff.phoneNumber || staff.id, { role: newRole });
                        }}
                        className="p-1.5 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-container cursor-pointer"
                        title="Edit Role"
                      >
                        <span className="material-symbols-outlined text-base">edit</span>
                      </button>
                      <button
                        onClick={() => {
                          if (confirm(`Remove ${staff.name} from roster?`)) {
                            deleteStaff(staff.phoneNumber || staff.id);
                          }
                        }}
                        className="p-1.5 rounded text-on-surface-variant hover:text-error hover:bg-error-container/40 cursor-pointer"
                        title="Remove Staff"
                      >
                        <span className="material-symbols-outlined text-base">delete</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Staff Modal (Clean Admin Form - No QR) */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-inverse-surface/60 backdrop-blur-sm">
          <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl overflow-hidden border border-surface-container">
            <div className="px-6 py-4 bg-surface-container-low flex items-center justify-between border-b border-surface-container">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-primary-container text-white flex items-center justify-center">
                  <span className="material-symbols-outlined text-xl">person_add</span>
                </div>
                <div>
                  <h3 className="font-headline-md text-lg font-bold text-on-surface">Add Staff Member</h3>
                  <p className="text-xs text-on-surface-variant">
                    Link employee WhatsApp number to track attendance in MongoDB Atlas
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="p-1.5 rounded-lg text-on-surface-variant hover:bg-surface-container cursor-pointer"
              >
                <span className="material-symbols-outlined text-xl">close</span>
              </button>
            </div>

            <form onSubmit={handleSaveNewStaff} className="p-6 flex flex-col gap-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-semibold text-on-surface" htmlFor="staffName">
                    Full Name *
                  </label>
                  <input
                    id="staffName"
                    type="text"
                    required
                    placeholder="e.g. Muhammed Shafi PP"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    className="px-3 py-2 bg-surface-container-low rounded-lg text-sm border border-outline-variant/60 focus:outline-none focus:border-primary"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-semibold text-on-surface" htmlFor="staffPhone">
                    WhatsApp Number (with country code) *
                  </label>
                  <input
                    id="staffPhone"
                    type="text"
                    required
                    placeholder="e.g. 919876543210"
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    className="px-3 py-2 bg-surface-container-low rounded-lg text-sm font-numeric-data border border-outline-variant/60 focus:outline-none focus:border-primary"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-semibold text-on-surface" htmlFor="staffDept">
                    Department
                  </label>
                  <select
                    id="staffDept"
                    value={formDept}
                    onChange={(e) => setFormDept(e.target.value)}
                    className="px-3 py-2 bg-surface-container-low rounded-lg text-sm border border-outline-variant/60 focus:outline-none cursor-pointer"
                  >
                    <option value="Engineering">Engineering</option>
                    <option value="Product & Design">Product &amp; Design</option>
                    <option value="Operations">Operations</option>
                    <option value="Executive">Executive</option>
                    <option value="Growth">Growth</option>
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-semibold text-on-surface" htmlFor="staffRole">
                    Role / Designation
                  </label>
                  <input
                    id="staffRole"
                    type="text"
                    value={formRole}
                    onChange={(e) => setFormRole(e.target.value)}
                    className="px-3 py-2 bg-surface-container-low rounded-lg text-sm border border-outline-variant/60 focus:outline-none focus:border-primary"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="flex flex-col gap-1 sm:col-span-1">
                  <label className="text-xs font-semibold text-on-surface" htmlFor="shiftStart">
                    Shift Start
                  </label>
                  <input
                    id="shiftStart"
                    type="text"
                    value={formShiftStart}
                    onChange={(e) => setFormShiftStart(e.target.value)}
                    className="px-3 py-2 bg-surface-container-low rounded-lg text-sm font-numeric-data border border-outline-variant/60"
                  />
                </div>
                <div className="flex flex-col gap-1 sm:col-span-1">
                  <label className="text-xs font-semibold text-on-surface" htmlFor="shiftEnd">
                    Shift End
                  </label>
                  <input
                    id="shiftEnd"
                    type="text"
                    value={formShiftEnd}
                    onChange={(e) => setFormShiftEnd(e.target.value)}
                    className="px-3 py-2 bg-surface-container-low rounded-lg text-sm font-numeric-data border border-outline-variant/60"
                  />
                </div>
                <div className="flex flex-col gap-1 sm:col-span-1">
                  <label className="text-xs font-semibold text-on-surface" htmlFor="staffEmail">
                    Email (Optional)
                  </label>
                  <input
                    id="staffEmail"
                    type="email"
                    placeholder="name@zaynlo.com"
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    className="px-3 py-2 bg-surface-container-low rounded-lg text-sm border border-outline-variant/60"
                  />
                </div>
              </div>

              <div className="pt-3 flex items-center justify-end gap-2 border-t border-surface-container">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-lg text-sm text-on-surface-variant hover:bg-surface-container-low cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-primary text-white hover:bg-primary-container text-sm font-semibold shadow-sm cursor-pointer"
                >
                  Save Staff Member
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
