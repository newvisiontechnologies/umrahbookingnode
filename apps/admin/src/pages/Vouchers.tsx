import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { App, Alert, Button, Card, Col, Descriptions, Form, Input, Row, Select, Skeleton, Space, Table, Tabs, Tag, Typography } from 'antd';
import { FilePdfOutlined, MinusCircleOutlined, PlusOutlined, SendOutlined } from '@ant-design/icons';
import { useApi } from '../useApi';
import { openPdf, post, put } from '../api';
import { PageHead } from '../Layout';
import { BOOKING_STATUS, city, day, dayTime } from '../format';

/** Vouchers (final bookings): confirmed bookings ready for a voucher, and those issued. */
export function VoucherList() {
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') ?? 'ready';
  const { data, isLoading } = useApi(`/admin/vouchers?status=${tab}`);
  return (
    <>
      <PageHead title="Vouchers" sub="The voucher is the final booking: built from the booking, with confirmation numbers added by staff" />
      <Card styles={{ body: { paddingTop: 0 } }}>
        <Tabs activeKey={tab} onChange={(k) => setSp({ tab: k })} items={[{ key: 'ready', label: 'Ready to issue' }, { key: 'issued', label: 'Issued' }]} />
        <Table rowKey="_id" loading={isLoading} dataSource={data?.bookings ?? []} scroll={{ x: 700 }}
          columns={[
            { title: 'Departure', dataIndex: 'departDate', render: day },
            { title: 'Booking', dataIndex: 'ref', render: (v, r: any) => <Link to={`/vouchers/${r._id}`}><b>{v}</b></Link> },
            { title: 'Customer / Agent', render: (_, r: any) => <>{r.contact?.name}<br /><Typography.Text type="secondary" style={{ fontSize: 12 }}>{r.agent?.agencyName ?? r.contact?.mobile}</Typography.Text></> },
            { title: 'Type', dataIndex: 'type', render: (t) => <Tag>{t}</Tag> },
            { title: 'Voucher', render: (_, r: any) => (r.voucher?.no ? <><b>{r.voucher.no}</b><br /><Typography.Text type="secondary" style={{ fontSize: 12 }}>{dayTime(r.voucher.issuedAt)}</Typography.Text></> : <Tag color="gold">{r.voucher ? 'Draft' : 'Not started'}</Tag>) },
            { title: '', render: (_, r: any) => <Link to={`/vouchers/${r._id}`}>{r.voucher?.no ? 'Open' : 'Build voucher'}</Link> },
          ]} />
      </Card>
    </>
  );
}

