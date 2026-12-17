import { Text, View } from '@react-pdf/renderer';
import { C, Doc, Header, Pair, Table, cityName, day, pkr, s, type Company } from './common.js';

export interface Bank { bankName: string; accountTitle: string; accountNo: string; iban?: string | null; branch?: string | null }

function Banks({ banks }: { banks: Bank[] }) {
  if (!banks.length) return null;
  return (
    <>
      <Text style={s.h2}>Pay by bank transfer</Text>
      <Table cols={[{ label: 'Bank', flex: 1.2 }, { label: 'Account title', flex: 1.6 }, { label: 'Account no.', flex: 1.2 }, { label: 'IBAN', flex: 1.8 }]} rows={banks.map((b) => [b.bankName, b.accountTitle, b.accountNo, b.iban])} />
    </>
  );
}

export interface InvoiceData {
  company: Company;
  no: string;
  issuedAt: Date;
  bookingRef: string;
  customer: { name?: string | null; mobile?: string | null; agency?: string | null };
  lines: { label: string; qty?: number; amount?: number | null }[];
  totalPkr: number;
  paidPkr: number;
  minAdvancePkr?: number | null;
  dueDate?: string | null;
  sarRate: number;
  banks: Bank[];
}

export function InvoicePdf({ d }: { d: InvoiceData }) {
  return (
    <Doc title={`Invoice ${d.no}`} company={d.company}>
      <Header title="Invoice" sub={d.company.name} right={<><Text style={{ color: '#fff', fontFamily: 'Helvetica-Bold', fontSize: 11 }}>{d.no}</Text><Text style={{ color: C.gold, fontSize: 8 }}>{day(d.issuedAt)}</Text></>} />
      <View style={[s.row, { marginTop: 10, gap: 20 }]}>
        <View style={{ flex: 1 }}>
          <Pair k="Billed to" v={d.customer.agency ?? d.customer.name} />
          <Pair k="Mobile" v={d.customer.mobile} />
        </View>
        <View style={{ flex: 1 }}>
          <Pair k="Booking" v={d.bookingRef} />
          <Pair k="SAR rate" v={`1 SAR = ${d.sarRate} PKR (locked)`} />
          {d.company.ntn ? <Pair k="NTN" v={d.company.ntn} /> : null}
        </View>
      </View>
      <Text style={s.h2}>Details</Text>
      <Table cols={[{ label: 'Item', flex: 4 }, { label: 'Qty', flex: 0.6, right: true }, { label: 'Amount', flex: 1.4, right: true }]} rows={d.lines.map((l) => [l.label, l.qty ?? '', l.amount != null ? pkr(l.amount) : 'Included'])} />
      <View style={{ alignSelf: 'flex-end', width: 230, marginTop: 8 }}>
        <Pair k="Total" v={pkr(d.totalPkr)} />
        <Pair k="Paid" v={pkr(d.paidPkr)} />
        <View style={[s.row, { backgroundColor: C.navy, padding: 6, borderRadius: 4, marginTop: 3 }]}>
          <Text style={{ color: '#fff', width: 90 }}>Balance</Text>
          <Text style={{ color: '#fff', fontFamily: 'Helvetica-Bold' }}>{pkr(Math.max(0, d.totalPkr - d.paidPkr))}</Text>
        </View>
        {d.minAdvancePkr ? <Text style={[s.mute, { marginTop: 4 }]}>Pay at least {pkr(d.minAdvancePkr)} to confirm.{d.dueDate ? ` Balance due by ${day(d.dueDate)}.` : ''}</Text> : null}
      </View>
      <Banks banks={d.banks} />
      <Text style={[s.mute, { marginTop: 8 }]}>Upload your receipt in My Account on umrahbooking.pk or in the app.</Text>
    </Doc>
  );
}

export interface ReceiptData {
  company: Company;
  no: string;
  at: Date;
  bookingRef: string;
  from?: string | null;
  amountPkr: number;
  method: string;
  reference?: string | null;
  totalPkr: number;
  paidPkr: number;
}

export function ReceiptPdf({ d }: { d: ReceiptData }) {
  return (
    <Doc title={`Receipt ${d.no}`} company={d.company}>
      <Header title="Payment Receipt" sub={d.company.name} right={<><Text style={{ color: '#fff', fontFamily: 'Helvetica-Bold', fontSize: 11 }}>{d.no}</Text><Text style={{ color: C.gold, fontSize: 8 }}>{day(d.at)}</Text></>} />
      <View style={[s.card, { marginTop: 14, padding: 14 }]}>
        <Text style={{ fontSize: 11 }}>Received with thanks from <Text style={s.bold}>{d.from ?? '—'}</Text></Text>
        <Text style={{ fontSize: 20, fontFamily: 'Helvetica-Bold', color: C.green, marginVertical: 8 }}>{pkr(d.amountPkr)}</Text>
        <Pair k="Booking" v={d.bookingRef} />
        <Pair k="Method" v={d.method.replace('_', ' ')} />
        <Pair k="Reference" v={d.reference} />
      </View>
      <View style={{ alignSelf: 'flex-end', width: 230, marginTop: 8 }}>
        <Pair k="Booking total" v={pkr(d.totalPkr)} />
        <Pair k="Paid to date" v={pkr(d.paidPkr)} />
        <Pair k="Balance" v={pkr(Math.max(0, d.totalPkr - d.paidPkr))} />
      </View>
    </Doc>
  );
}

