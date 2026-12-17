import type { Response } from 'express';
import ExcelJS from 'exceljs';
import { Document, Page, Text, View } from '@react-pdf/renderer';
import { Header, Table, s, toPdf } from '../pdf/common.js';
import { company } from '../services/documents.js';

export interface Col {
  key: string;
  label: string;
  /** Relative width in the PDF. */
  flex?: number;
  money?: boolean;
}

export type Row = Record<string, string | number | null | undefined>;

export interface ExportTable {
  title: string;
  subtitle?: string;
  cols: Col[];
  rows: Row[];
  totals?: Row;
}

const money = (n: unknown) => (typeof n === 'number' ? Math.round(n).toLocaleString('en-PK') : n);

export async function toXlsx(t: ExportTable): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'umrahbooking.pk';
  const ws = wb.addWorksheet(t.title.slice(0, 31).replace(/[\\/?*[\]:]/g, ' '));
  ws.addRow([t.title]).font = { bold: true, size: 14, color: { argb: 'FF1B3A6B' } };
  if (t.subtitle) ws.addRow([t.subtitle]).font = { color: { argb: 'FF6B7280' } };
  ws.addRow([]);
  const head = ws.addRow(t.cols.map((c) => c.label));
  head.eachCell((c) => {
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1B3A6B' } };
  });
  for (const r of t.rows) ws.addRow(t.cols.map((c) => r[c.key] ?? ''));
  if (t.totals) ws.addRow(t.cols.map((c) => t.totals![c.key] ?? '')).font = { bold: true };
  t.cols.forEach((c, i) => {
    const col = ws.getColumn(i + 1);
    col.width = Math.max(10, Math.min(45, (c.flex ?? 1) * 14));
    if (c.money) col.numFmt = '#,##0';
  });
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export async function toTablePdf(t: ExportTable): Promise<Buffer> {
  const comp = await company();
  const rows = t.rows.map((r) => t.cols.map((c) => (c.money ? money(r[c.key]) : r[c.key])) as (string | number | null | undefined)[]);
  if (t.totals) rows.push(t.cols.map((c) => (c.money ? money(t.totals![c.key]) : t.totals![c.key])) as never);
  return toPdf(
    <Document title={t.title} author={comp.name}>
      <Page size="A4" orientation={t.cols.length > 6 ? 'landscape' : 'portrait'} style={s.page}>
        <Header title={t.title} sub={t.subtitle ?? comp.name} />
        <View style={{ marginTop: 10 }}>
          <Table cols={t.cols.map((c) => ({ label: c.label, flex: c.flex, right: c.money }))} rows={rows} />
        </View>
        {!t.rows.length ? <Text style={[s.mute, { marginTop: 8 }]}>Nothing for these dates.</Text> : null}
        <Text style={s.foot} fixed render={({ pageNumber, totalPages }) => `${comp.name} · umrahbooking.pk · Page ${pageNumber} of ${totalPages}`} />
      </Page>
    </Document>,
  );
}

/** Send a table as JSON, Excel (?format=xlsx) or PDF (?format=pdf). */
export async function sendTable(res: Response, format: unknown, t: ExportTable, extra: Record<string, unknown> = {}) {
  const name = t.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  if (format === 'xlsx') {
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${name}.xlsx"`);
    return res.send(await toXlsx(t));
  }
  if (format === 'pdf') {
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${name}.pdf"`);
    return res.send(await toTablePdf(t));
  }
  return res.json({ ...t, ...extra });
}
