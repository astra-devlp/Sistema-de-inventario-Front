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

export const ORDERS_NAV: NavGroup = {
  id: 'orders',
  label: 'Pedidos',
  icon: 'cart',
  path: '/pedidos',
  items: [],
  roles: [...STOCK_KEEPER_ROLES],
};

export const SUPPLIERS_NAV: NavGroup = {
  id: 'suppliers',
  label: 'Proveedores',
  icon: 'id-card',
  path: '/proveedores',
  items: [],
  roles: [...STOCK_KEEPER_ROLES],
};
