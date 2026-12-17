import { Router, type Response } from 'express';
import { z } from 'zod';
import { scheduleStays, ticketSummary, type BookingStatus } from '@umrah/shared';
import { BookingModel, HotelModel, PaymentModel, TicketModel, VoucherModel } from '../../models/index.js';
import { ah, badRequest, notFound } from '../../lib/errors.js';
import { requireStaff } from '../../lib/auth.js';
import { audit } from '../../lib/audit.js';
import { notify } from '../../lib/notify.js';
import { storedPath, uploader } from '../../lib/upload.js';
import { day, objectId, roomChoice, travellerInput } from '../../lib/validate.js';
import { ensureVoucher, invoicePdf, issueVoucher, receiptPdf, voucherData, voucherPdf } from '../../services/documents.js';
import { verifyPayment } from '../../services/bookings.js';

export const documentsRouter = Router();

export function sendPdf(res: Response, name: string, buf: Buffer, inline = true) {
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename="${name}.pdf"`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.send(buf);
}

const recipient = (b: { contact?: { mobile?: string | null; email?: string | null } | null; user?: unknown }) => ({
  mobile: b.contact?.mobile ?? undefined, email: b.contact?.email ?? undefined, userId: b.user ? String(b.user) : undefined,
});

// ------------------------------------------------------------------ Vouchers (final bookings)

documentsRouter.get('/vouchers', requireStaff('operations'), ah(async (req, res) => {
  const status = z.enum(['ready', 'issued']).default('ready').parse(req.query.status);
  const bookingStatus: BookingStatus[] = status === 'ready' ? ['confirmed'] : ['voucher_issued', 'completed'];
  const bookings = await BookingModel.find({ status: { $in: bookingStatus } }, 'ref type status contact departDate totalPkr paidPkr counts agent').sort({ departDate: 1 }).limit(300).populate('agent', 'agencyName').lean();
  const vouchers = await VoucherModel.find({ booking: { $in: bookings.map((b) => b._id) } }, 'booking no status version issuedAt').lean();
  res.json({ bookings: bookings.map((b) => ({ ...b, voucher: vouchers.find((v) => String(v.booking) === String(b._id)) ?? null })) });
}));

documentsRouter.get('/bookings/:id/voucher', requireStaff('operations'), ah(async (req, res) => {
  const id = objectId.parse(req.params.id);
  const voucher = await ensureVoucher(id);
  const preview = await voucherData(id);
  res.json({ voucher, preview: { ...preview, qr: undefined, company: undefined, agent: preview.agent ? { name: preview.agent.name } : undefined, shirka: preview.shirka ? { name: preview.shirka.name } : undefined } });
}));

documentsRouter.put('/bookings/:id/voucher', requireStaff('operations'), ah(async (req, res) => {
  const id = objectId.parse(req.params.id);
  const body = z.object({
    shirka: objectId.nullable().optional(),
    pnr: z.string().max(40).optional(),
    hotelConfirmations: z.array(z.object({ order: z.number().int(), confirmationNo: z.string().max(60).optional(), meals: z.string().max(60).optional() })).optional(),
    representatives: z.array(objectId).max(10).optional(),
    transport: z.array(z.object({ route: z.string().max(60), at: z.string().max(40).optional(), vehicle: z.string().max(40).optional(), driver: z.string().max(80).optional() })).max(20).optional(),
    ziyarat: z.object({ makkah: z.string().max(80).optional(), madinah: z.string().max(80).optional() }).optional(),
    notes: z.string().max(3000).optional(),
  }).parse(req.body);
  const v = await ensureVoucher(id);
  v.set(body);
  await v.save();
  if (body.shirka !== undefined) await BookingModel.updateOne({ _id: id }, { shirka: body.shirka });
  await audit(req, 'voucher:update', 'booking', id, undefined, body);
  res.json({ voucher: v });
}));

documentsRouter.post('/bookings/:id/voucher/issue', requireStaff('operations'), ah(async (req, res) => {
  const id = objectId.parse(req.params.id);
  const v = await issueVoucher(id, req.user!.id);
  await audit(req, v.version > 1 ? 'voucher:reissue' : 'voucher:issue', 'booking', id, undefined, { no: v.no });
  res.json({ voucher: v });
}));

documentsRouter.get('/bookings/:id/voucher.pdf', requireStaff('operations'), ah(async (req, res) => {
  const id = objectId.parse(req.params.id);
  sendPdf(res, `voucher-${id}`, await voucherPdf(id));
}));

documentsRouter.get('/bookings/:id/invoice.pdf', requireStaff('bookings'), ah(async (req, res) => {
  const id = objectId.parse(req.params.id);
  sendPdf(res, `invoice-${id}`, await invoicePdf(id));
}));

documentsRouter.get('/payments/:id/receipt.pdf', requireStaff('payments'), ah(async (req, res) => {
  const id = objectId.parse(req.params.id);
  sendPdf(res, `receipt-${id}`, await receiptPdf(id));
}));

// ------------------------------------------------------------------ Visa and ticket uploads

const docFiles = uploader('documents');
documentsRouter.post('/bookings/:id/documents', requireStaff('operations'), docFiles.single('file'), ah(async (req, res) => {
  const body = z.object({ kind: z.enum(['visa', 'ticket', 'voucher', 'other']), name: z.string().max(100).optional(), traveller: objectId.optional() }).parse(req.body);
  if (!req.file) throw badRequest('Attach the file');
  const b = await BookingModel.findById(objectId.parse(req.params.id));
  if (!b) throw notFound('Booking');
  b.documents.push({ kind: body.kind, name: body.name ?? req.file.originalname, file: storedPath('documents', req.file)!, traveller: body.traveller, uploadedBy: req.user!.id } as never);
  await b.save();
  await notify('document_uploaded', recipient(b), { ref: b.ref, document: body.kind === 'ticket' ? 'e-ticket' : body.kind });
  await audit(req, `document:${body.kind}`, 'booking', b._id);
  res.status(201).json({ documents: b.documents });
}));

documentsRouter.delete('/bookings/:id/documents/:docId', requireStaff('operations'), ah(async (req, res) => {
  const b = await BookingModel.findById(objectId.parse(req.params.id));
  if (!b) throw notFound('Booking');
  const d = b.documents.id(objectId.parse(req.params.docId));
  if (!d) throw notFound('Document');
  d.deleteOne();
  await b.save();
  await audit(req, 'document:remove', 'booking', b._id);
  res.json({ documents: b.documents });
}));

// ------------------------------------------------------------------ Booking edits by staff

documentsRouter.put('/bookings/:id/travellers', requireStaff('bookings'), ah(async (req, res) => {
  const list = z.array(travellerInput).max(200).parse(req.body.travellers);
  const b = await BookingModel.findById(objectId.parse(req.params.id));
  if (!b) throw notFound('Booking');
  const kept = new Map(b.travellers.map((t) => [t.passportNo, t]));
  b.set('travellers', list.map((t) => ({ ...t, visaStatus: kept.get(t.passportNo)?.visaStatus ?? 'not_applied', visaNo: kept.get(t.passportNo)?.visaNo })));
  await b.save();
  await audit(req, 'travellers', 'booking', b._id);
  res.json({ booking: b });
}));

/**
 * Edit hotel stays (city, hotel, nights) in travel order, with the same
 * Remaining nights rule as Create Package. The locked price stays unless staff
 * enter a new total.
 */
documentsRouter.put('/bookings/:id/stays', requireStaff('bookings'), ah(async (req, res) => {
  const body = z.object({
    startDate: day.optional(),
    stays: z.array(z.object({ city: z.enum(['makkah', 'madinah']), hotelId: objectId, nights: z.number().int().min(1).max(60), choice: roomChoice.optional() })).min(1).max(10),
    totalPkr: z.number().int().min(0).optional(),
  }).parse(req.body);
  const b = await BookingModel.findById(objectId.parse(req.params.id));
  if (!b) throw notFound('Booking');
  let arrival = body.startDate;
  let nightsAvailable = body.stays.reduce((s, x) => s + x.nights, 0);
  if (b.ticket) {
    const t = await TicketModel.findById(b.ticket).lean();
    if (t) {
      const info = ticketSummary(t.legs as never);
      arrival = info.arrivalDate;
      nightsAvailable = info.hotelNights;
    }
  }
  if (!arrival) arrival = b.items.find((i) => i.kind === 'hotel')?.checkIn ?? undefined;
  if (!arrival) throw badRequest('Give the arrival date');
  const sch = scheduleStays(arrival, body.stays, nightsAvailable);
  if (sch.errors.length) throw badRequest(sch.errors.join('; '));
  const hotels = await HotelModel.find({ _id: { $in: body.stays.map((s) => s.hotelId) } }, 'name city').lean();
  const oldHotels = b.items.filter((i) => i.kind === 'hotel');
  const newHotels = sch.stays.map((s) => {
    const h = hotels.find((x) => String(x._id) === s.stay.hotelId);
    if (!h) throw notFound('Hotel');
    if (h.city !== s.stay.city) throw badRequest(`${h.name} is not in ${s.stay.city}`);
    return { kind: 'hotel', ref: h._id, label: h.name, order: s.order, city: h.city, checkIn: s.checkIn, checkOut: s.checkOut, nights: s.stay.nights, room: s.stay.choice ?? oldHotels[s.order]?.room ?? oldHotels[0]?.room };
  });
  const before = { items: b.items.filter((i) => i.kind === 'hotel'), totalPkr: b.totalPkr };
  b.set('items', [...newHotels, ...b.items.filter((i) => i.kind !== 'hotel')]);
  if (body.totalPkr !== undefined) b.totalPkr = body.totalPkr;
  b.history.push({ status: b.status, by: req.user!.id, note: 'Hotel stays edited' } as never);
  await b.save();
  const v = await VoucherModel.findOne({ booking: b._id });
  if (v) {
    v.set('hotelConfirmations', newHotels.map((h) => v.hotelConfirmations.find((c) => c.order === h.order) ?? { order: h.order }));
    await v.save();
  }
  await audit(req, 'stays', 'booking', b._id, before, body);
  res.json({ booking: b, remainingNights: sch.remaining, warnings: sch.warnings });
}));

/** Record a payment received in cash or by a manual transfer: verified at once. */
const manualFiles = uploader('receipts');
documentsRouter.post('/bookings/:id/payments', requireStaff('payments'), manualFiles.single('receipt'), ah(async (req, res) => {
  const body = z.object({ amountPkr: z.coerce.number().int().min(1), method: z.enum(['cash', 'manual', 'bank_transfer']).default('manual'), reference: z.string().max(100).optional(), note: z.string().max(300).optional() }).parse(req.body);
  const b = await BookingModel.findById(objectId.parse(req.params.id));
  if (!b) throw notFound('Booking');
  const p = await PaymentModel.create({ booking: b._id, user: b.user, amountPkr: body.amountPkr, method: body.method, reference: body.reference, note: body.note, receiptFile: storedPath('receipts', req.file) });
  const r = await verifyPayment(String(p._id), req.user!.id);
  await audit(req, 'payment:manual', 'payment', p._id, undefined, body);
  res.status(201).json(r);
}));
