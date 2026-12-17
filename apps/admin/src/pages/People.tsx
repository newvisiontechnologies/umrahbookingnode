import { useState } from 'react';
import { App, Button, Card, Descriptions, Drawer, Input, Select, Space, Table, Tabs, Tag } from 'antd';
import { useApi } from '../useApi';
import { openFile, post } from '../api';
import { PageHead } from '../Layout';
import { AGENT_STATUS, day } from '../format';

export function Agents() {
  const { message } = App.useApp();
  const [status, setStatus] = useState('pending');
  const { data, isLoading, reload } = useApi(`/admin/agents?status=${status}`);
  const levels = useApi('/admin/price-levels');
  const [open, setOpen] = useState<any>();
  const [reason, setReason] = useState('');
  const act = async (id: string, s: string, extra: Record<string, unknown> = {}) => {
    try { await post(`/admin/agents/${id}/status`, { status: s, reason: reason || undefined, ...extra }); message.success(`Agent ${s}`); setOpen(undefined); reload(); }
    catch (e) { message.error((e as Error).message); }
  };
  return (
    <>
      <PageHead title="B2B agents" sub="Approve travel agents and set their price level" />
      <Card styles={{ body: { paddingTop: 0 } }}>
        <Tabs activeKey={status} onChange={setStatus} items={['pending', 'approved', 'rejected', 'blocked'].map((k) => ({ key: k, label: k[0]!.toUpperCase() + k.slice(1) }))} />
        <Table rowKey="_id" loading={isLoading} dataSource={data?.agents ?? []} scroll={{ x: 700 }} onRow={(r) => ({ onClick: () => { setReason(''); setOpen(r); }, style: { cursor: 'pointer' } })}
          columns={[
            { title: 'Agency', dataIndex: 'agencyName', render: (v) => <b>{v}</b> },
            { title: 'Owner', dataIndex: 'ownerName' },
            { title: 'City', dataIndex: 'city' },
            { title: 'Phone', dataIndex: 'phone' },
            { title: 'Level', render: (_, r: any) => r.priceLevel?.name ?? 'Default' },
            { title: 'Registered', dataIndex: 'createdAt', render: day },
            { title: 'Status', dataIndex: 'status', render: (s) => <Tag color={AGENT_STATUS[s]}>{s}</Tag> },
          ]} />
      </Card>
      <Drawer open={!!open} width={480} onClose={() => setOpen(undefined)} title={open?.agencyName}>
        {open && (
          <>
            <Descriptions column={1} size="small" bordered>
              <Descriptions.Item label="Owner">{open.ownerName}</Descriptions.Item>
              <Descriptions.Item label="CNIC">{open.cnic}</Descriptions.Item>
              <Descriptions.Item label="Phone">{open.phone}</Descriptions.Item>
              <Descriptions.Item label="Email">{open.email}</Descriptions.Item>
              <Descriptions.Item label="Office">{open.officeAddress}, {open.city}</Descriptions.Item>
              <Descriptions.Item label="Licence no.">{open.licenceNo}</Descriptions.Item>
              <Descriptions.Item label="NTN">{open.ntn}</Descriptions.Item>
              <Descriptions.Item label="Documents"><Space wrap>{open.logo && <Button size="small" onClick={() => openFile(open.logo)}>Logo</Button>}{open.documents?.map((d: any) => <Button key={d.file} size="small" onClick={() => openFile(d.file)}>{d.name}</Button>)}</Space></Descriptions.Item>
            </Descriptions>
            <div style={{ marginTop: 16 }}>
              <div style={{ marginBottom: 8 }}>Price level</div>
              <Select style={{ width: '100%' }} value={open.priceLevel?._id ?? null} onChange={(v) => act(open._id, open.status === 'pending' ? 'approved' : open.status, { priceLevel: v })}
                options={[{ value: null, label: 'Default agent rate' }, ...(levels.data?.levels ?? []).filter((l: any) => !l.isDefault).map((l: any) => ({ value: l._id, label: l.name }))]} />
            </div>
            <Input.TextArea style={{ marginTop: 16 }} rows={2} placeholder="Reason (for reject or block)" value={reason} onChange={(e) => setReason(e.target.value)} />
            <Space style={{ marginTop: 12 }} wrap>
              {open.status !== 'approved' && <Button type="primary" onClick={() => act(open._id, 'approved')}>Approve</Button>}
              {open.status === 'pending' && <Button danger disabled={!reason} onClick={() => act(open._id, 'rejected')}>Reject</Button>}
              {open.status === 'approved' && <Button danger onClick={() => act(open._id, 'blocked')}>Block</Button>}
            </Space>
          </>
        )}
      </Drawer>
    </>
  );
}

