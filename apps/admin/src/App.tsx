import { Refine, Authenticated } from '@refinedev/core';
import { useNotificationProvider } from '@refinedev/antd';
import routerProvider, { CatchAllNavigate, NavigateToResource } from '@refinedev/react-router';
import { BrowserRouter, Outlet, Route, Routes } from 'react-router';
import { App as AntApp, ConfigProvider } from 'antd';
import { AppstoreOutlined, BankOutlined, BarChartOutlined, CarOutlined, DashboardOutlined, FileDoneOutlined, FileProtectOutlined, GlobalOutlined, HomeOutlined, SettingOutlined, ShopOutlined, SolutionOutlined, TeamOutlined, UserOutlined, WalletOutlined, ApartmentOutlined } from '@ant-design/icons';
import '@refinedev/antd/dist/reset.css';
import { authProvider, dataProvider } from './providers';
import { theme } from './theme';
import { Layout } from './Layout';
import { Login } from './pages/Login';
import { Dashboard } from './pages/Dashboard';
import { BookingList, BookingShow } from './pages/Bookings';
import { Payments } from './pages/Payments';
import { HotelEdit, HotelList } from './pages/Hotels';
import { Tickets } from './pages/Tickets';
import { PackageEdit, PackageList } from './pages/Packages';
import { Agents, Hajj } from './pages/People';
import { Services, Settings } from './pages/Settings';
import { VoucherEdit, VoucherList } from './pages/Vouchers';
import { PendingPricing, RateComparison, VendorList, VendorShow } from './pages/Vendors';
import { Reports } from './pages/Reports';
import { Customers } from './pages/Customers';
import { Content } from './pages/Content';
import { PartnerApp } from './partner/PartnerApp';

const resources = [
  { name: 'home', list: '/', meta: { label: 'Home', icon: <DashboardOutlined /> } },
  { name: 'bookings', list: '/bookings', show: '/bookings/:id', meta: { label: 'Bookings', icon: <SolutionOutlined /> } },
  { name: 'vouchers', list: '/vouchers', edit: '/vouchers/:id', meta: { label: 'Vouchers', icon: <FileProtectOutlined /> } },
  { name: 'payments', list: '/payments', meta: { label: 'Payments', icon: <WalletOutlined /> } },
  { name: 'packages', list: '/packages', edit: '/packages/:id', meta: { label: 'Umrah packages', icon: <AppstoreOutlined /> } },
  { name: 'hotels', list: '/hotels', edit: '/hotels/:id', meta: { label: 'Hotels', icon: <HomeOutlined /> } },
  { name: 'tickets', list: '/tickets', meta: { label: 'Group tickets', icon: <FileDoneOutlined /> } },
  { name: 'services', list: '/services', meta: { label: 'Visa, transport, extras', icon: <CarOutlined /> } },
  { name: 'customers', list: '/customers', meta: { label: 'Customers', icon: <UserOutlined /> } },
  { name: 'agents', list: '/agents', meta: { label: 'B2B agents', icon: <ShopOutlined /> } },
  { name: 'vendors', list: '/vendors', show: '/vendors/:id', meta: { label: 'Vendors', icon: <ApartmentOutlined /> } },
  { name: 'rate-comparison', list: '/rate-comparison', meta: { label: 'Rate comparison', hide: true } },
  { name: 'pending-pricing', list: '/pending-pricing', meta: { label: 'Pending pricing', hide: true } },
  { name: 'hajj', list: '/hajj', meta: { label: 'Hajj 2028', icon: <TeamOutlined /> } },
  { name: 'reports', list: '/reports', meta: { label: 'Reports', icon: <BarChartOutlined /> } },
  { name: 'content', list: '/content', meta: { label: 'Website content', icon: <GlobalOutlined /> } },
  { name: 'settings', list: '/settings', meta: { label: 'Settings', icon: <SettingOutlined /> } },
];

export default function App() {
  // The Partner Portal (vendors) has its own login and screens.
  if (window.location.pathname.startsWith('/partner')) return <PartnerApp />;
  return (
    <BrowserRouter>
      <ConfigProvider theme={theme}>
        <AntApp>
          <Refine dataProvider={dataProvider} authProvider={authProvider} routerProvider={routerProvider} notificationProvider={useNotificationProvider} resources={resources}
            options={{ syncWithLocation: true, warnWhenUnsavedChanges: false, disableTelemetry: true, title: { text: 'Umrahbooking.pk', icon: <BankOutlined /> } }}>
            <Routes>
              <Route element={<Authenticated key="app" fallback={<CatchAllNavigate to="/login" />}><Layout><Outlet /></Layout></Authenticated>}>
                <Route index element={<Dashboard />} />
                <Route path="/bookings" element={<BookingList />} />
                <Route path="/bookings/:id" element={<BookingShow />} />
                <Route path="/payments" element={<Payments />} />
                <Route path="/packages" element={<PackageList />} />
                <Route path="/packages/:id" element={<PackageEdit />} />
                <Route path="/hotels" element={<HotelList />} />
                <Route path="/hotels/:id" element={<HotelEdit />} />
                <Route path="/tickets" element={<Tickets />} />
                <Route path="/services" element={<Services />} />
                <Route path="/agents" element={<Agents />} />
                <Route path="/hajj" element={<Hajj />} />
                <Route path="/settings" element={<Settings />} />
                <Route path="/vouchers" element={<VoucherList />} />
                <Route path="/vouchers/:id" element={<VoucherEdit />} />
                <Route path="/vendors" element={<VendorList />} />
                <Route path="/vendors/:id" element={<VendorShow />} />
                <Route path="/rate-comparison" element={<RateComparison />} />
                <Route path="/pending-pricing" element={<PendingPricing />} />
                <Route path="/reports" element={<Reports />} />
                <Route path="/customers" element={<Customers />} />
                <Route path="/content" element={<Content />} />
              </Route>
              <Route element={<Authenticated key="auth" fallback={<Outlet />}><NavigateToResource resource="home" /></Authenticated>}>
                <Route path="/login" element={<Login />} />
              </Route>
            </Routes>
          </Refine>
        </AntApp>
      </ConfigProvider>
    </BrowserRouter>
  );
}
