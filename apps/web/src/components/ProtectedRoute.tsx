import { Navigate, Outlet } from 'react-router-dom';
import { useAuthStore } from '@/store/authStore';
import type { Role } from '@/types';

export function homeFor(role?: Role): string {
  switch (role) {
    case 'admin':
      return '/platform-admin';
    case 'class_admin':
      return '/class-admin';
    default:
      return '/user';
  }
}

/** 未登入 → /login；已登入但需設定 → /setup */
export function RequireAuth(): React.ReactElement {
  const token = useAuthStore((s) => s.token);
  const user = useAuthStore((s) => s.user);

  if (!token || !user) return <Navigate to="/login" replace />;
  if (user.mustChangePassword) return <Navigate to="/setup" replace />;
  return <Outlet />;
}

/** 角色守衛：不符合則導回其角色首頁 */
export function RequireRole({ roles }: { roles: Role[] }): React.ReactElement {
  const user = useAuthStore((s) => s.user);
  if (!user || !roles.includes(user.role)) return <Navigate to={homeFor(user?.role)} replace />;
  return <Outlet />;
}
