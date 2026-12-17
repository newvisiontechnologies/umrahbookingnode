import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Alert, App, Badge, Button, Card, Col, Divider, Form, Input, InputNumber, Row, Select, Skeleton, Space, Statistic, Table, Tag, Typography } from 'antd';
import { MinusCircleOutlined, PlusOutlined } from '@ant-design/icons';
import { useApi } from '../useApi';
import { patch, post } from '../api';
import { PageHead } from '../Layout';
import { city, day, pkr } from '../format';

const STATUS: Record<string, string> = { draft: 'gold', published: 'green', hidden: 'default' };

export function PackageList() {
  const { data, isLoading } = useApi('/admin/packages');
  return (
    <>
      <PageHead title="Umrah packages" sub="Prices are calculated automatically from ticket, hotels, visa and the SAR rate" extra={<Link to="/packages/new"><Button type="primary" icon={<PlusOutlined />}>Create package</Button></Link>} />
      <Card>
        <Table rowKey="_id" loading={isLoading} dataSource={data?.packages ?? []} scroll={{ x: 800 }}
          columns={[
            { title: 'Package', dataIndex: 'title', render: (v, r: any) => <Link to={`/packages/${r._id}`}><b>{v}</b></Link> },
            { title: 'From', dataIndex: 'departureCity' },
            { title: 'Departure', dataIndex: 'departDate', render: day },
            { title: 'Days', dataIndex: 'durationDays' },
            { title: 'Hotels', render: (_, r: any) => r.stays?.map((s: any) => `${city(s.city)} ${s.nights}N`).join(' → ') },
            { title: 'Sharing / Double', render: (_, r: any) => r.prices?.customer?.length ? `${pkr(r.prices.customer[0].pricePkr)} / ${pkr(r.prices.customer[3].pricePkr)}` : '—' },
            { title: 'Status', dataIndex: 'status', render: (s, r: any) => <Space><Tag color={STATUS[s]}>{s}</Tag>{r.prices?.missingDates?.length ? <Tag color="red">rates missing</Tag> : null}</Space> },
          ]} />
      </Card>
    </>
  );
}

