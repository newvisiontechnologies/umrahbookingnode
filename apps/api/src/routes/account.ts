import path from 'node:path';
import { Router, type Request } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { z } from 'zod';
import { AgentModel, BankAccountModel, BookingModel, HajjRegistrationModel, InvoiceModel, OtpModel, PaymentModel, PushTokenModel, UserModel, VoucherModel } from '../models/index.js';
import { config } from '../config.js';
import { invoicePdf, receiptPdf, voucherPdf } from '../services/documents.js';
import { sendPdf } from './admin/documents.js';
import { ah, badRequest, conflict, notFound } from '../lib/errors.js';
import { optionalAuth, requireAuth, requireType } from '../lib/auth.js';
import { notify } from '../lib/notify.js';
import { normaliseMobile } from '../lib/refs.js';
import { storedPath, uploader } from '../lib/upload.js';
import { day, mobile, objectId, quoteRequest, roomChoice, travellerInput, travellers } from '../lib/validate.js';
import { balanceOf, createBooking, type BookingInput } from '../services/bookings.js';

export const accountRouter = Router();

const bookingBody = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ticket'), ticketId: objectId, travellers }),
  z.object({ type: z.literal('hotel'), hotelId: objectId, checkIn: day, checkOut: day, travellers, choice: roomChoice }),
  z.object({ type: z.literal('package'), packageId: objectId, travellers, choice: z.union([roomChoice, z.array(roomChoice)]) }),
  quoteRequest.extend({ type: z.literal('custom') }),
]);
const bookingExtras = z.object({
  contact: z.object({ name: z.string().optional(), mobile: z.string().optional(), email: z.email().optional() }).optional(),
  travellerList: z.array(travellerInput).optional(),
  notes: z.string().max(1000).optional(),
});

// ----------------------------------------------------------- Bookings (customers and agents)

const customerOrAgent = [requireAuth, requireType('customer', 'agent')];

accountRouter.post('/bookings', ...customerOrAgent, ah(async (req, res) => {
  const input = bookingBody.parse(req.body);
  const extra = bookingExtras.parse(req.body);
  const booking = await createBooking(input as BookingInput, req.user!, extra);
  const banks = await BankAccountModel.find({ active: true }).lean();
  res.status(201).json({ booking, bankAccounts: banks });
}));

accountRouter.get('/bookings', ...customerOrAgent, ah(async (req, res) => {
  const bookings = await BookingModel.find({ user: req.user!.id }).sort({ createdAt: -1 }).lean();
  res.json({ bookings: bookings.map((b) => ({ ...b, balancePkr: balanceOf(b) })) });
}));

accountRouter.get('/bookings/:id', ...customerOrAgent, ah(async (req, res) => {
  const b = await BookingModel.findOne({ _id: objectId.parse(req.params.id), user: req.user!.id }).populate('package', 'title slug').lean();
  if (!b) throw notFound('Booking');
  const payments = await PaymentModel.find({ booking: b._id }).sort({ createdAt: -1 }).lean();
  const banks = await BankAccountModel.find({ active: true }).lean();
  const [voucher, invoice] = await Promise.all([
    VoucherModel.findOne({ booking: b._id, status: { $ne: 'draft' } }, 'no status issuedAt').lean(),
    InvoiceModel.findOne({ booking: b._id }, 'no issuedAt').lean(),
  ]);
  res.json({ booking: { ...b, balancePkr: balanceOf(b) }, payments, bankAccounts: banks, voucher, invoice });
}));

/** Travellers: passport details for each person. */
accountRouter.put('/bookings/:id/travellers', ...customerOrAgent, ah(async (req, res) => {
  const list = z.array(travellerInput).max(200).parse(req.body.travellers);
  const b = await BookingModel.findOne({ _id: objectId.parse(req.params.id), user: req.user!.id });
  if (!b) throw notFound('Booking');
  if (['rejected', 'cancelled', 'expired', 'completed'].includes(b.status)) throw badRequest(`Booking is ${b.status}`);
  const kept = new Map(b.travellers.map((t) => [t.passportNo, t]));
  b.set('travellers', list.map((t) => ({ ...t, visaStatus: kept.get(t.passportNo)?.visaStatus ?? 'not_applied', visaNo: kept.get(t.passportNo)?.visaNo })));
  await b.save();
  res.json({ booking: b });
}));

