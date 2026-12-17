/**
 * Demo data for development and screenshots only (never run on the live server):
 * two hotels per city with season rates, a group ticket, visa, a vehicle, extras
 * and two published packages. Prices are illustrative.
 */
import { connectDb, disconnectDb } from './db.js';
import { AirlineModel, BankAccountModel, ExtraModel, HotelModel, HotelRateModel, PackageModel, TicketModel, VehicleModel, VisaPriceModel } from './models/index.js';
import { getSettings } from './models/settings.js';
import { computePackagePrices } from './services/packages.js';
import { ticketSummary } from '@umrah/shared';

if (process.env.NODE_ENV === 'production') throw new Error('Demo data is not for production');
await connectDb();
try {
  const s = await getSettings();
  s.set({ sarToPkr: 75, contact: { phone: '+92 51 0000000', whatsapp: '+92 300 0000000', email: 'info@umrahbooking.pk', address: 'Blue Area, Islamabad', officeHours: 'Mon–Sat 10:00–19:00' } });
  await s.save();
  await BankAccountModel.updateOne({ accountNo: '0000-DEMO' }, { $set: { bankName: 'Demo Bank', accountTitle: 'Hujjaj Umrah Booking (Pvt) Ltd', accountNo: '0000-DEMO', iban: 'PK00DEMO0000000000000000', active: true } }, { upsert: true });

  const hotels = [
    { name: 'Swissotel Makkah', city: 'makkah', stars: 5, distanceM: 100, rate: 900, shortDescription: 'Steps from the Haram, Abraj Al Bait.', facilities: ['Wi-Fi', 'Lift', 'Haram view', 'Breakfast'] },
    { name: 'Saif Al Majd', city: 'makkah', stars: 3, distanceM: 650, rate: 300, shortDescription: 'Good value 3-star hotel in Ajyad.', facilities: ['Wi-Fi', 'Lift'] },
    { name: 'Pullman Zamzam Madinah', city: 'madinah', stars: 5, distanceM: 150, rate: 700, shortDescription: 'Close to Masjid an-Nabawi gate 21.', facilities: ['Wi-Fi', 'Breakfast'] },
    { name: 'Taiba Front', city: 'madinah', stars: 4, distanceM: 250, rate: 400, shortDescription: 'Popular 4-star near the Haram.', facilities: ['Wi-Fi', 'Lift'] },
  ] as const;
  const ids: Record<string, unknown> = {};
  for (const h of hotels) {
    const slug = h.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const doc = await HotelModel.findOneAndUpdate({ slug }, { $set: { ...h, slug, showOnWebsite: true } }, { upsert: true, returnDocument: 'after' });
    ids[h.name] = doc!._id;
    await HotelRateModel.deleteMany({ hotel: doc!._id });
    await HotelRateModel.create({ hotel: doc!._id, from: '2026-12-01', to: '2027-06-30', fullRoomSar: { customer: h.rate, agent: Math.round(h.rate * 0.93) } });
  }

  const sv = await AirlineModel.findOneAndUpdate({ name: 'Saudia' }, { $setOnInsert: { name: 'Saudia', code: 'SV' } }, { upsert: true, returnDocument: 'after' });
  await TicketModel.deleteMany({ groupRef: /^DEMO/ });
  const mkTicket = (ref: string, from: string, dep: string, ret: string, adult: number) => TicketModel.create({
    airline: sv!._id, groupRef: ref, from, to: 'JED', sector: `${from}-JED`, baggage: '2 × 23 kg', seatsTotal: 40, seatsLeft: 40, holdHours: 2,
    departAt: new Date(`${dep}T03:40:00+05:00`), durationDays: 0,
    legs: [
      { direction: 'out', flightNo: 'SV727', from, to: 'JED', departAt: `${dep}T03:40:00+05:00`, arriveAt: `${dep}T07:10:00+03:00` },
      { direction: 'return', flightNo: 'SV726', from: 'JED', to: from, departAt: `${ret}T18:15:00+03:00`, arriveAt: `${ret}T23:59:00+05:00` },
    ],
    fares: [
      { type: 'adult', price: { customer: adult, agent: adult - 5000 } },
      { type: 'child', price: { customer: adult - 25000, agent: adult - 30000 } },
      { type: 'infant', price: { customer: 30000, agent: 30000 } },
    ],
  });
  const t1 = await mkTicket('DEMO-ISB', 'ISB', '2027-01-10', '2027-01-24', 150000);
  const t2 = await mkTicket('DEMO-LHE', 'LHE', '2027-02-05', '2027-02-25', 145000);
  for (const t of [t1, t2]) { t.durationDays = ticketSummary(t.legs as never).durationDays; await t.save(); }

  for (const [type, sar] of [['adult', 500], ['child', 400], ['infant', 300]] as const) {
    for (const visaType of ['with_bus', 'without_bus'] as const) {
      await VisaPriceModel.updateOne({ visaType, passengerType: type, vendor: null }, { $set: { visaType, passengerType: type, currency: 'SAR', price: { customer: visaType === 'with_bus' ? sar : sar - 100, agent: sar - 120 }, active: true } }, { upsert: true });
    }
  }
  await VehicleModel.updateOne({ name: 'GMC' }, { $set: { name: 'GMC', seats: 7, active: true, rates: ['JED-MAK', 'MAK-MED', 'MED-MAK', 'MAK-JED', 'MEDAIR-MEDHOTEL', 'MEDHOTEL-MEDAIR', 'ZIYARAT-MAK', 'ZIYARAT-MED'].map((route) => ({ route, priceSar: { customer: route.includes('MED') && route.includes('MAK') ? 600 : 300, agent: 280 } })) } }, { upsert: true });
  await ExtraModel.updateOne({ name: 'Meals' }, { $set: { name: 'Meals', currency: 'SAR', price: { customer: 400, agent: 380 }, active: true } }, { upsert: true });
  await ExtraModel.updateOne({ name: 'Saudi SIM' }, { $set: { name: 'Saudi SIM', currency: 'PKR', price: { customer: 5000, agent: 4500 }, active: true } }, { upsert: true });

  await PackageModel.deleteMany({ slug: /^demo-/ });
  const pk = [
    { title: '15 Days 5 Star Umrah from Islamabad', slug: 'demo-15-days-5-star-islamabad', category: '5-star', ticket: t1._id, stays: [{ city: 'makkah', hotel: ids['Swissotel Makkah'], nights: 8 }, { city: 'madinah', hotel: ids['Pullman Zamzam Madinah'], nights: 6 }] },
    { title: '21 Days 3 Star Umrah from Lahore', slug: 'demo-21-days-3-star-lahore', category: '3-star', ticket: t2._id, stays: [{ city: 'makkah', hotel: ids['Saif Al Majd'], nights: 8 }, { city: 'madinah', hotel: ids['Taiba Front'], nights: 6 }, { city: 'makkah', hotel: ids['Saif Al Majd'], nights: 6 }] },
  ];
  for (const p of pk) {
    const doc = new PackageModel({ ...p, visaType: 'with_bus', status: 'published', inclusions: ['Visa', 'Return ticket', 'Hotels', 'Transport by bus'], stays: p.stays.map((s, order) => ({ ...s, order })) });
    const r = await computePackagePrices(doc);
    if (r.schedule.remaining !== 0) console.warn(`${p.slug}: ${r.schedule.remaining} nights remaining`);
    await doc.save();
  }
  console.log('Demo data ready');
} finally {
  await disconnectDb();
}
