import { COMPANY_ADMIN_ROLE } from '@core/auth/auth.model';
import type { NavGroup } from '@core/navigation/nav.model';

export const DATA_EXPORT_NAV: NavGroup = {
  id: 'data-export',
  label: 'Tus datos',
  icon: 'download',
  path: '/datos',
  items: [],
  roles: [COMPANY_ADMIN_ROLE],
};
