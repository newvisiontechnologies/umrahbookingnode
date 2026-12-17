import { Schema, model, Types } from 'mongoose';
import { PASSENGER_TYPES, VISA_TYPES } from '@umrah/shared';

/**
 * Vendors are the suppliers we buy from (spec: Vendor portal). After logging in
 * they see the word "Partner" everywhere; staff screens and the database keep
 * "vendor". Only admin creates vendor accounts.
 */
const vendorSchema = new Schema(
  {
    user: { type: Types.ObjectId, ref: 'User', required: true, unique: true },
    companyName: { type: String, required: true, trim: true },
    contactPerson: { type: String, required: true },
    mobile: { type: String, required: true },
    email: String,
    supplies: {
      hotels: { type: Boolean, default: false },
      tickets: { type: Boolean, default: false },
      visa: { type: Boolean, default: false },
    },
    /** Staff notes on reliability, to judge next to price in Rate comparison. */
    reliability: { type: Number, min: 1, max: 5, default: 3 },
    notes: String,
    status: { type: String, enum: ['active', 'blocked'], default: 'active', index: true },
  },
  { timestamps: true },
);
export const VendorModel = model('Vendor', vendorSchema);

/** A vendor's cost price for a visa type and passenger type. */
const vendorVisaCostSchema = new Schema(
  {
    vendor: { type: Types.ObjectId, ref: 'Vendor', required: true, index: true },
    visaType: { type: String, enum: VISA_TYPES, required: true },
    passengerType: { type: String, enum: PASSENGER_TYPES, required: true },
    currency: { type: String, enum: ['SAR', 'PKR'], default: 'SAR' },
    cost: { type: Number, required: true, min: 0 },
  },
  { timestamps: true },
);
vendorVisaCostSchema.index({ vendor: 1, visaType: 1, passengerType: 1 }, { unique: true });
export const VendorVisaCostModel = model('VendorVisaCost', vendorVisaCostSchema);

/** Payments we make to a vendor, recorded by Accounts. */
const vendorPaymentSchema = new Schema(
  {
    vendor: { type: Types.ObjectId, ref: 'Vendor', required: true, index: true },
    date: { type: String, required: true },
    amountPkr: { type: Number, required: true, min: 1 },
    method: { type: String, enum: ['bank_transfer', 'cash', 'cheque'], required: true },
    reference: String,
    receiptFile: String,
    note: String,
    recordedBy: { type: Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);
export const VendorPaymentModel = model('VendorPayment', vendorPaymentSchema);
