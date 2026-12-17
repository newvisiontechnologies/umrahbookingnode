import { Schema, model, Types } from 'mongoose';
import { CITIES, VISA_TYPES } from '@umrah/shared';
import { photoSchema, seoSchema } from './common.js';

const staySchema = new Schema(
  {
    order: { type: Number, required: true },
    city: { type: String, enum: CITIES, required: true },
    hotel: { type: Types.ObjectId, ref: 'Hotel', required: true },
    nights: { type: Number, required: true, min: 1 },
  },
  { _id: false },
);

const rateCardSchema = new Schema(
  { key: String, label: String, persons: Number, pricePkr: Number },
  { _id: false },
);

const packageSchema = new Schema(
  {
    title: { type: String, required: true },
    slug: { type: String, required: true, unique: true },
    category: { type: String, enum: ['economy', '3-star', '4-star', '5-star'], default: '3-star', index: true },
    images: [photoSchema],
    inclusions: [String],
    visaInfo: String,
    visaType: { type: String, enum: VISA_TYPES, default: 'with_bus' },
    ticket: { type: Types.ObjectId, ref: 'Ticket', required: true },
    stays: [staySchema],
    extras: [{ type: Types.ObjectId, ref: 'Extra' }],
    seo: { type: seoSchema, default: {} },
    status: { type: String, enum: ['draft', 'published', 'hidden'], default: 'draft', index: true },
    // Filled from the ticket and the calculation; never typed by hand.
    departureCity: { type: String, index: true },
    departDate: { type: String, index: true },
    durationDays: Number,
    hotelNights: Number,
    prices: {
      customer: [rateCardSchema],
      agent: [rateCardSchema],
      levels: { type: Map, of: [rateCardSchema], default: undefined },
      fromPkr: Number,
      missingDates: [String],
      computedAt: Date,
    },
  },
  { timestamps: true },
);
export const PackageModel = model('Package', packageSchema);
