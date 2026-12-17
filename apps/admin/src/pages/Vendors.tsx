import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { App, Badge, Button, Card, Checkbox, Col, DatePicker, Descriptions, Empty, Form, Input, InputNumber, Modal, Rate, Row, Select, Skeleton, Space, Table, Tabs, Tag, Typography, Upload } from 'antd';
import { FileExcelOutlined, FilePdfOutlined, PlusOutlined, TrophyOutlined, UploadOutlined } from '@ant-design/icons';
import type { Dayjs } from 'dayjs';
import { useApi } from '../useApi';
import { download, openFile, patch, post, put, upload } from '../api';
import { PageHead } from '../Layout';
import { city, day, dayTime, pkr, sar } from '../format';

const SUPPLIES = [{ value: 'hotels', label: 'Hotels' }, { value: 'tickets', label: 'Tickets' }, { value: 'visa', label: 'Visa' }];
const STATUS: Record<string, { label: string; color: string }> = {
  offered: { label: 'Offered', color: 'blue' },
  pending_pricing: { label: 'Pending pricing', color: 'gold' },
  published: { label: 'Published', color: 'green' },
  cost_changed: { label: 'Cost changed', color: 'volcano' },
  not_chosen: { label: 'Not chosen', color: 'default' },
};
const st = (s: string) => <Tag color={STATUS[s]?.color}>{STATUS[s]?.label ?? s}</Tag>;
const err = (message: { error: (m: string) => void }) => (e: unknown) => message.error((e as Error).message);

export function VendorList() {
  const { message } = App.useApp();
  const { data, isLoading, reload } = useApi('/admin/vendors');
  const [open, setOpen] = useState(false);
  const [f] = Form.useForm();
  const create = async (v: any) => {
    try {
      await post('/admin/vendors', { ...v, supplies: Object.fromEntries(SUPPLIES.map((s) => [s.value, (v.supplies ?? []).includes(s.value)])) });
      message.success('Vendor created · login details sent to the partner');
      setOpen(false); f.resetFields(); reload();
    } catch (e) { err(message)(e); }
  };
  return (
    <>
      <PageHead title="Vendors" sub="Suppliers of hotels, tickets and visa. They log in to the Partner Portal and enter their cost prices." extra={<Space wrap><Link to="/rate-comparison"><Button>Rate comparison</Button></Link><Link to="/pending-pricing"><Button>Pending pricing</Button></Link><Button type="primary" icon={<PlusOutlined />} onClick={() => setOpen(true)}>Add vendor</Button></Space>} />
      <Card>
        <Table rowKey="_id" loading={isLoading} dataSource={data?.vendors ?? []} scroll={{ x: 700 }}
          columns={[
            { title: 'Vendor', dataIndex: 'companyName', render: (v, r: any) => <Link to={`/vendors/${r._id}`}><b>{v}</b></Link> },
            { title: 'Contact', render: (_, r: any) => <>{r.contactPerson}<br /><Typography.Text type="secondary" style={{ fontSize: 12 }}>{r.mobile}</Typography.Text></> },
            { title: 'Supplies', render: (_, r: any) => SUPPLIES.filter((s) => r.supplies?.[s.value]).map((s) => <Tag key={s.value}>{s.label}</Tag>) },
            { title: 'Reliability', dataIndex: 'reliability', render: (v) => <Rate disabled value={v} style={{ fontSize: 13 }} /> },
            { title: 'Hotel rates', dataIndex: 'rates' },
            { title: 'Tickets', dataIndex: 'tickets' },
            { title: 'Balance to pay', dataIndex: 'balancePkr', align: 'right', render: (v) => <b style={{ color: v > 0 ? '#b45309' : undefined }}>{pkr(v)}</b> },
            { title: '', dataIndex: 'status', render: (s) => (s === 'blocked' ? <Tag>Blocked</Tag> : null) },
          ]} />
      </Card>
      <Modal open={open} title="Add vendor" onCancel={() => setOpen(false)} onOk={() => f.submit()} destroyOnHidden okText="Create and send login">
        <Form form={f} layout="vertical" onFinish={create} initialValues={{ reliability: 3, supplies: ['hotels'] }}>
          <Form.Item name="companyName" label="Company name" rules={[{ required: true }]}><Input /></Form.Item>
          <Row gutter={12}>
            <Col span={12}><Form.Item name="contactPerson" label="Contact person" rules={[{ required: true }]}><Input /></Form.Item></Col>
            <Col span={12}><Form.Item name="mobile" label="Mobile (login)" rules={[{ required: true }]}><Input /></Form.Item></Col>
          </Row>
          <Form.Item name="email" label="Email"><Input /></Form.Item>
          <Form.Item name="supplies" label="What they supply" rules={[{ required: true }]}><Checkbox.Group options={SUPPLIES} /></Form.Item>
          <Form.Item name="password" label="Password (10+ characters)" rules={[{ required: true, min: 10 }]}><Input.Password /></Form.Item>
          <Form.Item name="reliability" label="Reliability"><Rate /></Form.Item>
        </Form>
      </Modal>
    </>
  );
}

