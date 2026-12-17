# Umrahbooking.pk — Hujjaj Umrah Booking portal

One backend for three faces: the public website, the staff dashboard and the
Android/iOS app. Built from the "Umrah booking detail node" specification.

| Part | Folder | Stack | Status |
|---|---|---|---|
| Pricing engine (shared by all apps) | `packages/shared` | TypeScript | ✅ done, tested |
| Backend API | `apps/api` | Node.js 22, Express 5, MongoDB (Mongoose) | 🟡 core done |
| Website (mobile-first) | `apps/web` | Next.js 16 + Tailwind | 🟡 all 9 menu pages, login, My Account |
| Staff dashboard | `apps/admin` | React + Refine + Ant Design (Vite) | 🟡 home, bookings, payments, packages, hotels, tickets, services, agents, Hajj, settings |
| Mobile app | `apps/mobile` | React Native (Expo) | ⏳ |

## Run locally

```bash
npm install
docker compose up -d                 # MongoDB 7 replica set on localhost:27017
cp apps/api/.env.example apps/api/.env
npm run build -w @umrah/shared
npm run seed -w @umrah/api           # settings, airlines, Super Admin
npm run dev:api                      # http://localhost:4000/health
npm run seed:demo -w @umrah/api      # optional demo hotels, tickets, packages (never on live)
cp apps/web/.env.example apps/web/.env.local
npm run dev:web                      # http://localhost:3000
npm run dev -w @umrah/admin          # http://localhost:5173 (staff login from npm run seed)
```

## Tests

```bash
npm test -w @umrah/shared                                                   # pricing rules from the spec
MONGODB_TEST_URI="mongodb://localhost:27017/umrah_test?replicaSet=rs0" npm test -w @umrah/api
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
- **Rules**: seats held from the moment of booking (2 hours minimum, admin maximum) inside a MongoDB transaction, so a seat is never sold twice; expired holds released by the every-minute job; prices locked on the booking; packages re-priced whenever a rate, fare, visa price or the SAR rate changes.

## Deploy on Plesk (summary)

- API: Plesk Node.js app, startup file `apps/api/dist/server.js`, after `npm run build`.
- Staff dashboard: `npm run build -w @umrah/admin` makes static files in `apps/admin/dist`, served at admin.umrahbooking.pk (set `VITE_API_URL` at build time).
- Website: `next build` makes `apps/web/.next/standalone`; Plesk Node.js app with startup file `server.js` from there.
- Scheduled task every minute: `node apps/api/dist/jobs/run.js`.
- MongoDB Atlas, with only the server IP allowed.

Still to add: vendor (Partner) portal, vouchers and PDFs, reports, WhatsApp/SMS/email providers, vendor (Partner) screens in the dashboard, reports, and the mobile app. The logo in the header is a placeholder until the real logo files are added to `apps/web/public`.
