import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { App, Button, Card, Col, Descriptions, Empty, Input, Modal, Row, Select, Skeleton, Space, Table, Tabs, Tag, Timeline, Typography } from 'antd';
import { useApi } from '../useApi';
import { openFile, post } from '../api';
import { PageHead } from '../Layout';
import { BOOKING_STATUS, PAYMENT_STATUS, VISA_STATUS, city, day, dayTime, pkr } from '../format';

const TABS = ['all', 'pending', 'accepted', 'confirmed', 'voucher_issued', 'cancelled', 'rejected', 'expired'];

export function BookingList() {
  const [sp, setSp] = useSearchParams();
  const status = sp.get('status') ?? 'all';
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const q = new URLSearchParams({ page: String(page), limit: '20' });
  if (status !== 'all') q.set('status', status);
  if (search) q.set('search', search);
  const { data, isLoading } = useApi(`/admin/bookings?${q}`);
  return (
    <>
      <PageHead title="Bookings" sub="Every booking is accepted or rejected by staff" extra={<Input.Search placeholder="Ref, mobile or traveller name" allowClear onSearch={(v) => { setSearch(v); setPage(1); }} style={{ width: 280 }} />} />
      <Card styles={{ body: { paddingTop: 0 } }}>
        <Tabs activeKey={status} onChange={(k) => { setSp(k === 'all' ? {} : { status: k }); setPage(1); }}
          items={TABS.map((t) => ({ key: t, label: t === 'all' ? 'All' : BOOKING_STATUS[t]?.label.split(' ·')[0] }))} />
        <Table rowKey="_id" loading={isLoading} dataSource={data?.bookings ?? []} scroll={{ x: 800 }}
          pagination={{ current: page, pageSize: 20, total: data?.total, onChange: setPage, showSizeChanger: false }}
          columns={[
            { title: 'Ref', dataIndex: 'ref', render: (v, r: any) => <Link to={`/bookings/${r._id}`}><b>{v}</b></Link> },
            { title: 'Booked', dataIndex: 'createdAt', render: day },
            { title: 'Customer / Agent', render: (_, r: any) => <>{r.contact?.name}<br /><Typography.Text type="secondary" style={{ fontSize: 12 }}>{r.agent?.agencyName ?? r.contact?.mobile}</Typography.Text></> },
            { title: 'Type', dataIndex: 'type', render: (t) => <Tag>{t}</Tag> },
            { title: 'Departure', dataIndex: 'departDate', render: day },
            { title: 'Persons', render: (_, r: any) => (r.counts?.adults ?? 0) + (r.counts?.childrenWithBed ?? 0) + (r.counts?.childrenNoBed ?? 0) + (r.counts?.infants ?? 0) },
            { title: 'Total', dataIndex: 'totalPkr', align: 'right', render: pkr },
            { title: 'Balance', dataIndex: 'balancePkr', align: 'right', render: (v) => <span style={{ color: v > 0 ? '#b45309' : undefined }}>{pkr(v)}</span> },
            { title: 'Status', dataIndex: 'status', render: (s) => <Tag color={BOOKING_STATUS[s]?.color}>{BOOKING_STATUS[s]?.label}</Tag> },
          ]} />
      </Card>
    </>
  );
}

