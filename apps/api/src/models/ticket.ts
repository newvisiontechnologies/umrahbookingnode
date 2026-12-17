import { Schema, model, Types } from 'mongoose';
import { PASSENGER_TYPES } from '@umrah/shared';
import { tieredPriceSchema } from './common.js';

const airlineSchema = new Schema(
  {
    name: { type: String, required: true, unique: true },
    code: { type: String, required: true, uppercase: true },
    logo: String,
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);
export const AirlineModel = model('Airline', airlineSchema);

const legSchema = new Schema(
  {
    direction: { type: String, enum: ['out', 'return'], required: true },
    flightNo: { type: String, required: true },
    from: { type: String, required: true, uppercase: true },
    to: { type: String, required: true, uppercase: true },
    departAt: { type: Date, required: true },
    arriveAt: { type: Date, required: true },
  },
  { _id: false },
);

const fareSchema = new Schema(
  {
    type: { type: String, enum: PASSENGER_TYPES, required: true },
    costPkr: { type: Number, min: 0 },
    price: { type: tieredPriceSchema, required: false },
  },
  { _id: false },
);

const ticketSchema = new Schema(
  {
    vendor: { type: Types.ObjectId, ref: 'Vendor' },
    airline: { type: Types.ObjectId, ref: 'Airline', required: true },
    groupRef: String,
    pnr: String,
    from: { type: String, required: true, uppercase: true, index: true },
    to: { type: String, required: true, uppercase: true },
    legs: { type: [legSchema], validate: (v: unknown[]) => v.length >= 2 },
    fares: [fareSchema],
    baggage: String,
    seatsTotal: { type: Number, required: true, min: 0 },
    seatsLeft: { type: Number, required: true, min: 0 },
    holdHours: { type: Number, default: 2, min: 2 },
    // Filled from the legs on save, for search and sorting.
    departAt: { type: Date, index: true },
    durationDays: Number,
    sector: { type: String, index: true },
    /** Vendor tickets wait as pending_pricing until staff set selling fares and publish. */
    status: { type: String, enum: ['pending_pricing', 'published', 'cost_changed'], default: 'published', index: true },
    costHistory: [new Schema({ fares: Schema.Types.Mixed, at: { type: Date, default: Date.now } }, { _id: false })],
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);
export const TicketModel = model('Ticket', ticketSchema);

const seatHoldSchema = new Schema(
  {
    ticket: { type: Types.ObjectId, ref: 'Ticket', required: true, index: true },
    booking: { type: Types.ObjectId, ref: 'Booking', required: true, index: true },
    seats: { type: Number, required: true, min: 1 },
    heldUntil: { type: Date, required: true, index: true },
    status: { type: String, enum: ['held', 'sold', 'released'], default: 'held', index: true },
  },
  { timestamps: true },
);
export const SeatHoldModel = model('SeatHold', seatHoldSchema);
