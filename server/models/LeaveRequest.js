const mongoose = require('mongoose');

const leaveRequestSchema = new mongoose.Schema(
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
    leaveType: {
      type: String,
      enum: ['Casual', 'Sick', 'Earned', 'Unpaid', 'Emergency'],
      default: 'Casual',
    },
    fromDate: {
      type: String, // YYYY-MM-DD
      required: true,
      index: true,
    },
    toDate: {
      type: String, // YYYY-MM-DD
      required: true,
      index: true,
    },
    daysCount: {
      type: Number,
      default: 1,
    },
    reason: {
      type: String,
      required: [true, 'Leave reason is required'],
      trim: true,
    },
    status: {
      type: String,
      enum: ['Pending', 'Approved', 'Rejected'],
      default: 'Pending',
      index: true,
    },
    source: {
      type: String,
      enum: ['portal', 'whatsapp', 'admin'],
      default: 'portal',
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

leaveRequestSchema.index({ phoneNumber: 1, fromDate: 1, toDate: 1 });

module.exports = mongoose.model('LeaveRequest', leaveRequestSchema);
