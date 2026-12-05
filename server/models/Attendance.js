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
  },
  { _id: false }
);

const attendanceSchema = new mongoose.Schema(
  {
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
      type: String, // "YYYY-MM-DD"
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
    signInTime: {
      type: Date,
      default: null,
    },
    signOutTime: {
      type: Date,
      default: null,
    },
    totalMinutesWorked: {
      type: Number,
      default: 0,
    },
    totalHours: {
      type: String,
      default: '0 minutes',
    },
    status: {
      type: String,
      enum: ['Present', 'Signed-Out', 'Leave', 'Late'],
      default: 'Present',
    },
    note: {
      type: String,
      default: null,
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

attendanceSchema.index({ phoneNumber: 1, date: 1 }, { unique: true });

module.exports = mongoose.model('Attendance', attendanceSchema);
