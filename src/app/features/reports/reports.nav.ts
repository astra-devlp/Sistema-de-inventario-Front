import { STAFF_ROLES } from '@core/auth/auth.model';
import type { NavGroup } from '@core/navigation/nav.model';

/** El cierre es a ciegas para el Cajero: no hay totales ni agregados para él, ni en el menú ni por URL. */
export const REPORTS_NAV: NavGroup = {
  id: 'reports',
  label: 'Informe diario',
  icon: 'layers',
  path: '/informes',
  items: [],
  roles: [...STAFF_ROLES],
};

export const BUSINESS_REPORTS_NAV: NavGroup = {
  id: 'business',
  label: 'Reportes',
  icon: 'dollar',
  path: '/reportes',
  items: [],
  roles: [...STAFF_ROLES],
};
