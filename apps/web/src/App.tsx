import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from '@/store/authStore';
import { RequireAuth, RequireRole, homeFor } from '@/components/ProtectedRoute';
import { AppLayout, type NavItem } from '@/components/AppLayout';

import Login from '@/pages/Login';
import Setup from '@/pages/Setup';

import OrderHome from '@/pages/OrderHome';
import Wallet from '@/pages/Wallet';
import Vote from '@/pages/Vote';
import Calendar from '@/pages/Calendar';
import Settings from '@/pages/Settings';

import Dashboard from '@/pages/Dashboard';
import Verify from '@/pages/Verify';
import Schedule from '@/pages/Schedule';
import Menu from '@/pages/Menu';
import Governance from '@/pages/Governance';
import MyOrder from '@/pages/MyOrder';

import Schools from '@/pages/Schools';
import Tenants from '@/pages/Tenants';

const userNav: NavItem[] = [
  { to: '/user', label: '訂餐' },
  { to: '/user/wallet', label: '錢包' },
  { to: '/user/vote', label: '投票' },
  { to: '/user/calendar', label: '行事曆' },
  { to: '/user/settings', label: '設定' },
];

const classAdminNav: NavItem[] = [
  { to: '/class-admin', label: '總覽' },
  { to: '/class-admin/verify', label: '核銷' },
  { to: '/class-admin/schedule', label: '排程' },
  { to: '/class-admin/menu', label: '菜單' },
  { to: '/class-admin/governance', label: '治理' },
  { to: '/class-admin/my-order', label: '我的訂餐' },
];

const platformAdminNav: NavItem[] = [
  { to: '/platform-admin', label: '學校' },
  { to: '/platform-admin/tenants', label: '成員' },
];

function RootRedirect(): React.ReactElement {
  const user = useAuthStore((s) => s.user);
  return <Navigate to={homeFor(user?.role)} replace />;
}

export default function App(): React.ReactElement {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/setup" element={<Setup />} />

      <Route element={<RequireAuth />}>
        <Route path="/" element={<RootRedirect />} />

        <Route element={<RequireRole roles={['user']} />}>
          <Route element={<AppLayout nav={userNav} />}>
            <Route path="/user" element={<OrderHome />} />
            <Route path="/user/wallet" element={<Wallet />} />
            <Route path="/user/vote" element={<Vote />} />
            <Route path="/user/calendar" element={<Calendar />} />
            <Route path="/user/settings" element={<Settings />} />
          </Route>
        </Route>

        <Route element={<RequireRole roles={['class_admin']} />}>
          <Route element={<AppLayout nav={classAdminNav} />}>
            <Route path="/class-admin" element={<Dashboard />} />
            <Route path="/class-admin/verify" element={<Verify />} />
            <Route path="/class-admin/schedule" element={<Schedule />} />
            <Route path="/class-admin/menu" element={<Menu />} />
            <Route path="/class-admin/governance" element={<Governance />} />
            <Route path="/class-admin/my-order" element={<MyOrder />} />
          </Route>
        </Route>

        <Route element={<RequireRole roles={['admin']} />}>
          <Route element={<AppLayout nav={platformAdminNav} />}>
            <Route path="/platform-admin" element={<Schools />} />
            <Route path="/platform-admin/tenants" element={<Tenants />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