export function VendorShow() {
  const { id } = useParams();
  const { message } = App.useApp();
  const { data, isLoading, reload } = useApi(`/admin/vendors/${id}`);
  if (isLoading || !data) return <Skeleton active />;
  const v = data.vendor;
  const update = async (body: any) => { try { await patch(`/admin/vendors/${id}`, body); message.success('Saved'); reload(); } catch (e) { err(message)(e); } };
  return (
    <>
      <PageHead title={v.companyName} sub={<Space>{SUPPLIES.filter((s) => v.supplies?.[s.value]).map((s) => <Tag key={s.value}>{s.label}</Tag>)}{v.status === 'blocked' && <Tag color="red">Blocked</Tag>}</Space>}
        extra={<Space wrap>
          <Rate value={v.reliability} onChange={(r) => update({ reliability: r })} />
          <Button onClick={() => update({ status: v.status === 'blocked' ? 'active' : 'blocked' })}>{v.status === 'blocked' ? 'Unblock' : 'Block login'}</Button>
        </Space>} />
      <Card styles={{ body: { paddingTop: 0 } }}>
        <Tabs items={[
          { key: 'ledger', label: 'Vendor ledger', children: <Ledger vendorId={id!} name={v.companyName} /> },
          { key: 'rates', label: `Hotel rates (${data.rates.length})`, children: (
            <Table size="small" rowKey="_id" dataSource={data.rates} pagination={false} scroll={{ x: 600 }}
              columns={[{ title: 'Hotel', render: (_, r: any) => `${r.hotel?.name} · ${city(r.hotel?.city)}` }, { title: 'From', dataIndex: 'from', render: day }, { title: 'To', dataIndex: 'to', render: day }, { title: 'Cost / night', dataIndex: 'costSar', render: sar }, { title: 'Selling (customer)', render: (_, r: any) => sar(r.fullRoomSar?.customer) }, { title: 'Status', dataIndex: 'status', render: st }, { title: 'Changed', dataIndex: 'updatedAt', render: dayTime }]} />
          ) },
          { key: 'tickets', label: `Tickets (${data.tickets.length})`, children: (
            <Table size="small" rowKey="_id" dataSource={data.tickets} pagination={false} scroll={{ x: 600 }}
              columns={[{ title: 'Sector', dataIndex: 'sector' }, { title: 'Departure', dataIndex: 'departAt', render: day }, { title: 'Airline', render: (_, r: any) => r.airline?.name }, { title: 'Seats', render: (_, r: any) => `${r.seatsLeft} / ${r.seatsTotal}` }, { title: 'Adult cost', render: (_, r: any) => pkr(r.fares?.find((f: any) => f.type === 'adult')?.costPkr) }, { title: 'Status', dataIndex: 'status', render: st }]} />
          ) },
          { key: 'visa', label: 'Visa costs', children: (
            <Table size="small" rowKey="_id" dataSource={data.visa} pagination={false}
              columns={[{ title: 'Visa', dataIndex: 'visaType', render: (v) => (v === 'with_bus' ? 'With bus' : 'Without bus') }, { title: 'Passenger', dataIndex: 'passengerType' }, { title: 'Cost', render: (_, r: any) => `${r.currency} ${r.cost}` }, { title: 'Changed', dataIndex: 'updatedAt', render: dayTime }]} />
          ) },
          { key: 'login', label: 'Login', children: <VendorLogin onSave={update} /> },
        ]} />
      </Card>
    </>
  );
}

