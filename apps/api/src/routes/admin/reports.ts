/**
 * Reports (spec: Reports). Every report opens on today's date, filters by date
 * range, departure city, hotel, package and agent, and exports to Excel and PDF
 * with ?format=xlsx or ?format=pdf.
 */
import { Router } from 'express';
import { z } from 'zod';
import type { RoomChoice } from '@umrah/shared';
import { AgentModel, BookingModel, HotelModel, PackageModel, PaymentModel, TicketModel, VendorModel, VendorPaymentModel, VoucherModel } from '../../models/index.js';
import { ah, notFound } from '../../lib/errors.js';
import { requireStaff } from '../../lib/auth.js';
import { day, objectId } from '../../lib/validate.js';
import { sendTable, type Col, type Row } from '../../lib/export.js';
import { describeRoom } from '../../services/text.js';
import { vendorLedger } from '../../services/vendors.js';

export const reportsRouter = Router();
reportsRouter.use(requireStaff('reports'));

const LIVE = ['confirmed', 'voucher_issued', 'completed'];
const SOLD = ['accepted', ...LIVE];
const today = () => new Date().toISOString().slice(0, 10);
const filters = z.object({
  from: day.optional(), to: day.optional(), city: z.string().max(3).optional(), hotel: objectId.optional(),
  package: objectId.optional(), agent: objectId.optional(), group: z.string().optional(), status: z.string().optional(), format: z.enum(['xlsx', 'pdf']).optional(),
});
type F = z.infer<typeof filters> & { from: string; to: string };
const parse = (q: unknown): F => {
  const f = filters.parse(q);
  const from = f.from ?? today();
  return { ...f, from, to: f.to ?? from };
};
const range = (f: F) => (f.from === f.to ? f.from : `${f.from} to ${f.to}`);
const persons = (c?: { adults?: number | null; childrenWithBed?: number | null; childrenNoBed?: number | null; infants?: number | null } | null) =>
  (c?.adults ?? 0) + (c?.childrenWithBed ?? 0) + (c?.childrenNoBed ?? 0) + (c?.infants ?? 0);

/** Bookings matching the common filters, with what reports need. */
async function bookings(f: F, extra: Record<string, unknown> = {}, statuses = LIVE) {
  const q: Record<string, unknown> = { status: { $in: statuses }, ...extra };
  if (f.agent) q.agent = f.agent;
  if (f.package) q.package = f.package;
  if (f.hotel) q['items.ref'] = f.hotel;
  const list = await BookingModel.find(q).populate('agent', 'agencyName').populate('package', 'title departureCity').lean();
  const tickets = new Map((await TicketModel.find({ _id: { $in: list.map((b) => b.ticket).filter(Boolean) } }, 'from sector departAt seatsTotal seatsLeft').lean()).map((t) => [String(t._id), t]));
  const out = list.map((b) => ({ ...b, depCity: tickets.get(String(b.ticket))?.from ?? (b.package as { departureCity?: string } | null)?.departureCity ?? '—' }));
  return f.city ? out.filter((b) => b.depCity === f.city!.toUpperCase()) : out;
}
type B = Awaited<ReturnType<typeof bookings>>[number];
const agentName = (b: B) => (b.agent as { agencyName?: string } | null)?.agencyName ?? 'Direct';
const names = (b: B) => (b.travellers.length ? b.travellers.map((t) => t.name).join(', ') : b.contact?.name ?? '');

