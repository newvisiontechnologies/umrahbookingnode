import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { App, Button, Card, Col, DatePicker, Divider, Form, Input, InputNumber, Modal, Popconfirm, Rate, Row, Select, Skeleton, Space, Switch, Table, Tag, Typography } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { occupancyBreakdown } from '@umrah/shared';
import { useApi } from '../useApi';
import { api, patch, post } from '../api';
import { PageHead } from '../Layout';
import { city, day, sar } from '../format';

export function HotelList() {
  const [c, setC] = useState<string>();
  const { data, isLoading } = useApi(`/admin/catalog/hotels${c ? `?city=${c}` : ''}`);
  return (
    <>
      <PageHead title="Hotels" sub="Makkah and Madinah hotels, rates by season" extra={<Space><Select allowClear placeholder="City" style={{ width: 140 }} value={c} onChange={setC} options={[{ value: 'makkah', label: 'Makkah' }, { value: 'madinah', label: 'Madinah' }]} /><Link to="/hotels/new"><Button type="primary" icon={<PlusOutlined />}>Add hotel</Button></Link></Space>} />
      <Card>
        <Table rowKey="_id" loading={isLoading} dataSource={data?.hotels ?? []} scroll={{ x: 700 }}
          columns={[
            { title: 'Hotel', dataIndex: 'name', render: (v, r: any) => <Link to={`/hotels/${r._id}`}><b>{v}</b></Link> },
            { title: 'City', dataIndex: 'city', render: city },
            { title: 'Stars', dataIndex: 'stars', render: (s) => (s ? <Rate disabled count={s} defaultValue={s} style={{ fontSize: 12 }} /> : 'Economy') },
            { title: 'From Haram', render: (_, r: any) => (r.shuttle ? 'Shuttle' : `${r.distanceM ?? '—'} m`) },
            { title: 'Sharing', render: (_, r: any) => (r.occupancies?.some((o: any) => o.sharing && o.active !== false) ? <Tag color="green">On</Tag> : <Tag>Off</Tag>) },
            { title: 'Website', dataIndex: 'showOnWebsite', render: (v) => (v ? <Tag color="green">Shown</Tag> : <Tag>Hidden</Tag>) },
          ]} />
      </Card>
    </>
  );
}

function Breakdown({ full, occupancies }: { full?: number; occupancies: any[] }) {
  if (!full) return null;
  return (
    <Row gutter={8} style={{ marginTop: 8 }}>
      {occupancyBreakdown(full, occupancies).map((r) => (
        <Col key={r.label} xs={12} sm={6}><div className="ub-rate-card"><Typography.Text type="secondary" style={{ fontSize: 12 }}>{r.label} · {r.calculation}</Typography.Text><b>{sar(r.perPersonSar)}</b></div></Col>
      ))}
    </Row>
  );
}