const receipts = uploader('receipts');

/** Upload a bank transfer receipt (camera or gallery on the app). */
accountRouter.post('/bookings/:id/payments', ...customerOrAgent, receipts.single('receipt'), ah(async (req, res) => {
  const body = z.object({ amountPkr: z.coerce.number().int().min(1), bankAccountId: objectId.optional(), reference: z.string().max(100).optional() }).parse(req.body);
  if (!req.file) throw badRequest('Attach the receipt photo or PDF');
  const b = await BookingModel.findOne({ _id: objectId.parse(req.params.id), user: req.user!.id });
  if (!b) throw notFound('Booking');
  if (['rejected', 'cancelled', 'expired'].includes(b.status)) throw badRequest(`Booking is ${b.status}`);
  const p = await PaymentModel.create({
    booking: b._id, user: req.user!.id, amountPkr: body.amountPkr, bankAccount: body.bankAccountId,
    reference: body.reference, receiptFile: storedPath('receipts', req.file),
  });
  await notify('receipt_uploaded', {}, { ref: b.ref, amountPkr: body.amountPkr }, { staff: true, channels: [] });
  res.status(201).json({ payment: p });
}));

/** The app registers its Expo push token after login. */
accountRouter.post('/push-token', requireAuth, ah(async (req, res) => {
  const body = z.object({ token: z.string().regex(/^(Exponent|Expo)PushToken\[.+\]$/), platform: z.enum(['ios', 'android', 'web']).optional() }).parse(req.body);
  await PushTokenModel.updateOne({ token: body.token }, { $set: { user: req.user!.id, platform: body.platform } }, { upsert: true });
  res.json({ ok: true });
}));

accountRouter.delete('/push-token', requireAuth, ah(async (req, res) => {
  const { token } = z.object({ token: z.string() }).parse(req.body ?? {});
  await PushTokenModel.deleteOne({ token, user: req.user!.id });
  res.json({ ok: true });
}));

accountRouter.patch('/profile', requireAuth, ah(async (req, res) => {
  const body = z.object({ name: z.string().min(2).optional(), email: z.email().optional() }).parse(req.body);
  const u = await UserModel.findByIdAndUpdate(req.user!.id, body, { returnDocument: 'after' }).lean();
  res.json({ user: u });
}));

// ----------------------------------------------------------- B2B agent registration

const agentDocs = uploader('agents');
accountRouter.post('/agents/register', agentDocs.fields([{ name: 'logo', maxCount: 1 }, { name: 'documents', maxCount: 5 }]), ah(async (req, res) => {
  const body = z.object({
    agencyName: z.string().min(2), ownerName: z.string().min(2), cnic: z.string().min(13).max(15), phone: mobile,
    email: z.email().optional(), city: z.string().min(2), officeAddress: z.string().min(5), licenceNo: z.string().min(2),
    ntn: z.string().optional(), password: z.string().min(8),
  }).parse(req.body);
  const phone = normaliseMobile(body.phone);
  if (await UserModel.exists({ mobile: phone })) throw conflict('This mobile number already has an account');
  const files = (req.files ?? {}) as Record<string, Express.Multer.File[]>;
  const user = await UserModel.create({ name: body.ownerName, mobile: phone, email: body.email, type: 'agent', passwordHash: await bcrypt.hash(body.password, 10) });
  const agent = await AgentModel.create({
    user: user._id, agencyName: body.agencyName, ownerName: body.ownerName, cnic: body.cnic, phone, email: body.email,
    city: body.city, officeAddress: body.officeAddress, licenceNo: body.licenceNo, ntn: body.ntn,
    logo: storedPath('agents', files.logo?.[0]),
    documents: (files.documents ?? []).map((f) => ({ name: f.originalname, file: storedPath('agents', f) })),
  });
  await notify('agent_registered', {}, { agencyName: agent.agencyName }, { staff: true, channels: [] });
  res.status(201).json({ status: agent.status, message: 'Thank you. Our team will review your documents and contact you.' });
}));

