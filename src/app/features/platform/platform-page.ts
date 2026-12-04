import { Component } from '@angular/core';
import { PageHeader } from '@shared/ui/page-header/page-header';
import { CompaniesPanel } from './pages/companies-panel';

/** Pantalla del administrador de plataforma: altas de empresa y planes. */
@Component({
  selector: 'app-platform-page',
  imports: [PageHeader, CompaniesPanel],
  templateUrl: './platform-page.html',
})
export class PlatformPage {}
