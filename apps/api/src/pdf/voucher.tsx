import { Image, Text, View } from '@react-pdf/renderer';
import { C, Doc, Header, Pair, Table, cityName, day, s, type Company } from './common.js';

export interface VoucherData {
  company: Company;
  status: string;
  voucherNo: string;
  bookingRef: string;
  issuedAt?: Date | null;
  version: number;
  type: string;
  packageTitle?: string;
  agent?: { name: string; logo?: Buffer | null; phone?: string };
  shirka?: { name: string; logo?: Buffer | null };
  contact: { name?: string | null; mobile?: string | null };
  travellers: { name: string; passportNo?: string | null; type: string; needsBed?: boolean | null; visaNo?: string | null; visaStatus?: string | null }[];
  flights: { direction: string; airline: string; flightNo: string; from: string; to: string; depart: string; arrive: string }[];
  pnr?: string | null;
  baggage?: string | null;
  hotels: { order: number; city: string; name: string; address?: string | null; checkIn: string; checkOut: string; nights: number; room: string; beds: string; meals?: string | null; confirmationNo?: string | null }[];
  transport: { kind: string; vehicle?: string; routes: { route: string; at?: string; driver?: string }[] };
  ziyarat?: { makkah?: string | null; madinah?: string | null };
  representatives: { name: string; city: string; phones: string[] }[];
  notes?: string | null;
  qr: string;
  verifyUrl: string;
}

const VISA: Record<string, string> = { not_applied: 'Not applied', applied: 'Applied', issued: 'Issued', rejected: 'Rejected' };
const PAX: Record<string, string> = { adult: 'Adult', child: 'Child', infant: 'Infant' };

