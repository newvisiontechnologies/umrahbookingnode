import { useState } from 'react';
import { Link } from 'react-router';
import { App, Button, Card, Descriptions, Drawer, Input, Table, Tag, Typography } from 'antd';
import { useApi } from '../useApi';
import { post } from '../api';
import { PageHead } from '../Layout';
import { BOOKING_STATUS, day, dayTime, pkr } from '../format';

export function Customers() {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string>();
  const q = new URLSearchParams({ page: String(page), limit: '20' });
  if (search) q.set('search', search);
  const { data, isLoading } = useApi(`/admin/customers?${q}`);
  return (
    <>
      <PageHead title="Customers" sub="Customers who logged in with their mobile number" extra={<Input.Search placeholder="Name, mobile or email" allowClear onSearch={(v) => { setSearch(v); setPage(1); }} style={{ width: 280 }} />} />
      <Card>
        <Table rowKey="_id" loading={isLoading} dataSource={data?.customers ?? []} scroll={{ x: 700 }} onRow={(r: any) => ({ onClick: () => setOpen(r._id), style: { cursor: 'pointer' } })}
          pagination={{ current: page, pageSize: 20, total: data?.total, onChange: setPage, showSizeChanger: false }}
          columns={[
            { title: 'Name', dataIndex: 'name', render: (v) => <b>{v}</b> },
            { title: 'Mobile', dataIndex: 'mobile' },
            { title: 'Email', dataIndex: 'email' },
            { title: 'Bookings', dataIndex: 'bookings' },
            { title: 'Total booked', dataIndex: 'totalPkr', align: 'right', render: pkr },
            { title: 'Joined', dataIndex: 'createdAt', render: day },
            { title: '', dataIndex: 'status', render: (s) => (s === 'blocked' ? <Tag color="red">Blocked</Tag> : null) },
          ]} />
      </Card>
      <Drawer open={!!open} onClose={() => setOpen(undefined)} width={560} title="Customer">{open && <Customer id={open} />}</Drawer>
    </>
  );
}

function Customer({ id }: { id: string }) {
  const { message } = App.useApp();
  const { data, reload } = useApi(`/admin/customers/${id}`);
  if (!data) return null;
  const c = data.customer;
  const toggle = async () => { try { await post(`/admin/customers/${id}/status`, { status: c.status === 'blocked' ? 'active' : 'blocked' }); message.success('Saved'); reload(); } catch (e) { message.error((e as Error).message); } };
  return (
    <>
      <Descriptions column={1} size="small">
        <Descriptions.Item label="Name">{c.name}</Descriptions.Item>
        <Descriptions.Item label="Mobile">{c.mobile}</Descriptions.Item>
        <Descriptions.Item label="Email">{c.email ?? '—'}</Descriptions.Item>
        <Descriptions.Item label="Last login">{dayTime(c.lastLoginAt)}</Descriptions.Item>
        <Descriptions.Item label="Status">{c.status === 'blocked' ? <Tag color="red">Blocked</Tag> : <Tag color="green">Active</Tag>}</Descriptions.Item>
      </Descriptions>
      <Button danger={c.status !== 'blocked'} onClick={toggle} style={{ margin: '8px 0 16px' }}>{c.status === 'blocked' ? 'Unblock' : 'Block customer'}</Button>
      <Typography.Title level={5}>Booking history</Typography.Title>
      <Table size="small" rowKey="_id" pagination={false} dataSource={data.bookings}
        columns={[
          { title: 'Ref', dataIndex: 'ref', render: (v, r: any) => <Link to={`/bookings/${r._id}`}>{v}</Link> },
          { title: 'Departure', dataIndex: 'departDate', render: day },
          { title: 'Total', dataIndex: 'totalPkr', render: pkr },
          { title: 'Status', dataIndex: 'status', render: (s) => <Tag color={BOOKING_STATUS[s]?.color}>{BOOKING_STATUS[s]?.label.split(' ·')[0]}</Tag> },
        ]} />
    </>
  );
}
