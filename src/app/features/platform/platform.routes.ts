import { Routes } from '@angular/router';

export const PLATFORM_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'empresas' },
  {
    path: 'empresas',
    loadComponent: () => import('./platform-page').then((m) => m.PlatformPage),
  },
  {
    path: 'caja',
    loadComponent: () => import('./ledger-page').then((m) => m.LedgerPage),
  },
  {
    path: 'unidades',
    loadComponent: () => import('./units-page').then((m) => m.PlatformUnitsPage),
  },
  {
    path: 'facturacion',
    loadComponent: () => import('./dian-alerts-page').then((m) => m.PlatformDianAlertsPage),
  },
  {
    path: 'iva',
    loadComponent: () => import('./taxes-page').then((m) => m.PlatformTaxesPage),
  },
];
