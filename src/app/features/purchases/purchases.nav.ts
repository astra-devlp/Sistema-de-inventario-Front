import { STOCK_KEEPER_ROLES } from '@core/auth/auth.model';
import type { NavGroup } from '@core/navigation/nav.model';

export const PURCHASES_NAV: NavGroup = {
  id: 'purchases',
  label: 'Compras',
  icon: 'truck',
  path: '/compras',
  items: [],
  roles: [...STOCK_KEEPER_ROLES],
};