export function PackageEdit() {
  const { id } = useParams();
  const isNew = id === 'new';
  const nav = useNavigate();
  const { message } = App.useApp();
  const { data, isLoading, reload } = useApi(isNew ? null : `/admin/packages/${id}`);
  const tickets = useApi('/admin/catalog/tickets');
  const hotels = useApi('/admin/catalog/hotels');
  const [form] = Form.useForm();
  const [preview, setPreview] = useState<any>();
  const [previewErr, setPreviewErr] = useState<string>();
  const ticket = Form.useWatch('ticket', form);
  const stays = Form.useWatch('stays', form);
  const visaType = Form.useWatch('visaType', form);

  useEffect(() => {
    if (!ticket || !stays?.length || stays.some((s: any) => !s?.hotel || !s?.nights || !s?.city)) { setPreview(undefined); return; }
    const t = setTimeout(() => {
      post('/admin/packages/preview', { ticket, stays, visaType: visaType ?? 'with_bus' })
        .then((r) => { setPreview(r); setPreviewErr(undefined); })
        .catch((e) => setPreviewErr(e.message));
    }, 300);
    return () => clearTimeout(t);
  }, [ticket, JSON.stringify(stays), visaType]);

  if (!isNew && (isLoading || !data)) return <Skeleton active />;
  const p = data?.package;
  const initial = p ? { ...p, ticket: p.ticket, stays: p.stays.map((s: any) => ({ city: s.city, hotel: s.hotel?._id ?? s.hotel, nights: s.nights })) } : { category: '3-star', visaType: 'with_bus', stays: [{ city: 'makkah' }, { city: 'madinah' }] };

  const save = async (v: any, publish?: boolean) => {
    try {
      const r = isNew ? await post('/admin/packages', v) : await patch(`/admin/packages/${id}`, v);
      const pid = r.package._id;
      if (publish) await post(`/admin/packages/${pid}/status`, { status: 'published' });
      message.success(publish ? 'Package published' : 'Saved as draft');
      if (isNew) nav(`/packages/${pid}`); else reload();
    } catch (e) { message.error((e as Error).message); }
  };
  const setStatus = async (status: string) => { try { await post(`/admin/packages/${id}/status`, { status }); message.success(`Package ${status}`); reload(); } catch (e) { message.error((e as Error).message); } };

  const remaining = preview?.remainingNights;
  const canPublish = preview && remaining === 0 && !preview.errors?.length && !preview.missingDates?.length;
  const cards = preview?.prices;

  return (
    <>
      <PageHead title={isNew ? 'Create package' : p.title} sub={!isNew && <Tag color={STATUS[p.status]}>{p.status}</Tag>}
        extra={!isNew && <Space>{p.status === 'published' ? <Button onClick={() => setStatus('hidden')}>Hide</Button> : null}{p.status === 'hidden' ? <Button onClick={() => setStatus('draft')}>Unhide as draft</Button> : null}</Space>} />
      <Form form={form} layout="vertical" initialValues={initial} onFinish={(v) => save(v)}>
        <Row gutter={[16, 16]}>
          <Col xs={24} xl={14}>
            <Card title="1. Package">
              <Row gutter={12}>
                <Col xs={24}><Form.Item name="title" label="Package name" rules={[{ required: true, min: 3 }]}><Input placeholder="21 Days 3 Star Umrah from Islamabad" /></Form.Item></Col>
                <Col xs={12}><Form.Item name="category" label="Category"><Select options={['economy', '3-star', '4-star', '5-star'].map((c) => ({ value: c, label: c }))} /></Form.Item></Col>
                <Col xs={12}><Form.Item name="visaType" label="Visa type"><Select options={[{ value: 'with_bus', label: 'Visa with bus' }, { value: 'without_bus', label: 'Visa without bus' }]} /></Form.Item></Col>
                <Col xs={24}><Form.Item name="inclusions" label="What is included"><Select mode="tags" placeholder="Visa, Return ticket, Hotels, Transport, Ziyarat" /></Form.Item></Col>
              </Row>
            </Card>
            <Card title="2. Group ticket" style={{ marginTop: 16 }}>
              <Form.Item name="ticket" rules={[{ required: true }]}>
                <Select showSearch optionFilterProp="label" placeholder="Pick a group ticket"
                  options={(tickets.data?.tickets ?? []).map((t: any) => ({ value: t._id, label: `${t.sector} · ${t.airline?.name} · ${day(t.departAt)} · ${t.durationDays} days · ${t.seatsLeft} seats` }))} />
              </Form.Item>
              {preview?.ticket && (
                <Row gutter={12}>
                  <Col xs={12} md={6}><Statistic title="Departure" value={day(preview.ticket.departDate)} valueStyle={{ fontSize: 16 }} /></Col>
                  <Col xs={12} md={6}><Statistic title="Lands" value={`${preview.ticket.arrivalCity} · ${day(preview.ticket.arrivalDate)}`} valueStyle={{ fontSize: 16 }} /></Col>
                  <Col xs={12} md={6}><Statistic title="Duration" value={`${preview.ticket.durationDays} days`} valueStyle={{ fontSize: 16 }} /></Col>
                  <Col xs={12} md={6}><Statistic title="Hotel nights" value={preview.ticket.hotelNights} valueStyle={{ fontSize: 16 }} /></Col>
                </Row>
              )}
            </Card>
            <Card title="3. Hotel stays (travel order)" style={{ marginTop: 16 }} extra={remaining != null && <Badge count={`Remaining nights: ${remaining}`} color={remaining === 0 ? '#1FA055' : remaining < 0 ? 'red' : '#d97706'} />}>
              <Form.List name="stays">
                {(fields, { add, remove }) => (
                  <>
                    {fields.map((f, i) => {
                      const s = preview?.stays?.[i];
                      return (
                        <Row key={f.key} gutter={8} align="top">
                          <Col xs={24} md={1} style={{ paddingTop: 6 }}><b>{i + 1}.</b></Col>
                          <Col xs={8} md={5}><Form.Item name={[f.name, 'city']} rules={[{ required: true }]}><Select options={[{ value: 'makkah', label: 'Makkah' }, { value: 'madinah', label: 'Madinah' }]} onChange={() => form.setFieldValue(['stays', f.name, 'hotel'], undefined)} /></Form.Item></Col>
                          <Col xs={16} md={9}>
                            <Form.Item noStyle shouldUpdate>{() => (
                              <Form.Item name={[f.name, 'hotel']} rules={[{ required: true }]}>
                                <Select showSearch optionFilterProp="label" placeholder="Hotel" options={(hotels.data?.hotels ?? []).filter((h: any) => h.city === form.getFieldValue(['stays', f.name, 'city'])).map((h: any) => ({ value: h._id, label: h.name }))} />
                              </Form.Item>
                            )}</Form.Item>
                          </Col>
                          <Col xs={8} md={4}><Form.Item name={[f.name, 'nights']} rules={[{ required: true }]}><InputNumber min={1} addonAfter="N" style={{ width: '100%' }} /></Form.Item></Col>
                          <Col xs={14} md={4} style={{ paddingTop: 6, fontSize: 12, color: '#6b7280' }}>{s ? `${day(s.checkIn)} → ${day(s.checkOut)}` : ''}</Col>
                          <Col xs={2} md={1}>{fields.length > 1 && <MinusCircleOutlined style={{ marginTop: 9 }} onClick={() => remove(f.name)} />}</Col>
                        </Row>
                      );
                    })}
                    <Button icon={<PlusOutlined />} onClick={() => add({ city: form.getFieldValue(['stays', fields.length - 1, 'city']) === 'makkah' ? 'madinah' : 'makkah' })}>Add hotel stay</Button>
                  </>
                )}
              </Form.List>
              {preview?.warnings?.map((w: string) => <Alert key={w} style={{ marginTop: 12 }} type="warning" showIcon message={w} />)}
              {preview?.errors?.map((w: string) => <Alert key={w} style={{ marginTop: 12 }} type="error" showIcon message={w} />)}
              {preview?.missingDates?.length ? <Alert style={{ marginTop: 12 }} type="error" showIcon message="Hotel nights without a rate" description={preview.missingDates.join(', ')} /> : null}
              {previewErr && <Alert style={{ marginTop: 12 }} type="error" showIcon message={previewErr} />}
            </Card>
            <Card title="SEO" style={{ marginTop: 16 }}>
              <Row gutter={12}>
                <Col xs={24} md={12}><Form.Item name="slug" label="URL slug"><Input addonBefore="/umrah-packages/" placeholder="made from the name" /></Form.Item></Col>
                <Col xs={24} md={12}><Form.Item name={['seo', 'focusKeyword']} label="Focus keyword"><Input /></Form.Item></Col>
                <Col xs={24}><Form.Item name={['seo', 'metaTitle']} label="Meta title"><Input maxLength={70} showCount /></Form.Item></Col>
                <Col xs={24}><Form.Item name={['seo', 'metaDescription']} label="Meta description"><Input.TextArea rows={2} maxLength={170} showCount /></Form.Item></Col>
              </Row>
            </Card>
          </Col>
          <Col xs={24} xl={10}>
            <Card title="4. Prices per person (calculated)" style={{ position: 'sticky', top: 80 }}>
              {cards?.customer?.length ? (
                <Table size="small" rowKey="key" pagination={false}
                  dataSource={cards.customer.map((c: any, i: number) => ({ ...c, agent: cards.agent?.[i]?.pricePkr }))}
                  columns={[{ title: 'Occupancy', dataIndex: 'label' }, { title: 'Customer', dataIndex: 'pricePkr', align: 'right', render: (v) => <b>{pkr(v)}</b> }, { title: 'Agent', dataIndex: 'agent', align: 'right', render: pkr }]} />
              ) : <Typography.Text type="secondary">Pick a ticket and hotels to see prices.</Typography.Text>}
              <Divider />
              <Typography.Paragraph type="secondary" style={{ fontSize: 12 }}>Price = Σ nights (full room ÷ persons) + visa + extras, × SAR rate, + ticket fare, rounded up to 100. Bookings already made keep their price.</Typography.Paragraph>
              <Space wrap>
                <Button onClick={() => form.submit()}>Save as draft</Button>
                <Button type="primary" disabled={!canPublish} onClick={() => form.validateFields().then((v) => save(v, true))}>Save and publish</Button>
              </Space>
              {!canPublish && preview && <Typography.Paragraph type="secondary" style={{ fontSize: 12, marginTop: 8 }}>Publishing needs remaining nights = 0 and a rate for every night.</Typography.Paragraph>}
            </Card>
          </Col>
        </Row>
      </Form>
    </>
  );
}
