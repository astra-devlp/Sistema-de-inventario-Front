import { STAFF_ROLES } from '@core/auth/auth.model';
import type { NavGroup } from '@core/navigation/nav.model';

export const DASHBOARD_NAV: NavGroup = {
  id: 'dashboard',
  label: 'Dashboard',
  icon: 'home',
  path: '/dashboard',
  items: [],
  roles: [...STAFF_ROLES],
};
