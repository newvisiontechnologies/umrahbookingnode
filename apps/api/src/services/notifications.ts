import { BankAccountModel, BookingModel, NotificationModel, NotificationTemplateModel, PushTokenModel } from '../models/index.js';
import { getSettings } from '../models/settings.js';
import { defaultTemplate, fill, type Channel, type Template } from '../lib/templates.js';
import { providers } from '../lib/providers.js';
import { notify } from '../lib/notify.js';
import { addDays } from '@umrah/shared';

const MAX_ATTEMPTS = 3;

async function templateFor(event: string, channel: Channel): Promise<Template | undefined> {
  const saved = await NotificationTemplateModel.findOne({ event, channel }).lean();
  if (saved) return saved.active ? { subject: saved.subject ?? undefined, body: saved.body } : undefined;
  return defaultTemplate(event, channel);
}

async function enrich(data: Record<string, unknown>) {
  if ('banks' in data) return data;
  const banks = await BankAccountModel.find({ active: true }).lean();
  return { ...data, banks: banks.length ? `Bank: ${banks.map((b) => `${b.bankName}, ${b.accountTitle}, ${b.accountNo}${b.iban ? `, IBAN ${b.iban}` : ''}`).join(' | ')}` : '' };
}

/**
 * Send queued notifications (run every minute). Push messages fan out to every
 * device of the account; staff alerts go to the mobiles and emails in Settings.
 */
export async function sendQueued(limit = 100) {
  const p = providers();
  const queued = await NotificationModel.find({ status: 'queued', attempts: { $lt: MAX_ATTEMPTS } }).sort({ createdAt: 1 }).limit(limit);
  const settings = queued.some((n) => n.channel === 'staff') ? await getSettings() : null;
  const counts = { sent: 0, failed: 0, skipped: 0 };
  for (const n of queued) {
    const data = await enrich((n.data ?? {}) as Record<string, unknown>);
    const t = await templateFor(n.template, n.channel as Channel);
    if (!t) {
      n.status = 'skipped';
      n.error = 'No template for this event and channel';
      await n.save();
      counts.skipped++;
      continue;
    }
    const body = fill(t.body, data);
    const subject = t.subject ? fill(t.subject, data) : undefined;
    try {
      if (n.channel === 'staff') {
        const sent = [];
        if (p.email.ready) for (const e of settings?.staffAlerts?.emails ?? []) sent.push(p.email.send(e, body, subject));
        if (p.whatsapp.ready) for (const m of settings?.staffAlerts?.mobiles ?? []) sent.push(p.whatsapp.send(m, body));
        await Promise.all(sent);
        n.status = sent.length ? 'sent' : 'skipped';
      } else if (n.channel === 'push') {
        const tokens = await PushTokenModel.find({ user: n.to }).lean();
        for (const tk of tokens) {
          await p.push.send(tk.token, body, subject).catch(async (e: Error) => {
            if (/not registered|not an expo push token/i.test(e.message)) await PushTokenModel.deleteOne({ _id: tk._id });
          });
        }
        n.status = tokens.length ? 'sent' : 'skipped';
      } else {
        const prov = p[n.channel as 'whatsapp' | 'sms' | 'email'];
        if (!prov.ready) n.status = 'skipped';
        else {
          await prov.send(n.to!, body, subject);
          n.status = 'sent';
        }
      }
      if (n.status === 'sent') n.sentAt = new Date();
      if (n.status === 'skipped') n.error = 'Provider not set up';
      counts[n.status === 'sent' ? 'sent' : 'skipped']++;
    } catch (e) {
      n.attempts = (n.attempts ?? 0) + 1;
      n.error = (e as Error).message.slice(0, 500);
      if (n.attempts >= MAX_ATTEMPTS) n.status = 'failed';
      counts.failed++;
    }
    await n.save();
  }
  return counts;
}

/**
 * Balance due reminders: bookings with money still due whose due date is within
 * 7 days (or past), at most once every 3 days.
 */
export async function balanceReminders(today = new Date().toISOString().slice(0, 10)) {
  const soon = addDays(today, 7);
  const since = new Date(Date.now() - 3 * 86_400_000);
  const due = await BookingModel.find({
    status: { $in: ['confirmed', 'voucher_issued'] },
    dueDate: { $lte: soon },
    $expr: { $gt: ['$totalPkr', { $ifNull: ['$paidPkr', 0] }] },
    $or: [{ lastReminderAt: null }, { lastReminderAt: { $lt: since } }],
  }).limit(200);
  for (const b of due) {
    await notify('balance_reminder', { mobile: b.contact?.mobile ?? undefined, email: b.contact?.email ?? undefined, userId: String(b.user) }, { ref: b.ref, balancePkr: b.totalPkr - (b.paidPkr ?? 0), dueDate: b.dueDate });
    b.lastReminderAt = new Date();
    await b.save();
  }
  return due.length;
}

/** A trip is Completed the day after its last hotel check-out (or return flight). */
export async function completeTrips(today = new Date().toISOString().slice(0, 10)) {
  const live = await BookingModel.find({ status: 'voucher_issued' }, 'items departDate history status');
  let done = 0;
  for (const b of live) {
    const end = b.items.map((i) => i.checkOut).filter(Boolean).sort().at(-1) ?? b.departDate;
    if (end && end < today) {
      b.status = 'completed';
      b.history.push({ status: 'completed', note: 'Trip ended' } as never);
      await b.save();
      done++;
    }
  }
  return done;
}
