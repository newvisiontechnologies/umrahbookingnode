import { useState } from 'react';
import { Link } from 'react-router';
import { App, Button, Card, Col, DatePicker, Empty, Form, Input, InputNumber, Modal, Row, Select, Space, Table, Tabs, Tag, Typography } from 'antd';
import { FileExcelOutlined, FilePdfOutlined, MinusCircleOutlined, PlusOutlined } from '@ant-design/icons';
import type { Dayjs } from 'dayjs';
import { useApi } from '../useApi';
import { del, download, patch, post, put } from '../api';
import { PageHead } from '../Layout';
import { city, day, dayTime, pkr, sar } from '../format';

const STATE: Record<string, string> = { 'Waiting for review': 'gold', 'In use': 'green', 'Not used for these dates': 'default' };
const fail = (message: { error: (m: string) => void }) => (e: unknown) => message.error((e as Error).message);

function Exports({ path, name }: { path: string; name: string }) {
  const { message } = App.useApp();
  const sep = path.includes('?') ? '&' : '?';
  return (
    <Space>
      <Button icon={<FileExcelOutlined />} onClick={() => download(`${path}${sep}format=xlsx`, `${name}.xlsx`).catch(fail(message))}>Excel</Button>
      <Button icon={<FilePdfOutlined />} onClick={() => download(`${path}${sep}format=pdf`, `${name}.pdf`).catch(fail(message))}>PDF</Button>
    </Space>
  );
}

export function PartnerHome({ me }: { me: any }) {
  const st = useApi('/partner/statement');
  const s = me?.partner?.supplies ?? {};
  const tiles = [
    s.hotels && { to: '/partner/hotels', title: 'My hotels', text: 'Add your cost rate per night for our hotels, by dates.' },
    s.tickets && { to: '/partner/tickets', title: 'My tickets', text: 'Add group tickets with seats, flights and your cost fares.' },
    s.visa && { to: '/partner/visa', title: 'My visa prices', text: 'Your cost per visa type and passenger type.' },
    { to: '/partner/bookings', title: 'My bookings', text: 'Rooming lists, passenger lists and visa lists for confirmed bookings.' },
  ].filter(Boolean) as { to: string; title: string; text: string }[];
  return (
    <>
      <PageHead title="Welcome, partner" sub={me?.partner?.companyName} />
      <Row gutter={[16, 16]}>
        <Col xs={24} md={8}><Card className="ub-stat"><div className="ub-stat-label">Amount owed to you</div><div className="ub-stat-value">{pkr(st.data?.summary?.owedPkr)}</div></Card></Col>
        <Col xs={12} md={8}><Card className="ub-stat"><div className="ub-stat-label">Paid</div><div className="ub-stat-value">{pkr(st.data?.summary?.paidPkr)}</div></Card></Col>
        <Col xs={12} md={8}><Link to="/partner/statement"><Card className="ub-stat" hoverable><div className="ub-stat-label">Balance still to pay you</div><div className="ub-stat-value" style={{ color: '#1FA055' }}>{pkr(st.data?.summary?.balancePkr)}</div></Card></Link></Col>
        {tiles.map((t) => (
          <Col key={t.to} xs={24} md={12} xl={6}><Link to={t.to}><Card hoverable style={{ height: '100%' }}><Typography.Title level={5} style={{ color: '#1B3A6B', marginTop: 0 }}>{t.title}</Typography.Title><Typography.Text type="secondary">{t.text}</Typography.Text></Card></Link></Col>
        ))}
      </Row>
    </>
  );
}