const REPORTS: Record<string, { title: string; run: (f: F) => Promise<{ cols: Col[]; rows: Row[]; totals?: Row }> }> = {
  'travellers-by-city': {
    title: 'Travellers by departure city',
    async run(f) {
      const list = (await bookings(f)).filter((b) => b.departDate && b.departDate >= f.from && b.departDate <= f.to);
      if (f.city) {
        return {
          cols: [{ key: 'departDate', label: 'Departure' }, { key: 'ref', label: 'Booking' }, { key: 'names', label: 'Names', flex: 3 }, { key: 'persons', label: 'Persons', flex: 0.6 }, { key: 'agent', label: 'Agent' }],
          rows: list.map((b) => ({ departDate: b.departDate, ref: b.ref, names: names(b), persons: persons(b.counts), agent: agentName(b) })),
        };
      }
      const by = new Map<string, { bookings: number; persons: number }>();
      for (const b of list) {
        const g = by.get(b.depCity) ?? { bookings: 0, persons: 0 };
        g.bookings++;
        g.persons += persons(b.counts);
        by.set(b.depCity, g);
      }
      const rows = [...by].sort((a, z) => z[1].persons - a[1].persons).map(([city, g]) => ({ city, ...g }));
      return { cols: [{ key: 'city', label: 'Departure city' }, { key: 'bookings', label: 'Bookings' }, { key: 'persons', label: 'People' }], rows, totals: { city: 'Total', bookings: list.length, persons: rows.reduce((s, r) => s + r.persons, 0) } };
    },
  },
  ...cityNow('makkah'),
  ...cityNow('madinah'),
  ...cityDay('makkah', 'in'),
  ...cityDay('makkah', 'out'),
  ...cityDay('madinah', 'in'),
  ...cityDay('madinah', 'out'),
  'visa-status': {
    title: 'Visa status',
    async run(f) {
      const list = (await bookings(f, {}, SOLD)).filter((b) => !f.from || !b.departDate || b.departDate >= f.from);
      const rows = list.flatMap((b) => b.travellers.filter((t) => !f.status || t.visaStatus === f.status).map((t) => ({ departDate: b.departDate, ref: b.ref, name: t.name, passportNo: t.passportNo, type: t.type, visaNo: t.visaNo, visaStatus: (t.visaStatus ?? 'not_applied').replace('_', ' '), agent: agentName(b) })));
      return { cols: [{ key: 'departDate', label: 'Departure' }, { key: 'ref', label: 'Booking' }, { key: 'name', label: 'Name', flex: 2 }, { key: 'passportNo', label: 'Passport' }, { key: 'type', label: 'Type', flex: 0.6 }, { key: 'visaNo', label: 'Visa no.' }, { key: 'visaStatus', label: 'Status' }, { key: 'agent', label: 'Agent' }], rows: rows.sort((a, z) => String(a.departDate).localeCompare(String(z.departDate))) };
    },
  },
  sales: {
    title: 'Sales',
    async run(f) {
      if (f.group === 'tickets') {
        const t = await TicketModel.find({ departAt: { $gte: new Date(`${f.from}T00:00:00Z`) } }).sort({ departAt: 1 }).populate('airline', 'name').lean();
        return {
          cols: [{ key: 'departDate', label: 'Departure' }, { key: 'sector', label: 'Sector', flex: 1.3 }, { key: 'airline', label: 'Airline' }, { key: 'seatsTotal', label: 'Seats' }, { key: 'sold', label: 'Sold / held' }, { key: 'left', label: 'Left' }],
          rows: t.map((x) => ({ departDate: x.departAt?.toISOString().slice(0, 10), sector: x.sector, airline: (x.airline as { name?: string } | null)?.name, seatsTotal: x.seatsTotal, sold: x.seatsTotal - x.seatsLeft, left: x.seatsLeft })),
        };
      }
      const list = (await bookings(f, { createdAt: { $gte: new Date(`${f.from}T00:00:00Z`), $lte: new Date(`${f.to}T23:59:59Z`) } }, SOLD));
      const key = (b: B) => (f.group === 'package' ? (b.package as { title?: string } | null)?.title ?? `(${b.type})` : f.group === 'agent' ? agentName(b) : (b.createdAt as Date).toISOString().slice(0, 7));
      const by = new Map<string, { bookings: number; persons: number; salesPkr: number; receivedPkr: number }>();
      for (const b of list) {
        const g = by.get(key(b)) ?? { bookings: 0, persons: 0, salesPkr: 0, receivedPkr: 0 };
        g.bookings++;
        g.persons += persons(b.counts);
        g.salesPkr += b.totalPkr;
        g.receivedPkr += b.paidPkr ?? 0;
        by.set(key(b), g);
      }
      const rows = [...by].sort((a, z) => a[0].localeCompare(z[0])).map(([k, g]) => ({ key: k, ...g }));
      const label = f.group === 'package' ? 'Package' : f.group === 'agent' ? 'Agent' : 'Month';
      return {
        cols: [{ key: 'key', label, flex: 2 }, { key: 'bookings', label: 'Bookings' }, { key: 'persons', label: 'People' }, { key: 'salesPkr', label: 'Sales (PKR)', money: true }, { key: 'receivedPkr', label: 'Received (PKR)', money: true }],
        rows,
        totals: { key: 'Total', bookings: list.length, persons: rows.reduce((s, r) => s + r.persons, 0), salesPkr: rows.reduce((s, r) => s + r.salesPkr, 0), receivedPkr: rows.reduce((s, r) => s + r.receivedPkr, 0) },
      };
    },
  },
  outstanding: {
    title: 'Outstanding balances',
    async run(f) {
      const list = (await bookings(f, { $expr: { $gt: ['$totalPkr', { $ifNull: ['$paidPkr', 0] }] } }, ['accepted', 'confirmed', 'voucher_issued']));
      const rows = list.map((b) => ({ dueDate: b.dueDate, departDate: b.departDate, ref: b.ref, customer: b.contact?.name, mobile: b.contact?.mobile, agent: agentName(b), totalPkr: b.totalPkr, paidPkr: b.paidPkr ?? 0, balancePkr: b.totalPkr - (b.paidPkr ?? 0) })).sort((a, z) => String(a.dueDate).localeCompare(String(z.dueDate)));
      return {
        cols: [{ key: 'dueDate', label: 'Due date' }, { key: 'departDate', label: 'Departure' }, { key: 'ref', label: 'Booking' }, { key: 'customer', label: 'Customer', flex: 1.4 }, { key: 'mobile', label: 'Mobile' }, { key: 'agent', label: 'Agent' }, { key: 'totalPkr', label: 'Total', money: true }, { key: 'paidPkr', label: 'Paid', money: true }, { key: 'balancePkr', label: 'Balance', money: true }],
        rows,
        totals: { dueDate: 'Total', totalPkr: rows.reduce((s, r) => s + r.totalPkr, 0), paidPkr: rows.reduce((s, r) => s + r.paidPkr, 0), balancePkr: rows.reduce((s, r) => s + r.balancePkr, 0) },
      };
    },
  },
  'vendor-ledger': {
    title: 'Vendor ledger',
    async run(f) {
      const vendors = await VendorModel.find({}, 'companyName').sort({ companyName: 1 }).lean();
      const rows: { vendor: string; openingPkr: number; owedPkr: number; paidPkr: number; balancePkr: number }[] = [];
      for (const v of vendors) {
        const l = await vendorLedger(String(v._id), f.from, f.to);
        rows.push({ vendor: v.companyName, openingPkr: l.openingPkr, owedPkr: l.owedPkr, paidPkr: l.paidPkr, balancePkr: l.balancePkr });
      }
      return {
        cols: [{ key: 'vendor', label: 'Vendor', flex: 2 }, { key: 'openingPkr', label: 'Opening', money: true }, { key: 'owedPkr', label: 'Owed', money: true }, { key: 'paidPkr', label: 'Paid', money: true }, { key: 'balancePkr', label: 'Balance', money: true }],
        rows,
        totals: { vendor: 'Total', ...Object.fromEntries((['openingPkr', 'owedPkr', 'paidPkr', 'balancePkr'] as const).map((k) => [k, rows.reduce((s, r) => s + r[k], 0)])) },
      };
    },
  },
  'money-in-out': {
    title: 'Money in and money out',
    async run(f) {
      const from = new Date(`${f.from}T00:00:00Z`);
      const to = new Date(`${f.to}T23:59:59Z`);
      const ins = await PaymentModel.find({ status: 'verified', verifiedAt: { $gte: from, $lte: to } }).populate('booking', 'ref agent contact').lean();
      const outs = await VendorPaymentModel.find({ date: { $gte: f.from, $lte: f.to } }).populate('vendor', 'companyName').lean();
      const rows: Row[] = [
        ...ins.map((p) => {
          const b = p.booking as { ref?: string; agent?: unknown; contact?: { name?: string } } | null;
          return { date: p.verifiedAt?.toISOString().slice(0, 10), direction: 'In', party: `${b?.agent ? 'Agent' : 'Customer'}: ${b?.contact?.name ?? ''}`, ref: b?.ref, method: p.method, inPkr: p.amountPkr, outPkr: 0 };
        }),
        ...outs.map((p) => ({ date: p.date, direction: 'Out', party: `Vendor: ${(p.vendor as { companyName?: string } | null)?.companyName ?? ''}`, ref: p.reference, method: p.method, inPkr: 0, outPkr: p.amountPkr })),
      ].sort((a, z) => String(a.date).localeCompare(String(z.date)));
      const tin = rows.reduce((s, r) => s + Number(r.inPkr), 0);
      const tout = rows.reduce((s, r) => s + Number(r.outPkr), 0);
      return {
        cols: [{ key: 'date', label: 'Date' }, { key: 'direction', label: 'In / out', flex: 0.6 }, { key: 'party', label: 'From / to', flex: 2 }, { key: 'ref', label: 'Ref' }, { key: 'method', label: 'Method' }, { key: 'inPkr', label: 'In (PKR)', money: true }, { key: 'outPkr', label: 'Out (PKR)', money: true }],
        rows,
        totals: { date: 'Total', party: `Net PKR ${(tin - tout).toLocaleString('en-PK')}`, inPkr: tin, outPkr: tout },
      };
    },
  },
  profit: {
    title: 'Profit',
    async run(f) {
      const list = (await bookings(f)).filter((b) => {
        const at = (b.history.find((h) => h.status === 'confirmed')?.at ?? b.createdAt) as Date;
        const d = at.toISOString().slice(0, 10);
        return d >= f.from && d <= f.to;
      });
      const per = list.map((b) => {
        const cost = b.items.reduce((s, i) => s + (i.costPkr ?? 0), 0);
        const missing = b.items.some((i) => ['hotel', 'ticket', 'visa'].includes(i.kind) && i.costPkr == null);
        return { month: ((b.history.find((h) => h.status === 'confirmed')?.at ?? b.createdAt) as Date).toISOString().slice(0, 7), ref: b.ref, agent: agentName(b), salePkr: b.totalPkr, costPkr: cost, profitPkr: b.totalPkr - cost, note: missing ? 'Some costs not entered by a vendor' : '' };
      });
      const sum = (rows: typeof per) => ({ salePkr: rows.reduce((s, r) => s + r.salePkr, 0), costPkr: rows.reduce((s, r) => s + r.costPkr, 0), profitPkr: rows.reduce((s, r) => s + r.profitPkr, 0) });
      if (f.group === 'month') {
        const months = [...new Set(per.map((r) => r.month))].sort();
        return { cols: [{ key: 'month', label: 'Month' }, { key: 'bookings', label: 'Bookings' }, { key: 'salePkr', label: 'Sales', money: true }, { key: 'costPkr', label: 'Vendor cost', money: true }, { key: 'profitPkr', label: 'Profit', money: true }], rows: months.map((m) => ({ month: m, bookings: per.filter((r) => r.month === m).length, ...sum(per.filter((r) => r.month === m)) })), totals: { month: 'Total', bookings: per.length, ...sum(per) } };
      }
      return { cols: [{ key: 'month', label: 'Month', flex: 0.7 }, { key: 'ref', label: 'Booking' }, { key: 'agent', label: 'Agent' }, { key: 'salePkr', label: 'Sale', money: true }, { key: 'costPkr', label: 'Vendor cost', money: true }, { key: 'profitPkr', label: 'Profit', money: true }, { key: 'note', label: 'Note', flex: 1.5 }], rows: per, totals: { month: 'Total', ...sum(per) } };
    },
  },
};

