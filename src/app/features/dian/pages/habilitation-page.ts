import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { httpErrorMessage } from '@core/auth/auth.service';
import { PageHeader } from '@shared/ui/page-header/page-header';
import { DianAdminApi } from '../dian-admin.api';
import { Habilitation } from '../dian-admin.model';
import { STEP_LABELS, stepLink } from '../dian-rules';
import { DianTabs } from './dian-tabs';

/** Lista de chequeo para pasar a producción con la DIAN. */
@Component({
  selector: 'app-dian-habilitation-page',
  imports: [RouterLink, PageHeader, DianTabs],
  templateUrl: './habilitation-page.html',
})
export class DianHabilitationPage {
  private readonly api = inject(DianAdminApi);

  protected readonly stepLabels = STEP_LABELS;
  protected readonly stepLink = stepLink;
  protected readonly data = signal<Habilitation | null>(null);
  protected readonly error = signal<string | null>(null);

  constructor() {
    this.api.habilitation().subscribe({
      next: (data) => this.data.set(data),
      error: (err: unknown) => this.error.set(httpErrorMessage(err, 'No se pudo cargar la habilitación')),
    });
  }
}
