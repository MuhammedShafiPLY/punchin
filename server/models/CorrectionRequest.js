const mongoose = require('mongoose');

const correctionRequestSchema = new mongoose.Schema(
  {
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      default: null,
      index: true,
    },
    empId: {
      type: String,
      default: null,
      trim: true,
    },
    employeeName: {
      type: String,
      required: true,
      trim: true,
    },
    phoneNumber: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    attendanceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Attendance',
      default: null,
    },
    date: {
      type: String, // YYYY-MM-DD
      required: true,
      index: true,
    },
    requestedPunchIn: {
      type: String, // HH:MM (24h) or "09:30 AM"
      default: null,
    },
    requestedPunchOut: {
      type: String,
      default: null,
    },
    requestedStatus: {
      type: String,
      enum: ['Present', 'Late', 'Half Day', 'Leave'],
      default: 'Present',
    },
    reason: {
      type: String,
      required: [true, 'Correction reason is required'],
      trim: true,
    },
    status: {
      type: String,
      enum: ['Pending', 'Approved', 'Rejected'],
      default: 'Pending',
      index: true,
    },
    reviewedBy: {
      type: String,
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    reviewNote: {
      type: String,
      default: null,
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('CorrectionRequest', correctionRequestSchema);