/** People in a city's hotels on a date. */
function cityNow(city: 'makkah' | 'madinah') {
  const name = city === 'makkah' ? 'Makkah' : 'Madinah';
  return {
    [`people-in-${city}`]: {
      title: `People in ${name} now`,
      async run(f: F) {
        const list = await bookings(f);
        const hotels = await hotelNames();
        const rows = list.flatMap((b) =>
          b.items.filter((i) => i.kind === 'hotel' && i.city === city && (i.checkIn ?? '') <= f.from && (i.checkOut ?? '') > f.from && (!f.hotel || String(i.ref) === f.hotel))
            .map((i) => ({ ref: b.ref, names: names(b), persons: persons(b.counts), hotel: hotels.get(String(i.ref)) ?? i.label, room: describeRoom(i.room as RoomChoice).type, checkOut: i.checkOut, agent: agentName(b) })),
        );
        return { cols: [{ key: 'ref', label: 'Booking' }, { key: 'names', label: 'Names', flex: 2.5 }, { key: 'persons', label: 'People', flex: 0.6 }, { key: 'hotel', label: 'Hotel', flex: 1.5 }, { key: 'room', label: 'Room type' }, { key: 'checkOut', label: 'Check-out' }, { key: 'agent', label: 'Agent' }], rows, totals: { ref: 'Total', persons: rows.reduce((s, r) => s + r.persons, 0) } };
      },
    },
  };
}