export function VoucherEdit() {
  const { id } = useParams();
  const { message } = App.useApp();
  const { data, isLoading, reload } = useApi(`/admin/bookings/${id}/voucher`);
  const booking = useApi(`/admin/bookings/${id}`);
  const shirkas = useApi('/admin/catalog/shirkas');
  const reps = useApi('/admin/catalog/representatives');
  const [f] = Form.useForm();
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (data?.voucher) f.setFieldsValue({ ...data.voucher, representatives: (data.voucher.representatives ?? []).map(String) });
  }, [data, f]);
  if (isLoading || !data || !booking.data) return <Skeleton active />;
  const v = data.voucher;
  const p = data.preview;
  const b = booking.data.booking;
  const canIssue = ['confirmed', 'voucher_issued', 'completed'].includes(b.status);
  const save = async (values: any) => {
    await put(`/admin/bookings/${id}/voucher`, values);
    reload();
  };
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try { await fn(); message.success(ok); } catch (e) { message.error((e as Error).message); } finally { setBusy(false); }
  };
  const issue = () => run(async () => {
    await save(f.getFieldsValue());
    await post(`/admin/bookings/${id}/voucher/issue`);
    reload();
    booking.reload();
  }, v.no ? 'Voucher re-issued and sent to the customer' : 'Voucher issued and sent to the customer');
  return (
    <>
      <PageHead
        title={v.no ? `Voucher ${v.no}` : `Voucher for ${p.bookingRef}`}
        sub={<Space><Tag color={v.status === 'draft' ? 'gold' : 'green'}>{v.status === 'draft' ? 'Draft' : v.status === 'reissued' ? `Re-issued (${v.version - 1})` : 'Issued'}</Tag><Link to={`/bookings/${id}`}>Booking {p.bookingRef}</Link><Tag color={BOOKING_STATUS[b.status]?.color}>{BOOKING_STATUS[b.status]?.label}</Tag></Space>}
        extra={<Space wrap>
          <Button icon={<FilePdfOutlined />} onClick={() => run(async () => { await save(f.getFieldsValue()); await openPdf(`/admin/bookings/${id}/voucher.pdf`); }, 'Voucher opened')}>Preview PDF</Button>
          <Button type="primary" icon={<SendOutlined />} loading={busy} disabled={!canIssue || !p.travellers.length} onClick={issue}>{v.no ? 'Re-issue voucher' : 'Issue voucher'}</Button>
        </Space>} />
      {!canIssue && <Alert style={{ marginBottom: 16 }} type="info" showIcon message="The voucher can be issued once the booking is confirmed (advance received)." />}
      {canIssue && !p.travellers.length && <Alert style={{ marginBottom: 16 }} type="warning" showIcon message="Add the travellers (names and passports) on the booking first." />}
      <Form form={f} layout="vertical" onFinish={(vals) => run(() => save(vals), 'Voucher saved')}>
        <Row gutter={[16, 16]}>
          <Col xs={24} xl={14}>
            <Card title="Confirmation numbers">
              <Row gutter={12}>
                <Col xs={24} md={12}><Form.Item name="pnr" label="PNR"><Input placeholder={p.pnr ?? 'Airline PNR'} /></Form.Item></Col>
                <Col xs={24} md={12}><Form.Item name="shirka" label="Shirka (Saudi Umrah company)"><Select allowClear options={(shirkas.data?.items ?? []).map((s: any) => ({ value: s._id, label: s.name }))} /></Form.Item></Col>
              </Row>
              <Form.List name="hotelConfirmations">
                {(fields) => fields.map((fl, i) => {
                  const h = p.hotels.find((x: any) => x.order === f.getFieldValue(['hotelConfirmations', i, 'order'])) ?? p.hotels[i];
                  return (
                    <Card key={fl.key} size="small" style={{ marginBottom: 8, background: '#fafbfc' }}>
                      <Typography.Text strong>{city(h?.city)} · {h?.name}</Typography.Text> <Typography.Text type="secondary">{day(h?.checkIn)} → {day(h?.checkOut)} · {h?.nights}N · {h?.room}</Typography.Text>
                      <Row gutter={12} style={{ marginTop: 8 }}>
                        <Form.Item name={[fl.name, 'order']} hidden><Input /></Form.Item>
                        <Col xs={24} md={12}><Form.Item name={[fl.name, 'confirmationNo']} label="Hotel confirmation no." style={{ marginBottom: 0 }}><Input /></Form.Item></Col>
                        <Col xs={24} md={12}><Form.Item name={[fl.name, 'meals']} label="Meals" style={{ marginBottom: 0 }}><Select allowClear options={['Room only', 'Breakfast', 'Half board', 'Full board'].map((m) => ({ value: m }))} /></Form.Item></Col>
                      </Row>
                    </Card>
                  );
                })}
              </Form.List>
            </Card>
            <Card title="Transport" style={{ marginTop: 16 }} extra={<Typography.Text type="secondary">{b.transport === 'private' ? 'Private vehicle' : b.transport === 'bus' ? 'Visa with bus' : 'Not included'}</Typography.Text>}>
              <Form.List name="transport">
                {(fields, { add, remove }) => (
                  <>
                    {fields.map((fl) => (
                      <Row key={fl.key} gutter={8} align="middle">
                        <Col xs={24} md={7}><Form.Item name={[fl.name, 'route']} label="Route"><Select options={['JED–MAK', 'MAK–MED', 'MED–MAK', 'MAK–JED', 'MED airport–MED hotel', 'MED hotel–MED airport', 'Ziyarat Makkah', 'Ziyarat Madinah'].map((r) => ({ value: r }))} /></Form.Item></Col>
                        <Col xs={12} md={6}><Form.Item name={[fl.name, 'at']} label="Date and time"><Input placeholder="2027-01-05 14:00" /></Form.Item></Col>
                        <Col xs={12} md={5}><Form.Item name={[fl.name, 'vehicle']} label="Vehicle"><Input /></Form.Item></Col>
                        <Col xs={20} md={5}><Form.Item name={[fl.name, 'driver']} label="Driver contact"><Input /></Form.Item></Col>
                        <Col xs={4} md={1}><MinusCircleOutlined onClick={() => remove(fl.name)} aria-label="Remove" /></Col>
                      </Row>
                    ))}
                    <Button icon={<PlusOutlined />} onClick={() => add({})}>Add route</Button>
                  </>
                )}
              </Form.List>
              <Row gutter={12} style={{ marginTop: 12 }}>
                <Col xs={24} md={12}><Form.Item name={['ziyarat', 'makkah']} label="Ziyarat Makkah (date)"><Input /></Form.Item></Col>
                <Col xs={24} md={12}><Form.Item name={['ziyarat', 'madinah']} label="Ziyarat Madinah (date)"><Input /></Form.Item></Col>
              </Row>
            </Card>
          </Col>
          <Col xs={24} xl={10}>
            <Card title="Saudi contacts">
              <Form.Item name="representatives" label="Makkah and Madinah representatives" extra="Add representatives under Visa, transport, extras if the list is empty.">
                <Select mode="multiple" options={(reps.data?.items ?? []).filter((r: any) => r.active !== false).map((r: any) => ({ value: r._id, label: `${r.name} · ${city(r.city)} · ${r.phones.join(', ')}` }))} />
              </Form.Item>
            </Card>
            <Card title="Notes on the voucher" style={{ marginTop: 16 }}>
              <Form.Item name="notes" style={{ marginBottom: 0 }}><Input.TextArea rows={5} /></Form.Item>
            </Card>
            <Card title="What the voucher shows" style={{ marginTop: 16 }}>
              <Descriptions column={1} size="small">
                <Descriptions.Item label="Travellers">{p.travellers.map((t: any) => t.name).join(', ') || '—'}</Descriptions.Item>
                <Descriptions.Item label="Flights">{p.flights.map((x: any) => `${x.flightNo} ${x.from}–${x.to} ${x.depart}`).join(' · ') || '—'}</Descriptions.Item>
                {p.agent && <Descriptions.Item label="Agent">{p.agent.name}</Descriptions.Item>}
                <Descriptions.Item label="Check">{p.verifyUrl}</Descriptions.Item>
              </Descriptions>
            </Card>
            <Button type="primary" htmlType="submit" block size="large" style={{ marginTop: 16 }} loading={busy}>Save voucher</Button>
          </Col>
        </Row>
      </Form>
    </>
  );
}
