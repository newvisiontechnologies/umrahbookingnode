import { useState } from 'react';
import { App, Button, Card, Col, Form, Input, InputNumber, Modal, Row, Select, Space, Switch, Table, Tabs, Tag, Typography } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { useApi } from '../useApi';
import { patch, post, put } from '../api';
import { PageHead } from '../Layout';
import { dayTime, pkr, sar } from '../format';

const ROUTES = ['JED-MAK', 'MAK-MED', 'MED-MAK', 'MAK-JED', 'MEDAIR-MEDHOTEL', 'MEDHOTEL-MEDAIR', 'ZIYARAT-MAK', 'ZIYARAT-MED'];

export function Services() {
  return (
    <>
      <PageHead title="Visa, transport and extras" sub="Customer and agent prices for everything added to a package" />
      <Card styles={{ body: { paddingTop: 0 } }}><Tabs items={[{ key: 'visa', label: 'Visa', children: <Visa /> }, { key: 'transport', label: 'Transport', children: <Vehicles /> }, { key: 'extras', label: 'Extras', children: <Extras /> }]} /></Card>
    </>
  );
}

function Visa() {
  const { message } = App.useApp();
  const { data, reload } = useApi('/admin/catalog/visa-prices');
  const rows = ['with_bus', 'without_bus'].flatMap((visaType) => ['adult', 'child', 'infant'].map((passengerType) => {
    const r = (data?.visaPrices ?? []).find((v: any) => v.visaType === visaType && v.passengerType === passengerType && !v.vendor);
    return { key: `${visaType}-${passengerType}`, visaType, passengerType, currency: r?.currency ?? 'SAR', customer: r?.price?.customer, agent: r?.price?.agent };
  }));
  const save = async (r: any, field: string, value: any) => {
    const next = { ...r, [field]: value };
    if (next.customer == null || next.agent == null) return;
    try { await put('/admin/catalog/visa-prices', { visaType: r.visaType, passengerType: r.passengerType, currency: next.currency, price: { customer: next.customer, agent: next.agent } }); message.success('Visa price saved · packages re-priced'); reload(); }
    catch (e) { message.error((e as Error).message); }
  };
  return (
    <Table size="small" pagination={false} dataSource={rows} scroll={{ x: 600 }}
      columns={[
        { title: 'Visa', dataIndex: 'visaType', render: (v) => (v === 'with_bus' ? 'With bus' : 'Without bus') },
        { title: 'Passenger', dataIndex: 'passengerType' },
        { title: 'Currency', dataIndex: 'currency', render: (v, r) => <Select size="small" value={v} onChange={(nv) => save(r, 'currency', nv)} options={[{ value: 'SAR' }, { value: 'PKR' }]} /> },
        { title: 'Customer', dataIndex: 'customer', render: (v, r) => <InputNumber size="small" min={0} defaultValue={v} onBlur={(e) => save(r, 'customer', Number(e.target.value))} /> },
        { title: 'Agent', dataIndex: 'agent', render: (v, r) => <InputNumber size="small" min={0} defaultValue={v} onBlur={(e) => save(r, 'agent', Number(e.target.value))} /> },
      ]} />
  );
}

