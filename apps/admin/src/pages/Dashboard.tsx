import { Link } from 'react-router';
import { Card, Col, Row, Skeleton, Table, Tag, Typography } from 'antd';
import { CalendarOutlined, CheckCircleOutlined, ClockCircleOutlined, DollarOutlined, FileDoneOutlined, HomeOutlined, SolutionOutlined, TeamOutlined, UsergroupAddOutlined } from '@ant-design/icons';
import { useApi } from '../useApi';
import { PageHead } from '../Layout';
import { BOOKING_STATUS, pkr, dayTime } from '../format';
import type { ReactNode } from 'react';

function Stat({ icon, label, value, to, color = '#1FA055' }: { icon: ReactNode; label: string; value: ReactNode; to?: string; color?: string }) {
  const card = (
    <Card className="ub-stat" hoverable={!!to} style={{ height: '100%' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <div style={{ width: 44, height: 44, borderRadius: 12, background: `${color}1a`, color, display: 'grid', placeItems: 'center', fontSize: 20 }}>{icon}</div>
        <div><div className="ub-stat-value">{value}</div><div className="ub-stat-label">{label}</div></div>
      </div>
    </Card>
  );
  return to ? <Link to={to}>{card}</Link> : card;
}

export function Dashboard() {
  const { data, isLoading } = useApi('/admin/dashboard');
  const pending = useApi('/admin/bookings?status=pending&limit=8');
  const receipts = useApi('/admin/payments?status=uploaded');
  if (isLoading || !data) return <Skeleton active />;
  return (
    <>
      <PageHead title="Home" sub={`Today, ${new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}`} />
      <Row gutter={[16, 16]}>
        <Col xs={12} md={8} xl={6}><Stat icon={<ClockCircleOutlined />} label="Bookings waiting for approval" value={data.bookingsAwaitingApproval} to="/bookings?status=pending" color="#d97706" /></Col>
        <Col xs={12} md={8} xl={6}><Stat icon={<FileDoneOutlined />} label="Receipts to verify" value={data.receiptsAwaitingVerification} to="/payments" color="#1B3A6B" /></Col>
        <Col xs={12} md={8} xl={6}><Stat icon={<SolutionOutlined />} label="Ticket seats on hold · left" value={`${data.seatsOnHold} · ${data.seatsLeft}`} to="/reports?r=sales" /></Col>
        <Col xs={12} md={8} xl={6}><Stat icon={<CalendarOutlined />} label="Departures today" value={data.departuresToday} /></Col>
        <Col xs={12} md={8} xl={6}><Stat icon={<HomeOutlined />} label="People in Makkah now" value={data.peopleInMakkah} color="#1B3A6B" to="/reports?r=people-in-makkah" /></Col>
        <Col xs={12} md={8} xl={6}><Stat icon={<HomeOutlined />} label="People in Madinah now" value={data.peopleInMadinah} color="#1B3A6B" to="/reports?r=people-in-madinah" /></Col>
        <Col xs={12} md={8} xl={6}><Stat icon={<CalendarOutlined />} label="Hotel check-ins · check-outs today" value={`${data.checkInsToday} · ${data.checkOutsToday}`} to="/reports?r=check-in-makkah" color="#0891b2" /></Col>
        <Col xs={12} md={8} xl={6}><Stat icon={<FileDoneOutlined />} label="Vouchers to issue" value={data.vouchersToIssue} to="/vouchers" color="#1FA055" /></Col>
        <Col xs={12} md={8} xl={6}><Stat icon={<DollarOutlined />} label="Vendor items to price" value={data.pendingPricing} to="/pending-pricing" color="#b45309" /></Col>
        <Col xs={12} md={8} xl={6}><Stat icon={<DollarOutlined />} label="Payments received this month" value={pkr(data.paymentsThisMonthPkr)} /></Col>
        <Col xs={12} md={8} xl={6}><Stat icon={<UsergroupAddOutlined />} label="New agents · Hajj forms" value={`${data.newAgentRegistrations} · ${data.newHajjRegistrations}`} to="/agents" color="#7c3aed" /></Col>
      </Row>
      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col xs={24} xl={14}>
          <Card title={<><TeamOutlined /> Bookings waiting for approval</>} extra={<Link to="/bookings">All bookings</Link>}>
            <Table size="small" rowKey="_id" pagination={false} loading={pending.isLoading} dataSource={pending.data?.bookings ?? []}
              columns={[
                { title: 'Ref', dataIndex: 'ref', render: (v, r: any) => <Link to={`/bookings/${r._id}`}>{v}</Link> },
                { title: 'Customer', render: (_, r: any) => r.agent?.agencyName ?? r.contact?.name },
                { title: 'Type', dataIndex: 'type', className: 'ub-hide-mobile' },
                { title: 'Total', dataIndex: 'totalPkr', align: 'right', render: pkr },
                { title: 'Status', dataIndex: 'status', render: (s) => <Tag color={BOOKING_STATUS[s]?.color}>{BOOKING_STATUS[s]?.label}</Tag> },
              ]} />
          </Card>
        </Col>
        <Col xs={24} xl={10}>
          <Card title={<><CheckCircleOutlined /> Receipts to verify</>} extra={<Link to="/payments">Payments</Link>}>
            <Table size="small" rowKey="_id" pagination={false} loading={receipts.isLoading} dataSource={(receipts.data?.payments ?? []).slice(0, 8)}
              columns={[
                { title: 'Booking', render: (_, r: any) => <Link to={`/bookings/${r.booking?._id}`}>{r.booking?.ref}</Link> },
                { title: 'Amount', dataIndex: 'amountPkr', align: 'right', render: pkr },
                { title: 'Uploaded', dataIndex: 'createdAt', render: dayTime, className: 'ub-hide-mobile' },
              ]} />
            {!receipts.data?.payments?.length && <Typography.Text type="secondary">Nothing waiting.</Typography.Text>}
          </Card>
        </Col>
      </Row>
    </>
  );
}
