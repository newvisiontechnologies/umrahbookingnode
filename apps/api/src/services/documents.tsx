import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import QRCode from 'qrcode';
import { describeRooms, airportUtcOffset, type RoomChoice } from '@umrah/shared';
import { config } from '../config.js';
import {
  AgentModel, BankAccountModel, BookingModel, HotelModel, InvoiceModel, PackageModel, PaymentModel,
  RepresentativeModel, ShirkaModel, TicketModel, VoucherModel, nextNumber,
} from '../models/index.js';
import { getSettings } from '../models/settings.js';
import { badRequest, notFound } from '../lib/errors.js';
import { notify } from '../lib/notify.js';
import { toPdf, type Company } from '../pdf/common.js';
import { VoucherPdf, type VoucherData } from '../pdf/voucher.js';
import { InvoicePdf, ReceiptPdf } from '../pdf/docs.js';

export async function company(): Promise<Company> {
  const st = await getSettings();
  return {
    name: st.company?.name ?? 'Hujjaj Umrah Booking (Pvt) Ltd',
    phone: st.contact?.phone ?? undefined,
    whatsapp: st.contact?.whatsapp ?? undefined,
    email: st.contact?.email ?? undefined,
    address: st.contact?.address ?? undefined,
    licenceNo: st.company?.licenceNo ?? undefined,
    ntn: st.company?.ntn ?? undefined,
  };
}

/** Read a private upload (logo) as a buffer, if it is a PNG or JPG that exists. */
function uploadBuffer(stored?: string | null): Buffer | null {
  if (!stored || !/\.(png|jpe?g)$/i.test(stored)) return null;
  const p = path.resolve(config.uploadDir, stored);
  if (!p.startsWith(path.resolve(config.uploadDir))) return null;
  try {
    return fs.readFileSync(p);
  } catch {
    return null;
  }
}

/** "10 Jan 2027 03:40" at the airport's own time. */
export function airportTime(at: Date | string, airport: string): string {
  const t = new Date(new Date(at).getTime() + airportUtcOffset(airport) * 3_600_000);
  const d = t.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
  return `${d} ${t.toISOString().slice(11, 16)}`;
}

export function roomText(choice: RoomChoice | undefined | null, beds: number) {
  if (!choice) return { room: '—', beds: `${beds}` };
  if (choice.kind === 'sharing') return { room: 'Sharing', beds: `1 bed each in a shared room (${beds} beds)` };
  const rooms = choice.rooms.reduce((s, r) => s + r.count, 0);
  return { room: describeRooms(choice.rooms), beds: `${rooms} full room${rooms > 1 ? 's' : ''}, ${beds} persons` };
}

export function maskPassport(p?: string | null) {
  if (!p) return null;
  return p.length <= 4 ? '****' : `${p.slice(0, 2)}${'*'.repeat(p.length - 4)}${p.slice(-2)}`;
}

export const verifyUrl = (code: string) => `${config.publicSiteUrl.replace(/\/$/, '')}/verify/${code}`;

/** Make sure a booking has a voucher record (draft until issued). */
export async function ensureVoucher(bookingId: string) {
  const existing = await VoucherModel.findOne({ booking: bookingId });
  if (existing) return existing;
  const b = await BookingModel.findById(bookingId).lean();
  if (!b) throw notFound('Booking');
  const hotels = b.items.filter((i) => i.kind === 'hotel').sort((a, z) => (a.order ?? 0) - (z.order ?? 0));
  return VoucherModel.create({
    booking: b._id,
    verifyCode: crypto.randomBytes(9).toString('base64url'),
    shirka: b.shirka,
    hotelConfirmations: hotels.map((h) => ({ order: h.order ?? 0 })),
    notes: (await getSettings()).voucherNotes,
  });
}

