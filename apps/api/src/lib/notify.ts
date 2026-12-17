import { NotificationModel } from '../models/index.js';

/**
 * Notification events (spec: Notifications). Messages are queued here and sent
 * by the every-minute job, through the WhatsApp, SMS and email providers once
 * they are configured. Until then they are only logged.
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
  | 'hajj_received'
  | 'booking_expired';

export interface Recipient {
  mobile?: string;
  email?: string;
  /** The account, for app push notifications. */
  userId?: string;
}

export async function notify(event: NotifyEvent, to: Recipient, data: Record<string, unknown> = {}, opts: { staff?: boolean; channels?: ('whatsapp' | 'sms' | 'email')[] } = {}) {
  const channels = opts.channels ?? ['whatsapp', 'sms', 'email'];
  const docs = [];
  for (const ch of channels) {
    const addr = ch === 'email' ? to.email : to.mobile;
    if (addr) docs.push({ channel: ch, to: addr, template: event, data });
  }
  if (opts.staff) docs.push({ channel: 'staff', template: event, data });
  if (docs.length) await NotificationModel.insertMany(docs);
}
