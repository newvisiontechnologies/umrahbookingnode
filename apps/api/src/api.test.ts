/**
 * End-to-end API tests against a real database: MongoDB (replica set) or MariaDB/MySQL.
 * Set MONGODB_TEST_URI, e.g. mongodb://localhost:27017/umrah_test?replicaSet=rs0 or mysql://user:pw@localhost:3306/umrah_test
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';

const uri = process.env.MONGODB_TEST_URI;
process.env.NODE_ENV = 'test';
process.env.UPLOAD_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'umrah-uploads-'));

const d = describe.skipIf(!uri);

d('Umrah booking API', async () => {
  const { createApp } = await import('./app.js');
  const { connectDb } = await import('./db.js');
  const M = await import('./models/index.js');
  const { expireHolds } = await import('./services/bookings.js');
  const app = createApp();
  let staffToken = '';
  let customerToken = '';
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    await connectDb(uri!);
    await mongoose.connection.dropDatabase();
    await Promise.all(Object.values(mongoose.models).map((m) => m.createCollection().then(() => m.syncIndexes())));
    await M.UserModel.create({ name: 'Admin', mobile: '+923000000001', type: 'staff', role: 'super_admin', passwordHash: await bcrypt.hash('admin-pass-123', 8) });
    await M.UserModel.create({ name: 'Content', mobile: '+923000000002', type: 'staff', role: 'content', passwordHash: await bcrypt.hash('content-pass-1', 8) });
    await M.SettingsModel.create({ key: 'main', sarToPkr: 75 });
  });
  afterAll(async () => {
    await mongoose.disconnect();
  });

  const admin = () => ({ Authorization: `Bearer ${staffToken}` });
  const cust = () => ({ Authorization: `Bearer ${customerToken}` });

  it('staff log in with a password', async () => {
    const r = await request(app).post('/v1/auth/login').send({ login: '03000000001', password: 'admin-pass-123' });
    expect(r.status).toBe(200);
    staffToken = r.body.token;
  });

  it('a Content role cannot change prices', async () => {
    const t = (await request(app).post('/v1/auth/login').send({ login: '03000000002', password: 'content-pass-1' })).body.token;
    const r = await request(app).post('/v1/admin/catalog/hotels').set('Authorization', `Bearer ${t}`).send({ name: 'X', city: 'makkah', stars: 3 });
    expect(r.status).toBe(403);
  });

  it('admin adds hotels with season rates and sees the live breakdown', async () => {
    const mk = await request(app).post('/v1/admin/catalog/hotels').set(admin()).send({ name: 'Swissotel Makkah', city: 'makkah', stars: 5, distanceM: 150 });
    expect(mk.status).toBe(201);
    expect(mk.body.hotel.slug).toBe('swissotel-makkah');
    ids.makkah = mk.body.hotel._id;
    const md = await request(app).post('/v1/admin/catalog/hotels').set(admin()).send({ name: 'Saif Al Majd', city: 'madinah', stars: 3, distanceM: 400 });
    ids.madinah = md.body.hotel._id;

    expect((await request(app).post(`/v1/admin/catalog/hotels/${ids.makkah}/rates`).set(admin()).send({ from: '2027-01-01', to: '2027-03-31', fullRoomSar: { customer: 100, agent: 90 } })).status).toBe(201);
    expect((await request(app).post(`/v1/admin/catalog/hotels/${ids.madinah}/rates`).set(admin()).send({ from: '2027-01-01', to: '2027-03-31', fullRoomSar: { customer: 80, agent: 70 } })).status).toBe(201);
    const overlap = await request(app).post(`/v1/admin/catalog/hotels/${ids.makkah}/rates`).set(admin()).send({ from: '2027-03-01', to: '2027-04-30', fullRoomSar: { customer: 1, agent: 1 } });
    expect(overlap.status).toBe(400);

    const b = await request(app).get(`/v1/admin/catalog/hotels/${ids.makkah}/breakdown?fullRoomSar=100`).set(admin());
    expect(b.body.breakdown.map((x: { perPersonSar: number }) => x.perPersonSar.toFixed(2))).toEqual(['20.00', '25.00', '33.33', '50.00']);
  });

  it('admin adds a group ticket and visa prices', async () => {
    const air = await request(app).post('/v1/admin/catalog/airlines').set(admin()).send({ name: 'Saudia', code: 'SV' });
    const t = await request(app).post('/v1/admin/catalog/tickets').set(admin()).send({
      airline: air.body.airline._id,
      legs: [
        { direction: 'out', flightNo: 'SV727', from: 'ISB', to: 'JED', departAt: '2027-01-05T03:40:00+05:00', arriveAt: '2027-01-05T07:10:00+03:00' },
        { direction: 'return', flightNo: 'SV726', from: 'JED', to: 'ISB', departAt: '2027-01-20T18:15:00+03:00', arriveAt: '2027-01-21T02:30:00+05:00' },
      ],
      fares: [
        { type: 'adult', costPkr: 140000, price: { customer: 150000, agent: 145000 } },
        { type: 'child', price: { customer: 120000, agent: 115000 } },
        { type: 'infant', price: { customer: 30000, agent: 30000 } },
      ],
      seatsTotal: 5,
    });
    expect(t.status).toBe(201);
    expect(t.body.ticket.sector).toBe('ISB-JED');
    ids.ticket = t.body.ticket._id;
    for (const [type, sar] of [['adult', 500], ['child', 400], ['infant', 300]] as const) {
      await request(app).put('/v1/admin/catalog/visa-prices').set(admin()).send({ visaType: 'with_bus', passengerType: type, currency: 'SAR', price: { customer: sar, agent: sar - 20 } });
    }
  });

  it('Create Package fills travel details and calculates the spec prices', async () => {
    const r = await request(app).post('/v1/admin/packages').set(admin()).send({
      title: '15 Days 5 Star Islamabad', category: '5-star', visaType: 'with_bus', ticket: ids.ticket,
      stays: [{ city: 'makkah', hotel: ids.makkah, nights: 10 }],
    });
    expect(r.status).toBe(201);
    expect(r.body.remainingNights).toBe(5);
    ids.package = r.body.package._id;
    const pub = await request(app).post(`/v1/admin/packages/${ids.package}/status`).set(admin()).send({ status: 'published' });
    expect(pub.status).toBe(400);

    const u = await request(app).patch(`/v1/admin/packages/${ids.package}`).set(admin()).send({
      stays: [{ city: 'makkah', hotel: ids.makkah, nights: 10 }, { city: 'madinah', hotel: ids.madinah, nights: 5 }],
    });
    expect(u.body.remainingNights).toBe(0);
    expect(u.body.package.prices.customer.map((c: { pricePkr: number }) => c.pricePkr)).toEqual([208500, 213800, 222500, 240000]);
    expect((await request(app).post(`/v1/admin/packages/${ids.package}/status`).set(admin()).send({ status: 'published' })).status).toBe(200);
  });

  it('the public site lists hotels, packages and tickets in PKR', async () => {
    const h = await request(app).get('/v1/hotels?city=makkah');
    expect(h.body.hotels[0].fromSar).toBe(20);
    const p = await request(app).get('/v1/packages');
    expect(p.body.packages[0].prices.fromPkr).toBe(208500);
    expect(p.body.packages[0].prices.rateCards).toHaveLength(4);
    const t = await request(app).get('/v1/tickets?sector=ISB-JED');
    expect(t.body.tickets).toHaveLength(1);
    expect(t.body.tickets[0].fares.adult).toBe(150000);
    expect(t.body.tickets[0].fares.costPkr).toBeUndefined();
  });

  it('hotel-only options for 2 persons are Sharing and Double', async () => {
    const r = await request(app).get(`/v1/hotels/${ids.makkah}/options?checkIn=2027-01-10&checkOut=2027-01-11&adults=2`);
    expect(r.body.options.map((o: { label: string; totalSar: number }) => [o.label, o.totalSar])).toEqual([['Sharing (2 beds)', 40], ['Double (full room)', 100]]);
  });

  it('the calculator quotes a custom package', async () => {
    const r = await request(app).post('/v1/calculator/quote').send({
      ticketId: ids.ticket,
      travellers: { adults: 2 },
      stays: [{ city: 'makkah', hotelId: ids.makkah, nights: 10 }, { city: 'madinah', hotelId: ids.madinah, nights: 5, choice: { kind: 'sharing' } }],
    });
    expect(r.status).toBe(200);
    expect(r.body.rateCards[3].pricePkr).toBe(240000);
    expect(r.body.stays[1].checkIn).toBe('2027-01-15');
    expect(r.body.group).toBeUndefined();
  });

  it('customers log in with a mobile code', async () => {
    const a = await request(app).post('/v1/auth/otp/request').send({ mobile: '0300 1234567' });
    expect(a.body.devCode).toHaveLength(6);
    const bad = await request(app).post('/v1/auth/otp/verify').send({ mobile: '03001234567', code: '000000' });
    expect(bad.status).toBe(401);
    const ok = await request(app).post('/v1/auth/otp/verify').send({ mobile: '03001234567', code: a.body.devCode, name: 'Ali' });
    expect(ok.status).toBe(200);
    customerToken = ok.body.token;
  });

  it('booking a package holds seats; accept, receipt and verify confirm it', async () => {
    const r = await request(app).post('/v1/me/bookings').set(cust()).send({ type: 'package', packageId: ids.package, travellers: { adults: 2 }, choice: { kind: 'rooms', rooms: [{ size: 2, count: 1 }] } });
    expect(r.status).toBe(201);
    const b = r.body.booking;
    expect(b.status).toBe('pending');
    expect(b.totalPkr).toBe(480000);
    expect(b.minAdvancePkr).toBe(144000);
    ids.booking = b._id;
    expect((await M.TicketModel.findById(ids.ticket))!.seatsLeft).toBe(3);

    expect((await request(app).post(`/v1/admin/bookings/${ids.booking}/status`).set(admin()).send({ status: 'accepted' })).status).toBe(200);
    const pay = await request(app).post(`/v1/me/bookings/${ids.booking}/payments`).set(cust()).field('amountPkr', '200000').attach('receipt', Buffer.from('%PDF-1.4 test'), { filename: 'r.pdf', contentType: 'application/pdf' });
    expect(pay.status).toBe(201);
    const v = await request(app).post(`/v1/admin/payments/${pay.body.payment._id}/verify`).set(admin());
    expect(v.status).toBe(200);
    expect(v.body.booking.status).toBe('confirmed');
    const mine = await request(app).get(`/v1/me/bookings/${ids.booking}`).set(cust());
    expect(mine.body.booking.balancePkr).toBe(280000);
  });

  it('staff issue the voucher; the customer downloads it and anyone can verify it', async () => {
    const tr = await request(app).put(`/v1/me/bookings/${ids.booking}/travellers`).set(cust()).send({ travellers: [
      { name: 'Ali Khan', type: 'adult', passportNo: 'AB1234567' }, { name: 'Sara Khan', type: 'adult', passportNo: 'CD7654321' },
    ] });
    expect(tr.status).toBe(200);
    const draft = await request(app).get(`/v1/admin/bookings/${ids.booking}/voucher`).set(admin());
    expect(draft.body.voucher.status).toBe('draft');
    expect(draft.body.preview.hotels.map((h: { city: string }) => h.city)).toEqual(['makkah', 'madinah']);
    expect(draft.body.preview.hotels[0].room).toBe('Double');
    await request(app).put(`/v1/admin/bookings/${ids.booking}/voucher`).set(admin()).send({ pnr: 'ABC123', hotelConfirmations: [{ order: 0, confirmationNo: 'HC-1' }] });
    const issued = await request(app).post(`/v1/admin/bookings/${ids.booking}/voucher/issue`).set(admin());
    expect(issued.status).toBe(200);
    expect(issued.body.voucher.no).toMatch(/^V-\d{4}-0001$/);
    expect((await M.BookingModel.findById(ids.booking))!.status).toBe('voucher_issued');

    const pdf = await request(app).get(`/v1/me/bookings/${ids.booking}/voucher.pdf`).set(cust()).buffer(true).parse((res, cb) => { const c: Buffer[] = []; res.on('data', (x: Buffer) => c.push(x)); res.on('end', () => cb(null, Buffer.concat(c))); });
    expect(pdf.status).toBe(200);
    expect((pdf.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
    fs.writeFileSync(path.join(os.tmpdir(), 'voucher-test.pdf'), pdf.body as Buffer);

    const inv = await request(app).get(`/v1/me/bookings/${ids.booking}/invoice.pdf`).set(cust());
    expect(inv.status).toBe(200);
    const pays = await request(app).get(`/v1/me/bookings/${ids.booking}`).set(cust());
    const rc = await request(app).get(`/v1/me/bookings/${ids.booking}/payments/${pays.body.payments[0]._id}/receipt.pdf`).set(cust());
    expect(rc.status).toBe(200);

    const v = await M.VoucherModel.findOne({ booking: ids.booking }).lean();
    const pub = await request(app).get(`/v1/verify/${v!.verifyCode}`);
    expect(pub.status).toBe(200);
    expect(pub.body.travellers[0].passportNo).toBe('AB*****67');
    expect((await request(app).get('/v1/verify/nonexistent-code')).status).toBe(404);

    const up = await request(app).post(`/v1/admin/bookings/${ids.booking}/documents`).set(admin()).field('kind', 'visa').attach('file', Buffer.from('%PDF-1.4 visa'), { filename: 'visa.pdf', contentType: 'application/pdf' });
    expect(up.status).toBe(201);
    const docId = up.body.documents[0]._id;
    expect((await request(app).get(`/v1/me/bookings/${ids.booking}/documents/${docId}`).set(cust())).status).toBe(200);
    const mineV = await request(app).get('/v1/me/vouchers').set(cust());
    expect(mineV.body.vouchers).toHaveLength(1);
  });

  it('the calculator quote downloads as a PDF', async () => {
    const r = await request(app).post('/v1/calculator/quote.pdf').send({ ticketId: ids.ticket, travellers: { adults: 2 }, stays: [{ city: 'makkah', hotelId: ids.makkah, nights: 8 }, { city: 'madinah', hotelId: ids.madinah, nights: 7 }] });
    expect(r.status).toBe(200);
    expect(r.headers['content-type']).toContain('application/pdf');
  });

  it('a seat is never sold twice', async () => {
    const tries = await Promise.all([1, 2].map(() => request(app).post('/v1/me/bookings').set(cust()).send({ type: 'ticket', ticketId: ids.ticket, travellers: { adults: 2 } })));
    expect(tries.map((t) => t.status).sort()).toEqual([201, 409]);
    expect((await M.TicketModel.findById(ids.ticket))!.seatsLeft).toBe(1);
  });

  it('an unpaid hold expires and the seats return', async () => {
    await M.SeatHoldModel.updateMany({ status: 'held' }, { heldUntil: new Date(Date.now() - 1000) });
    expect(await expireHolds()).toBe(1);
    expect((await M.TicketModel.findById(ids.ticket))!.seatsLeft).toBe(3);
  });

  it('changing the SAR rate reprices packages but not bookings', async () => {
    await request(app).patch('/v1/admin/settings').set(admin()).send({ sarToPkr: 80 });
    const p = await M.PackageModel.findById(ids.package).lean();
    expect(p!.prices!.fromPkr).toBe(212400);
    const b = await M.BookingModel.findById(ids.booking).lean();
    expect(b!.totalPkr).toBe(480000);
  });

  it('queued notifications are sent through the providers, using edited templates', async () => {
    const { setProviders } = await import('./lib/providers.js');
    const { sendQueued, balanceReminders } = await import('./services/notifications.js');
    const out: { ch: string; to: string; body: string }[] = [];
    const fake = (ch: string) => ({ ready: true, send: async (to: string, body: string) => { out.push({ ch, to, body }); } });
    setProviders({ whatsapp: fake('whatsapp'), sms: fake('sms'), email: fake('email'), push: { ready: true, send: async () => {} } });
    const ed = await request(app).put('/v1/admin/notification-templates').set(admin()).send({ event: 'payment_verified', channel: 'sms', body: 'Paid {{amountPkr}} for {{ref}}' });
    expect(ed.status).toBe(200);
    await M.NotificationModel.updateMany({}, { status: 'sent' });
    await M.NotificationModel.create({ channel: 'sms', to: '+923001234567', template: 'payment_verified', data: { ref: 'UB-TEST', amountPkr: 200000 } });
    await M.NotificationModel.create({ channel: 'whatsapp', to: '+923001234567', template: 'booking_accepted', data: { ref: 'UB-TEST', totalPkr: 1000, minAdvancePkr: 300 } });
    const r = await sendQueued();
    expect(r.sent).toBe(2);
    expect(out.find((o) => o.ch === 'sms')!.body).toBe('Paid PKR 200,000 for UB-TEST');
    expect(out.find((o) => o.ch === 'whatsapp')!.body).toContain('at least PKR 300');

    await M.BookingModel.updateOne({ _id: ids.booking }, { dueDate: '2000-01-01' });
    expect(await balanceReminders()).toBe(1);
    expect(await balanceReminders()).toBe(0);
  });

  it('partners enter costs; staff compare, price and publish; confirmed bookings fill the partner ledger', async () => {
    const mk = (name: string, mobile: string) => request(app).post('/v1/admin/vendors').set(admin()).send({ companyName: name, contactPerson: 'Rep', mobile, password: 'partner-pass-1', supplies: { hotels: true, tickets: true, visa: true } });
    const v1 = await mk('Al Noor Travel', '03110000001');
    expect(v1.status).toBe(201);
    await mk('Haramain Hotels', '03110000002');
    const login = async (m: string) => (await request(app).post('/v1/auth/login').send({ login: m, password: 'partner-pass-1' })).body.token as string;
    const p1 = { Authorization: `Bearer ${await login('03110000001')}` };
    const p2 = { Authorization: `Bearer ${await login('03110000002')}` };
    expect((await request(app).get('/v1/partner/me').set(p1)).body.greeting).toBe('Welcome, partner');
    expect((await request(app).get('/v1/admin/bookings').set(p1)).status).toBe(403);

    await request(app).post('/v1/partner/rates').set(p1).send({ hotelId: ids.madinah, from: '2027-04-01', to: '2027-04-30', costSar: 60 }).expect(201);
    await request(app).post('/v1/partner/rates').set(p2).send({ hotelId: ids.madinah, from: '2027-04-10', to: '2027-04-30', costSar: 55 }).expect(201);
    const cmp = await request(app).get('/v1/admin/rate-comparison').set(admin()).query({ hotel: ids.madinah });
    expect(cmp.body.groups).toHaveLength(1);
    expect(cmp.body.groups[0].lowestCostSar).toBe(55);
    const pick = cmp.body.groups[0].rates.find((r: { costSar: number }) => r.costSar === 60);
    await request(app).post(`/v1/admin/vendor-rates/${pick._id}/choose`).set(admin()).expect(200);
    const pend = await request(app).get('/v1/admin/pending-pricing').set(admin());
    expect(pend.body.rates).toHaveLength(1);
    await request(app).post(`/v1/admin/vendor-rates/${pick._id}/publish`).set(admin()).send({ fullRoomSar: { customer: 90, agent: 85 } }).expect(200);
    const mine = await request(app).get('/v1/partner/hotels').set(p1);
    expect(JSON.stringify(mine.body)).not.toContain('fullRoomSar');
    await request(app).patch(`/v1/partner/rates/${pick._id}`).set(p1).send({ costSar: 65 }).expect(200);
    expect((await M.HotelRateModel.findById(pick._id))!.status).toBe('cost_changed');

    const air = await M.AirlineModel.findOne().lean();
    const tk = await request(app).post('/v1/partner/tickets').set(p1).send({
      airline: String(air!._id), seatsTotal: 10, baggage: '2 × 23 kg',
      legs: [
        { direction: 'out', flightNo: 'SV701', from: 'LHE', to: 'JED', departAt: '2027-04-01T04:00:00+05:00', arriveAt: '2027-04-01T07:00:00+03:00' },
        { direction: 'return', flightNo: 'SV702', from: 'JED', to: 'LHE', departAt: '2027-04-15T18:00:00+03:00', arriveAt: '2027-04-16T02:00:00+05:00' },
      ],
      costPkr: { adult: 120000, child: 100000, infant: 25000 },
    });
    expect(tk.status).toBe(201);
    expect((await request(app).get(`/v1/tickets/${tk.body.ticket._id}`)).status).toBe(404);
    await request(app).post(`/v1/admin/vendor-tickets/${tk.body.ticket._id}/publish`).set(admin()).send({ fares: { adult: { customer: 140000, agent: 135000 }, child: { customer: 120000, agent: 115000 }, infant: { customer: 30000, agent: 30000 } } }).expect(200);

    const bk = await request(app).post('/v1/me/bookings').set(cust()).send({ type: 'ticket', ticketId: tk.body.ticket._id, travellers: { adults: 1 }, travellerList: [{ name: 'Ali Khan', type: 'adult', passportNo: 'AB1234567' }] });
    expect(bk.status).toBe(201);
    await request(app).post(`/v1/admin/bookings/${bk.body.booking._id}/status`).set(admin()).send({ status: 'accepted' }).expect(200);
    await request(app).post(`/v1/admin/bookings/${bk.body.booking._id}/payments`).set(admin()).field('amountPkr', '140000').field('method', 'cash').expect(201);
    const led = await request(app).get(`/v1/admin/vendors/${v1.body.vendor._id}/ledger`).set(admin());
    expect(led.body.summary.owedPkr).toBe(120000);
    await request(app).post(`/v1/admin/vendors/${v1.body.vendor._id}/payments`).set(admin()).field('date', '2027-01-02').field('amountPkr', '50000').field('method', 'bank_transfer').expect(201);
    const st = await request(app).get('/v1/partner/statement').set(p1);
    expect(st.body.summary.balancePkr).toBe(70000);
    const pnl = await request(app).get('/v1/partner/bookings/passengers').set(p1);
    expect(pnl.body.rows[0].name).toBe('Ali Khan');
    const xl = await request(app).get('/v1/partner/statement?format=xlsx').set(p1);
    expect(xl.headers['content-type']).toContain('spreadsheetml');
    const pdf = await request(app).get('/v1/partner/bookings/passengers?format=pdf').set(p1);
    expect(pdf.headers['content-type']).toContain('pdf');
    expect((await request(app).get('/v1/partner/statement').set(p2)).body.summary.owedPkr).toBe(0);
  });

  it('reports run, filter and export; profit uses vendor costs', async () => {
    const list = await request(app).get('/v1/admin/reports').set(admin());
    expect(list.body.reports.length).toBe(13);
    for (const r of list.body.reports) {
      const out = await request(app).get(`/v1/admin/reports/${r.key}`).set(admin()).query({ from: '2026-01-01', to: '2027-12-31' });
      expect(out.status, r.key).toBe(200);
    }
    const city = await request(app).get('/v1/admin/reports/travellers-by-city').set(admin()).query({ from: '2027-01-01', to: '2027-12-31' });
    expect(city.body.rows.map((r: { city: string }) => r.city).sort()).toEqual(['ISB', 'LHE']);
    const now = await request(app).get('/v1/admin/reports/people-in-makkah').set(admin()).query({ from: '2027-01-08' });
    expect(now.body.totals.persons).toBe(2);
    const profit = await request(app).get('/v1/admin/reports/profit').set(admin()).query({ from: '2026-01-01', to: '2027-12-31' });
    const tk = profit.body.rows.find((r: { costPkr: number }) => r.costPkr === 120000);
    expect(tk.profitPkr).toBe(20000);
    const x = await request(app).get('/v1/admin/reports/sales?format=xlsx&group=agent').set(admin());
    expect(x.headers['content-type']).toContain('spreadsheetml');
    const p = await request(app).get('/v1/admin/reports/outstanding?format=pdf').set(admin());
    expect(p.headers['content-type']).toContain('pdf');
  });

  it('Super Admin edits roles; customers can be found and blocked', async () => {
    await request(app).put('/v1/admin/roles/visa_desk').set(admin()).send({ name: 'Visa desk', permissions: { operations: 'full', bookings: 'view' } }).expect(200);
    await request(app).post('/v1/admin/staff').set(admin()).send({ name: 'Visa', mobile: '03000000009', role: 'visa_desk', password: 'visa-pass-123' }).expect(201);
    const t = (await request(app).post('/v1/auth/login').send({ login: '03000000009', password: 'visa-pass-123' })).body.token;
    expect((await request(app).get('/v1/admin/bookings').set('Authorization', `Bearer ${t}`)).status).toBe(200);
    expect((await request(app).get('/v1/admin/payments').set('Authorization', `Bearer ${t}`)).status).toBe(403);
    expect((await request(app).put('/v1/admin/roles/super_admin').set(admin()).send({ name: 'x', permissions: {} })).status).toBe(400);

    const c = await request(app).get('/v1/admin/customers').set(admin()).query({ search: '1234567' });
    expect(c.body.customers[0].bookings).toBeGreaterThan(0);
    await request(app).put('/v1/admin/content').set(admin()).send({ aboutText: 'About us', banners: [{ title: 'Ramadan Umrah' }] }).expect(200);
    expect((await request(app).get('/v1/settings')).body.content.banners[0].title).toBe('Ramadan Umrah');
  });

  it('every staff action is logged', async () => {
    const r = await request(app).get('/v1/admin/activity').set(admin());
    expect(r.body.activity.length).toBeGreaterThan(5);
  });
});
