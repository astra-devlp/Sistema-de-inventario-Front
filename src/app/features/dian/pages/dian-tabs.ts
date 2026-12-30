import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

/** Pestañas de la facturación electrónica. */
@Component({
  selector: 'app-dian-tabs',
  imports: [RouterLink, RouterLinkActive],
  template: `
    <nav class="flex flex-wrap gap-2 mb-4" aria-label="Facturación electrónica">
      @for (tab of tabs; track tab.path) {
        <a
          class="btn btn--sm"
          [routerLink]="tab.path"
          routerLinkActive="btn--primary"
          #rla="routerLinkActive"
          [class.btn--outline]="!rla.isActive"
          [attr.aria-current]="rla.isActive ? 'page' : null"
          >{{ tab.label }}</a
        >
      }
    </nav>
  `,
})
export class DianTabs {
  protected readonly tabs = [
    { path: '/facturacion/alertas', label: 'Alertas' },
    { path: '/facturacion/pendientes', label: 'Pendientes' },
    { path: '/facturacion/numeracion', label: 'Rangos de numeración' },
    { path: '/facturacion/habilitacion', label: 'Habilitación' },
    { path: '/facturacion/certificado', label: 'Certificado' },
  ];
}
