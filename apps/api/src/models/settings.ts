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
