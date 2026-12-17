import { NotificationModel } from '../models/index.js';

/**
 * Notification events (spec: Notifications). Each one is queued here, once per
 * channel, and sent by the every-minute job (services/notifications.ts), so a
 * slow provider never slows down a booking.
 */
export type NotifyEvent =
  | 'otp'
  | 'booking_received'
  | 'booking_accepted'
  | 'booking_rejected'
  | 'receipt_uploaded'
  | 'payment_verified'
  | 'payment_rejected'
  | 'balance_reminder'
  | 'document_uploaded'
  | 'agent_approved'
  | 'agent_rejected'
  | 'agent_registered'
  | 'hajj_received'
  | 'booking_expired'
  | 'vendor_cost_changed'
  | 'vendor_item_added'
  | 'vendor_account';

export interface Recipient {
  mobile?: string;
  email?: string;
  /** The account, for app push notifications. */
  userId?: string;
}

export type SendChannel = 'whatsapp' | 'sms' | 'email' | 'push';

export async function notify(event: NotifyEvent, to: Recipient, data: Record<string, unknown> = {}, opts: { staff?: boolean; channels?: SendChannel[] } = {}) {
  const channels = opts.channels ?? ['whatsapp', 'sms', 'email', 'push'];
  const docs = [];
  for (const ch of channels) {
    const addr = ch === 'email' ? to.email : ch === 'push' ? to.userId : to.mobile;
    if (addr) docs.push({ channel: ch, to: addr, template: event, data });
  }
  if (opts.staff) docs.push({ channel: 'staff', template: event, data });
  if (docs.length) await NotificationModel.insertMany(docs);
}
