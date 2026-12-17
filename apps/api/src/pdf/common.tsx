import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ReactNode } from 'react';
import { Document, Image, Page, StyleSheet, Text, View, renderToBuffer } from '@react-pdf/renderer';

const here = path.dirname(fileURLToPath(import.meta.url));
/** assets/ sits next to src/ and dist/. */
export const LOGO = fs.readFileSync(path.resolve(here, '../../assets/logo.png'));

export const C = { green: '#1FA055', navy: '#1B3A6B', gold: '#F3DE9A', ink: '#1F2937', mute: '#6B7280', line: '#E5E7EB', soft: '#F5F7FA' };

export const s = StyleSheet.create({
  page: { padding: 28, fontSize: 9, color: C.ink, fontFamily: 'Helvetica' },
  bar: { backgroundColor: C.navy, color: '#fff', padding: 12, borderRadius: 6, flexDirection: 'row', alignItems: 'center', gap: 10 },
  barTitle: { fontSize: 15, fontFamily: 'Helvetica-Bold', color: '#fff' },
  barSub: { fontSize: 8.5, color: C.gold, marginTop: 2 },
  h2: { fontSize: 11, fontFamily: 'Helvetica-Bold', color: C.navy, marginTop: 12, marginBottom: 5, borderBottomWidth: 1.5, borderBottomColor: C.green, paddingBottom: 3 },
  row: { flexDirection: 'row' },
  th: { backgroundColor: C.soft, fontFamily: 'Helvetica-Bold', color: C.navy, padding: 4, borderBottomWidth: 1, borderBottomColor: C.line },
  td: { padding: 4, borderBottomWidth: 0.5, borderBottomColor: C.line },
  mute: { color: C.mute },
  bold: { fontFamily: 'Helvetica-Bold' },
  card: { borderWidth: 1, borderColor: C.line, borderRadius: 6, padding: 8, marginBottom: 6 },
  foot: { position: 'absolute', bottom: 16, left: 28, right: 28, fontSize: 7.5, color: C.mute, flexDirection: 'row', justifyContent: 'space-between' },
});

export interface Company {
  name: string;
  phone?: string;
  whatsapp?: string;
  email?: string;
  address?: string;
  licenceNo?: string;
  ntn?: string;
}

export function Header({ title, sub, right, extraLogos }: { title: string; sub?: string; right?: ReactNode; extraLogos?: ReactNode }) {
  return (
    <View style={s.bar}>
      <Image src={LOGO} style={{ width: 42, height: 42 }} />
      <View style={{ flex: 1 }}>
        <Text style={s.barTitle}>{title}</Text>
        {sub ? <Text style={s.barSub}>{sub}</Text> : null}
      </View>
      {extraLogos}
      {right ? <View style={{ alignItems: 'flex-end' }}>{right}</View> : null}
    </View>
  );
}

export function Footer({ company }: { company: Company }) {
  return (
    <View style={s.foot} fixed>
      <Text>
        {company.name} · umrahbooking.pk{company.phone ? ` · ${company.phone}` : ''}{company.licenceNo ? ` · Licence ${company.licenceNo}` : ''}
      </Text>
      <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
    </View>
  );
}

/** A simple table: columns with flex widths. */
export function Table({ cols, rows }: { cols: { label: string; flex?: number; right?: boolean }[]; rows: (string | number | null | undefined)[][] }) {
  return (
    <View>
      <View style={s.row}>
        {cols.map((c, i) => (
          <Text key={i} style={[s.th, { flex: c.flex ?? 1, textAlign: c.right ? 'right' : 'left' }]}>{c.label}</Text>
        ))}
      </View>
      {rows.map((r, j) => (
        <View key={j} style={s.row} wrap={false}>
          {cols.map((c, i) => (
            <Text key={i} style={[s.td, { flex: c.flex ?? 1, textAlign: c.right ? 'right' : 'left' }]}>{r[i] == null || r[i] === '' ? '—' : String(r[i])}</Text>
          ))}
        </View>
      ))}
    </View>
  );
}

export function Pair({ k, v }: { k: string; v?: string | number | null }) {
  return (
    <View style={[s.row, { marginBottom: 2 }]}>
      <Text style={[s.mute, { width: 90 }]}>{k}</Text>
      <Text style={{ flex: 1 }}>{v == null || v === '' ? '—' : String(v)}</Text>
    </View>
  );
}

export function Doc({ title, children, company }: { title: string; children: ReactNode; company: Company }) {
  return (
    <Document title={title} author={company.name} creator="umrahbooking.pk">
      <Page size="A4" style={s.page}>
        {children}
        <Footer company={company} />
      </Page>
    </Document>
  );
}

export const pkr = (n?: number | null) => (n == null ? '—' : `PKR ${Math.round(n).toLocaleString('en-PK')}`);
export const day = (d?: string | Date | null) =>
  d ? new Date(typeof d === 'string' && d.length === 10 ? `${d}T00:00:00Z` : d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '—';
export const cityName = (c?: string | null) => (c === 'makkah' ? 'Makkah' : c === 'madinah' ? 'Madinah' : c ?? '');

export async function toPdf(el: ReactNode): Promise<Buffer> {
  return renderToBuffer(el as never);
}
