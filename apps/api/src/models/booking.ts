import { Schema, model, Types } from 'mongoose';
import { BOOKING_STATUSES, BOOKING_TYPES, PASSENGER_TYPES, PAYMENT_STATUSES, VISA_STATUSES, CITIES, HAJJ_STATUSES } from '@umrah/shared';

const travellerSchema = new Schema({
  name: { type: String, required: true },
  type: { type: String, enum: PASSENGER_TYPES, required: true },
  needsBed: { type: Boolean, default: true },
  passportNo: String,
  passportExpiry: String,
  photo: String,
  visaNo: String,
  visaStatus: { type: String, enum: VISA_STATUSES, default: 'not_applied' },
});

const itemSchema = new Schema(
  {
    kind: { type: String, enum: ['hotel', 'ticket', 'visa', 'vehicle_route', 'extra'], required: true },
    ref: { type: Types.ObjectId },
    vendor: { type: Types.ObjectId, ref: 'Vendor' },
    label: String,
    order: Number,
    city: { type: String, enum: CITIES },
    checkIn: String,
    checkOut: String,
    nights: Number,
    room: Schema.Types.Mixed,
    quantity: { type: Number, default: 1 },
    pricePkr: { type: Number, default: 0 },
    costPkr: Number,
  },
  { _id: false },
);

const bookingSchema = new Schema(
  {
    ref: { type: String, required: true, unique: true },
    user: { type: Types.ObjectId, ref: 'User', required: true, index: true },
    agent: { type: Types.ObjectId, ref: 'Agent', index: true },
    type: { type: String, enum: BOOKING_TYPES, required: true },
    status: { type: String, enum: BOOKING_STATUSES, default: 'pending', index: true },
    package: { type: Types.ObjectId, ref: 'Package' },
    ticket: { type: Types.ObjectId, ref: 'Ticket' },
    shirka: { type: Types.ObjectId, ref: 'Shirka' },
    transport: { type: String, enum: ['bus', 'private', 'none'], default: 'bus' },
    counts: { adults: Number, childrenWithBed: Number, childrenNoBed: Number, infants: Number },
    travellers: [travellerSchema],
    items: [itemSchema],
    /** Rate and prices locked at the moment of booking. */
    sarRate: { type: Number, required: true },
    totalPkr: { type: Number, required: true },
    paidPkr: { type: Number, default: 0 },
    minAdvancePkr: Number,
    dueDate: String,
    departDate: String,
    holdUntil: Date,
    rejectReason: String,
    cancelReason: String,
    contact: { name: String, mobile: String, email: String },
    notes: String,
    /** Files staff upload (visa, e-ticket, voucher scan); customers download them at any time. */
    documents: [
      new Schema(
        { kind: { type: String, enum: ['visa', 'ticket', 'voucher', 'other'], required: true }, name: String, file: { type: String, required: true }, traveller: Types.ObjectId, uploadedAt: { type: Date, default: Date.now }, uploadedBy: { type: Types.ObjectId, ref: 'User' } },
      ),
    ],
    lastReminderAt: Date,
    history: [{ status: String, at: { type: Date, default: Date.now }, by: { type: Types.ObjectId, ref: 'User' }, note: String }],
  },
  { timestamps: true },
);
export const BookingModel = model('Booking', bookingSchema);

const paymentSchema = new Schema(
  {
    booking: { type: Types.ObjectId, ref: 'Booking', required: true, index: true },
    user: { type: Types.ObjectId, ref: 'User', required: true },
    amountPkr: { type: Number, required: true, min: 1 },
    bankAccount: { type: Types.ObjectId, ref: 'BankAccount' },
    method: { type: String, enum: ['bank_transfer', 'cash', 'manual'], default: 'bank_transfer' },
    receiptFile: String,
    reference: String,
    status: { type: String, enum: PAYMENT_STATUSES, default: 'uploaded', index: true },
    rejectReason: String,
    verifiedBy: { type: Types.ObjectId, ref: 'User' },
    verifiedAt: Date,
    receiptNo: String,
    note: String,
  },
  { timestamps: true },
);
export const PaymentModel = model('Payment', paymentSchema);

const hajjSchema = new Schema(
  {
    fullName: { type: String, required: true },
    guardianName: { type: String, required: true },
    gender: { type: String, enum: ['male', 'female'], required: true },
    dateOfBirth: { type: String, required: true },
    cnic: { type: String, required: true },
    passportNo: String,
    passportExpiry: String,
    phone: { type: String, required: true },
    whatsapp: String,
    email: String,
    address: { type: String, required: true },
    city: { type: String, required: true },
    province: { type: String, required: true },
    mehramName: String,
    mehramRelation: String,
    groupSize: { type: Number, default: 1 },
    preferredPackage: String,
    previousHajj: { done: Boolean, year: Number },
    files: { photo: String, cnicCopy: String, passportCopy: String },
    emergencyContact: { name: String, phone: String },
    status: { type: String, enum: HAJJ_STATUSES, default: 'new', index: true },
    user: { type: Types.ObjectId, ref: 'User' },
    /** Random code for the acknowledgement PDF link. */
    ackCode: { type: String, index: true },
  },
  { timestamps: true },
);
export const HajjRegistrationModel = model('HajjRegistration', hajjSchema);