export function PartnerHotels() {
  const { message } = App.useApp();
  const { data, reload } = useApi('/partner/hotels');
  const [open, setOpen] = useState(false);
  const [newHotel, setNewHotel] = useState(false);
  const [f] = Form.useForm();
  const [hf] = Form.useForm();
  const add = async (v: any) => {
    try { await post('/partner/rates', { hotelId: v.hotelId, from: v.dates[0].format('YYYY-MM-DD'), to: v.dates[1].format('YYYY-MM-DD'), costSar: v.costSar }); message.success('Rate sent to our team for review'); setOpen(false); f.resetFields(); reload(); } catch (e) { fail(message)(e); }
  };
  const addHotel = async (v: any) => { try { await post('/partner/hotels', v); message.success('Hotel sent for review'); setNewHotel(false); hf.resetFields(); reload(); } catch (e) { fail(message)(e); } };
  const change = async (id: string, costSar: number) => { try { await patch(`/partner/rates/${id}`, { costSar }); message.success('Cost updated · our team is told'); reload(); } catch (e) { fail(message)(e); } };
  return (
    <>
      <PageHead title="My hotels" sub="Your cost: the full room rate per night in SAR, for a date range" extra={<Space><Button onClick={() => setNewHotel(true)}>Hotel not in the list?</Button><Button type="primary" icon={<PlusOutlined />} onClick={() => setOpen(true)}>Add rate</Button></Space>} />
      <Card>
        <Table rowKey="_id" dataSource={data?.rates ?? []} scroll={{ x: 700 }} locale={{ emptyText: <Empty description="No rates yet" /> }}
          columns={[
            { title: 'Hotel', render: (_, r: any) => <><b>{r.hotel?.name}</b><br /><Typography.Text type="secondary">{city(r.hotel?.city)}</Typography.Text></> },
            { title: 'From', dataIndex: 'from', render: day },
            { title: 'To', dataIndex: 'to', render: day },
            { title: 'Your cost / night (SAR)', dataIndex: 'costSar', render: (v, r: any) => <InputNumber min={0} defaultValue={v} onBlur={(e) => Number(e.target.value) !== v && change(r._id, Number(e.target.value))} /> },
            { title: 'Status', dataIndex: 'state', render: (s) => <Tag color={STATE[s]}>{s}</Tag> },
            { title: 'Last change', dataIndex: 'updatedAt', render: dayTime },
            { title: '', render: (_, r: any) => (r.state !== 'In use' ? <Button size="small" type="text" danger onClick={async () => { await del(`/partner/rates/${r._id}`).catch(fail(message)); reload(); }}>Remove</Button> : null) },
          ]} />
      </Card>
      <Modal open={open} title="Add a cost rate" onCancel={() => setOpen(false)} onOk={() => f.submit()} okText="Send" destroyOnHidden>
        <Form form={f} layout="vertical" onFinish={add}>
          <Form.Item name="hotelId" label="Hotel" rules={[{ required: true }]}><Select showSearch optionFilterProp="label" options={(data?.hotels ?? []).map((h: any) => ({ value: h._id, label: `${h.name} · ${city(h.city)}${h.reviewStatus === 'pending' ? ' (in review)' : ''}` }))} /></Form.Item>
          <Form.Item name="dates" label="From – to" rules={[{ required: true }]}><DatePicker.RangePicker style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="costSar" label="Full room rate per night (SAR)" rules={[{ required: true }]}><InputNumber min={0} style={{ width: '100%' }} /></Form.Item>
        </Form>
      </Modal>
      <Modal open={newHotel} title="Add a hotel" onCancel={() => setNewHotel(false)} onOk={() => hf.submit()} okText="Send for review" destroyOnHidden>
        <Form form={hf} layout="vertical" onFinish={addHotel}>
          <Form.Item name="name" label="Hotel name" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="city" label="City" rules={[{ required: true }]}><Select options={[{ value: 'makkah', label: 'Makkah' }, { value: 'madinah', label: 'Madinah' }]} /></Form.Item>
          <Form.Item name="address" label="Address"><Input /></Form.Item>
          <Row gutter={12}><Col span={12}><Form.Item name="stars" label="Stars"><InputNumber min={0} max={5} style={{ width: '100%' }} /></Form.Item></Col><Col span={12}><Form.Item name="distanceM" label="Distance from Haram (m)"><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col></Row>
        </Form>
      </Modal>
    </>
  );
}

