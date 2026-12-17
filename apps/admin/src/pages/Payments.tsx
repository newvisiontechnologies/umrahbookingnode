import { useState } from 'react';
import { Link } from 'react-router';
import { App, Button, Card, Input, Modal, Space, Table, Tabs, Tag } from 'antd';
import { useApi } from '../useApi';
import { openFile, post } from '../api';
import { PageHead } from '../Layout';
import { PAYMENT_STATUS, dayTime, pkr } from '../format';

export function Payments() {
  const { message } = App.useApp();
  const [status, setStatus] = useState('uploaded');
  const { data, isLoading, reload } = useApi(`/admin/payments?status=${status}`);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const verify = async (id: string) => {
    try { const r = await post(`/admin/payments/${id}/verify`); message.success(r.booking.status === 'confirmed' ? 'Verified · booking confirmed' : 'Payment verified'); reload(); }
    catch (e) { message.error((e as Error).message); }
  };
  return (
    <>
      <PageHead title="Payments" sub="Bank transfer receipts uploaded by customers and agents" />
      <Card styles={{ body: { paddingTop: 0 } }}>
        <Tabs activeKey={status} onChange={setStatus} items={[{ key: 'uploaded', label: 'To verify' }, { key: 'verified', label: 'Verified' }, { key: 'rejected', label: 'Rejected' }]} />
        <Table rowKey="_id" loading={isLoading} dataSource={data?.payments ?? []} scroll={{ x: 700 }}
          columns={[
            { title: 'Booking', render: (_, r: any) => <Link to={`/bookings/${r.booking?._id}`}><b>{r.booking?.ref}</b></Link> },
            { title: 'Uploaded', dataIndex: 'createdAt', render: dayTime },
            { title: 'Amount', dataIndex: 'amountPkr', align: 'right', render: pkr },
            { title: 'Booking total / paid', render: (_, r: any) => `${pkr(r.booking?.totalPkr)} / ${pkr(r.booking?.paidPkr)}` },
            { title: 'Reference', dataIndex: 'reference' },
            { title: 'Status', dataIndex: 'status', render: (s) => <Tag color={PAYMENT_STATUS[s]}>{s}</Tag> },
            { title: '', render: (_, r: any) => (
              <Space>
                {r.receiptFile && <Button size="small" onClick={() => openFile(r.receiptFile).catch((e) => message.error(e.message))}>Receipt</Button>}
                {r.status === 'uploaded' && <Button size="small" type="primary" onClick={() => verify(r._id)}>Verify</Button>}
                {r.status === 'uploaded' && <Button size="small" danger onClick={() => { setReason(''); setRejecting(r._id); }}>Reject</Button>}
              </Space>
            ) },
          ]} />
      </Card>
      <Modal open={!!rejecting} title="Reject receipt" okButtonProps={{ danger: true, disabled: reason.length < 3 }} onCancel={() => setRejecting(null)}
        onOk={async () => { try { await post(`/admin/payments/${rejecting}/reject`, { reason }); message.success('Receipt rejected'); reload(); } catch (e) { message.error((e as Error).message); } setRejecting(null); }}>
        <Input.TextArea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (sent to the customer)" />
      </Modal>
    </>
  );
}
