/**
 * Partner Portal: what vendors see after logging in. Every word says "partner";
 * they see only their own items at cost price, never our selling prices.
 */
import { useState, type ReactNode } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Alert, App as AntApp, Button, Card, ConfigProvider, Drawer, Form, Grid, Input, Layout as L, Menu, Space, Typography } from 'antd';
import { AuditOutlined, FileDoneOutlined, HomeOutlined, IdcardOutlined, LogoutOutlined, MenuOutlined, SolutionOutlined } from '@ant-design/icons';
import { theme } from '../theme';
import { api, getToken, setToken } from '../api';
import { useApi } from '../useApi';
import { PartnerBookings, PartnerHome, PartnerHotels, PartnerStatement, PartnerTickets, PartnerVisa } from './pages';

const qc = new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false, retry: 1 } } });

export function PartnerApp() {
  return (
    <QueryClientProvider client={qc}>
      <ConfigProvider theme={theme}>
        <AntApp>
          <BrowserRouter>
            <Routes>
              <Route path="/partner/login" element={<PartnerLogin />} />
              <Route path="/partner/*" element={getToken() ? <Shell /> : <Navigate to="/partner/login" replace />} />
            </Routes>
          </BrowserRouter>
        </AntApp>
      </ConfigProvider>
    </QueryClientProvider>
  );
}

function PartnerLogin() {
  const nav = useNavigate();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const login = async (v: { login: string; password: string }) => {
    setBusy(true);
    setError(undefined);
    try {
      const r = await api('/auth/login', { method: 'POST', body: JSON.stringify(v) });
      if (r.user.type !== 'vendor') throw new Error('This login is not a partner account');
      setToken(r.token);
      qc.clear();
      nav('/partner', { replace: true });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="ub-login">
      <Card style={{ width: '100%', maxWidth: 400, borderRadius: 16 }}>
        <div style={{ textAlign: 'center', marginBottom: 16 }}>
          <img src="/logo.png" alt="" width={72} height={72} />
          <Typography.Title level={3} style={{ margin: '8px 0 0', color: '#1B3A6B' }}>Partner Portal</Typography.Title>
          <Typography.Text type="secondary">Umrahbooking.pk · for our hotel, ticket and visa partners</Typography.Text>
        </div>
        {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 12 }} />}
        <Form layout="vertical" onFinish={login} requiredMark={false}>
          <Form.Item name="login" label="Mobile number or email" rules={[{ required: true }]}><Input size="large" autoComplete="username" /></Form.Item>
          <Form.Item name="password" label="Password" rules={[{ required: true }]}><Input.Password size="large" autoComplete="current-password" /></Form.Item>
          <Button type="primary" htmlType="submit" size="large" block loading={busy}>Log in</Button>
        </Form>
        <Typography.Paragraph type="secondary" style={{ marginTop: 16, fontSize: 12, textAlign: 'center' }}>Partner accounts are created by our team. Call us if you need one.</Typography.Paragraph>
      </Card>
    </div>
  );
}

function Shell() {
  const { data, error } = useApi('/partner/me');
  const nav = useNavigate();
  const loc = useLocation();
  const screens = Grid.useBreakpoint();
  const mobile = !screens.lg;
  const [open, setOpen] = useState(false);
  if (error) {
    setToken(null);
    return <Navigate to="/partner/login" replace />;
  }
  const s = data?.partner?.supplies ?? {};
  const items = [
    { key: '/partner', icon: <HomeOutlined />, label: 'Home' },
    s.hotels && { key: '/partner/hotels', icon: <SolutionOutlined />, label: 'My hotels' },
    s.tickets && { key: '/partner/tickets', icon: <FileDoneOutlined />, label: 'My tickets' },
    s.visa && { key: '/partner/visa', icon: <IdcardOutlined />, label: 'My visa prices' },
    { key: '/partner/bookings', icon: <SolutionOutlined />, label: 'My bookings' },
    { key: '/partner/statement', icon: <AuditOutlined />, label: 'Partner statement' },
  ].filter(Boolean) as { key: string; icon: ReactNode; label: string }[];
  const menu = (
    <div className="ub-sider">
      <div className="ub-brand"><img src="/logo.png" alt="" /><div>Umrahbooking.pk<small>Partner Portal</small></div></div>
      <Menu theme="dark" mode="inline" selectedKeys={[loc.pathname]} items={items.map((i) => ({ ...i, label: <Link to={i.key} onClick={() => setOpen(false)}>{i.label}</Link> }))} />
    </div>
  );
  const logout = () => { setToken(null); qc.clear(); nav('/partner/login'); };
  return (
    <L style={{ minHeight: '100vh' }}>
      {!mobile && <L.Sider width={240} className="ub-sider" style={{ position: 'sticky', top: 0, height: '100vh' }}>{menu}</L.Sider>}
      {mobile && <Drawer open={open} onClose={() => setOpen(false)} placement="left" width={260} styles={{ body: { padding: 0, background: '#1B3A6B' }, header: { display: 'none' } }}>{menu}</Drawer>}
      <L>
        <L.Header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 16px', borderBottom: '1px solid #eef0f3' }}>
          <Space>{mobile && <Button type="text" icon={<MenuOutlined />} onClick={() => setOpen(true)} aria-label="Menu" />}<Typography.Text strong>{data?.greeting ?? 'Welcome, partner'}{data ? ` · ${data.partner.companyName}` : ''}</Typography.Text></Space>
          <Button icon={<LogoutOutlined />} onClick={logout}>Logout</Button>
        </L.Header>
        <L.Content style={{ padding: mobile ? 12 : 24 }}>
          <Routes>
            <Route index element={<PartnerHome me={data} />} />
            <Route path="hotels" element={<PartnerHotels />} />
            <Route path="tickets" element={<PartnerTickets />} />
            <Route path="visa" element={<PartnerVisa />} />
            <Route path="bookings" element={<PartnerBookings supplies={s} />} />
            <Route path="statement" element={<PartnerStatement />} />
          </Routes>
        </L.Content>
      </L>
    </L>
  );
}