function VendorLogin({ onSave }: { onSave: (b: any) => void }) {
  const [f] = Form.useForm();
  return (
    <Form form={f} layout="inline" onFinish={(v) => { onSave(v); f.resetFields(); }}>
      <Form.Item name="password" label="New password" rules={[{ required: true, min: 10 }]}><Input.Password /></Form.Item>
      <Button htmlType="submit">Set password</Button>
    </Form>
  );
}

function Ledger({ vendorId, name }: { vendorId: string; name: string }) {
  const { message } = App.useApp();
  const [range, setRange] = useState<[Dayjs | null, Dayjs | null] | null>(null);
  const q = new URLSearchParams();
  if (range?.[0]) q.set('from', range[0].format('YYYY-MM-DD'));
  if (range?.[1]) q.set('to', range[1].format('YYYY-MM-DD'));
  const { data, reload } = useApi(`/admin/vendors/${vendorId}/ledger?${q}`);
  const [open, setOpen] = useState(false);
  const [f] = Form.useForm();
  const pay = async (v: any) => {
    const fd = new FormData();
    fd.append('date', v.date.format('YYYY-MM-DD'));
    ['amountPkr', 'method', 'reference', 'note'].forEach((k) => v[k] != null && fd.append(k, String(v[k])));
    if (v.receipt?.[0]?.originFileObj) fd.append('receipt', v.receipt[0].originFileObj);
    try { await upload(`/admin/vendors/${vendorId}/payments`, fd); message.success('Payment recorded'); setOpen(false); f.resetFields(); reload(); } catch (e) { err(message)(e); }
  };
  const s = data?.summary;
  const file = `${name}-ledger`.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return (
    <>
      <Space wrap style={{ marginBottom: 12, width: '100%', justifyContent: 'space-between' }}>
        <DatePicker.RangePicker value={range as never} onChange={(r) => setRange(r as never)} allowEmpty={[true, true]} />
        <Space wrap>
          <Button icon={<FileExcelOutlined />} onClick={() => download(`/admin/vendors/${vendorId}/ledger?${q}&format=xlsx`, `${file}.xlsx`).catch(err(message))}>Excel</Button>
          <Button icon={<FilePdfOutlined />} onClick={() => download(`/admin/vendors/${vendorId}/ledger?${q}&format=pdf`, `${file}.pdf`).catch(err(message))}>PDF</Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setOpen(true)}>Record payment</Button>
        </Space>
      </Space>
      {s && (
        <Row gutter={12} style={{ marginBottom: 12 }}>
          {[['Opening', s.openingPkr], ['Owed', s.owedPkr], ['Paid', s.paidPkr], ['Balance to pay', s.balancePkr]].map(([l, val]) => (
            <Col key={l as string} xs={12} md={6}><Card size="small"><div className="ub-stat-label">{l}</div><div className="ub-stat-value" style={{ fontSize: 20 }}>{pkr(val as number)}</div></Card></Col>
          ))}
        </Row>
      )}
      <Table size="small" rowKey={(_, i) => String(i)} dataSource={data?.rows ?? []} pagination={{ pageSize: 20 }} scroll={{ x: 650 }}
        columns={[{ title: 'Date', dataIndex: 'date', render: day }, { title: 'Booking / ref', dataIndex: 'ref' }, { title: 'Detail', dataIndex: 'detail' }, { title: 'Owed', dataIndex: 'owedPkr', align: 'right', render: (v) => (v ? pkr(v) : '') }, { title: 'Paid', dataIndex: 'paidPkr', align: 'right', render: (v) => (v ? pkr(v) : '') }, { title: 'Balance', dataIndex: 'balancePkr', align: 'right', render: pkr }]} />
      {!!data?.payments?.length && (
        <>
          <Typography.Title level={5} style={{ marginTop: 16 }}>Payment receipts</Typography.Title>
          <Space wrap>{data.payments.filter((p: any) => p.receiptFile).map((p: any) => <Button size="small" key={p._id} onClick={() => openFile(p.receiptFile)}>{day(p.date)} · {pkr(p.amountPkr)}</Button>)}</Space>
        </>
      )}
      <Modal open={open} title={`Payment to ${name}`} onCancel={() => setOpen(false)} onOk={() => f.submit()} destroyOnHidden>
        <Form form={f} layout="vertical" onFinish={pay} initialValues={{ method: 'bank_transfer' }}>
          <Row gutter={12}>
            <Col span={12}><Form.Item name="date" label="Date" rules={[{ required: true }]}><DatePicker style={{ width: '100%' }} /></Form.Item></Col>
            <Col span={12}><Form.Item name="amountPkr" label="Amount (PKR)" rules={[{ required: true }]}><InputNumber min={1} style={{ width: '100%' }} /></Form.Item></Col>
            <Col span={12}><Form.Item name="method" label="Method"><Select options={[{ value: 'bank_transfer', label: 'Bank transfer' }, { value: 'cash', label: 'Cash' }, { value: 'cheque', label: 'Cheque' }]} /></Form.Item></Col>
            <Col span={12}><Form.Item name="reference" label="Reference no."><Input /></Form.Item></Col>
          </Row>
          <Form.Item name="receipt" label="Receipt" valuePropName="fileList" getValueFromEvent={(e) => e?.fileList}><Upload beforeUpload={() => false} maxCount={1} accept=".pdf,.jpg,.jpeg,.png"><Button icon={<UploadOutlined />}>Attach</Button></Upload></Form.Item>
          <Form.Item name="note" label="Note"><Input /></Form.Item>
        </Form>
      </Modal>
    </>
  );
}

