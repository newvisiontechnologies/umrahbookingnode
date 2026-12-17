import { useState, type ReactNode } from 'react';
import { useGetIdentity, useLogout, useMenu } from '@refinedev/core';
import { Link } from 'react-router';
import { Avatar, Button, Drawer, Dropdown, Grid, Layout as L, Menu, Space, Typography } from 'antd';
import { LogoutOutlined, MenuOutlined, UserOutlined } from '@ant-design/icons';

const ROLE: Record<string, string> = { super_admin: 'Super Admin', sales: 'Sales', accounts: 'Accounts', operations: 'Operations', content: 'Content' };

function Brand() {
  return (
    <div className="ub-brand">
      <img src="/logo.png" alt="" />
      <div>Umrahbooking.pk<small>Staff dashboard</small></div>
    </div>
  );
}

function SideMenu({ onClick }: { onClick?: () => void }) {
  const { menuItems, selectedKey } = useMenu();
  return (
    <Menu
      theme="dark"
      mode="inline"
      selectedKeys={[selectedKey]}
      items={menuItems.map((m) => ({ key: m.key, icon: m.meta?.icon, label: <Link to={m.route ?? '/'} onClick={onClick}>{m.label}</Link> }))}
    />
  );
}

export function Layout({ children }: { children: ReactNode }) {
  const screens = Grid.useBreakpoint();
  const mobile = !screens.lg;
  const [open, setOpen] = useState(false);
  const { data: me } = useGetIdentity<{ name: string; role: string }>();
  const { mutate: logout } = useLogout();

  return (
    <L style={{ minHeight: '100vh' }}>
      {!mobile && (
        <L.Sider width={240} className="ub-sider" style={{ position: 'sticky', top: 0, height: '100vh', overflow: 'auto' }}>
          <Brand />
          <SideMenu />
        </L.Sider>
      )}
      {mobile && (
        <Drawer open={open} onClose={() => setOpen(false)} placement="left" width={260} styles={{ body: { padding: 0, background: '#1B3A6B' }, header: { display: 'none' } }}>
          <div className="ub-sider"><Brand /><SideMenu onClick={() => setOpen(false)} /></div>
        </Drawer>
      )}
      <L>
        <L.Header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 16px', borderBottom: '1px solid #eef0f3', position: 'sticky', top: 0, zIndex: 10 }}>
          <Space>
            {mobile && <Button type="text" icon={<MenuOutlined />} onClick={() => setOpen(true)} aria-label="Menu" />}
            {mobile && <img src="/logo.png" alt="" width={32} height={32} />}
          </Space>
          <Dropdown menu={{ items: [{ key: 'logout', icon: <LogoutOutlined />, label: 'Logout', onClick: () => logout() }] }}>
            <Space style={{ cursor: 'pointer' }}>
              <Avatar style={{ background: '#1FA055' }} icon={<UserOutlined />} />
              <div style={{ lineHeight: 1.2 }}>
                <Typography.Text strong>{me?.name}</Typography.Text><br />
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>{ROLE[me?.role ?? ''] ?? ''}</Typography.Text>
              </div>
            </Space>
          </Dropdown>
        </L.Header>
        <L.Content style={{ padding: mobile ? 12 : 24 }}>{children}</L.Content>
      </L>
    </L>
  );
}

export function PageHead({ title, sub, extra }: { title: string; sub?: ReactNode; extra?: ReactNode }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
      <div><h1 className="ub-page-title">{title}</h1>{sub && <Typography.Text type="secondary">{sub}</Typography.Text>}</div>
      {extra}
    </div>
  );
}
