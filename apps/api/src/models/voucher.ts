import { Schema, model, Types } from 'mongoose';
import { VOUCHER_STATUSES } from '@umrah/shared';

/** Running numbers (voucher no., invoice no.) per year. */
export const CounterModel = model('Counter', new Schema({ key: { type: String, required: true, unique: true }, seq: { type: Number, default: 0 } }));

export async function nextNumber(prefix: string, year = new Date().getFullYear()): Promise<string> {
  const c = await CounterModel.findOneAndUpdate({ key: `${prefix}-${year}` }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: 'after' });
  return `${prefix}-${year}-${String(c!.seq).padStart(4, '0')}`;
}

/**
 * The voucher is the final booking (spec: Voucher and documents). It is built
 * from the booking itself; staff add only confirmation numbers, the Shirka,
 * representatives and transport times before issuing.
 */
const voucherSchema = new Schema(
  {
    booking: { type: Types.ObjectId, ref: 'Booking', required: true, unique: true },
    no: { type: String, unique: true, sparse: true },
    status: { type: String, enum: VOUCHER_STATUSES, default: 'draft', index: true },
    version: { type: Number, default: 0 },
    /** Random code printed as a QR code; opens the public verification page. */
    verifyCode: { type: String, required: true, unique: true },
    shirka: { type: Types.ObjectId, ref: 'Shirka' },
    pnr: String,
    hotelConfirmations: [new Schema({ order: Number, confirmationNo: String, meals: String }, { _id: false })],
    representatives: [{ type: Types.ObjectId, ref: 'Representative' }],
    transport: [new Schema({ route: String, at: String, vehicle: String, driver: String }, { _id: false })],
    ziyarat: { makkah: String, madinah: String },
    notes: String,
    issuedAt: Date,
    issuedBy: { type: Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);
export const VoucherModel = model('Voucher', voucherSchema);

/** Invoices are made when staff accept a booking. */
export const InvoiceModel = model(
  'Invoice',
  new Schema(
    {
      booking: { type: Types.ObjectId, ref: 'Booking', required: true, unique: true },
      no: { type: String, required: true, unique: true },
      totalPkr: Number,
      issuedAt: { type: Date, default: Date.now },
    },
    { timestamps: true },
  ),
);
