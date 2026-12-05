const mongoose = require('mongoose');

const syncLogSchema = new mongoose.Schema(
  {
    source: {
      type: String,
      enum: ['whatsapp_atlas', 'whatsapp_webhook', 'manual_sync'],
      default: 'whatsapp_atlas',
    },
    status: {
      type: String,
      enum: ['success', 'error', 'warning'],
      default: 'success',
    },
    recordsProcessed: {
      type: Number,
      default: 0,
    },
    unrecognizedCount: {
      type: Number,
      default: 0,
    },
    unrecognizedDetails: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
    message: {
      type: String,
      default: '',
    },
    triggeredBy: {
      type: String,
      default: 'system',
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

syncLogSchema.index({ createdAt: -1 });

module.exports = mongoose.model('SyncLog', syncLogSchema);
