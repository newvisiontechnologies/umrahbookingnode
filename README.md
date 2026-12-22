# Umrahbooking.pk — Hujjaj Umrah Booking portal

One backend for three faces: the public website, the staff dashboard and the
Android/iOS app. Built from the "Umrah booking detail node" specification.

| Part | Folder | Stack | Status |
|---|---|---|---|
| Pricing engine (shared by all apps) | `packages/shared` | TypeScript | ✅ done, tested |
| Backend API | `apps/api` | Node.js 22+, Express 5, MariaDB/MySQL or MongoDB | ✅ done, 20 API tests |
| Website (mobile-first) | `apps/web` | Next.js 16 + Tailwind | ✅ all 9 menu pages, login, My Account, voucher verify page |
| Staff dashboard | `apps/admin` | React + Refine + Ant Design (Vite) | ✅ all screens incl. vouchers, vendors, reports, roles |
| Partner (vendor) portal | `apps/admin` at `/partner` | same app, partner login | ✅ |
| Mobile app (Android + iOS) | `mobile` | React Native (Expo SDK 58, Expo Router) | ✅ customer and agent screens |

The mobile app has its own `package.json` and lock file (outside the npm
workspaces) so React Native's pinned React version never clashes with the website's.

## Database

The API runs on **MariaDB or MySQL** (set `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`,
`DB_PASSWORD`) or on **MongoDB** (set `MONGODB_URI`). The models are Mongoose schemas;
on MariaDB/MySQL, `apps/api/src/sqlstore` stores each collection as a table of JSON
documents and runs the same queries, updates, aggregations, unique keys and booking
transactions there, so every route works the same on both. Tables are created on first start.

## Run locally

```bash
npm install
docker compose up -d                 # MongoDB 7 replica set on localhost:27017
cp apps/api/.env.example apps/api/.env
npm run build                        # shared engine + API
npm run seed -w @umrah/api           # settings, airlines, Super Admin (runs the built code)
npm run dev:api                      # http://localhost:4000/health
npm run seed:demo -w @umrah/api      # optional demo hotels, tickets, packages (never on live)
cp apps/web/.env.example apps/web/.env.local
npm run dev:web                      # http://localhost:3000
npm run dev -w @umrah/admin          # http://localhost:5173 (staff login from npm run seed)
                                     # http://localhost:5173/partner (Partner Portal for vendors)
cd mobile && npm install
EXPO_PUBLIC_API_URL=http://<your-computer-ip>:4000/v1 npx expo start   # scan the QR code with Expo Go
```

## Mobile app (`mobile`)

One app for Android and iOS; after login it shows customer or agent screens.

- Home with banners, Packages (city, category, sort), Hotels (city, distance, stars), Group tickets, Umrah Calculator (quote, PDF, WhatsApp)
- Book a package, hotel, ticket or calculator package; seats held at once
- My Bookings: downloads (voucher, invoice, receipts, visa, e-ticket) through the phone's share sheet, travellers and passport photos, receipt upload by camera, gallery or PDF
- Account: vouchers, Hajj status and slip, profile, change mobile with code; agents get agent prices and a ledger
- Hajj 2028 and B2B registration forms with photo and document uploads
- Push notifications: the app sends its Expo push token to `/v1/me/push-token`; the API sends every event in the Notifications table

Store builds: set `extra.apiUrl` and `extra.eas.projectId` in `mobile/app.json`
(from `eas init`), then `eas build -p android` and `eas build -p ios`.

## Tests

```bash
npm test -w @umrah/shared                                                   # pricing rules from the spec
MONGODB_TEST_URI="mongodb://localhost:27017/umrah_test?replicaSet=rs0" npm test -w @umrah/api
MONGODB_TEST_URI="mysql://user:password@localhost:3306/umrah_test" npm test -w @umrah/api   # same tests on MariaDB
```

The pricing tests use the worked examples from the specification (package price
table, hotel charge per person, room options for 6–15 persons) so the code and
the document can never drift apart.

## What the API does today

- **Login**: customers by mobile number + one-time code; staff, agents and partners by password. Login attempts are rate-limited.
- **Public**: hotels (filters, sort, SEO detail page, room options), packages (filters, sort, per-audience prices), tickets (sector/date/airline search with nearest dates), Umrah Calculator quote, bank accounts.
- **Customers and agents**: create bookings (package, hotel, ticket, custom), passport details, receipt upload, booking list with balance. Agents see agent prices (or their price level) and must pay in full.
- **B2B and Hajj**: agent registration with documents; Hajj 2028 registration form.
- **Staff dashboard API**: hotels and season rates (live per-person breakdown), tickets and airlines, visa, transport, extras, Shirka, representatives, Create Package (auto travel details, remaining nights, auto prices, publish rules), bookings accept/reject/cancel, visa status, payment verify/reject, agents approve/level, Hajj statuses, SAR rate with history, bank accounts, staff and roles, activity log, home screen counts.
- **Vouchers and PDFs**: voucher with QR code and public verify page, invoice, payment receipt, calculator quote, Hajj acknowledgement; staff edit and reissue vouchers.
- **Notifications**: WhatsApp (Twilio or 360dialog), SMS (any Pakistani gateway by URL), email (SMTP) and Expo push, with editable templates, staff alerts, balance reminders and a log. A channel with no provider set is logged as skipped.
- **Partner (vendor) portal**: vendors add hotels, rates, tickets and visa costs; staff compare rates, choose, price and publish; vendor ledger and payments; rooming, passenger and visa lists.
- **Reports**: 13 reports (travellers by city, people in Makkah/Madinah, check-ins/outs, visa status, sales, outstanding, vendor ledger, money in/out, profit), each to Excel and PDF.
- **Rules**: seats held from the moment of booking (2 hours minimum, admin maximum) inside a MongoDB transaction, so a seat is never sold twice; expired holds released by the every-minute job; prices locked on the booking; packages re-priced whenever a rate, fare, visa price or the SAR rate changes.

## Deploy on Plesk (summary)

- API: Plesk Node.js app, startup file `apps/api/dist/server.js`, after `npm run build`.
- Staff dashboard: `npm run build -w @umrah/admin` makes static files in `apps/admin/dist`, served at admin.umrahbooking.pk (set `VITE_API_URL` at build time).
- Website: `next build` makes `apps/web/.next/standalone`; Plesk Node.js app with startup file `server.js` from there.
- Scheduled task every minute: `node apps/api/dist/jobs/run.js`.
- Database: the hosting's MariaDB/MySQL (Plesk *Databases*), or MongoDB Atlas.

Before going live, fill in the provider settings in `apps/api/.env` (`WHATSAPP_PROVIDER`
and Twilio or 360dialog keys, `SMS_URL`, `SMTP_*`, `EXPO_ACCESS_TOKEN`), set
`PUBLIC_SITE_URL` (used in voucher QR codes) and `PARTNER_PORTAL_URL`.