export function PartnerTickets() {
  const { message } = App.useApp();
  const { data, reload } = useApi('/partner/tickets');
  const airlines = useApi('/partner/airlines');
  const [open, setOpen] = useState(false);
  const [f] = Form.useForm();
  const add = async (v: any) => {
    const iso = (d: Dayjs, tz: string) => `${d.format('YYYY-MM-DDTHH:mm:00')}${tz}`;
    const tz = (a: string) => (['JED', 'MED', 'RUH', 'DMM', 'TIF'].includes((a ?? '').toUpperCase()) ? '+03:00' : '+05:00');
    try {
      await post('/partner/tickets', {
        airline: v.airline, groupRef: v.groupRef, pnr: v.pnr, baggage: v.baggage, seatsTotal: v.seatsTotal, costPkr: v.costPkr,
        legs: v.legs.map((l: any) => ({ direction: l.direction, flightNo: l.flightNo, from: l.from.toUpperCase(), to: l.to.toUpperCase(), departAt: iso(l.departAt, tz(l.from)), arriveAt: iso(l.arriveAt, tz(l.to)) })),
      });
      message.success('Ticket sent to our team for review'); setOpen(false); f.resetFields(); reload();
    } catch (e) { fail(message)(e); }
  };
  const change = async (r: any, k: string, v: number) => {
    const cur = Object.fromEntries((r.fares ?? []).map((x: any) => [x.type, x.costPkr ?? 0]));
    try { await patch(`/partner/tickets/${r._id}`, { costPkr: { adult: cur.adult ?? 0, child: cur.child ?? 0, infant: cur.infant ?? 0, [k]: v } }); message.success('Cost updated · our team is told'); reload(); } catch (e) { fail(message)(e); }
  };
  return (
    <>
      <PageHead title="My tickets" sub="Group tickets you supply, with your cost fares" extra={<Button type="primary" icon={<PlusOutlined />} onClick={() => setOpen(true)}>Add group ticket</Button>} />
      <Card>
        <Table rowKey="_id" dataSource={data?.tickets ?? []} scroll={{ x: 800 }} locale={{ emptyText: <Empty description="No tickets yet" /> }}
          columns={[
            { title: 'Sector', dataIndex: 'sector', render: (v, r: any) => <><b>{v}</b><br /><Typography.Text type="secondary">{r.airline?.name}</Typography.Text></> },
            { title: 'Departure', dataIndex: 'departAt', render: day },
            { title: 'Seats', render: (_, r: any) => `${r.seatsTotal - r.seatsLeft} used of ${r.seatsTotal}` },
            ...['adult', 'child', 'infant'].map((k) => ({ title: `Cost ${k} (PKR)`, render: (_: unknown, r: any) => { const v = r.fares?.find((x: any) => x.type === k)?.costPkr; return <InputNumber min={0} defaultValue={v} style={{ width: 110 }} onBlur={(e) => Number(e.target.value) !== v && change(r, k, Number(e.target.value))} />; } })),
            { title: 'Status', dataIndex: 'state', render: (s) => <Tag color={STATE[s]}>{s}</Tag> },
          ]} />
      </Card>
      <Modal open={open} title="Add group ticket" width={860} onCancel={() => setOpen(false)} onOk={() => f.submit()} okText="Send" destroyOnHidden>
        <Form form={f} layout="vertical" onFinish={add} initialValues={{ legs: [{ direction: 'out' }, { direction: 'return' }] }}>
          <Row gutter={12}>
            <Col xs={24} md={8}><Form.Item name="airline" label="Airline" rules={[{ required: true }]}><Select options={(airlines.data?.airlines ?? []).map((a: any) => ({ value: a._id, label: `${a.name} (${a.code})` }))} /></Form.Item></Col>
            <Col xs={12} md={4}><Form.Item name="seatsTotal" label="Seats" rules={[{ required: true }]}><InputNumber min={1} style={{ width: '100%' }} /></Form.Item></Col>
            <Col xs={12} md={6}><Form.Item name="groupRef" label="Group ref."><Input /></Form.Item></Col>
            <Col xs={12} md={6}><Form.Item name="pnr" label="PNR"><Input /></Form.Item></Col>
            <Col xs={12} md={8}><Form.Item name="baggage" label="Baggage"><Input placeholder="2 × 23 kg + 7 kg" /></Form.Item></Col>
          </Row>
          <Typography.Text strong>Flights (times at each airport)</Typography.Text>
          <Form.List name="legs">
            {(fields, { add: addLeg, remove }) => (
              <>
                {fields.map((fl) => (
                  <Row key={fl.key} gutter={8} style={{ marginTop: 8 }}>
                    <Col xs={12} md={3}><Form.Item name={[fl.name, 'direction']} rules={[{ required: true }]}><Select options={[{ value: 'out', label: 'Out' }, { value: 'return', label: 'Return' }]} /></Form.Item></Col>
                    <Col xs={12} md={3}><Form.Item name={[fl.name, 'flightNo']} rules={[{ required: true }]}><Input placeholder="SV727" /></Form.Item></Col>
                    <Col xs={6} md={2}><Form.Item name={[fl.name, 'from']} rules={[{ required: true, len: 3 }]}><Input placeholder="ISB" maxLength={3} /></Form.Item></Col>
                    <Col xs={6} md={2}><Form.Item name={[fl.name, 'to']} rules={[{ required: true, len: 3 }]}><Input placeholder="JED" maxLength={3} /></Form.Item></Col>
                    <Col xs={12} md={6}><Form.Item name={[fl.name, 'departAt']} rules={[{ required: true }]}><DatePicker showTime={{ format: 'HH:mm' }} format="DD MMM YYYY HH:mm" placeholder="Departs" style={{ width: '100%' }} /></Form.Item></Col>
                    <Col xs={10} md={6}><Form.Item name={[fl.name, 'arriveAt']} rules={[{ required: true }]}><DatePicker showTime={{ format: 'HH:mm' }} format="DD MMM YYYY HH:mm" placeholder="Arrives" style={{ width: '100%' }} /></Form.Item></Col>
                    <Col xs={2} md={2}>{fields.length > 2 && <MinusCircleOutlined style={{ marginTop: 9 }} onClick={() => remove(fl.name)} aria-label="Remove flight" />}</Col>
                  </Row>
                ))}
                <Button size="small" icon={<PlusOutlined />} onClick={() => addLeg({ direction: 'out' })}>Add connecting flight</Button>
              </>
            )}
          </Form.List>
          <Typography.Paragraph strong style={{ marginTop: 16, marginBottom: 8 }}>Your cost fare (PKR)</Typography.Paragraph>
          <Row gutter={12}>
            {['adult', 'child', 'infant'].map((k) => <Col key={k} span={8}><Form.Item name={['costPkr', k]} label={k[0]!.toUpperCase() + k.slice(1)} rules={[{ required: true }]}><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>)}
          </Row>
        </Form>
      </Modal>
    </>
  );
}

