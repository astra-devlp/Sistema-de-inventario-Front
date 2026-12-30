import { CUSTOMERS_NAV } from '@features/customers/customers.nav';
import { DATA_EXPORT_NAV } from '@features/data-export/data-export.nav';
import { DASHBOARD_NAV } from '@features/dashboard/dashboard.nav';
import { DIAN_NAV } from '@features/dian/dian.nav';
import { LOCATIONS_NAV } from '@features/locations/locations.nav';
import {
  PLATFORM_COMPANIES_NAV,
  PLATFORM_DIAN_NAV,
  PLATFORM_LEDGER_NAV,
  PLATFORM_TAXES_NAV,
  PLATFORM_UNITS_NAV,
} from '@features/platform/platform.nav';
import { PRODUCTS_NAV } from '@features/products/products.nav';
import { ORDERS_NAV, PURCHASES_NAV, SUPPLIERS_NAV } from '@features/purchases/purchases.nav';
import { BUSINESS_REPORTS_NAV, REPORTS_NAV } from '@features/reports/reports.nav';
import { SALES_NAV } from '@features/sales/sales.nav';
import { SHIFT_NAV } from '@features/cash-shift/shift.nav';
import { STOCK_NAV } from '@features/stock/stock.nav';
import { USERS_NAV } from '@features/users/users.nav';
import type { UserRole } from '@core/auth/auth.model';
import type { NavGroup } from './nav.model';

/** Para sumar un módulo nuevo basta con agregar su grupo aquí y su ruta en app.routes.ts. */
export const NAV_GROUPS: NavGroup[] = [
  PLATFORM_COMPANIES_NAV,
  PLATFORM_LEDGER_NAV,
  PLATFORM_UNITS_NAV,
  PLATFORM_TAXES_NAV,
  PLATFORM_DIAN_NAV,
  { ...DASHBOARD_NAV, section: 'Operación' },
  { ...SALES_NAV, section: 'Operación' },
  { ...SHIFT_NAV, section: 'Operación' },
  { ...PRODUCTS_NAV, section: 'Inventario' },
  { ...STOCK_NAV, section: 'Inventario' },
  { ...PURCHASES_NAV, section: 'Inventario' },
  { ...ORDERS_NAV, section: 'Inventario' },
  { ...SUPPLIERS_NAV, section: 'Inventario' },
  { ...CUSTOMERS_NAV, section: 'Empresa' },
  { ...REPORTS_NAV, section: 'Empresa' },
  { ...BUSINESS_REPORTS_NAV, section: 'Empresa' },
  { ...LOCATIONS_NAV, section: 'Empresa' },
  { ...USERS_NAV, section: 'Empresa' },
  { ...DIAN_NAV, section: 'Empresa' },
  { ...DATA_EXPORT_NAV, section: 'Empresa' },
];

/** Módulos futuros: se muestran deshabilitados como referencia. */
export const UPCOMING_NAV: Pick<NavGroup, 'label' | 'icon'>[] = [];

/** Grupos del menú que ve un rol. Un grupo sin `roles` lo ven todos. */
export function navGroupsForRole(groups: NavGroup[], role: UserRole | null | undefined): NavGroup[] {
  return groups.filter((group) => !group.roles?.length || (role != null && group.roles.includes(role)));
}
