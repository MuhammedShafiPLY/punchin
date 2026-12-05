const mongoose = require('mongoose');

const systemSettingSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: 'company_policy',
      unique: true,
    },
    companyName: {
      type: String,
      default: 'Zaynlo',
    },
    officeStartTime: {
      type: String, // 24h "09:30"
      default: '09:30',
    },
    officeEndTime: {
      type: String, // 24h "17:30"
      default: '17:30',
    },
    timezone: {
      type: String,
      default: 'Asia/Kolkata',
    },
    workingDays: {
      type: [Number], // 0=Sun..6=Sat
      default: [1, 2, 3, 4, 5, 6],
    },
    weeklyOffDays: {
      type: [Number],
      default: [0],
    },
    secondSaturdayHoliday: {
      type: Boolean,
      default: true,
    },
    gracePeriodMinutes: {
      type: Number,
      default: 10,
    },
    standardDailyHours: {
      type: Number,
      default: 8,
    },
    halfDayThresholdHours: {
      type: Number,
      default: 4,
    },
    breakDeductionPolicy: {
      type: String,
      enum: ['none', 'gaps_only', 'fixed'],
      default: 'gaps_only',
    },
    fixedBreakMinutes: {
      type: Number,
      default: 0,
    },
    overtimeEnabled: {
      type: Boolean,
      default: true,
    },
    overtimeThresholdHours: {
      type: Number,
      default: 8,
    },
    allowOvernightSessions: {
      type: Boolean,
      default: false,
    },
    absenceCutoffTime: {
      type: String, // 24h "18:00"
      default: '18:00',
    },
    whatsappGroupName: {
      type: String,
      default: 'Attendance Zaynlo 9:30 - 5:30🤝🏻',
    },
    whatsappAutoSync: {
      type: Boolean,
      default: true,
    },
    updatedBy: {
      type: String,
      default: 'system',
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('SystemSetting', systemSettingSchema);