export async function voucherData(bookingId: string): Promise<VoucherData> {
  const v = await ensureVoucher(bookingId);
  const b = await BookingModel.findById(bookingId).lean();
  if (!b) throw notFound('Booking');
  const [pkg, ticket, agent, shirka, reps, comp] = await Promise.all([
    b.package ? PackageModel.findById(b.package, 'title').lean() : null,
    b.ticket ? TicketModel.findById(b.ticket).populate<{ airline: { name: string } }>('airline', 'name').lean() : null,
    b.agent ? AgentModel.findById(b.agent).lean() : null,
    (v.shirka ?? b.shirka) ? ShirkaModel.findById(v.shirka ?? b.shirka).lean() : null,
    RepresentativeModel.find({ _id: { $in: v.representatives } }).lean(),
    company(),
  ]);
  const hotelItems = b.items.filter((i) => i.kind === 'hotel').sort((a, z) => (a.order ?? 0) - (z.order ?? 0));
  const hotelDocs = await HotelModel.find({ _id: { $in: hotelItems.map((h) => h.ref) } }, 'name address').lean();
  const c = b.counts ?? {};
  const beds = (c.adults ?? 0) + (c.childrenWithBed ?? 0);
  const vehicleItems = b.items.filter((i) => i.kind === 'vehicle_route');
  const qrTarget = verifyUrl(v.verifyCode);
  return {
    company: comp,
    status: v.status,
    voucherNo: v.no ?? 'DRAFT',
    bookingRef: b.ref,
    issuedAt: v.issuedAt,
    version: v.version,
    type: b.type,
    packageTitle: pkg?.title,
    agent: agent ? { name: agent.agencyName, logo: uploadBuffer(agent.logo), phone: agent.phone } : undefined,
    shirka: shirka ? { name: shirka.name, logo: uploadBuffer(shirka.logo) } : undefined,
    contact: { name: b.contact?.name, mobile: b.contact?.mobile },
    travellers: b.travellers.map((t) => ({ name: t.name, passportNo: t.passportNo, type: t.type, needsBed: t.needsBed, visaNo: t.visaNo, visaStatus: t.visaStatus })),
    flights: ticket
      ? [...ticket.legs].sort((a, z) => +new Date(a.departAt) - +new Date(z.departAt)).map((l) => ({
          direction: l.direction, airline: ticket.airline?.name ?? '', flightNo: l.flightNo, from: l.from, to: l.to,
          depart: airportTime(l.departAt, l.from), arrive: airportTime(l.arriveAt, l.to),
        }))
      : [],
    pnr: v.pnr ?? ticket?.pnr,
    baggage: ticket?.baggage,
    hotels: hotelItems.map((h) => {
      const doc = hotelDocs.find((x) => String(x._id) === String(h.ref));
      const conf = v.hotelConfirmations.find((x) => x.order === (h.order ?? 0));
      const r = roomText(h.room as RoomChoice | undefined, beds);
      return {
        order: h.order ?? 0, city: h.city ?? '', name: doc?.name ?? h.label ?? '', address: doc?.address,
        checkIn: h.checkIn ?? '', checkOut: h.checkOut ?? '', nights: h.nights ?? 0, room: r.room, beds: r.beds,
        meals: conf?.meals, confirmationNo: conf?.confirmationNo,
      };
    }),
    transport: {
      kind: b.transport ?? 'none',
      vehicle: vehicleItems[0]?.label?.split(' ')[0],
      routes: v.transport.length ? v.transport.map((t) => ({ route: t.route ?? '', at: t.at ?? undefined, driver: t.driver ?? undefined })) : vehicleItems.map((i) => ({ route: (i.label ?? '').split(' ').slice(1).join(' ') })),
    },
    ziyarat: { makkah: v.ziyarat?.makkah, madinah: v.ziyarat?.madinah },
    representatives: reps.map((r) => ({ name: r.name, city: r.city, phones: r.phones })),
    notes: v.notes,
    qr: await QRCode.toDataURL(qrTarget, { margin: 1, width: 240, color: { dark: '#1B3A6B' } }),
    verifyUrl: qrTarget,
  };
}

export async function voucherPdf(bookingId: string) {
  return toPdf(<VoucherPdf d={await voucherData(bookingId)} />);
}

/** Issue (or re-issue) the voucher: the booking becomes Voucher issued and the customer is told. */
export async function issueVoucher(bookingId: string, by: string) {
  const b = await BookingModel.findById(bookingId);
  if (!b) throw notFound('Booking');
  if (!['confirmed', 'voucher_issued', 'completed'].includes(b.status)) throw badRequest('Only a confirmed booking can get a voucher');
  if (!b.travellers.length) throw badRequest('Add the travellers (names and passports) first');
  const v = await ensureVoucher(bookingId);
  const first = v.status === 'draft';
  if (!v.no) v.no = await nextNumber('V');
  v.status = first ? 'issued' : 'reissued';
  v.version = (v.version ?? 0) + 1;
  v.issuedAt = new Date();
  v.issuedBy = by as never;
  await v.save();
  if (b.status === 'confirmed') {
    b.status = 'voucher_issued';
    b.history.push({ status: 'voucher_issued', by, note: v.no } as never);
    await b.save();
  }
  await notify('document_uploaded', { mobile: b.contact?.mobile ?? undefined, email: b.contact?.email ?? undefined, userId: String(b.user) }, { ref: b.ref, document: first ? 'voucher' : 'updated voucher', voucherNo: v.no });
  return v;
}

