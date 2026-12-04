import { Component } from '@angular/core';
import { PageHeader } from '@shared/ui/page-header/page-header';
import { TaxesPanel } from './pages/taxes-panel';

@Component({
  selector: 'app-platform-taxes-page',
  imports: [PageHeader, TaxesPanel],
  template: `
    <app-page-header
      title="Tarifas de IVA"
      subtitle="Catálogo global: cada empresa elige su IVA por defecto en Configuración."
    />
    <app-taxes-panel />
  `,
})
export class PlatformTaxesPage {}
