import { Schema, model, Types } from 'mongoose';
import { PASSENGER_TYPES, TRANSPORT_ROUTES, VISA_TYPES, CITIES } from '@umrah/shared';
import { tieredPriceSchema } from './common.js';

const visaPriceSchema = new Schema(
  {
    vendor: { type: Types.ObjectId, ref: 'Vendor' },
    visaType: { type: String, enum: VISA_TYPES, required: true },
    passengerType: { type: String, enum: PASSENGER_TYPES, required: true },
    currency: { type: String, enum: ['SAR', 'PKR'], default: 'SAR' },
    cost: { type: Number, min: 0 },
    price: { type: tieredPriceSchema, required: true },
    active: { type: Boolean, default: true },
    /** The chosen vendor changed their cost since staff last reviewed this price. */
    costChanged: { type: Boolean, default: false },
  },
  { timestamps: true },
);
visaPriceSchema.index({ visaType: 1, passengerType: 1, active: 1 });
export const VisaPriceModel = model('VisaPrice', visaPriceSchema);

const vehicleSchema = new Schema(
  {
    name: { type: String, required: true },
    seats: { type: Number, required: true, min: 1 },
    active: { type: Boolean, default: true },
    /** Rate per vehicle for each route, SAR. */
    rates: [
      new Schema(
        { route: { type: String, enum: TRANSPORT_ROUTES, required: true }, priceSar: { type: tieredPriceSchema, required: true } },
        { _id: false },
      ),
    ],
  },
  { timestamps: true },
);
export const VehicleModel = model('Vehicle', vehicleSchema);

const extraSchema = new Schema(
  {
    name: { type: String, required: true },
    currency: { type: String, enum: ['SAR', 'PKR'], default: 'SAR' },
    price: { type: tieredPriceSchema, required: true },
    forPackages: { type: Boolean, default: true },
    forCalculator: { type: Boolean, default: true },
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);
export const ExtraModel = model('Extra', extraSchema);

export const ShirkaModel = model(
  'Shirka',
  new Schema({ name: { type: String, required: true }, logo: String, active: { type: Boolean, default: true } }, { timestamps: true }),
);

export const RepresentativeModel = model(
  'Representative',
  new Schema(
    { name: { type: String, required: true }, city: { type: String, enum: CITIES, required: true }, phones: [String], active: { type: Boolean, default: true } },
    { timestamps: true },
  ),
);