function Vehicles() {
  const { message } = App.useApp();
  const { data, reload } = useApi('/admin/catalog/vehicles');
  const [edit, setEdit] = useState<any>();
  const [f] = Form.useForm();
  const save = async (v: any) => {
    const body = { name: v.name, seats: v.seats, active: v.active ?? true, rates: ROUTES.filter((r) => v.rates?.[r]?.customer != null).map((route) => ({ route, priceSar: { customer: v.rates[route].customer, agent: v.rates[route].agent ?? v.rates[route].customer } })) };
    try { edit?._id ? await patch(`/admin/catalog/vehicles/${edit._id}`, body) : await post('/admin/catalog/vehicles', body); message.success('Vehicle saved'); setEdit(undefined); reload(); }
    catch (e) { message.error((e as Error).message); }
  };
  const open = (v: any) => { setEdit(v); f.setFieldsValue(v._id ? { ...v, rates: Object.fromEntries(v.rates.map((r: any) => [r.route, r.priceSar])) } : { active: true }); };
  return (
    <>
      <Button icon={<PlusOutlined />} onClick={() => open({})} style={{ marginBottom: 12 }}>Add vehicle</Button>
      <Table size="small" rowKey="_id" dataSource={data?.items ?? []} pagination={false} onRow={(r) => ({ onClick: () => open(r), style: { cursor: 'pointer' } })}
        columns={[{ title: 'Vehicle', dataIndex: 'name' }, { title: 'Seats', dataIndex: 'seats' }, { title: 'Routes priced', render: (_, r: any) => r.rates?.length }, { title: '', dataIndex: 'active', render: (a) => (a ? <Tag color="green">On</Tag> : <Tag>Off</Tag>) }]} />
      <Modal open={!!edit} title={edit?._id ? edit.name : 'Add vehicle'} width={640} onCancel={() => setEdit(undefined)} onOk={() => f.submit()} destroyOnClose>
        <Form form={f} layout="vertical" onFinish={save}>
          <Space><Form.Item name="name" label="Vehicle" rules={[{ required: true }]}><Input placeholder="GMC" /></Form.Item><Form.Item name="seats" label="Seats" rules={[{ required: true }]}><InputNumber min={1} /></Form.Item><Form.Item name="active" label="On" valuePropName="checked"><Switch /></Form.Item></Space>
          <Typography.Text strong>Rate per vehicle (SAR)</Typography.Text>
          {ROUTES.map((r) => <Row key={r} gutter={8} style={{ marginTop: 6 }}><Col span={8} style={{ paddingTop: 4 }}>{r}</Col><Col span={8}><Form.Item noStyle name={['rates', r, 'customer']}><InputNumber min={0} placeholder="Customer" style={{ width: '100%' }} /></Form.Item></Col><Col span={8}><Form.Item noStyle name={['rates', r, 'agent']}><InputNumber min={0} placeholder="Agent" style={{ width: '100%' }} /></Form.Item></Col></Row>)}
        </Form>
      </Modal>
    </>
  );
}

function Extras() {
  const { message } = App.useApp();
  const { data, reload } = useApi('/admin/catalog/extras');
  const [f] = Form.useForm();
  const add = async (v: any) => { try { await post('/admin/catalog/extras', { name: v.name, currency: v.currency, price: { customer: v.customer, agent: v.agent } }); f.resetFields(); reload(); } catch (e) { message.error((e as Error).message); } };
  const toggle = async (r: any, field: string, val: boolean) => { try { await patch(`/admin/catalog/extras/${r._id}`, { [field]: val }); reload(); } catch (e) { message.error((e as Error).message); } };
  return (
    <>
      <Form form={f} layout="inline" onFinish={add} style={{ marginBottom: 12, rowGap: 8 }} initialValues={{ currency: 'SAR' }}>
        <Form.Item name="name" rules={[{ required: true }]}><Input placeholder="Meals, Saudi SIM" /></Form.Item>
        <Form.Item name="currency"><Select style={{ width: 80 }} options={[{ value: 'SAR' }, { value: 'PKR' }]} /></Form.Item>
        <Form.Item name="customer" rules={[{ required: true }]}><InputNumber min={0} placeholder="Customer" /></Form.Item>
        <Form.Item name="agent" rules={[{ required: true }]}><InputNumber min={0} placeholder="Agent" /></Form.Item>
        <Button htmlType="submit" icon={<PlusOutlined />}>Add</Button>
      </Form>
      <Table size="small" rowKey="_id" dataSource={data?.items ?? []} pagination={false}
        columns={[
          { title: 'Extra', dataIndex: 'name' },
          { title: 'Customer', render: (_, r: any) => (r.currency === 'PKR' ? pkr(r.price.customer) : sar(r.price.customer)) },
          { title: 'Agent', render: (_, r: any) => (r.currency === 'PKR' ? pkr(r.price.agent) : sar(r.price.agent)) },
          { title: 'Packages', dataIndex: 'forPackages', render: (v, r) => <Switch size="small" checked={v} onChange={(c) => toggle(r, 'forPackages', c)} /> },
          { title: 'Calculator', dataIndex: 'forCalculator', render: (v, r) => <Switch size="small" checked={v} onChange={(c) => toggle(r, 'forCalculator', c)} /> },
          { title: 'On', dataIndex: 'active', render: (v, r) => <Switch size="small" checked={v} onChange={(c) => toggle(r, 'active', c)} /> },
        ]} />
    </>
  );
}

