import { Schema, model, Types } from 'mongoose';

export const ActivityLogModel = model(
  'ActivityLog',
  new Schema({
    staff: { type: Types.ObjectId, ref: 'User' },
    action: { type: String, required: true },
    record: { type: String },
    recordId: Types.ObjectId,
    before: Schema.Types.Mixed,
    after: Schema.Types.Mixed,
    at: { type: Date, default: Date.now, index: true },
  }),
);

export const NotificationModel = model(
  'Notification',
  new Schema({
    channel: { type: String, enum: ['whatsapp', 'sms', 'email', 'push', 'staff'], required: true },
    to: String,
    template: { type: String, required: true },
    data: Schema.Types.Mixed,
    status: { type: String, enum: ['queued', 'sent', 'failed'], default: 'queued', index: true },
    error: String,
    sentAt: Date,
  }, { timestamps: true }),
);