/** Rate comparison: all vendors' rates for the same hotel and dates, lowest cost highlighted. */
export function RateComparison() {
  const { message } = App.useApp();
  const hotels = useApi('/admin/catalog/hotels');
  const [hotel, setHotel] = useState<string>();
  const { data, isLoading, reload } = useApi(`/admin/rate-comparison${hotel ? `?hotel=${hotel}` : ''}`);
  const choose = async (rid: string) => { try { await post(`/admin/vendor-rates/${rid}/choose`); message.success('Chosen · now set its selling rates in Pending pricing'); reload(); } catch (e) { err(message)(e); } };
  return (
    <>
      <PageHead title="Rate comparison" sub="Vendors' cost rates side by side. Judge price and reliability, then choose which rate to use." extra={<Select allowClear showSearch optionFilterProp="label" placeholder="All hotels" style={{ width: 260 }} value={hotel} onChange={setHotel} options={(hotels.data?.hotels ?? []).map((h: any) => ({ value: h._id, label: `${h.name} · ${city(h.city)}` }))} />} />
      {isLoading ? <Skeleton active /> : !data?.groups?.length ? <Card><Empty description="No vendor rates yet" /></Card> : data.groups.map((g: any, i: number) => (
        <Card key={i} style={{ marginBottom: 16 }} title={<>{g.hotel?.name} <Typography.Text type="secondary">· {city(g.hotel?.city)} · {day(g.from)} → {day(g.to)}</Typography.Text></>}>
          <Table size="small" rowKey="_id" pagination={false} dataSource={g.rates} scroll={{ x: 600 }}
            rowClassName={(r: any) => (r.costSar === g.lowestCostSar ? 'ub-lowest' : '')}
            columns={[
              { title: 'Vendor', render: (_, r: any) => <>{r.costSar === g.lowestCostSar && <TrophyOutlined style={{ color: '#1FA055', marginRight: 6 }} />}<b>{r.vendor?.companyName}</b></> },
              { title: 'Reliability', render: (_, r: any) => <Rate disabled value={r.vendor?.reliability} style={{ fontSize: 12 }} /> },
              { title: 'Dates', render: (_, r: any) => `${day(r.from)} → ${day(r.to)}` },
              { title: 'Cost / night (full room)', dataIndex: 'costSar', render: (v) => <b>{sar(v)}</b> },
              { title: 'Status', dataIndex: 'status', render: st },
              { title: '', render: (_, r: any) => (['offered', 'not_chosen'].includes(r.status) ? <Button size="small" type="primary" onClick={() => choose(r._id)}>Use this rate</Button> : null) },
            ]} />
        </Card>
      ))}
    </>
  );
}