export interface QuoteData {
  company: Company;
  at: Date;
  from: string;
  to: string;
  travellers: string;
  ticket?: string | null;
  stays: { city: string; hotelName: string; nights: number; checkIn: string; checkOut: string }[];
  visa: string;
  transport: string;
  extras: string[];
  rateCards: { label: string; pricePkr: number }[];
  groupTotal?: number | null;
  roomLabel?: string | null;
}

export function QuotePdf({ d }: { d: QuoteData }) {
  return (
    <Doc title="Umrah Package Quote" company={d.company}>
      <Header title="Umrah Package Quote" sub={`${day(d.from)} – ${day(d.to)}`} right={<Text style={{ color: C.gold, fontSize: 8 }}>Quoted {day(d.at)}</Text>} />
      <View style={{ marginTop: 10 }}>
        <Pair k="Travellers" v={d.travellers} />
        {d.ticket ? <Pair k="Flight" v={d.ticket} /> : null}
        <Pair k="Visa" v={d.visa} />
        <Pair k="Transport" v={d.transport} />
        {d.extras.length ? <Pair k="Extras" v={d.extras.join(', ')} /> : null}
      </View>
      <Text style={s.h2}>Hotels</Text>
      <Table cols={[{ label: 'City', flex: 0.8 }, { label: 'Hotel', flex: 2 }, { label: 'Nights', flex: 0.6, right: true }, { label: 'Check-in', flex: 1 }, { label: 'Check-out', flex: 1 }]} rows={d.stays.map((x) => [cityName(x.city), x.hotelName, x.nights, day(x.checkIn), day(x.checkOut)])} />
      <Text style={s.h2}>Price per person</Text>
      <View style={[s.row, { gap: 6 }]}>
        {d.rateCards.map((r) => (
          <View key={r.label} style={[s.card, { flex: 1, alignItems: 'center', padding: 0, overflow: 'hidden' }]}>
            <Text style={{ backgroundColor: C.navy, color: '#fff', width: '100%', textAlign: 'center', padding: 4, fontFamily: 'Helvetica-Bold' }}>{r.label}</Text>
            <Text style={{ fontSize: 12, fontFamily: 'Helvetica-Bold', color: C.navy, padding: 8 }}>{pkr(r.pricePkr)}</Text>
          </View>
        ))}
      </View>
      {d.groupTotal ? (
        <View style={[s.row, { backgroundColor: C.green, padding: 8, borderRadius: 5, marginTop: 8, justifyContent: 'space-between' }]}>
          <Text style={{ color: '#fff' }}>Group total{d.roomLabel ? ` (${d.roomLabel})` : ''}</Text>
          <Text style={{ color: '#fff', fontFamily: 'Helvetica-Bold', fontSize: 12 }}>{pkr(d.groupTotal)}</Text>
        </View>
      ) : null}
      <Text style={[s.mute, { marginTop: 10 }]}>Prices are in PKR at today's SAR rate and may change until a booking is made. Hotel nights are priced night by night by season.</Text>
    </Doc>
  );
}

export interface HajjAckData {
  company: Company;
  id: string;
  at: Date;
  fullName: string;
  guardianName: string;
  cnic: string;
  phone: string;
  city: string;
  groupSize: number;
  preferredPackage?: string | null;
}

export function HajjAckPdf({ d }: { d: HajjAckData }) {
  return (
    <Doc title="Hajj 2028 registration" company={d.company}>
      <Header title="Hajj 2028 Registration" sub="Acknowledgement" right={<Text style={{ color: C.gold, fontSize: 8 }}>{day(d.at)}</Text>} />
      <View style={[s.card, { marginTop: 14, padding: 14 }]}>
        <Text style={{ fontSize: 11, marginBottom: 8 }}>We have received your Hajj 2028 registration. Our team will contact you about documents and next steps.</Text>
        <Pair k="Registration no." v={d.id.slice(-8).toUpperCase()} />
        <Pair k="Name" v={d.fullName} />
        <Pair k="Father / husband" v={d.guardianName} />
        <Pair k="CNIC" v={d.cnic.replace(/^(\d{5})\d+(\d)$/, '$1-*******-$2')} />
        <Pair k="Phone" v={d.phone} />
        <Pair k="City" v={d.city} />
        <Pair k="People in group" v={d.groupSize} />
        <Pair k="Preferred package" v={d.preferredPackage} />
      </View>
      <Text style={[s.mute, { marginTop: 8 }]}>This is an acknowledgement only; it is not a confirmation of a Hajj place.</Text>
    </Doc>
  );
}
