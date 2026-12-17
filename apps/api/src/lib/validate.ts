import { z } from 'zod';

export const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
export const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
export const mobile = z.string().min(10).max(16);

export const travellers = z.object({
  adults: z.coerce.number().int().min(1).max(200),
  childrenWithBed: z.coerce.number().int().min(0).max(200).default(0),
  childrenNoBed: z.coerce.number().int().min(0).max(200).default(0),
  infants: z.coerce.number().int().min(0).max(200).default(0),
});

export const roomChoice = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('sharing') }),
  z.object({ kind: z.literal('rooms'), rooms: z.array(z.object({ size: z.number().int().min(1).max(10), count: z.number().int().min(1).max(100) })).min(1) }),
]);

export const tieredPrice = z.object({
  customer: z.number().min(0),
  agent: z.number().min(0),
  levels: z.record(z.string(), z.number().min(0)).optional(),
});

export const travellerInput = z.object({
  name: z.string().min(2),
  type: z.enum(['adult', 'child', 'infant']),
  needsBed: z.boolean().optional(),
  passportNo: z.string().optional(),
  passportExpiry: day.optional(),
});

export const quoteRequest = z.object({
  ticketId: objectId.optional(),
  startDate: day.optional(),
  travellers,
  stays: z.array(z.object({ city: z.enum(['makkah', 'madinah']), hotelId: objectId, nights: z.number().int().min(1).max(60), choice: roomChoice.optional() })).min(1).max(10),
  transport: z.object({ type: z.enum(['bus', 'private']), vehicleId: objectId.optional(), routes: z.array(z.string()).optional() }).optional(),
  extraIds: z.array(objectId).optional(),
});

export const page = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