export function BookingShow() {
  const { id } = useParams();
  const { message } = App.useApp();
  const { data, isLoading, reload } = useApi(`/admin/bookings/${id}`);
  const [reason, setReason] = useState<{ status: string } | null>(null);
  const [text, setText] = useState('');
  if (isLoading || !data) return <Skeleton active />;
  const b = data.booking;
  const act = async (status: string, why?: string) => {
    try { await post(`/admin/bookings/${id}/status`, { status, reason: why }); message.success(`Booking ${status}`); reload(); }
    catch (e) { message.error((e as Error).message); }
  };
  const verify = async (pid: string, ok: boolean) => {
    try {
      if (ok) await post(`/admin/payments/${pid}/verify`);
      else await post(`/admin/payments/${pid}/reject`, { reason: 'Receipt not matching' });
      message.success(ok ? 'Payment verified' : 'Payment rejected'); reload();
    } catch (e) { message.error((e as Error).message); }
  };
  const setVisa = async (travellerId: string, visaStatus: string) => {
    try { await post(`/admin/bookings/${id}/visa`, { travellerId, visaStatus }); message.success('Visa status saved'); reload(); }
    catch (e) { message.error((e as Error).message); }
  };
  const st = BOOKING_STATUS[b.status];
  return (
    <>
      <PageHead title={`Booking ${b.ref}`} sub={<Tag color={st?.color}>{st?.label}</Tag>} extra={
        <Space wrap>
          {b.status === 'pending' && <Button type="primary" onClick={() => act('accepted')}>Accept</Button>}
          {b.status === 'pending' && <Button danger onClick={() => { setText(''); setReason({ status: 'rejected' }); }}>Reject</Button>}
          {['pending', 'accepted', 'confirmed', 'voucher_issued'].includes(b.status) && <Button onClick={() => { setText(''); setReason({ status: 'cancelled' }); }}>Cancel booking</Button>}
        </Space>} />
      <Row gutter={[16, 16]}>
        <Col xs={24} xl={16}>
          <Card title="Trip">
            <Descriptions column={{ xs: 1, sm: 2 }} size="small">
              <Descriptions.Item label="Type">{b.type}{b.package ? ` · ${b.package.title}` : ''}</Descriptions.Item>
              <Descriptions.Item label="Departure">{day(b.departDate)}</Descriptions.Item>
              <Descriptions.Item label="Persons">{b.counts?.adults} adults, {b.counts?.childrenWithBed} child (bed), {b.counts?.childrenNoBed} child (no bed), {b.counts?.infants} infants</Descriptions.Item>
              <Descriptions.Item label="Transport">{b.transport}</Descriptions.Item>
              <Descriptions.Item label="Customer">{b.contact?.name} · {b.contact?.mobile}</Descriptions.Item>
              {b.agent && <Descriptions.Item label="Agent">{b.agent.agencyName}</Descriptions.Item>}
              {b.holdUntil && b.status === 'pending' && <Descriptions.Item label="Seats held until">{dayTime(b.holdUntil)}</Descriptions.Item>}
            </Descriptions>
            <Table style={{ marginTop: 12 }} size="small" rowKey={(_, i) => String(i)} pagination={false} dataSource={b.items}
              columns={[
                { title: 'Item', dataIndex: 'kind' },
                { title: 'Details', render: (_, i: any) => i.kind === 'hotel' ? `${city(i.city)} · ${i.label}` : i.label },
                { title: 'Dates', render: (_, i: any) => i.checkIn ? `${day(i.checkIn)} → ${day(i.checkOut)} (${i.nights}N)` : '' },
              ]} />
          </Card>
          <Card title="Travellers" style={{ marginTop: 16 }}>
            {b.travellers?.length ? (
              <Table size="small" rowKey="_id" pagination={false} dataSource={b.travellers} scroll={{ x: 600 }}
                columns={[
                  { title: 'Name', dataIndex: 'name' },
                  { title: 'Type', dataIndex: 'type' },
                  { title: 'Passport', dataIndex: 'passportNo' },
                  { title: 'Visa', dataIndex: 'visaStatus', render: (v, t: any) => (
                    <Select size="small" value={v} style={{ width: 130 }} onChange={(nv) => setVisa(t._id, nv)}
                      options={Object.keys(VISA_STATUS).map((k) => ({ value: k, label: <Tag color={VISA_STATUS[k]}>{k.replace('_', ' ')}</Tag> }))} />
                  ) },
                ]} />
            ) : <Empty description="The customer has not added passport details yet" />}
          </Card>
        </Col>
        <Col xs={24} xl={8}>
          <Card title="Money">
            <Descriptions column={1} size="small">
              <Descriptions.Item label="Total">{pkr(b.totalPkr)}</Descriptions.Item>
              <Descriptions.Item label="Paid">{pkr(b.paidPkr)}</Descriptions.Item>
              <Descriptions.Item label="Balance"><b>{pkr(b.balancePkr)}</b></Descriptions.Item>
              <Descriptions.Item label="Min. advance">{pkr(b.minAdvancePkr)}</Descriptions.Item>
              <Descriptions.Item label="Balance due">{day(b.dueDate)}</Descriptions.Item>
              <Descriptions.Item label="SAR rate locked">{b.sarRate}</Descriptions.Item>
            </Descriptions>
          </Card>
          <Card title="Receipts" style={{ marginTop: 16 }}>
            {data.payments.length ? data.payments.map((p: any) => (
              <div key={p._id} style={{ borderBottom: '1px solid #f0f0f0', padding: '8px 0' }}>
                <Space style={{ justifyContent: 'space-between', width: '100%' }}><b>{pkr(p.amountPkr)}</b><Tag color={PAYMENT_STATUS[p.status]}>{p.status}</Tag></Space>
                <div><Typography.Text type="secondary" style={{ fontSize: 12 }}>{dayTime(p.createdAt)}</Typography.Text></div>
                <Space style={{ marginTop: 6 }} wrap>
                  {p.receiptFile && <Button size="small" onClick={() => openFile(p.receiptFile)}>View receipt</Button>}
                  {p.status === 'uploaded' && <Button size="small" type="primary" onClick={() => verify(p._id, true)}>Verify</Button>}
                  {p.status === 'uploaded' && <Button size="small" danger onClick={() => verify(p._id, false)}>Reject</Button>}
                </Space>
              </div>
            )) : <Typography.Text type="secondary">No receipts yet.</Typography.Text>}
          </Card>
          <Card title="History" style={{ marginTop: 16 }}>
            <Timeline items={b.history.map((h: any) => ({ color: BOOKING_STATUS[h.status]?.color === 'red' ? 'red' : 'green', children: <>{BOOKING_STATUS[h.status]?.label ?? h.status}<br /><Typography.Text type="secondary" style={{ fontSize: 12 }}>{dayTime(h.at)}{h.note ? ` · ${h.note}` : ''}</Typography.Text></> }))} />
          </Card>
        </Col>
      </Row>
      <Modal open={!!reason} title={reason?.status === 'rejected' ? 'Reject booking' : 'Cancel booking'} okText="Confirm" okButtonProps={{ danger: true, disabled: !text }} onCancel={() => setReason(null)} onOk={async () => { await act(reason!.status, text); setReason(null); }}>
        <Typography.Paragraph>The customer is told the reason by WhatsApp, SMS and email. Held seats go back on sale.</Typography.Paragraph>
        <Input.TextArea rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="Reason" />
      </Modal>
    </>
  );
}
