import { Schema, model, Types } from 'mongoose';
import { CITIES, DEFAULT_OCCUPANCIES } from '@umrah/shared';
import { photoSchema, seoSchema, tieredPriceSchema } from './common.js';

const occupancySchema = new Schema(
  {
    label: { type: String, required: true },
    persons: { type: Number, required: true, min: 1 },
    sharing: { type: Boolean, default: false },
    active: { type: Boolean, default: true },
  },
  { _id: false },
);

const hotelSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true },
    city: { type: String, enum: CITIES, required: true, index: true },
    address: String,
    location: { lat: Number, lng: Number },
    /** 0 = Economy, otherwise 3, 4, 5. */
    stars: { type: Number, min: 0, max: 5, default: 3 },
    distanceM: { type: Number, min: 0 },
    shuttle: { type: Boolean, default: false },
    photos: [photoSchema],
    facilities: [String],
    shortDescription: String,
    description: String,
    seo: { type: seoSchema, default: {} },
    occupancies: { type: [occupancySchema], default: () => DEFAULT_OCCUPANCIES.map((o) => ({ ...o, active: true })) },
    showOnWebsite: { type: Boolean, default: true },
    /** Added by a vendor: staff review it before it is used. */
    addedByVendor: { type: Types.ObjectId, ref: 'Vendor' },
    reviewStatus: { type: String, enum: ['approved', 'pending'], default: 'approved' },
  },
  { timestamps: true },
);
hotelSchema.index({ city: 1, slug: 1 });
export const HotelModel = model('Hotel', hotelSchema);

/** One season: full room rate per night in SAR. Per-person rates are always calculated, never stored. */
const hotelRateSchema = new Schema(
  {
    hotel: { type: Types.ObjectId, ref: 'Hotel', required: true, index: true },
    vendor: { type: Types.ObjectId, ref: 'Vendor' },
    from: { type: String, required: true },
    to: { type: String, required: true },
    costSar: { type: Number, min: 0 },
    /** Every change of the vendor's cost, with when it was made. */
    costHistory: [new Schema({ costSar: Number, at: { type: Date, default: Date.now } }, { _id: false })],
    fullRoomSar: { type: tieredPriceSchema },
    /**
     * offered: a vendor's rate, waiting in Rate comparison.
     * pending_pricing: chosen by staff, waiting for selling rates.
     * published: on sale. cost_changed: on sale, but the vendor changed the cost since.
     * not_chosen: another vendor's rate was chosen for these dates.
     */
    status: { type: String, enum: ['offered', 'pending_pricing', 'published', 'cost_changed', 'not_chosen'], default: 'published', index: true },
    publishedAt: Date,
  },
  { timestamps: true },
);
export const HotelRateModel = model('HotelRate', hotelRateSchema);
