import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { App, Button, Card, Col, DatePicker, Empty, Menu, Row, Select, Space, Table, Typography } from 'antd';
import { FileExcelOutlined, FilePdfOutlined } from '@ant-design/icons';
import dayjs, { type Dayjs } from 'dayjs';
import { useApi } from '../useApi';
import { download } from '../api';
import { PageHead } from '../Layout';
import { city, pkr } from '../format';

const GROUPS: Record<string, { value: string; label: string }[]> = {
  sales: [{ value: 'month', label: 'By month' }, { value: 'package', label: 'By package' }, { value: 'agent', label: 'By agent' }, { value: 'tickets', label: 'Seats per ticket' }],
  profit: [{ value: 'booking', label: 'Per booking' }, { value: 'month', label: 'Per month' }],
};
const ONE_DAY = /^(people-in|check-)/;
const CITIES = ['ISB', 'LHE', 'KHI', 'PEW', 'MUX', 'SKT', 'LYP', 'UET'];

/** Every report opens on today, filters by dates, departure city, hotel, package and agent, and exports. */
export function Reports() {
  const { message } = App.useApp();
  const meta = useApi('/admin/reports');
  const [sp, setSp] = useSearchParams();
  const key = sp.get('r') ?? 'travellers-by-city';
  const [range, setRange] = useState<[Dayjs, Dayjs]>([dayjs(), dayjs()]);
  const [f, setF] = useState<Record<string, string | undefined>>({});
  const q = new URLSearchParams({ from: range[0].format('YYYY-MM-DD'), to: (ONE_DAY.test(key) ? range[0] : range[1]).format('YYYY-MM-DD') });
  Object.entries(f).forEach(([k, v]) => v && q.set(k, v));
  const { data, isLoading } = useApi(`/admin/reports/${key}?${q}`);
  const reports = meta.data?.reports ?? [];
  const title = reports.find((r: any) => r.key === key)?.title ?? 'Report';
  const filters = meta.data?.filters;
  const exp = (format: 'xlsx' | 'pdf') => download(`/admin/reports/${key}?${q}&format=${format}`, `${key}-${q.get('from')}.${format}`).catch((e) => message.error(e.message));
  const cols = (data?.cols ?? []).map((c: any) => ({
    title: c.label, dataIndex: c.key, align: c.money ? ('right' as const) : undefined,
    render: (v: any) => (c.money ? pkr(v) : c.key === 'city' && key === 'travellers-by-city' ? <a onClick={() => setF({ ...f, city: v })}>{v}</a> : v ?? '—'),
  }));
  return (
    <>
      <PageHead title="Reports" sub="Opens on today's date. Export any report to Excel or PDF." />
      <Row gutter={[16, 16]}>
        <Col xs={24} lg={6}>
          <Card styles={{ body: { padding: 8 } }}>
            <Menu mode="inline" selectedKeys={[key]} style={{ border: 0 }} items={reports.map((r: any) => ({ key: r.key, label: r.title }))} onClick={(e) => { setSp({ r: e.key }); setF({}); }} />
          </Card>
        </Col>
        <Col xs={24} lg={18}>
          <Card title={title} extra={<Space><Button icon={<FileExcelOutlined />} onClick={() => exp('xlsx')}>Excel</Button><Button icon={<FilePdfOutlined />} onClick={() => exp('pdf')}>PDF</Button></Space>}>
            <Space wrap style={{ marginBottom: 12 }}>
              {ONE_DAY.test(key)
                ? <DatePicker value={range[0]} onChange={(d) => d && setRange([d, d])} allowClear={false} />
                : <DatePicker.RangePicker value={range} onChange={(r) => r?.[0] && r[1] && setRange([r[0], r[1]])} allowClear={false}
                    presets={[{ label: 'Today', value: [dayjs(), dayjs()] }, { label: 'This month', value: [dayjs().startOf('month'), dayjs().endOf('month')] }, { label: 'Next 30 days', value: [dayjs(), dayjs().add(30, 'day')] }, { label: 'This year', value: [dayjs().startOf('year'), dayjs().endOf('year')] }]} />}
              <Select allowClear placeholder="Departure city" style={{ width: 150 }} value={f.city} onChange={(v) => setF({ ...f, city: v })} options={CITIES.map((c) => ({ value: c }))} />
              <Select allowClear showSearch optionFilterProp="label" placeholder="Hotel" style={{ width: 200 }} value={f.hotel} onChange={(v) => setF({ ...f, hotel: v })} options={(filters?.hotels ?? []).map((h: any) => ({ value: h._id, label: `${h.name} · ${city(h.city)}` }))} />
              <Select allowClear showSearch optionFilterProp="label" placeholder="Package" style={{ width: 200 }} value={f.package} onChange={(v) => setF({ ...f, package: v })} options={(filters?.packages ?? []).map((p: any) => ({ value: p._id, label: p.title }))} />
              <Select allowClear showSearch optionFilterProp="label" placeholder="Agent" style={{ width: 180 }} value={f.agent} onChange={(v) => setF({ ...f, agent: v })} options={(filters?.agents ?? []).map((a: any) => ({ value: a._id, label: a.agencyName }))} />
              {GROUPS[key] && <Select style={{ width: 160 }} value={f.group ?? GROUPS[key]![0]!.value} onChange={(v) => setF({ ...f, group: v })} options={GROUPS[key]} />}
              {key === 'visa-status' && <Select allowClear placeholder="Visa status" style={{ width: 150 }} value={f.status} onChange={(v) => setF({ ...f, status: v })} options={['not_applied', 'applied', 'issued', 'rejected'].map((v) => ({ value: v, label: v.replace('_', ' ') }))} />}
            </Space>
            {key === 'travellers-by-city' && !f.city && <Typography.Paragraph type="secondary">Click a city to see the names.</Typography.Paragraph>}
            <Table size="small" loading={isLoading} rowKey={(_, i) => String(i)} dataSource={data?.rows ?? []} columns={cols} scroll={{ x: 700 }} pagination={{ pageSize: 50, hideOnSinglePage: true }}
              locale={{ emptyText: <Empty description="Nothing for these dates" /> }}
              summary={() => data?.totals ? (
                <Table.Summary.Row>
                  {(data.cols ?? []).map((c: any, i: number) => <Table.Summary.Cell key={i} index={i} align={c.money ? 'right' : undefined}><b>{c.money ? pkr(data.totals[c.key]) : data.totals[c.key] ?? ''}</b></Table.Summary.Cell>)}
                </Table.Summary.Row>
              ) : null} />
          </Card>
        </Col>
      </Row>
    </>
  );
}
