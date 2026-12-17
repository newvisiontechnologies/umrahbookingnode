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
    /** skipped = the provider for this channel is not set up yet. */
    status: { type: String, enum: ['queued', 'sent', 'failed', 'skipped'], default: 'queued', index: true },
    attempts: { type: Number, default: 0 },
    error: String,
    sentAt: Date,
  }, { timestamps: true }),
);

/** Message templates for WhatsApp, SMS, email and app push, editable in the dashboard. */
export const NotificationTemplateModel = model(
  'NotificationTemplate',
  new Schema({
    event: { type: String, required: true },
    channel: { type: String, enum: ['whatsapp', 'sms', 'email', 'push', 'staff'], required: true },
    subject: String,
    body: { type: String, required: true },
    active: { type: Boolean, default: true },
  }, { timestamps: true }).index({ event: 1, channel: 1 }, { unique: true }),
);

/** Expo push tokens of the mobile app, one per device. */
export const PushTokenModel = model(
  'PushToken',
  new Schema({
    user: { type: Types.ObjectId, ref: 'User', required: true, index: true },
    token: { type: String, required: true, unique: true },
    platform: { type: String, enum: ['ios', 'android', 'web'] },
  }, { timestamps: true }),
);

/** Staff roles: edited built-in roles and new ones made by Super Admin. */
export const RoleModel = model(
  'Role',
  new Schema({
    key: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    permissions: { type: Map, of: { type: String, enum: ['full', 'view', 'none'] } },
  }, { timestamps: true }),
);