export function VoucherPdf({ d }: { d: VoucherData }) {
  const hasFlights = d.flights.length > 0;
  const hasHotels = d.hotels.length > 0;
  const full = d.type === 'package' || d.type === 'custom';
  const logos = (
    <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
      {d.agent?.logo ? <Image src={d.agent.logo} style={{ width: 38, height: 38, borderRadius: 4 }} /> : null}
      {d.shirka?.logo ? <Image src={d.shirka.logo} style={{ width: 38, height: 38, borderRadius: 4 }} /> : null}
    </View>
  );
  return (
    <Doc title={`Voucher ${d.voucherNo}`} company={d.company}>
      <Header
        title={full ? 'Umrah Voucher' : d.type === 'hotel' ? 'Hotel Voucher' : 'Ticket Voucher'}
        sub={d.agent ? `${d.agent.name} · issued through ${d.company.name}` : d.company.name}
        extraLogos={logos}
        right={
          <>
            <Text style={{ color: '#fff', fontFamily: 'Helvetica-Bold', fontSize: 11 }}>{d.voucherNo}</Text>
            <Text style={{ color: C.gold, fontSize: 8 }}>Booking {d.bookingRef}</Text>
            <Text style={{ color: C.gold, fontSize: 8 }}>Issued {day(d.issuedAt ?? new Date())}{d.version > 1 ? ` · re-issue ${d.version - 1}` : ''}</Text>
          </>
        }
      />
      {d.status === 'draft' ? <Text style={{ color: '#B45309', marginTop: 6, fontFamily: 'Helvetica-Bold' }}>DRAFT: not yet issued</Text> : null}

      <View style={[s.row, { marginTop: 10, gap: 12 }]}>
        <View style={{ flex: 1 }}>
          {d.packageTitle ? <Pair k="Package" v={d.packageTitle} /> : null}
          <Pair k="Lead traveller" v={d.contact.name} />
          <Pair k="Mobile" v={d.contact.mobile} />
          {d.shirka ? <Pair k="Shirka" v={d.shirka.name} /> : null}
          {d.agent ? <Pair k="Agent" v={`${d.agent.name}${d.agent.phone ? ` · ${d.agent.phone}` : ''}`} /> : null}
        </View>
        <View style={{ alignItems: 'center', width: 86 }}>
          <Image src={d.qr} style={{ width: 78, height: 78 }} />
          <Text style={{ fontSize: 6.5, color: C.mute, textAlign: 'center' }}>Scan to check this voucher is genuine</Text>
        </View>
      </View>

      <Text style={s.h2}>Travellers</Text>
      <Table
        cols={[{ label: '#', flex: 0.3 }, { label: 'Name', flex: 2.2 }, { label: 'Passport no.', flex: 1.2 }, { label: 'Type', flex: 0.8 }, { label: 'Bed', flex: 0.6 }, { label: 'Visa no.', flex: 1.2 }, { label: 'Visa status', flex: 1 }]}
        rows={d.travellers.map((t, i) => [i + 1, t.name, t.passportNo, PAX[t.type] ?? t.type, t.type === 'infant' || t.needsBed === false ? 'No bed' : 'Bed', t.visaNo, VISA[t.visaStatus ?? 'not_applied']])}
      />

      {hasFlights ? (
        <>
          <Text style={s.h2}>Flights{d.pnr ? `  ·  PNR ${d.pnr}` : ''}</Text>
          <Table
            cols={[{ label: 'Way', flex: 0.7 }, { label: 'Airline', flex: 1.1 }, { label: 'Flight', flex: 0.7 }, { label: 'From – To', flex: 1 }, { label: 'Departure (local)', flex: 1.5 }, { label: 'Arrival (local)', flex: 1.5 }]}
            rows={d.flights.map((f) => [f.direction === 'out' ? 'Outbound' : 'Return', f.airline, f.flightNo, `${f.from} – ${f.to}`, f.depart, f.arrive])}
          />
          {d.baggage ? <Text style={[s.mute, { marginTop: 3 }]}>Baggage: {d.baggage}</Text> : null}
        </>
      ) : null}

      {hasHotels ? (
        <>
          <Text style={s.h2}>Hotels (in travel order)</Text>
          {d.hotels.map((h) => (
            <View key={h.order} style={s.card} wrap={false}>
              <View style={[s.row, { justifyContent: 'space-between' }]}>
                <Text style={[s.bold, { color: C.navy, fontSize: 10 }]}>{cityName(h.city)} · {h.name}</Text>
                <Text style={{ color: C.green, fontFamily: 'Helvetica-Bold' }}>{h.nights} nights</Text>
              </View>
              {h.address ? <Text style={s.mute}>{h.address}</Text> : null}
              <View style={[s.row, { marginTop: 4, gap: 12 }]}>
                <Text>Check-in: <Text style={s.bold}>{day(h.checkIn)}</Text></Text>
                <Text>Check-out: <Text style={s.bold}>{day(h.checkOut)}</Text></Text>
                <Text>Room: <Text style={s.bold}>{h.room}</Text></Text>
              </View>
              <View style={[s.row, { marginTop: 2, gap: 12 }]}>
                <Text>Beds: {h.beds}</Text>
                <Text>Meals: {h.meals || 'Room only'}</Text>
                <Text>Confirmation no.: <Text style={s.bold}>{h.confirmationNo || 'To follow'}</Text></Text>
              </View>
            </View>
          ))}
        </>
      ) : null}

      {full ? (
        <>
          <Text style={s.h2}>Transport</Text>
          <Text>{d.transport.kind === 'private' ? `Private ${d.transport.vehicle ?? 'vehicle'}` : d.transport.kind === 'bus' ? 'Visa with bus (shared transport)' : 'Not included'}</Text>
          {d.transport.routes.length ? (
            <Table cols={[{ label: 'Route', flex: 2 }, { label: 'Date and time', flex: 1.5 }, { label: 'Driver', flex: 1.5 }]} rows={d.transport.routes.map((r) => [r.route, r.at, r.driver])} />
          ) : null}
          {d.ziyarat?.makkah || d.ziyarat?.madinah ? (
            <>
              <Text style={s.h2}>Ziyarat</Text>
              <Pair k="Makkah" v={d.ziyarat?.makkah} />
              <Pair k="Madinah" v={d.ziyarat?.madinah} />
            </>
          ) : null}
        </>
      ) : null}

      {d.representatives.length ? (
        <>
          <Text style={s.h2}>Saudi contacts</Text>
          <View style={[s.row, { flexWrap: 'wrap', gap: 6 }]}>
            {d.representatives.map((r, i) => (
              <View key={i} style={[s.card, { width: '48%' }]}>
                <Text style={[s.bold, { color: C.navy }]}>{r.name} · {cityName(r.city)}</Text>
                <Text>{r.phones.join('  ·  ')}</Text>
              </View>
            ))}
          </View>
        </>
      ) : null}

      {d.notes ? (
        <>
          <Text style={s.h2}>Notes</Text>
          <Text style={{ lineHeight: 1.4 }}>{d.notes}</Text>
        </>
      ) : null}
      <Text style={[s.mute, { marginTop: 10, fontSize: 7.5 }]}>Check this voucher at {d.verifyUrl}</Text>
    </Doc>
  );
}
