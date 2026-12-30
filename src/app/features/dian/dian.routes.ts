import { Routes } from '@angular/router';

export const DIAN_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'alertas' },
  { path: 'alertas', loadComponent: () => import('./pages/alerts-page').then((m) => m.DianAlertsPage) },
  { path: 'pendientes', loadComponent: () => import('./pages/pending-page').then((m) => m.DianPendingPage) },
  { path: 'numeracion', loadComponent: () => import('./pages/numbering-page').then((m) => m.DianNumberingPage) },
  { path: 'habilitacion', loadComponent: () => import('./pages/habilitation-page').then((m) => m.DianHabilitationPage) },
  { path: 'certificado', loadComponent: () => import('./pages/certificate-page').then((m) => m.DianCertificatePage) },
];
