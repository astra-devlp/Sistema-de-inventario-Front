import { PLATFORM_ROLE } from '@core/auth/auth.model';
import type { NavGroup } from '@core/navigation/nav.model';

/** Enlaces directos del administrador de plataforma (sin acordeón: al entrar ya se ven). */
export const PLATFORM_COMPANIES_NAV: NavGroup = {
  id: 'platform-companies',
  label: 'Empresas y planes',
  icon: 'shield',
  path: '/plataforma/empresas',
  items: [],
  roles: [PLATFORM_ROLE],
};

export const PLATFORM_LEDGER_NAV: NavGroup = {
  id: 'platform-ledger',
  label: 'Gastos e ingresos',
  icon: 'dollar',
  path: '/plataforma/caja',
  items: [],
  roles: [PLATFORM_ROLE],
};

export const PLATFORM_UNITS_NAV: NavGroup = {
  id: 'platform-units',
  label: 'Unidades',
  icon: 'ruler',
  path: '/plataforma/unidades',
  items: [],
  roles: [PLATFORM_ROLE],
};

export const PLATFORM_TAXES_NAV: NavGroup = {
  id: 'platform-taxes',
  label: 'IVA',
  icon: 'percent',
  path: '/plataforma/iva',
  items: [],
  roles: [PLATFORM_ROLE],
};

export const PLATFORM_DIAN_NAV: NavGroup = {
  id: 'platform-dian',
  label: 'Facturación electrónica',
  icon: 'alert',
  path: '/plataforma/facturacion',
  items: [],
  roles: [PLATFORM_ROLE],
};