// ----------------------------------------------------------- Hajj 2028 registration

const hajjFiles = uploader('hajj');
accountRouter.post('/hajj/register', optionalAuth, hajjFiles.fields([{ name: 'photo', maxCount: 1 }, { name: 'cnicCopy', maxCount: 1 }, { name: 'passportCopy', maxCount: 1 }]), ah(async (req, res) => {
  const body = z.object({
    fullName: z.string().min(2), guardianName: z.string().min(2), gender: z.enum(['male', 'female']), dateOfBirth: day,
    cnic: z.string().min(13).max(15), passportNo: z.string().optional(), passportExpiry: day.optional(), phone: mobile,
    whatsapp: z.string().optional(), email: z.email().optional(), address: z.string().min(5), city: z.string().min(2),
    province: z.string().min(2), mehramName: z.string().optional(), mehramRelation: z.string().optional(),
    groupSize: z.coerce.number().int().min(1).max(50).default(1), preferredPackage: z.string().optional(),
    previousHajj: z.enum(['yes', 'no']).default('no'), previousHajjYear: z.coerce.number().int().optional(),
    emergencyName: z.string().optional(), emergencyPhone: z.string().optional(),
  }).parse(req.body);
  if (body.gender === 'female' && !body.mehramName) throw badRequest('Mehram name is needed for women');
  const files = (req.files ?? {}) as Record<string, Express.Multer.File[]>;
  const reg = await HajjRegistrationModel.create({
    ...body,
    phone: normaliseMobile(body.phone),
    previousHajj: { done: body.previousHajj === 'yes', year: body.previousHajjYear },
    emergencyContact: { name: body.emergencyName, phone: body.emergencyPhone },
    files: { photo: storedPath('hajj', files.photo?.[0]), cnicCopy: storedPath('hajj', files.cnicCopy?.[0]), passportCopy: storedPath('hajj', files.passportCopy?.[0]) },
    user: req.user?.id,
    ackCode: crypto.randomBytes(9).toString('base64url'),
  });
  await notify('hajj_received', { mobile: reg.phone, email: reg.email ?? undefined }, { name: reg.fullName, id: String(reg._id) }, { staff: true });
  res.status(201).json({ id: reg._id, status: reg.status, acknowledgement: `/v1/hajj/ack/${reg.ackCode}.pdf` });
}));

// ----------------------------------------------------------- Vouchers, documents and downloads

accountRouter.get('/vouchers', ...customerOrAgent, ah(async (req, res) => {
  const bookings = await BookingModel.find({ user: req.user!.id, status: { $in: ['voucher_issued', 'completed'] } }, 'ref type status departDate counts package').populate('package', 'title').sort({ departDate: -1 }).lean();
  const vouchers = await VoucherModel.find({ booking: { $in: bookings.map((b) => b._id) }, status: { $ne: 'draft' } }, 'booking no status issuedAt').lean();
  res.json({ vouchers: vouchers.map((v) => ({ ...v, booking: bookings.find((b) => String(b._id) === String(v.booking)) })) });
}));

async function ownBooking(req: Request) {
  const b = await BookingModel.findOne({ _id: objectId.parse(req.params.id), user: req.user!.id }).lean();
  if (!b) throw notFound('Booking');
  return b;
}

accountRouter.get('/bookings/:id/voucher.pdf', ...customerOrAgent, ah(async (req, res) => {
  const b = await ownBooking(req);
  const v = await VoucherModel.findOne({ booking: b._id, status: { $ne: 'draft' } }).lean();
  if (!v) throw notFound('Voucher');
  sendPdf(res, `voucher-${v.no}`, await voucherPdf(String(b._id)));
}));

accountRouter.get('/bookings/:id/invoice.pdf', ...customerOrAgent, ah(async (req, res) => {
  const b = await ownBooking(req);
  if (!(await InvoiceModel.exists({ booking: b._id }))) throw notFound('Invoice');
  sendPdf(res, `invoice-${b.ref}`, await invoicePdf(String(b._id)));
}));