export function Settings() {
  return (
    <>
      <PageHead title="Settings" />
      <Card styles={{ body: { paddingTop: 0 } }}>
        <Tabs items={[
          { key: 'rate', label: 'SAR rate and rules', children: <Rules /> },
          { key: 'banks', label: 'Bank accounts', children: <Banks /> },
          { key: 'staff', label: 'Staff and roles', children: <Staff /> },
          { key: 'log', label: 'Activity log', children: <Activity /> },
        ]} />
      </Card>
    </>
  );
}

function Rules() {
  const { message } = App.useApp();
  const { data, reload } = useApi('/admin/settings');
  const [f] = Form.useForm();
  if (!data) return null;
  const save = async (v: any) => { try { const r = await patch('/admin/settings', v); message.success(`Saved${r.packagesRefreshed ? ` · ${r.packagesRefreshed} packages re-priced` : ''}`); reload(); } catch (e) { message.error((e as Error).message); } };
  return (
    <Row gutter={24}>
      <Col xs={24} lg={12}>
        <Form form={f} layout="vertical" initialValues={data.settings} onFinish={save}>
          <Form.Item name="sarToPkr" label="1 SAR = PKR" extra="Changing it re-prices every package at once. Bookings already made keep their rate."><InputNumber min={1} step={0.25} style={{ width: 200 }} size="large" /></Form.Item>
          <Row gutter={12}>
            <Col span={12}><Form.Item name="roundingPkr" label="Round PKR totals up to"><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
            <Col span={12}><Form.Item name="maxSeatHoldHours" label="Max seat hold (hours)"><InputNumber min={2} style={{ width: '100%' }} /></Form.Item></Col>
            <Col span={12}><Form.Item name="minAdvancePercent" label="Minimum advance %"><InputNumber min={0} max={100} style={{ width: '100%' }} /></Form.Item></Col>
            <Col span={12}><Form.Item name="balanceDueDaysBeforeDeparture" label="Balance due (days before departure)"><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
          </Row>
          <Typography.Text strong>Contact details on the website</Typography.Text>
          <Row gutter={12} style={{ marginTop: 8 }}>
            {['phone', 'whatsapp', 'email', 'address', 'officeHours'].map((k) => <Col key={k} span={12}><Form.Item name={['contact', k]} label={k}><Input /></Form.Item></Col>)}
          </Row>
          <Button type="primary" htmlType="submit">Save settings</Button>
        </Form>
      </Col>
      <Col xs={24} lg={12}>
        <Typography.Text strong>SAR rate history</Typography.Text>
        <Table size="small" rowKey="_id" style={{ marginTop: 8 }} pagination={{ pageSize: 8 }} dataSource={data.rateHistory} columns={[{ title: 'Rate', dataIndex: 'rate' }, { title: 'When', dataIndex: 'at', render: dayTime }]} />
      </Col>
    </Row>
  );
}

