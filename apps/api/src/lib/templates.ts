/**
 * Default wording for every notification event (spec: Notifications). Staff can
 * change any of them in the dashboard; the saved version wins. {{name}} fills in
 * from the event data.
 */
export type Channel = 'whatsapp' | 'sms' | 'email' | 'push' | 'staff';

export interface Template {
  subject?: string;
  body: string;
}

export const EVENT_LABELS: Record<string, string> = {
  otp: 'Login code',
  booking_received: 'Booking request received',
  booking_accepted: 'Booking accepted',
  booking_rejected: 'Booking rejected',
  booking_expired: 'Booking expired',
  receipt_uploaded: 'Receipt uploaded',
  payment_verified: 'Payment verified',
  payment_rejected: 'Payment rejected',
  balance_reminder: 'Balance due reminder',
  document_uploaded: 'Visa, ticket or voucher uploaded',
  agent_approved: 'Agent registration approved',
  agent_rejected: 'Agent registration rejected',
  agent_registered: 'New agent registration',
  hajj_received: 'Hajj registration received',
  vendor_cost_changed: 'Partner changed a cost rate',
  vendor_item_added: 'Partner added an item',
  vendor_account: 'Partner login details',
};

const DEFAULTS: Record<string, Template> = {
  otp: { body: 'Your Umrahbooking.pk code is {{code}}. It is valid for 10 minutes. Do not share it with anyone.' },
  booking_received: { subject: 'Booking {{ref}} received', body: 'Assalam-o-Alaikum {{name}}, we have received your booking {{ref}} for {{totalPkr}}. Our team will review it and reply shortly. Umrahbooking.pk' },
  booking_accepted: { subject: 'Booking {{ref}} accepted: please pay the advance', body: 'Your booking {{ref}} is accepted. Total {{totalPkr}}. Please pay at least {{minAdvancePkr}} by bank transfer and upload the receipt in My Account. {{banks}}' },
  booking_rejected: { subject: 'Booking {{ref}} could not be accepted', body: 'Sorry, your booking {{ref}} could not be accepted. Reason: {{reason}}. Please call or WhatsApp us for other options.' },
  booking_expired: { subject: 'Booking {{ref}} expired', body: 'Your booking {{ref}} expired because no payment receipt arrived in time, and the seats were released. You can book again on umrahbooking.pk.' },
  payment_verified: { subject: 'Payment received for {{ref}}', body: 'We have received {{amountPkr}} for booking {{ref}}. Balance: {{balancePkr}}. JazakAllah.' },
  payment_rejected: { subject: 'Receipt for {{ref}} not accepted', body: 'The receipt you uploaded for booking {{ref}} could not be verified. Reason: {{reason}}. Please upload it again.' },
  balance_reminder: { subject: 'Balance due for {{ref}}', body: 'Reminder: {{balancePkr}} is still due for booking {{ref}}, by {{dueDate}}. Please pay and upload the receipt in My Account.' },
  document_uploaded: { subject: 'Your {{document}} is ready ({{ref}})', body: 'Your {{document}} for booking {{ref}} is ready. Download it from My Account on umrahbooking.pk or in the app.' },
  agent_approved: { subject: 'Your agent account is approved', body: 'Congratulations {{agencyName}}, your B2B agent account on Umrahbooking.pk is approved. Log in with your mobile number and password to book at agent prices.' },
  agent_rejected: { subject: 'Agent registration', body: 'Sorry, your B2B registration for {{agencyName}} was not approved. Reason: {{reason}}.' },
  hajj_received: { subject: 'Hajj 2028 registration received', body: 'Assalam-o-Alaikum {{name}}, we have received your Hajj 2028 registration. Our team will contact you about documents and next steps.' },
  vendor_account: { subject: 'Your Partner Portal login', body: 'Welcome, partner. Your Umrahbooking.pk Partner Portal account for {{companyName}} is ready. Log in at {{portalUrl}} with this mobile number and the password our team gave you.' },
};

/** Staff alerts: short, with what to open. */
const STAFF: Record<string, Template> = {
  booking_received: { subject: 'New booking {{ref}}', body: 'New booking {{ref}} for {{totalPkr}} is waiting for approval.' },
  receipt_uploaded: { subject: 'Receipt uploaded for {{ref}}', body: 'A receipt of {{amountPkr}} was uploaded for booking {{ref}}. Please verify it.' },
  hajj_received: { subject: 'New Hajj 2028 registration', body: 'New Hajj 2028 registration from {{name}}.' },
  agent_registered: { subject: 'New agent registration', body: 'New B2B agent registration from {{agencyName}} is waiting for review.' },
  vendor_cost_changed: { subject: 'Partner cost changed', body: '{{vendor}} changed the cost of {{item}}. It shows as Cost changed until selling rates are reviewed.' },
  vendor_item_added: { subject: 'Partner added an item', body: '{{vendor}} added {{item}}. It waits in Pending pricing.' },
};

export function defaultTemplate(event: string, channel: Channel): Template | undefined {
  if (channel === 'staff') return STAFF[event];
  const t = DEFAULTS[event];
  if (!t) return undefined;
  // SMS and push stay short: no bank list.
  if (channel === 'sms' || channel === 'push') return { subject: t.subject, body: t.body.replace(' {{banks}}', '') };
  return t;
}

export function allDefaults() {
  const out: { event: string; channel: Channel; subject?: string; body: string }[] = [];
  for (const event of Object.keys(EVENT_LABELS)) {
    for (const channel of ['whatsapp', 'sms', 'email', 'push', 'staff'] as Channel[]) {
      const t = defaultTemplate(event, channel);
      if (t) out.push({ event, channel, ...t });
    }
  }
  return out;
}

const money = (n: unknown) => (typeof n === 'number' ? `PKR ${Math.round(n).toLocaleString('en-PK')}` : n);

export function fill(text: string, data: Record<string, unknown>): string {
  return text.replace(/\{\{(\w+)\}\}/g, (_m, k: string) => {
    const v = data[k];
    if (v == null) return '';
    return String(/Pkr$/.test(k) ? money(v) : v);
  });
}