accountRouter.get('/bookings/:id/payments/:pid/receipt.pdf', ...customerOrAgent, ah(async (req, res) => {
  const b = await ownBooking(req);
  const p = await PaymentModel.findOne({ _id: objectId.parse(req.params.pid), booking: b._id, status: 'verified' }).lean();
  if (!p) throw notFound('Receipt');
  sendPdf(res, `receipt-${b.ref}`, await receiptPdf(String(p._id)));
}));

/** Visa, e-ticket and other files staff uploaded for this booking. */
accountRouter.get('/bookings/:id/documents/:docId', ...customerOrAgent, ah(async (req, res, next) => {
  const b = await ownBooking(req);
  const d = b.documents?.find((x) => String(x._id) === req.params.docId);
  if (!d) throw notFound('Document');
  res.setHeader('Cache-Control', 'private, no-store');
  res.sendFile(path.resolve(config.uploadDir, d.file), { headers: { 'Content-Disposition': `inline; filename="${(d.name ?? 'document').replace(/[^\w. -]/g, '')}"` } }, (err) => err && next(notFound('File')));
}));

/** Passport photo for a traveller (camera or gallery on the app). */
const passports = uploader('passports');
accountRouter.post('/bookings/:id/travellers/:tid/photo', ...customerOrAgent, passports.single('photo'), ah(async (req, res) => {
  if (!req.file) throw badRequest('Attach the passport photo');
  const b = await BookingModel.findOne({ _id: objectId.parse(req.params.id), user: req.user!.id });
  if (!b) throw notFound('Booking');
  const t = b.travellers.id(objectId.parse(req.params.tid));
  if (!t) throw notFound('Traveller');
  t.photo = storedPath('passports', req.file);
  await b.save();
  res.json({ traveller: t });
}));

accountRouter.get('/hajj', requireAuth, ah(async (req, res) => {
  res.json({ registrations: await HajjRegistrationModel.find({ $or: [{ user: req.user!.id }, { phone: req.user!.mobile }] }, 'fullName status createdAt groupSize ackCode').sort({ createdAt: -1 }).lean() });
}));

/** Agent ledger: total, paid and balance over all their bookings (agents pay before each booking). */
accountRouter.get('/ledger', requireAuth, requireType('agent'), ah(async (req, res) => {
  const bookings = await BookingModel.find({ user: req.user!.id, status: { $nin: ['rejected', 'expired'] } }, 'ref status totalPkr paidPkr createdAt departDate').sort({ createdAt: -1 }).lean();
  const payments = await PaymentModel.find({ booking: { $in: bookings.map((b) => b._id) } }, 'booking amountPkr status createdAt verifiedAt reference').sort({ createdAt: -1 }).lean();
  const live = bookings.filter((b) => b.status !== 'cancelled');
  const total = live.reduce((s, b) => s + b.totalPkr, 0);
  const paid = bookings.reduce((s, b) => s + (b.paidPkr ?? 0), 0);
  res.json({ totalPkr: total, paidPkr: paid, balancePkr: Math.max(0, total - paid), bookings, payments });
}));

/** Change mobile number: confirm the new number with a code from /auth/otp/request. */
accountRouter.post('/mobile', requireAuth, ah(async (req, res) => {
  const body = z.object({ mobile, code: z.string().length(6) }).parse(req.body);
  const phone = normaliseMobile(body.mobile);
  if (await UserModel.exists({ mobile: phone, _id: { $ne: req.user!.id } })) throw conflict('This mobile number already has an account');
  const otp = await OtpModel.findOne({ mobile: phone });
  if (!otp || otp.expiresAt < new Date() || otp.attempts >= 5) throw badRequest('Code expired, please ask for a new one');
  if (!(await bcrypt.compare(body.code, otp.codeHash))) {
    otp.attempts += 1;
    await otp.save();
    throw badRequest('Wrong code');
  }
  await otp.deleteOne();
  await UserModel.updateOne({ _id: req.user!.id }, { mobile: phone });
  res.json({ mobile: phone });
}));
