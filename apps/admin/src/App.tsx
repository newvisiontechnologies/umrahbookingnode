import { Refine, Authenticated } from '@refinedev/core';
import { useNotificationProvider } from '@refinedev/antd';
import routerProvider, { CatchAllNavigate, NavigateToResource } from '@refinedev/react-router';
import { BrowserRouter, Outlet, Route, Routes } from 'react-router';
import { App as AntApp, ConfigProvider } from 'antd';
import { AppstoreOutlined, BankOutlined, CarOutlined, DashboardOutlined, FileDoneOutlined, HomeOutlined, SettingOutlined, ShopOutlined, SolutionOutlined, TeamOutlined, WalletOutlined } from '@ant-design/icons';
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

const resources = [
  { name: 'home', list: '/', meta: { label: 'Home', icon: <DashboardOutlined /> } },
  { name: 'bookings', list: '/bookings', show: '/bookings/:id', meta: { label: 'Bookings', icon: <SolutionOutlined /> } },
  { name: 'payments', list: '/payments', meta: { label: 'Payments', icon: <WalletOutlined /> } },
  { name: 'packages', list: '/packages', edit: '/packages/:id', meta: { label: 'Umrah packages', icon: <AppstoreOutlined /> } },
  { name: 'hotels', list: '/hotels', edit: '/hotels/:id', meta: { label: 'Hotels', icon: <HomeOutlined /> } },
  { name: 'tickets', list: '/tickets', meta: { label: 'Group tickets', icon: <FileDoneOutlined /> } },
  { name: 'services', list: '/services', meta: { label: 'Visa, transport, extras', icon: <CarOutlined /> } },
  { name: 'agents', list: '/agents', meta: { label: 'B2B agents', icon: <ShopOutlined /> } },
  { name: 'hajj', list: '/hajj', meta: { label: 'Hajj 2028', icon: <TeamOutlined /> } },
  { name: 'settings', list: '/settings', meta: { label: 'Settings', icon: <SettingOutlined /> } },
];

export default function App() {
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
