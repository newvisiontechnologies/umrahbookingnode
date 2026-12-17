/**
 * WhatsApp, SMS, email and push providers (spec: Notifications). Each is set up
 * only through environment variables; a channel with no provider is skipped and
 * the message is marked "skipped" so it can be seen in the dashboard.
 */
import nodemailer from 'nodemailer';
import { Expo } from 'expo-server-sdk';

export interface Provider {
  ready: boolean;
  send(to: string, body: string, subject?: string): Promise<void>;
}

const env = process.env;

async function check(r: Response, what: string) {
  if (!r.ok) throw new Error(`${what} ${r.status}: ${(await r.text()).slice(0, 300)}`);
}

/** WhatsApp Business API through Twilio or 360dialog. */
function whatsapp(): Provider {
  const kind = env.WHATSAPP_PROVIDER;
  if (kind === 'twilio' && env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_WHATSAPP_FROM) {
    return {
      ready: true,
      async send(to, body) {
        const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`, {
          method: 'POST',
          headers: { Authorization: `Basic ${Buffer.from(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`).toString('base64')}`, 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ From: `whatsapp:${env.TWILIO_WHATSAPP_FROM}`, To: `whatsapp:${to}`, Body: body }),
        });
        await check(r, 'Twilio');
      },
    };
  }
  if (kind === '360dialog' && env.D360_API_KEY) {
    return {
      ready: true,
      async send(to, body) {
        const r = await fetch(env.D360_URL ?? 'https://waba-v2.360dialog.io/messages', {
          method: 'POST',
          headers: { 'D360-API-KEY': env.D360_API_KEY!, 'Content-Type': 'application/json' },
          body: JSON.stringify({ messaging_product: 'whatsapp', recipient_type: 'individual', to: to.replace('+', ''), type: 'text', text: { body } }),
        });
        await check(r, '360dialog');
      },
    };
  }
  return { ready: false, async send() {} };
}

/**
 * Pakistani SMS gateways differ, so the gateway is one URL with {to}, {message}
 * and {sender} placeholders, e.g. SMS_URL=https://gateway.example.pk/api?key=..&to={to}&msg={message}&mask={sender}
 * SMS_METHOD=POST sends the same fields as a form instead.
 */
function sms(): Provider {
  if (!env.SMS_URL) return { ready: false, async send() {} };
  return {
    ready: true,
    async send(to, body) {
      const sender = env.SMS_SENDER ?? 'UmrahBooking';
      const digits = env.SMS_NUMBER_FORMAT === 'local' ? to.replace(/^\+92/, '0') : to.replace('+', '');
      const fill = (s: string) => s.replace('{to}', encodeURIComponent(digits)).replace('{message}', encodeURIComponent(body)).replace('{sender}', encodeURIComponent(sender));
      const r = env.SMS_METHOD === 'POST'
        ? await fetch(env.SMS_URL!.split('?')[0]!, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: fill(env.SMS_URL!.split('?')[1] ?? '') })
        : await fetch(fill(env.SMS_URL!));
      await check(r, 'SMS gateway');
    },
  };
}

function email(): Provider {
  if (!env.SMTP_HOST) return { ready: false, async send() {} };
  const t = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: Number(env.SMTP_PORT ?? 587),
    secure: env.SMTP_SECURE === 'true',
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
  });
  return {
    ready: true,
    async send(to, body, subject) {
      await t.sendMail({
        from: env.MAIL_FROM ?? 'Umrahbooking.pk <no-reply@umrahbooking.pk>',
        to,
        subject: subject ?? 'Umrahbooking.pk',
        text: body,
        html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto"><div style="background:#1B3A6B;color:#fff;padding:14px 18px;border-radius:8px 8px 0 0;font-weight:bold">Umrahbooking.pk</div><div style="border:1px solid #e5e7eb;border-top:0;padding:18px;border-radius:0 0 8px 8px;line-height:1.5;color:#1F2937">${escapeHtml(body).replace(/\n/g, '<br>')}</div></div>`,
      });
    },
  };
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

/** Expo push: one service for Android and iOS. `to` is an Expo push token. */
function push(): Provider {
  const expo = new Expo({ accessToken: env.EXPO_ACCESS_TOKEN });
  return {
    ready: true,
    async send(to, body, subject) {
      if (!Expo.isExpoPushToken(to)) throw new Error('Not an Expo push token');
      const [ticket] = await expo.sendPushNotificationsAsync([{ to, title: subject ?? 'Umrahbooking.pk', body, sound: 'default' }]);
      if (ticket?.status === 'error') throw new Error(ticket.message);
    },
  };
}

let cache: Record<'whatsapp' | 'sms' | 'email' | 'push', Provider> | undefined;
export function providers() {
  cache ??= { whatsapp: whatsapp(), sms: sms(), email: email(), push: push() };
  return cache;
}

/** For tests: swap providers. */
export function setProviders(p: Partial<Record<'whatsapp' | 'sms' | 'email' | 'push', Provider>>) {
  cache = { ...providers(), ...p };
}