function Banks() {
  const { message } = App.useApp();
  const { data, reload } = useApi('/admin/bank-accounts');
  const [f] = Form.useForm();
  const add = async (v: any) => { try { await post('/admin/bank-accounts', v); f.resetFields(); reload(); } catch (e) { message.error((e as Error).message); } };
  const toggle = async (id: string, active: boolean) => { try { await patch(`/admin/bank-accounts/${id}`, { active }); reload(); } catch (e) { message.error((e as Error).message); } };
  return (
    <>
      <Form form={f} layout="inline" onFinish={add} style={{ marginBottom: 12, rowGap: 8 }}>
        <Form.Item name="bankName" rules={[{ required: true }]}><Input placeholder="Bank" /></Form.Item>
        <Form.Item name="accountTitle" rules={[{ required: true }]}><Input placeholder="Account title" /></Form.Item>
        <Form.Item name="accountNo" rules={[{ required: true }]}><Input placeholder="Account no." /></Form.Item>
        <Form.Item name="iban"><Input placeholder="IBAN" /></Form.Item>
        <Form.Item name="branch"><Input placeholder="Branch" /></Form.Item>
        <Button htmlType="submit" icon={<PlusOutlined />}>Add</Button>
      </Form>
      <Table size="small" rowKey="_id" dataSource={data?.bankAccounts ?? []} pagination={false} scroll={{ x: 600 }}
        columns={[{ title: 'Bank', dataIndex: 'bankName' }, { title: 'Title', dataIndex: 'accountTitle' }, { title: 'Account', dataIndex: 'accountNo' }, { title: 'IBAN', dataIndex: 'iban' }, { title: 'Shown', dataIndex: 'active', render: (v, r: any) => <Switch size="small" checked={v} onChange={(c) => toggle(r._id, c)} /> }]} />
    </>
  );
}

const ROLES = [{ value: 'super_admin', label: 'Super Admin' }, { value: 'sales', label: 'Sales' }, { value: 'accounts', label: 'Accounts' }, { value: 'operations', label: 'Operations' }, { value: 'content', label: 'Content' }];
function Staff() {
  const { message } = App.useApp();
  const { data, reload } = useApi('/admin/staff');
  const [open, setOpen] = useState(false);
  const [f] = Form.useForm();
  const add = async (v: any) => { try { await post('/admin/staff', v); message.success('Staff member added'); setOpen(false); f.resetFields(); reload(); } catch (e) { message.error((e as Error).message); } };
  return (
    <>
      <Button icon={<PlusOutlined />} onClick={() => setOpen(true)} style={{ marginBottom: 12 }}>Add staff</Button>
      <Table size="small" rowKey="_id" dataSource={data?.staff ?? []} pagination={false}
        columns={[{ title: 'Name', dataIndex: 'name' }, { title: 'Mobile', dataIndex: 'mobile' }, { title: 'Role', dataIndex: 'role', render: (r) => <Tag color="blue">{ROLES.find((x) => x.value === r)?.label}</Tag> }, { title: 'Last login', dataIndex: 'lastLoginAt', render: dayTime }]} />
      <Modal open={open} title="Add staff member" onCancel={() => setOpen(false)} onOk={() => f.submit()} destroyOnClose>
        <Form form={f} layout="vertical" onFinish={add}>
          <Form.Item name="name" label="Name" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="mobile" label="Mobile (login)" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="email" label="Email"><Input /></Form.Item>
          <Form.Item name="role" label="Role" rules={[{ required: true }]}><Select options={ROLES} /></Form.Item>
          <Form.Item name="password" label="Password (10+ characters)" rules={[{ required: true, min: 10 }]}><Input.Password /></Form.Item>
        </Form>
      </Modal>
    </>
  );
}

function Activity() {
  const { data, isLoading } = useApi('/admin/activity');
  return (
    <Table size="small" rowKey="_id" loading={isLoading} dataSource={data?.activity ?? []} scroll={{ x: 600 }}
      columns={[{ title: 'When', dataIndex: 'at', render: dayTime }, { title: 'Staff', render: (_, r: any) => r.staff?.name ?? 'System' }, { title: 'Action', dataIndex: 'action' }, { title: 'Record', dataIndex: 'record' }]} />
  );
}