export function PartnerVisa() {
  const { message } = App.useApp();
  const { data, reload } = useApi('/partner/visa');
  const rows = ['with_bus', 'without_bus'].flatMap((visaType) => ['adult', 'child', 'infant'].map((passengerType) => {
    const r = (data?.costs ?? []).find((c: any) => c.visaType === visaType && c.passengerType === passengerType);
    return { key: `${visaType}-${passengerType}`, visaType, passengerType, currency: r?.currency ?? 'SAR', cost: r?.cost, updatedAt: r?.updatedAt };
  }));
  const save = async (r: any, patchv: any) => {
    const next = { ...r, ...patchv };
    if (next.cost == null || Number.isNaN(next.cost)) return;
    try { await put('/partner/visa', { visaType: r.visaType, passengerType: r.passengerType, currency: next.currency, cost: next.cost }); message.success('Saved'); reload(); } catch (e) { fail(message)(e); }
  };
  return (
    <>
      <PageHead title="My visa prices" sub="Your cost per visa, with bus (bus transport included) and without bus" />
      <Card>
        <Table size="middle" pagination={false} dataSource={rows} scroll={{ x: 500 }}
          columns={[
            { title: 'Visa', dataIndex: 'visaType', render: (v) => (v === 'with_bus' ? 'With bus' : 'Without bus') },
            { title: 'Passenger', dataIndex: 'passengerType', render: (v) => v[0].toUpperCase() + v.slice(1) },
            { title: 'Currency', dataIndex: 'currency', render: (v, r) => <Select value={v} onChange={(c) => save(r, { currency: c })} options={[{ value: 'SAR' }, { value: 'PKR' }]} /> },
            { title: 'Your cost', dataIndex: 'cost', render: (v, r) => <InputNumber min={0} defaultValue={v} onBlur={(e) => e.target.value !== '' && Number(e.target.value) !== v && save(r, { cost: Number(e.target.value) })} /> },
            { title: 'Last change', dataIndex: 'updatedAt', render: dayTime },
          ]} />
      </Card>
    </>
  );
}

