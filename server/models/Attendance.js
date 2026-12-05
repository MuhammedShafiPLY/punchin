const mongoose = require('mongoose');

const sessionSchema = new mongoose.Schema(
  {
    sessionNumber: {
      type: Number,
      required: true,
    },
    signInTime: {
      type: Date,
      required: true,
    },
    signInTimeStr: {
      type: String,
      default: null,
    },
    signOutTime: {
      type: Date,
      default: null,
    },
    signOutTimeStr: {
      type: String,
      default: null,
    },
    durationMinutes: {
      type: Number,
      default: 0,
    },
    durationStr: {
      type: String,
      default: null,
    },
    note: {
      type: String,
      default: null,
      trim: true,
    },
    source: {
      type: String,
      enum: ['whatsapp', 'admin', 'correction'],
      default: 'whatsapp',
    },
  },
  { _id: false }
);

const rawEventSchema = new mongoose.Schema(
  {
    messageId: { type: String, default: null },
    eventType: { type: String, default: 'UNKNOWN' },
    rawText: { type: String, default: null },
    receivedAt: { type: Date, default: Date.now },
    senderRaw: { type: String, default: null },
  },
  { _id: false }
);

const attendanceSchema = new mongoose.Schema(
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
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
    },
    phoneNumber: {
      type: String,
      required: [true, 'Phone number is required'],
      trim: true,
      index: true,
    },
    date: {
      type: String, // "YYYY-MM-DD" in Asia/Kolkata
      required: [true, 'Date string is required'],
      index: true,
    },
    sessions: {
      type: [sessionSchema],
      default: [],
    },
    firstSignInTime: {
      type: Date,
      default: null,
    },
    firstSignInTimeStr: {
      type: String,
      default: null,
    },
    lastSignOutTime: {
      type: Date,
      default: null,
    },
    lastSignOutTimeStr: {
      type: String,
      default: null,
    },
    // Backwards-compatible WhatsApp_Automation & legacy fields
    signInTime: {
      type: Date,
      default: null,
    },
    signOutTime: {
      type: Date,
      default: null,
    },
    punchInTime: {
      type: String,
      default: null,
    },
    punchOutTime: {
      type: String,
      default: null,
    },
    reason: {
      type: String,
      default: null,
    },
    totalMinutesWorked: {
      type: Number,
      default: 0,
    },
    breakMinutes: {
      type: Number,
      default: 0,
    },
    overtimeMinutes: {
      type: Number,
      default: 0,
    },
    totalHours: {
      type: String,
      default: '0 minutes',
    },
    status: {
      type: String,
      enum: [
        'Present',
        'Signed-Out',
        'Late',
        'Absent',
        'Leave',
        'Half Day',
        'Holiday',
        'Weekly Off',
        'Pending',
      ],
      default: 'Present',
      index: true,
    },
    note: {
      type: String,
      default: null,
      trim: true,
    },
    // Admin correction protection & audit metadata
    isManuallyEdited: {
      type: Boolean,
      default: false,
      index: true,
    },
    manualOverrideFields: {
      type: [String],
      default: [],
    },
    lastEditedBy: {
      type: String,
      default: null,
    },
    lastEditedAt: {
      type: Date,
      default: null,
    },
    editReason: {
      type: String,
      default: null,
    },
    rawWhatsappEvents: {
      type: [rawEventSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

attendanceSchema.index({ phoneNumber: 1, date: 1 }, { unique: true });
attendanceSchema.index({ date: -1, status: 1 });

module.exports = mongoose.model('Attendance', attendanceSchema);
