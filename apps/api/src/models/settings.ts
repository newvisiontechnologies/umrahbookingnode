import { Schema, model, Types } from 'mongoose';
import { DEFAULT_SETTINGS } from '@umrah/shared';

const settingsSchema = new Schema(
  {
    key: { type: String, default: 'main', unique: true },
    sarToPkr: { type: Number, default: DEFAULT_SETTINGS.sarToPkr, min: 1 },
    roundingPkr: { type: Number, default: DEFAULT_SETTINGS.roundingPkr, min: 0 },
    minAdvancePercent: { type: Number, default: DEFAULT_SETTINGS.minAdvancePercent },
    standardAdvancePercent: { type: Number, default: DEFAULT_SETTINGS.standardAdvancePercent },
    maxSeatHoldHours: { type: Number, default: DEFAULT_SETTINGS.maxSeatHoldHours, min: 2 },
    balanceDueDaysBeforeDeparture: { type: Number, default: 15 },
    contact: {
      phone: String,
      whatsapp: String,
      email: String,
      address: String,
      officeHours: String,
    },
    /** Who gets staff alerts (new booking, receipt uploaded, Hajj form). */
    staffAlerts: { mobiles: [String], emails: [String] },
    company: {
      name: { type: String, default: 'Hujjaj Umrah Booking (Pvt) Ltd' },
      licenceNo: String,
      ntn: String,
    },
    /** Printed on every voucher: hotel check-in times and company terms. */
    voucherNotes: { type: String, default: 'Hotel check-in is after 4 PM and check-out before 12 noon (Saudi time). Keep your passport and this voucher with you at all times. Changes after issue are subject to the hotel and airline rules.' },
    /** Website content managed from the dashboard. */
    content: {
      banners: [new Schema({ title: String, subtitle: String, image: String, link: String, active: { type: Boolean, default: true } }, { _id: false })],
      aboutText: String,
      hajjText: String,
      licences: [String],
    },
  },
  { timestamps: true },
);
export const SettingsModel = model('Settings', settingsSchema);

const currencyRateSchema = new Schema({
  rate: { type: Number, required: true },
  setBy: { type: Types.ObjectId, ref: 'User' },
  at: { type: Date, default: Date.now },
});
export const CurrencyRateModel = model('CurrencyRate', currencyRateSchema);

const bankAccountSchema = new Schema(
  {
    bankName: { type: String, required: true },
    accountTitle: { type: String, required: true },
    accountNo: { type: String, required: true },
    iban: String,
    branch: String,
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);
export const BankAccountModel = model('BankAccount', bankAccountSchema);

export async function getSettings() {
  return (await SettingsModel.findOne({ key: 'main' })) ?? (await SettingsModel.create({ key: 'main' }));
}
