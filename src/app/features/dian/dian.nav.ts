import { COMPANY_ADMIN_ROLE } from '@core/auth/auth.model';
import type { NavGroup } from '@core/navigation/nav.model';

export const DIAN_NAV: NavGroup = {
  id: 'dian',
  label: 'Facturación electrónica',
  icon: 'alert',
  path: '/facturacion',
  items: [],
  roles: [COMPANY_ADMIN_ROLE],
};