export function HotelEdit() {
  const { id } = useParams();
  const isNew = id === 'new';
  const nav = useNavigate();
  const { message } = App.useApp();
  const { data, isLoading, reload } = useApi(isNew ? null : `/admin/catalog/hotels/${id}`);
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);
  const [rateOpen, setRateOpen] = useState(false);
  const [rateForm] = Form.useForm();
  const customerFull = Form.useWatch(['fullRoomSar', 'customer'], rateForm);
  const agentFull = Form.useWatch(['fullRoomSar', 'agent'], rateForm);
  const occupancies = Form.useWatch('occupancies', form) ?? data?.hotel?.occupancies ?? [];

  if (!isNew && (isLoading || !data)) return <Skeleton active />;
  const h = data?.hotel;
  const save = async (v: any) => {
    setSaving(true);
    try {
      if (isNew) { const r = await post('/admin/catalog/hotels', v); message.success('Hotel added'); nav(`/hotels/${r.hotel._id}`); }
      else { await patch(`/admin/catalog/hotels/${id}`, v); message.success('Saved'); reload(); }
    } catch (e) { message.error((e as Error).message); } finally { setSaving(false); }
  };
  const addRate = async (v: any) => {
    try {
      await post(`/admin/catalog/hotels/${id}/rates`, { from: v.dates[0].format('YYYY-MM-DD'), to: v.dates[1].format('YYYY-MM-DD'), fullRoomSar: v.fullRoomSar });
      message.success('Season rate added · packages re-priced'); setRateOpen(false); rateForm.resetFields(); reload();
    } catch (e) { message.error((e as Error).message); }
  };
  const delRate = async (rid: string) => { try { await api(`/admin/catalog/rates/${rid}`, { method: 'DELETE' }); message.success('Rate removed'); reload(); } catch (e) { message.error((e as Error).message); } };

  return (
    <>
      <PageHead title={isNew ? 'Add hotel' : h.name} sub={isNew ? undefined : `${city(h.city)} · /hotels/${h.city}/${h.slug}`} />
      <Row gutter={[16, 16]}>
        <Col xs={24} xl={14}>
          <Card title="Hotel details">
            <Form form={form} layout="vertical" initialValues={h ?? { city: 'makkah', stars: 3, showOnWebsite: true, occupancies: [{ label: '5 Sharing', persons: 5, sharing: true, active: true }, { label: 'Quad', persons: 4, active: true }, { label: 'Triple', persons: 3, active: true }, { label: 'Double', persons: 2, active: true }] }} onFinish={save}>
              <Row gutter={12}>
                <Col xs={24} md={12}><Form.Item name="name" label="Hotel name" rules={[{ required: true }]}><Input /></Form.Item></Col>
                <Col xs={12} md={6}><Form.Item name="city" label="City" rules={[{ required: true }]}><Select options={[{ value: 'makkah', label: 'Makkah' }, { value: 'madinah', label: 'Madinah' }]} /></Form.Item></Col>
                <Col xs={12} md={6}><Form.Item name="stars" label="Stars (0 = Economy)"><InputNumber min={0} max={5} style={{ width: '100%' }} /></Form.Item></Col>
                <Col xs={12} md={8}><Form.Item name="distanceM" label="Distance from Haram (m)"><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
                <Col xs={12} md={4}><Form.Item name="shuttle" label="Shuttle" valuePropName="checked"><Switch /></Form.Item></Col>
                <Col xs={12} md={6}><Form.Item name="showOnWebsite" label="Show on website" valuePropName="checked"><Switch /></Form.Item></Col>
                <Col xs={24}><Form.Item name="address" label="Address"><Input /></Form.Item></Col>
                <Col xs={24}><Form.Item name="shortDescription" label="Short description"><Input maxLength={200} showCount /></Form.Item></Col>
                <Col xs={24}><Form.Item name="description" label="Full description"><Input.TextArea rows={5} /></Form.Item></Col>
                <Col xs={24}><Form.Item name="facilities" label="Facilities"><Select mode="tags" placeholder="Wi-Fi, Breakfast, Lift, Haram view" /></Form.Item></Col>
              </Row>
              <Divider orientation="left" plain>Room types (occupancy options)</Divider>
              <Form.List name="occupancies">
                {(fields, { add, remove }) => (
                  <>
                    {fields.map((f) => (
                      <Space key={f.key} align="baseline" wrap>
                        <Form.Item name={[f.name, 'label']} rules={[{ required: true }]}><Input placeholder="Label" style={{ width: 120 }} /></Form.Item>
                        <Form.Item name={[f.name, 'persons']} rules={[{ required: true }]}><InputNumber min={1} max={10} addonAfter="persons" style={{ width: 140 }} /></Form.Item>
                        <Form.Item name={[f.name, 'sharing']} valuePropName="checked"><Switch checkedChildren="Sharing" unCheckedChildren="Full room" /></Form.Item>
                        <Form.Item name={[f.name, 'active']} valuePropName="checked"><Switch checkedChildren="On" unCheckedChildren="Off" /></Form.Item>
                        <Button type="link" danger onClick={() => remove(f.name)}>Remove</Button>
                      </Space>
                    ))}
                    <Button onClick={() => add({ label: '', persons: 6, sharing: true, active: true })} icon={<PlusOutlined />}>Add room type</Button>
                  </>
                )}
              </Form.List>
              <Divider orientation="left" plain>SEO</Divider>
              <Row gutter={12}>
                <Col xs={24} md={12}><Form.Item name="slug" label="URL slug"><Input addonBefore="/hotels/…/" /></Form.Item></Col>
                <Col xs={24} md={12}><Form.Item name={['seo', 'focusKeyword']} label="Focus keyword"><Input /></Form.Item></Col>
                <Col xs={24}><Form.Item name={['seo', 'metaTitle']} label="Meta title"><Input maxLength={70} showCount /></Form.Item></Col>
                <Col xs={24}><Form.Item name={['seo', 'metaDescription']} label="Meta description"><Input.TextArea maxLength={170} showCount rows={2} /></Form.Item></Col>
              </Row>
              <Button type="primary" htmlType="submit" loading={saving}>{isNew ? 'Add hotel' : 'Save changes'}</Button>
            </Form>
          </Card>
        </Col>
        {!isNew && (
          <Col xs={24} xl={10}>
            <Card title="Season rates (full room per night, SAR)" extra={<Button type="primary" size="small" icon={<PlusOutlined />} onClick={() => setRateOpen(true)}>Add season</Button>}>
              <Typography.Paragraph type="secondary" style={{ fontSize: 13 }}>Only the full room price is entered. Every per-person rate is calculated, never typed.</Typography.Paragraph>
              {data.rates.map((r: any) => (
                <Card key={r._id} size="small" style={{ marginBottom: 12 }} title={`${day(r.from)} → ${day(r.to)}`}
                  extra={<Space>{r.status !== 'published' && <Tag color="gold">{r.status.replace('_', ' ')}</Tag>}<Popconfirm title="Remove this season rate?" onConfirm={() => delRate(r._id)}><Button size="small" type="link" danger>Remove</Button></Popconfirm></Space>}>
                  <Space wrap size="large">
                    <span>Customer: <b>{sar(r.fullRoomSar?.customer)}</b></span>
                    <span>Agent: <b>{sar(r.fullRoomSar?.agent)}</b></span>
                    {r.costSar != null && <span>Vendor cost: {sar(r.costSar)}</span>}
                  </Space>
                  <Breakdown full={r.fullRoomSar?.customer} occupancies={h.occupancies} />
                </Card>
              ))}
              {!data.rates.length && <Typography.Text type="secondary">No rates yet. Packages using this hotel cannot be published until every night has a rate.</Typography.Text>}
            </Card>
          </Col>
        )}
      </Row>
      <Modal open={rateOpen} title="Add season rate" onCancel={() => setRateOpen(false)} onOk={() => rateForm.submit()} okText="Add" width={640}>
        <Form form={rateForm} layout="vertical" onFinish={addRate}>
          <Form.Item name="dates" label="From – to" rules={[{ required: true }]}><DatePicker.RangePicker style={{ width: '100%' }} disabledDate={(d) => d < dayjs().subtract(1, 'day')} /></Form.Item>
          <Row gutter={12}>
            <Col span={12}><Form.Item name={['fullRoomSar', 'customer']} label="Full room rate · customers (SAR)" rules={[{ required: true }]}><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
            <Col span={12}><Form.Item name={['fullRoomSar', 'agent']} label="Full room rate · agents (SAR)" rules={[{ required: true }]}><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
          </Row>
          <Typography.Text strong>Customers per person per night</Typography.Text>
          <Breakdown full={customerFull} occupancies={occupancies} />
          {agentFull ? <><Typography.Text strong style={{ display: 'block', marginTop: 12 }}>Agents per person per night</Typography.Text><Breakdown full={agentFull} occupancies={occupancies} /></> : null}
        </Form>
      </Modal>
    </>
  );
}