export function PartnerBookings({ supplies }: { supplies: { hotels?: boolean; tickets?: boolean; visa?: boolean } }) {
  const [range, setRange] = useState<[Dayjs | null, Dayjs | null] | null>(null);
  const q = new URLSearchParams();
  if (range?.[0]) q.set('from', range[0].format('YYYY-MM-DD'));
  if (range?.[1]) q.set('to', range[1].format('YYYY-MM-DD'));
  const rooming = useApi(supplies.hotels ? `/partner/bookings/rooming?${q}` : null);
  const pax = useApi(supplies.tickets ? '/partner/bookings/passengers' : null);
  const visa = useApi(supplies.visa ? '/partner/bookings/visa' : null);
  const table = (d: any) => <Table size="small" rowKey={(_, i) => String(i)} dataSource={d?.rows ?? []} scroll={{ x: 700 }} pagination={{ pageSize: 50, hideOnSinglePage: true }} locale={{ emptyText: <Empty description="No confirmed bookings yet" /> }} columns={(d?.cols ?? []).map((c: any) => ({ title: c.label, dataIndex: c.key, render: (v: any) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? day(v) : v ?? '—') }))} />;
  const tabs = [
    supplies.hotels && { key: 'rooming', label: 'Rooming list', children: <><Space wrap style={{ marginBottom: 12, width: '100%', justifyContent: 'space-between' }}><DatePicker.RangePicker value={range as never} onChange={(r) => setRange(r as never)} allowEmpty={[true, true]} /><Exports path={`/partner/bookings/rooming?${q}`} name="rooming-list" /></Space>{table(rooming.data)}</> },
    supplies.tickets && { key: 'pax', label: 'Passenger name list', children: <><div style={{ textAlign: 'right', marginBottom: 12 }}><Exports path="/partner/bookings/passengers" name="passenger-list" /></div>{table(pax.data)}</> },
    supplies.visa && { key: 'visa', label: 'Visa list', children: <><div style={{ textAlign: 'right', marginBottom: 12 }}><Exports path="/partner/bookings/visa" name="visa-list" /></div>{table(visa.data)}</> },
  ].filter(Boolean) as any[];
  return (
    <>
      <PageHead title="My bookings" sub="Confirmed bookings that use your hotels, tickets or visa" />
      <Card styles={{ body: { paddingTop: 0 } }}><Tabs items={tabs} /></Card>
    </>
  );
}

export function PartnerStatement() {
  const [range, setRange] = useState<[Dayjs | null, Dayjs | null] | null>(null);
  const q = new URLSearchParams();
  if (range?.[0]) q.set('from', range[0].format('YYYY-MM-DD'));
  if (range?.[1]) q.set('to', range[1].format('YYYY-MM-DD'));
  const { data } = useApi(`/partner/statement?${q}`);
  const s = data?.summary;
  return (
    <>
      <PageHead title="Partner statement" sub="What we owe you for confirmed bookings, what we have paid, and the balance" extra={<Exports path={`/partner/statement?${q}`} name="partner-statement" />} />
      <Space style={{ marginBottom: 12 }}><DatePicker.RangePicker value={range as never} onChange={(r) => setRange(r as never)} allowEmpty={[true, true]} /></Space>
      <Row gutter={[12, 12]} style={{ marginBottom: 12 }}>
        {[['Opening balance', s?.openingPkr], ['Owed to you', s?.owedPkr], ['Paid to you', s?.paidPkr], ['Balance', s?.balancePkr]].map(([l, v]) => (
          <Col key={l as string} xs={12} md={6}><Card size="small"><div className="ub-stat-label">{l}</div><div className="ub-stat-value" style={{ fontSize: 20 }}>{pkr(v as number)}</div></Card></Col>
        ))}
      </Row>
      <Card>
        <Table size="small" rowKey={(_, i) => String(i)} dataSource={data?.rows ?? []} scroll={{ x: 650 }} pagination={{ pageSize: 30 }}
          columns={[{ title: 'Date', dataIndex: 'date', render: day }, { title: 'Booking / ref', dataIndex: 'ref' }, { title: 'Detail', dataIndex: 'detail' }, { title: 'Owed', dataIndex: 'owedPkr', align: 'right', render: (v) => (v ? pkr(v) : '') }, { title: 'Paid', dataIndex: 'paidPkr', align: 'right', render: (v) => (v ? pkr(v) : '') }, { title: 'Balance', dataIndex: 'balancePkr', align: 'right', render: pkr }]} />
      </Card>
    </>
  );
}