/** Pending pricing and Cost changed: staff set the customer and agent selling rates and publish. */
export function PendingPricing() {
  const { message } = App.useApp();
  const { data, isLoading, reload } = useApi('/admin/pending-pricing');
  const levels = useApi('/admin/price-levels');
  const others = (levels.data?.levels ?? []).filter((l: any) => !l.isDefault);
  const [rate, setRate] = useState<any>();
  const [ticket, setTicket] = useState<any>();
  const [rf] = Form.useForm();
  const [tf] = Form.useForm();
  const publishRate = async (v: any) => {
    try { const r = await post(`/admin/vendor-rates/${rate._id}/publish`, { fullRoomSar: { customer: v.customer, agent: v.agent, levels: v.levels } }); message.success(`Published · ${r.packagesRefreshed} packages re-priced`); setRate(undefined); reload(); } catch (e) { err(message)(e); }
  };
  const publishTicket = async (v: any) => {
    try { await post(`/admin/vendor-tickets/${ticket._id}/publish`, { fares: v.fares }); message.success('Ticket published'); setTicket(undefined); reload(); } catch (e) { err(message)(e); }
  };
  const review = async (hid: string, approve: boolean) => { try { await post(`/admin/vendor-hotels/${hid}/review`, { approve }); message.success(approve ? 'Hotel approved · complete its details under Hotels' : 'Hotel removed'); reload(); } catch (e) { err(message)(e); } };
  if (isLoading || !data) return <Skeleton active />;
  const count = data.rates.length + data.tickets.length + data.visa.length + data.hotelsToReview.length;
  return (
    <>
      <PageHead title="Pending pricing" sub="Nothing a vendor adds appears on the website until it is priced and published here." extra={<Badge count={count} />} />
      {data.hotelsToReview.length > 0 && (
        <Card title="New hotels added by vendors" style={{ marginBottom: 16 }}>
          <Table size="small" rowKey="_id" pagination={false} dataSource={data.hotelsToReview}
            columns={[{ title: 'Hotel', dataIndex: 'name' }, { title: 'City', dataIndex: 'city', render: city }, { title: 'Added by', render: (_, r: any) => r.addedByVendor?.companyName }, { title: '', render: (_, r: any) => <Space><Button size="small" type="primary" onClick={() => review(r._id, true)}>Approve</Button><Button size="small" danger onClick={() => review(r._id, false)}>Reject</Button></Space> }]} />
        </Card>
      )}
      <Card title="Hotel rates" style={{ marginBottom: 16 }}>
        <Table size="small" rowKey="_id" pagination={false} dataSource={data.rates} scroll={{ x: 700 }} locale={{ emptyText: 'Nothing waiting' }}
          columns={[
            { title: 'Hotel', render: (_, r: any) => `${r.hotel?.name} · ${city(r.hotel?.city)}` },
            { title: 'Vendor', render: (_, r: any) => r.vendor?.companyName },
            { title: 'Dates', render: (_, r: any) => `${day(r.from)} → ${day(r.to)}` },
            { title: 'Cost', dataIndex: 'costSar', render: sar },
            { title: 'Selling now', render: (_, r: any) => sar(r.fullRoomSar?.customer) },
            { title: 'Status', dataIndex: 'status', render: st },
            { title: '', render: (_, r: any) => <Button size="small" type="primary" onClick={() => { setRate(r); rf.setFieldsValue({ customer: r.fullRoomSar?.customer, agent: r.fullRoomSar?.agent, levels: r.fullRoomSar?.levels }); }}>{r.status === 'cost_changed' ? 'Review' : 'Set prices'}</Button> },
          ]} />
      </Card>
      <Card title="Group tickets" style={{ marginBottom: 16 }}>
        <Table size="small" rowKey="_id" pagination={false} dataSource={data.tickets} scroll={{ x: 700 }} locale={{ emptyText: 'Nothing waiting' }}
          columns={[
            { title: 'Sector', dataIndex: 'sector' },
            { title: 'Departure', dataIndex: 'departAt', render: day },
            { title: 'Vendor', render: (_, r: any) => r.vendor?.companyName },
            { title: 'Seats', dataIndex: 'seatsTotal' },
            { title: 'Cost (adult)', render: (_, r: any) => pkr(r.fares?.find((x: any) => x.type === 'adult')?.costPkr) },
            { title: 'Status', dataIndex: 'status', render: st },
            { title: '', render: (_, r: any) => <Button size="small" type="primary" onClick={() => { setTicket(r); tf.setFieldsValue({ fares: Object.fromEntries((r.fares ?? []).map((x: any) => [x.type, x.price ?? {}])) }); }}>{r.status === 'cost_changed' ? 'Review' : 'Set fares'}</Button> },
          ]} />
      </Card>
      {data.visa.length > 0 && (
        <Card title="Visa prices whose vendor cost changed">
          <Table size="small" rowKey="_id" pagination={false} dataSource={data.visa}
            columns={[{ title: 'Visa', dataIndex: 'visaType' }, { title: 'Passenger', dataIndex: 'passengerType' }, { title: 'Vendor', render: (_, r: any) => r.vendor?.companyName }, { title: 'Selling', render: (_, r: any) => `${r.currency} ${r.price?.customer}` }, { title: '', render: (_, r: any) => <Button size="small" onClick={async () => { await put('/admin/vendor-visa', { visaType: r.visaType, passengerType: r.passengerType, vendor: r.vendor?._id, price: r.price, currency: r.currency }); reload(); }}>Keep price</Button> }]} />
        </Card>
      )}
      <Modal open={!!rate} title={`Selling rates · ${rate?.hotel?.name ?? ''}`} onCancel={() => setRate(undefined)} onOk={() => rf.submit()} okText="Publish" destroyOnHidden>
        <Descriptions size="small" column={1} style={{ marginBottom: 12 }}>
          <Descriptions.Item label="Dates">{day(rate?.from)} → {day(rate?.to)}</Descriptions.Item>
          <Descriptions.Item label="Vendor cost">{sar(rate?.costSar)} per night, full room</Descriptions.Item>
        </Descriptions>
        <Form form={rf} layout="vertical" onFinish={publishRate}>
          <Row gutter={12}>
            <Col span={12}><Form.Item name="customer" label="Customer (SAR / night)" rules={[{ required: true }]}><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
            <Col span={12}><Form.Item name="agent" label="Agent default (SAR)" rules={[{ required: true }]}><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
            {others.map((l: any) => <Col span={12} key={l._id}><Form.Item name={['levels', l._id]} label={`Agent · ${l.name}`}><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>)}
          </Row>
        </Form>
      </Modal>
      <Modal open={!!ticket} title={`Selling fares · ${ticket?.sector ?? ''}`} width={640} onCancel={() => setTicket(undefined)} onOk={() => tf.submit()} okText="Publish" destroyOnHidden>
        <Form form={tf} layout="vertical" onFinish={publishTicket}>
          {['adult', 'child', 'infant'].map((k) => (
            <Row gutter={12} key={k} align="bottom">
              <Col span={6}><Typography.Text strong style={{ textTransform: 'capitalize' }}>{k}</Typography.Text><br /><Typography.Text type="secondary">cost {pkr(ticket?.fares?.find((x: any) => x.type === k)?.costPkr)}</Typography.Text></Col>
              <Col span={9}><Form.Item name={['fares', k, 'customer']} label="Customer (PKR)" rules={[{ required: true }]}><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
              <Col span={9}><Form.Item name={['fares', k, 'agent']} label="Agent (PKR)" rules={[{ required: true }]}><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
            </Row>
          ))}
        </Form>
      </Modal>
    </>
  );
}