const HAJJ = ['new', 'contacted', 'documents_received', 'confirmed', 'cancelled'];
const HAJJ_COLOR: Record<string, string> = { new: 'gold', contacted: 'blue', documents_received: 'cyan', confirmed: 'green', cancelled: 'default' };

export function Hajj() {
  const { message } = App.useApp();
  const [status, setStatus] = useState<string>('all');
  const { data, isLoading, reload } = useApi(`/admin/hajj${status === 'all' ? '' : `?status=${status}`}`);
  const [open, setOpen] = useState<any>();
  const set = async (id: string, s: string) => { try { await post(`/admin/hajj/${id}/status`, { status: s }); message.success('Status saved'); reload(); } catch (e) { message.error((e as Error).message); } };
  const exportCsv = () => {
    const rows = data?.registrations ?? [];
    const cols = ['fullName', 'guardianName', 'gender', 'dateOfBirth', 'cnic', 'passportNo', 'phone', 'whatsapp', 'email', 'city', 'province', 'groupSize', 'preferredPackage', 'status'];
    const csv = [cols.join(','), ...rows.map((r: any) => cols.map((c) => `"${String(r[c] ?? '').replace(/"/g, '""')}"`).join(','))].join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'hajj-2028-registrations.csv'; a.click();
  };
  return (
    <>
      <PageHead title="Hajj 2028 registrations" extra={<Button onClick={exportCsv}>Export to Excel (CSV)</Button>} />
      <Card styles={{ body: { paddingTop: 0 } }}>
        <Tabs activeKey={status} onChange={setStatus} items={['all', ...HAJJ].map((k) => ({ key: k, label: k === 'all' ? 'All' : k.replace('_', ' ') }))} />
        <Table rowKey="_id" loading={isLoading} dataSource={data?.registrations ?? []} scroll={{ x: 800 }}
          columns={[
            { title: 'Name', dataIndex: 'fullName', render: (v, r: any) => <a onClick={() => setOpen(r)}><b>{v}</b></a> },
            { title: 'CNIC', dataIndex: 'cnic' },
            { title: 'Phone', dataIndex: 'phone' },
            { title: 'City', dataIndex: 'city' },
            { title: 'Group', dataIndex: 'groupSize' },
            { title: 'Received', dataIndex: 'createdAt', render: day },
            { title: 'Status', dataIndex: 'status', render: (s, r: any) => <Select size="small" value={s} style={{ width: 170 }} onChange={(v) => set(r._id, v)} options={HAJJ.map((h) => ({ value: h, label: <Tag color={HAJJ_COLOR[h]}>{h.replace('_', ' ')}</Tag> }))} /> },
          ]} />
      </Card>
      <Drawer open={!!open} width={480} onClose={() => setOpen(undefined)} title={open?.fullName}>
        {open && (
          <Descriptions column={1} size="small" bordered>
            {[['Father/Husband', open.guardianName], ['Gender', open.gender], ['Date of birth', open.dateOfBirth], ['CNIC', open.cnic], ['Passport', `${open.passportNo ?? ''} ${open.passportExpiry ? `(exp ${open.passportExpiry})` : ''}`], ['Phone', open.phone], ['WhatsApp', open.whatsapp], ['Email', open.email], ['Address', `${open.address}, ${open.city}, ${open.province}`], ['Mehram', open.mehramName ? `${open.mehramName} (${open.mehramRelation ?? ''})` : ''], ['People in group', open.groupSize], ['Preferred package', open.preferredPackage], ['Previous Hajj', open.previousHajj?.done ? `Yes ${open.previousHajj.year ?? ''}` : 'No'], ['Emergency', `${open.emergencyContact?.name ?? ''} ${open.emergencyContact?.phone ?? ''}`]].map(([k, v]) => <Descriptions.Item key={k} label={k}>{v}</Descriptions.Item>)}
            <Descriptions.Item label="Files"><Space wrap>{Object.entries(open.files ?? {}).filter(([, v]) => v).map(([k, v]) => <Button key={k} size="small" onClick={() => openFile(v as string)}>{k}</Button>)}</Space></Descriptions.Item>
          </Descriptions>
        )}
      </Drawer>
    </>
  );
}