/** Today's check-ins or check-outs in a city, with transport and next stop. */
function cityDay(city: 'makkah' | 'madinah', dir: 'in' | 'out') {
  const name = city === 'makkah' ? 'Makkah' : 'Madinah';
  return {
    [`check-${dir}-${city}`]: {
      title: `Today check-${dir} ${name}`,
      async run(f: F) {
        const list = await bookings(f);
        const hotels = await hotelNames();
        const vouchers = new Map((await VoucherModel.find({ booking: { $in: list.map((b) => b._id) } }, 'booking transport').lean()).map((v) => [String(v.booking), v]));
        const rows = list.flatMap((b) => {
          const stays = b.items.filter((i) => i.kind === 'hotel').sort((a, z) => (a.order ?? 0) - (z.order ?? 0));
          return stays
            .filter((i) => i.city === city && (dir === 'in' ? i.checkIn : i.checkOut) === f.from && (!f.hotel || String(i.ref) === f.hotel))
            .map((i) => {
              const idx = stays.indexOf(i);
              const next = dir === 'out' ? (stays[idx + 1] ? (stays[idx + 1]!.city === 'makkah' ? 'Makkah' : 'Madinah') : 'Airport') : '';
              const r = describeRoom(i.room as RoomChoice);
              const t = vouchers.get(String(b._id))?.transport?.find((x) => (x.at ?? '').startsWith(f.from) || (x.at ?? '').includes(f.from.slice(8)));
              return { ref: b.ref, names: names(b), persons: persons(b.counts), hotel: hotels.get(String(i.ref)) ?? i.label, rooms: r.rooms || r.type, next, transport: t ? `${t.route} ${t.at ?? ''}` : b.transport === 'bus' ? 'Bus (with visa)' : b.transport === 'private' ? 'Private (time to set)' : '—', agent: agentName(b) };
            });
        });
        const cols: Col[] = [{ key: 'ref', label: 'Booking' }, { key: 'names', label: 'Names', flex: 2.4 }, { key: 'persons', label: 'People', flex: 0.6 }, { key: 'hotel', label: 'Hotel', flex: 1.5 }, { key: 'rooms', label: 'Rooms' }];
        if (dir === 'out') cols.push({ key: 'next', label: 'Next stop' });
        cols.push({ key: 'transport', label: 'Transport', flex: 1.3 }, { key: 'agent', label: 'Agent' });
        return { cols, rows, totals: { ref: 'Total', persons: rows.reduce((s, r) => s + r.persons, 0) } };
      },
    },
  };
}

async function hotelNames() {
  return new Map((await HotelModel.find({}, 'name').lean()).map((h) => [String(h._id), h.name]));
}

reportsRouter.get('/reports', ah(async (_req, res) => {
  const [hotels, packages, agents] = await Promise.all([
    HotelModel.find({}, 'name city').sort({ city: 1, name: 1 }).lean(),
    PackageModel.find({}, 'title').sort({ title: 1 }).lean(),
    AgentModel.find({ status: 'approved' }, 'agencyName').sort({ agencyName: 1 }).lean(),
  ]);
  res.json({ reports: Object.entries(REPORTS).map(([key, r]) => ({ key, title: r.title })), filters: { hotels, packages, agents } });
}));

reportsRouter.get('/reports/:key', ah(async (req, res) => {
  const r = REPORTS[String(req.params.key)];
  if (!r) throw notFound('Report');
  const f = parse(req.query);
  const out = await r.run(f);
  await sendTable(res, f.format, { title: r.title, subtitle: range(f), ...out }, { filters: f });
}));
