import { Component } from '@angular/core';
import { PageHeader } from '@shared/ui/page-header/page-header';
import { UnitsPanel } from './pages/units-panel';

@Component({
  selector: 'app-platform-units-page',
  imports: [PageHeader, UnitsPanel],
  template: `
    <app-page-header
      title="Unidades de medida"
      subtitle="Catálogo global: todas las empresas las usan en productos. Solo la plataforma las crea o edita."
    />
    <app-units-panel />
  `,
})
export class PlatformUnitsPage {}
