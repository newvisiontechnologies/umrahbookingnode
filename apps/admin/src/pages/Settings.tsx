import { useState } from 'react';
import { App, Button, Card, Col, Form, Input, InputNumber, Modal, Row, Select, Space, Switch, Table, Tabs, Tag, Typography } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { useApi } from '../useApi';
import { api, patch, post, put } from '../api';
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
          { key: 'staff', label: 'Staff', children: <Staff /> },
          { key: 'roles', label: 'Roles and permissions', children: <Roles /> },
          { key: 'company', label: 'Company and voucher', children: <Company /> },
          { key: 'notify', label: 'Notifications', children: <Notifications /> },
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

function useRoles() {
  const { data } = useApi('/admin/roles');
  return (data?.roles ?? []).map((r: any) => ({ value: r.key, label: r.name }));
}
function Staff() {
  const { message } = App.useApp();
  const { data, reload } = useApi('/admin/staff');
  const ROLES = useRoles();
  const setRole = async (id: string, body: any) => { try { await patch(`/admin/staff/${id}`, body); message.success('Saved'); reload(); } catch (e) { message.error((e as Error).message); } };
  const [open, setOpen] = useState(false);
  const [f] = Form.useForm();
  const add = async (v: any) => { try { await post('/admin/staff', v); message.success('Staff member added'); setOpen(false); f.resetFields(); reload(); } catch (e) { message.error((e as Error).message); } };
  return (
    <>
      <Button icon={<PlusOutlined />} onClick={() => setOpen(true)} style={{ marginBottom: 12 }}>Add staff</Button>
      <Table size="small" rowKey="_id" dataSource={data?.staff ?? []} pagination={false}
        columns={[
          { title: 'Name', dataIndex: 'name' }, { title: 'Mobile', dataIndex: 'mobile' },
          { title: 'Role', dataIndex: 'role', render: (r, u: any) => <Select size="small" value={r} style={{ width: 160 }} options={ROLES} onChange={(v) => setRole(u._id, { role: v })} /> },
          { title: 'Last login', dataIndex: 'lastLoginAt', render: dayTime },
          { title: 'Login', dataIndex: 'status', render: (v, u: any) => <Switch size="small" checked={v !== 'blocked'} onChange={(c) => setRole(u._id, { status: c ? 'active' : 'blocked' })} /> },
        ]} />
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

const ACCESS = [{ value: 'full', label: 'Full' }, { value: 'view', label: 'View' }, { value: 'none', label: 'No' }];
function Roles() {
  const { message } = App.useApp();
  const { data, reload } = useApi('/admin/roles');
  const [open, setOpen] = useState(false);
  const [f] = Form.useForm();
  if (!data) return null;
  const save = async (key: string, name: string, permissions: any) => { try { await put(`/admin/roles/${key}`, { name, permissions }); message.success('Role saved'); reload(); } catch (e) { message.error((e as Error).message); } };
  return (
    <>
      <Typography.Paragraph type="secondary">Super Admin always keeps full access. Changes apply within 30 seconds.</Typography.Paragraph>
      <Button icon={<PlusOutlined />} onClick={() => setOpen(true)} style={{ marginBottom: 12 }}>New role</Button>
      <Table size="small" rowKey="key" pagination={false} scroll={{ x: 900 }} dataSource={data.areas}
        columns={[
          { title: 'Area', dataIndex: 'label', fixed: 'left', width: 260 },
          ...data.roles.map((r: any) => ({
            title: r.name, key: r.key, width: 110,
            render: (_: unknown, a: any) => <Select size="small" disabled={r.locked} value={r.permissions[a.key] ?? 'none'} options={ACCESS} style={{ width: 90 }} onChange={(v) => save(r.key, r.name, { ...r.permissions, [a.key]: v })} />,
          })),
        ]} />
      <Modal open={open} title="New role" onCancel={() => setOpen(false)} onOk={() => f.submit()} destroyOnHidden>
        <Form form={f} layout="vertical" onFinish={async (v) => { await save(v.key, v.name, {}); setOpen(false); }}>
          <Form.Item name="name" label="Name" rules={[{ required: true }]}><Input placeholder="Visa desk" /></Form.Item>
          <Form.Item name="key" label="Short code" rules={[{ required: true, pattern: /^[a-z][a-z0-9_]{1,30}$/, message: 'Lowercase letters, numbers and _' }]}><Input placeholder="visa_desk" /></Form.Item>
        </Form>
      </Modal>
    </>
  );
}

function Company() {
  const { message } = App.useApp();
  const { data, reload } = useApi('/admin/settings');
  const [f] = Form.useForm();
  if (!data) return null;
  const s = data.settings;
  const save = async (v: any) => {
    try {
      await patch('/admin/settings', { company: v.company, voucherNotes: v.voucherNotes, staffAlerts: { mobiles: (v.alertMobiles ?? '').split(/[,\s]+/).filter(Boolean), emails: (v.alertEmails ?? '').split(/[,\s]+/).filter(Boolean) } });
      message.success('Saved'); reload();
    } catch (e) { message.error((e as Error).message); }
  };
  return (
    <Form form={f} layout="vertical" style={{ maxWidth: 640 }} onFinish={save}
      initialValues={{ company: s.company, voucherNotes: s.voucherNotes, alertMobiles: (s.staffAlerts?.mobiles ?? []).join(', '), alertEmails: (s.staffAlerts?.emails ?? []).join(', ') }}>
      <Form.Item name={['company', 'name']} label="Company name (on vouchers and invoices)"><Input /></Form.Item>
      <Row gutter={12}>
        <Col span={12}><Form.Item name={['company', 'licenceNo']} label="Licence no."><Input /></Form.Item></Col>
        <Col span={12}><Form.Item name={['company', 'ntn']} label="NTN"><Input /></Form.Item></Col>
      </Row>
      <Form.Item name="voucherNotes" label="Notes printed on every voucher" extra="Hotel check-in times and company terms"><Input.TextArea rows={4} /></Form.Item>
      <Form.Item name="alertMobiles" label="Staff alerts by WhatsApp (mobiles)" extra="New bookings, receipts, Hajj forms, vendor changes. Separate with commas."><Input /></Form.Item>
      <Form.Item name="alertEmails" label="Staff alerts by email"><Input /></Form.Item>
      <Button type="primary" htmlType="submit">Save</Button>
    </Form>
  );
}

const CH: Record<string, string> = { whatsapp: 'WhatsApp', sms: 'SMS', email: 'Email', push: 'App push', staff: 'Staff alert' };
function Notifications() {
  const { message } = App.useApp();
  const { data, reload } = useApi('/admin/notification-templates');
  const log = useApi('/admin/notifications');
  const [edit, setEdit] = useState<any>();
  const [f] = Form.useForm();
  if (!data) return null;
  const save = async (v: any) => { try { await put('/admin/notification-templates', { ...v, event: edit.event, channel: edit.channel }); message.success('Template saved'); setEdit(undefined); reload(); } catch (e) { message.error((e as Error).message); } };
  const reset = async () => { try { await api('/admin/notification-templates', { method: 'DELETE', body: JSON.stringify({ event: edit.event, channel: edit.channel }) }); setEdit(undefined); reload(); } catch (e) { message.error((e as Error).message); } };
  return (
    <>
      <Space wrap style={{ marginBottom: 12 }}>
        {Object.entries(data.providers).map(([k, ok]) => <Tag key={k} color={ok ? 'green' : 'default'}>{CH[k]}: {ok ? 'connected' : 'not set up'}</Tag>)}
      </Space>
      <Typography.Paragraph type="secondary">Providers are set up on the server (see the README). Until then messages are kept with status "skipped". Use {'{{ref}}'}, {'{{totalPkr}}'}, {'{{name}}'} and the other fields shown in each default.</Typography.Paragraph>
      <Table size="small" rowKey={(r: any) => `${r.event}-${r.channel}`} pagination={{ pageSize: 15 }} dataSource={data.templates} scroll={{ x: 700 }} onRow={(r: any) => ({ onClick: () => { setEdit(r); f.setFieldsValue(r); }, style: { cursor: 'pointer' } })}
        columns={[
          { title: 'Event', dataIndex: 'event', render: (e) => data.events[e] ?? e },
          { title: 'Channel', dataIndex: 'channel', render: (c) => <Tag>{CH[c]}</Tag> },
          { title: 'Message', dataIndex: 'body', ellipsis: true },
          { title: '', render: (_, r: any) => <>{r.edited && <Tag color="blue">Edited</Tag>}{!r.active && <Tag>Off</Tag>}</> },
        ]} />
      <Typography.Title level={5} style={{ marginTop: 16 }}>Recent messages</Typography.Title>
      <Table size="small" rowKey="_id" dataSource={log.data?.notifications ?? []} pagination={{ pageSize: 10 }} scroll={{ x: 700 }}
        columns={[{ title: 'When', dataIndex: 'createdAt', render: dayTime }, { title: 'Event', dataIndex: 'template', render: (e) => data.events[e] ?? e }, { title: 'Channel', dataIndex: 'channel', render: (c) => CH[c] }, { title: 'To', dataIndex: 'to', render: (t, r: any) => (r.channel === 'push' ? 'App' : t) }, { title: 'Status', dataIndex: 'status', render: (s, r: any) => <Tag color={s === 'sent' ? 'green' : s === 'failed' ? 'red' : s === 'queued' ? 'blue' : 'default'} title={r.error}>{s}</Tag> }]} />
      <Modal open={!!edit} title={`${data.events[edit?.event] ?? ''} · ${CH[edit?.channel] ?? ''}`} onCancel={() => setEdit(undefined)} onOk={() => f.submit()} okText="Save" destroyOnHidden
        footer={(orig) => <Space>{edit?.edited && <Button onClick={reset}>Back to default</Button>}{orig}</Space>}>
        <Form form={f} layout="vertical" onFinish={save}>
          {(edit?.channel === 'email' || edit?.channel === 'push' || edit?.channel === 'staff') && <Form.Item name="subject" label={edit?.channel === 'push' ? 'Title' : 'Subject'}><Input /></Form.Item>}
          <Form.Item name="body" label="Message" rules={[{ required: true, min: 3 }]}><Input.TextArea rows={5} showCount maxLength={edit?.channel === 'sms' ? 300 : 2000} /></Form.Item>
          <Form.Item name="active" label="Send this message" valuePropName="checked"><Switch /></Form.Item>
        </Form>
      </Modal>
    </>
  );
}