/** Invoice: made once when staff accept a booking. */
export async function ensureInvoice(bookingId: string) {
  const b = await BookingModel.findById(bookingId, 'totalPkr').lean();
  if (!b) throw notFound('Booking');
  const ex = await InvoiceModel.findOne({ booking: bookingId });
  if (ex) return ex;
  return InvoiceModel.create({ booking: bookingId, no: await nextNumber('INV'), totalPkr: b.totalPkr });
}

const KIND: Record<string, string> = { hotel: 'Hotel', ticket: 'Air ticket', visa: 'Visa', vehicle_route: 'Transport', extra: 'Extra' };

export async function invoicePdf(bookingId: string) {
  const inv = await ensureInvoice(bookingId);
  const b = await BookingModel.findById(bookingId).lean();
  if (!b) throw notFound('Booking');
  const [agent, banks, pkg, comp] = await Promise.all([
    b.agent ? AgentModel.findById(b.agent, 'agencyName').lean() : null,
    BankAccountModel.find({ active: true }).lean(),
    b.package ? PackageModel.findById(b.package, 'title').lean() : null,
    company(),
  ]);
  const c = b.counts ?? {};
  const persons = (c.adults ?? 0) + (c.childrenWithBed ?? 0) + (c.childrenNoBed ?? 0) + (c.infants ?? 0);
  // Package and calculator bookings are sold as one price; the parts are listed as included.
  const single = b.type === 'package' || b.type === 'custom';
  const lines = single
    ? [
        { label: `${pkg?.title ?? 'Umrah package'} · ${persons} persons`, qty: 1, amount: b.totalPkr },
        ...b.items.map((i) => ({ label: `${KIND[i.kind] ?? i.kind}: ${i.label ?? ''}${i.nights ? ` · ${i.nights} nights` : ''}`, amount: null })),
      ]
    : b.items.map((i) => ({ label: `${KIND[i.kind] ?? i.kind}: ${i.label ?? ''}${i.nights ? ` · ${i.nights} nights` : ''}`, qty: i.quantity ?? 1, amount: b.totalPkr }));
  return toPdf(
    <InvoicePdf
      d={{
        company: comp, no: inv.no, issuedAt: inv.issuedAt ?? new Date(), bookingRef: b.ref,
        customer: { name: b.contact?.name, mobile: b.contact?.mobile, agency: agent?.agencyName },
        lines, totalPkr: b.totalPkr, paidPkr: b.paidPkr ?? 0, minAdvancePkr: b.status === 'accepted' || b.status === 'pending' ? b.minAdvancePkr : null,
        dueDate: b.dueDate, sarRate: b.sarRate, banks,
      }}
    />,
  );
}

export async function receiptPdf(paymentId: string) {
  const p = await PaymentModel.findById(paymentId);
  if (!p || p.status !== 'verified') throw notFound('Verified payment');
  if (!p.receiptNo) {
    p.receiptNo = await nextNumber('RCPT');
    await p.save();
  }
  const b = await BookingModel.findById(p.booking).lean();
  if (!b) throw notFound('Booking');
  return toPdf(
    <ReceiptPdf
      d={{
        company: await company(), no: p.receiptNo, at: p.verifiedAt ?? new Date(), bookingRef: b.ref, from: b.contact?.name,
        amountPkr: p.amountPkr, method: p.method ?? 'bank_transfer', reference: p.reference, totalPkr: b.totalPkr, paidPkr: b.paidPkr ?? 0,
      }}
    />,
  );
}

/** Public verification page data: passport numbers partly hidden. */
export async function verifyVoucher(code: string) {
  const v = await VoucherModel.findOne({ verifyCode: code }).lean();
  if (!v || v.status === 'draft') throw notFound('Voucher');
  const d = await voucherData(String(v.booking));
  const b = await BookingModel.findById(v.booking, 'status').lean();
  return {
    voucherNo: d.voucherNo,
    status: v.status,
    bookingStatus: b?.status,
    issuedAt: d.issuedAt,
    bookingRef: d.bookingRef,
    packageTitle: d.packageTitle,
    agent: d.agent?.name,
    shirka: d.shirka?.name,
    travellers: d.travellers.map((t) => ({ name: t.name, type: t.type, passportNo: maskPassport(t.passportNo), visaStatus: t.visaStatus })),
    flights: d.flights.map((f) => ({ direction: f.direction, airline: f.airline, flightNo: f.flightNo, from: f.from, to: f.to, depart: f.depart })),
    hotels: d.hotels.map((h) => ({ city: h.city, name: h.name, checkIn: h.checkIn, checkOut: h.checkOut, nights: h.nights, room: h.room })),
  };
}
