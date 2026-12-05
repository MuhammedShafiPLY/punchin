const mongoose = require('mongoose');

const employeeSchema = new mongoose.Schema(
  {
    empId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    phoneNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    whatsappNumber: {
      type: String,
      trim: true,
      index: true,
    },
    privacyLid: {
      type: String,
      default: null,
      trim: true,
      index: true,
    },
    role: {
      type: String,
      default: 'Team Member',
      trim: true,
    },
    designation: {
      type: String,
      default: 'Team Member',
      trim: true,
    },
    department: {
      type: String,
      default: 'Engineering',
      trim: true,
      index: true,
    },
    email: {
      type: String,
      default: '',
      lowercase: true,
      trim: true,
    },
    photoUrl: {
      type: String,
      default: '',
      trim: true,
    },
    employmentType: {
      type: String,
      enum: ['Full-time', 'Part-time', 'Contract', 'Intern', 'Executive', 'Full-time Regular'],
      default: 'Full-time',
    },
    status: {
      type: String,
      enum: ['Active', 'Inactive'],
      default: 'Active',
      index: true,
    },
    joinedDate: {
      type: String,
      default: '',
    },
    shiftStart: {
      type: String,
      default: '09:30 AM',
    },
    shiftEnd: {
      type: String,
      default: '05:30 PM',
    },
    workSchedule: {
      startTime: { type: String, default: '09:30' },
      endTime: { type: String, default: '17:30' },
      workingDays: { type: [Number], default: [1, 2, 3, 4, 5, 6] },
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

employeeSchema.index(
  { email: 1 },
  { unique: true, partialFilterExpression: { email: { $type: 'string', $gt: '' } } }
);

module.exports = mongoose.model('Employee', employeeSchema);
