import { COMPANY_ROLES } from '@core/auth/auth.model';
import type { NavGroup } from '@core/navigation/nav.model';

/** La caja es el inicio del Cajero; Supervisor y Administrador también venden. */
export const SALES_NAV: NavGroup = {
  id: 'sales',
  label: 'Venta',
  icon: 'cart',
  items: [
    { label: 'Caja', icon: 'cart', path: '/venta' },
    { label: 'Historial', icon: 'printer', path: '/venta/historial' },
  ],
  roles: [...COMPANY_ROLES],
};
