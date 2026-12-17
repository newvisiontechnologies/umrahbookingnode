import { useState } from 'react';
import { App, Button, Card, Col, DatePicker, Divider, Form, Input, InputNumber, Modal, Progress, Row, Select, Space, Table, Tag } from 'antd';
import { MinusCircleOutlined, PlusOutlined } from '@ant-design/icons';
import { useApi } from '../useApi';
import { post } from '../api';
import { PageHead } from '../Layout';
import { dayTime, pkr } from '../format';

const AIRPORT = /^[A-Z]{3}$/;
/** Pakistani airports are UTC+5, Saudi airports UTC+3: times are typed in the airport's local time. */
const SAUDI = new Set(['JED', 'MED', 'RUH', 'DMM', 'TIF', 'TUU', 'AHB', 'GIZ', 'YNB']);
const iso = (d: any, airport: string) => `${d.format('YYYY-MM-DDTHH:mm:00')}${SAUDI.has(airport) ? '+03:00' : '+05:00'}`;

export function Tickets() {
  const { message } = App.useApp();
  const { data, isLoading, reload } = useApi('/admin/catalog/tickets');
  const airlines = useApi('/admin/catalog/airlines');
  const [open, setOpen] = useState(false);
  const [form] = Form.useForm();
  const [newAirline, setNewAirline] = useState(false);

  const save = async (v: any) => {
    try {
      const legs = [...v.out.map((l: any) => ({ ...l, direction: 'out' })), ...v.back.map((l: any) => ({ ...l, direction: 'return' }))].map((l: any) => ({
        direction: l.direction, flightNo: l.flightNo, from: l.from.toUpperCase(), to: l.to.toUpperCase(),
        departAt: iso(l.departAt, l.from.toUpperCase()), arriveAt: iso(l.arriveAt, l.to.toUpperCase()),
      }));
      const fares = (['adult', 'child', 'infant'] as const).map((t) => ({ type: t, costPkr: v.fares[t].cost, price: { customer: v.fares[t].customer, agent: v.fares[t].agent } }));
      await post('/admin/catalog/tickets', { airline: v.airline, groupRef: v.groupRef, pnr: v.pnr, baggage: v.baggage, seatsTotal: v.seatsTotal, holdHours: v.holdHours, legs, fares });
      message.success('Ticket added'); setOpen(false); form.resetFields(); reload();
    } catch (e) { message.error((e as Error).message); }
  };
  const addAirline = async (name: string, code: string) => {
    try { const r = await post('/admin/catalog/airlines', { name, code }); airlines.reload(); form.setFieldValue('airline', r.airline._id); setNewAirline(false); }
    catch (e) { message.error((e as Error).message); }
  };

  const Legs = ({ name, label }: { name: string; label: string }) => (
    <>
      <Divider orientation="left" plain>{label}</Divider>
      <Form.List name={name} initialValue={[{}]}>
        {(fields, { add, remove }) => (
          <>
            {fields.map((f) => (
              <Row key={f.key} gutter={8} align="middle">
                <Col xs={8} md={3}><Form.Item name={[f.name, 'flightNo']} rules={[{ required: true }]}><Input placeholder="SV727" /></Form.Item></Col>
                <Col xs={8} md={3}><Form.Item name={[f.name, 'from']} rules={[{ required: true, pattern: AIRPORT, transform: (s: string) => s?.toUpperCase(), message: '3 letters' }]}><Input placeholder="ISB" maxLength={3} /></Form.Item></Col>
                <Col xs={8} md={3}><Form.Item name={[f.name, 'to']} rules={[{ required: true, pattern: AIRPORT, transform: (s: string) => s?.toUpperCase(), message: '3 letters' }]}><Input placeholder="JED" maxLength={3} /></Form.Item></Col>
                <Col xs={11} md={7}><Form.Item name={[f.name, 'departAt']} rules={[{ required: true }]}><DatePicker showTime={{ format: 'HH:mm' }} format="DD MMM YYYY HH:mm" placeholder="Departure (local)" style={{ width: '100%' }} /></Form.Item></Col>
                <Col xs={11} md={7}><Form.Item name={[f.name, 'arriveAt']} rules={[{ required: true }]}><DatePicker showTime={{ format: 'HH:mm' }} format="DD MMM YYYY HH:mm" placeholder="Arrival (local)" style={{ width: '100%' }} /></Form.Item></Col>
                <Col xs={2} md={1}>{fields.length > 1 && <MinusCircleOutlined onClick={() => remove(f.name)} style={{ marginBottom: 24 }} />}</Col>
              </Row>
            ))}
            <Button size="small" onClick={() => add({})} icon={<PlusOutlined />}>Add a leg (via)</Button>
          </>
        )}
      </Form.List>
    </>
  );

  return (
    <>
      <PageHead title="Group tickets" sub="Seats are held from the moment a customer books" extra={<Button type="primary" icon={<PlusOutlined />} onClick={() => setOpen(true)}>New ticket</Button>} />
      <Card>
        <Table rowKey="_id" loading={isLoading} dataSource={data?.tickets ?? []} scroll={{ x: 800 }}
          columns={[
            { title: 'Sector', dataIndex: 'sector', render: (s, r: any) => <><b>{s}</b><br /><span style={{ fontSize: 12, color: '#6b7280' }}>{r.airline?.name} · {r.groupRef ?? ''}</span></> },
            { title: 'Departure', dataIndex: 'departAt', render: dayTime },
            { title: 'Days', dataIndex: 'durationDays' },
            { title: 'Seats left', render: (_, r: any) => <div style={{ minWidth: 120 }}><Progress size="small" percent={Math.round((r.seatsLeft / r.seatsTotal) * 100)} format={() => `${r.seatsLeft}/${r.seatsTotal}`} /></div> },
            { title: 'Adult fare', render: (_, r: any) => pkr(r.fares?.find((f: any) => f.type === 'adult')?.price?.customer) },
            { title: 'Status', render: (_, r: any) => (r.active ? <Tag color="green">{r.status}</Tag> : <Tag>inactive</Tag>) },
          ]} />
      </Card>
      <Modal open={open} title="New group ticket" width={920} onCancel={() => setOpen(false)} onOk={() => form.submit()} okText="Save ticket" destroyOnClose>
        <Form form={form} layout="vertical" onFinish={save} initialValues={{ holdHours: 2, fares: { infant: { customer: 30000, agent: 30000 } } }}>
          <Row gutter={12}>
            <Col xs={24} md={8}>
              <Form.Item name="airline" label="Airline" rules={[{ required: true }]}>
                <Select showSearch optionFilterProp="label" options={(airlines.data?.airlines ?? []).filter((a: any) => a.active).map((a: any) => ({ value: a._id, label: `${a.name} (${a.code})` }))}
                  dropdownRender={(menu) => <>{menu}<Divider style={{ margin: '4px 0' }} /><Button type="link" icon={<PlusOutlined />} onClick={() => setNewAirline(true)}>Add airline</Button></>} />
              </Form.Item>
            </Col>
            <Col xs={12} md={4}><Form.Item name="groupRef" label="Group ref"><Input /></Form.Item></Col>
            <Col xs={12} md={4}><Form.Item name="pnr" label="PNR"><Input /></Form.Item></Col>
            <Col xs={8} md={3}><Form.Item name="seatsTotal" label="Seats" rules={[{ required: true }]}><InputNumber min={1} style={{ width: '100%' }} /></Form.Item></Col>
            <Col xs={8} md={2}><Form.Item name="holdHours" label="Hold (h)"><InputNumber min={2} style={{ width: '100%' }} /></Form.Item></Col>
            <Col xs={8} md={3}><Form.Item name="baggage" label="Baggage"><Input placeholder="2 × 23 kg" /></Form.Item></Col>
          </Row>
          <Legs name="out" label="Outbound legs" />
          <Legs name="back" label="Return legs" />
          <Divider orientation="left" plain>Fares (PKR per person)</Divider>
          {(['adult', 'child', 'infant'] as const).map((t) => (
            <Row key={t} gutter={8}>
              <Col xs={24} md={3} style={{ paddingTop: 6, textTransform: 'capitalize' }}><b>{t}</b></Col>
              <Col xs={8} md={7}><Form.Item name={['fares', t, 'cost']}><InputNumber min={0} addonBefore="Cost" style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={8} md={7}><Form.Item name={['fares', t, 'customer']} rules={[{ required: true }]}><InputNumber min={0} addonBefore="Customer" style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={8} md={7}><Form.Item name={['fares', t, 'agent']} rules={[{ required: true }]}><InputNumber min={0} addonBefore="Agent" style={{ width: '100%' }} /></Form.Item></Col>
            </Row>
          ))}
        </Form>
      </Modal>
      <AirlineModal open={newAirline} onCancel={() => setNewAirline(false)} onSave={addAirline} />
    </>
  );
}

function AirlineModal({ open, onCancel, onSave }: { open: boolean; onCancel: () => void; onSave: (n: string, c: string) => void }) {
  const [f] = Form.useForm();
  return (
    <Modal open={open} title="Add airline" onCancel={onCancel} onOk={() => f.submit()} destroyOnClose>
      <Form form={f} layout="vertical" onFinish={(v) => onSave(v.name, v.code)}>
        <Space><Form.Item name="name" label="Name" rules={[{ required: true }]}><Input /></Form.Item><Form.Item name="code" label="Code" rules={[{ required: true, min: 2, max: 3 }]}><Input maxLength={3} /></Form.Item></Space>
      </Form>
    </Modal>
  );
}
