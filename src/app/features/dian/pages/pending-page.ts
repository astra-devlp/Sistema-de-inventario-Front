import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { httpErrorMessage } from '@core/auth/auth.service';
import { formatCop } from '@core/money/money';
import { documentTypeLabel } from '@features/sales/dian-documents';
import { PageHeader } from '@shared/ui/page-header/page-header';
import { DianAdminApi } from '../dian-admin.api';
import { PendingDocument } from '../dian-admin.model';
import { DianTabs } from './dian-tabs';

/** Documentos en contingencia: se reintentan solos durante 48 horas; aquí se ven y se reintentan a mano. */
@Component({
  selector: 'app-dian-pending-page',
  imports: [DatePipe, RouterLink, PageHeader, DianTabs],
  templateUrl: './pending-page.html',
})
export class DianPendingPage {
  private readonly api = inject(DianAdminApi);

  protected readonly docLabel = documentTypeLabel;
  protected readonly formatCop = formatCop;
  protected readonly bogota = '-0500';
  protected readonly rows = signal<PendingDocument[]>([]);
  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  constructor() {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.pending().subscribe({
      next: (rows) => {
        this.loading.set(false);
        this.rows.set(rows);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.error.set(httpErrorMessage(err, 'No se pudieron cargar los pendientes'));
      },
    });
  }

  protected retry(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.api.retryPending().subscribe({
      next: (report) => {
        this.busy.set(false);
        this.notice.set(`Reintento: ${report.transmitted} transmitidos, ${report.failed} siguen fallando, ${report.overdue} vencidos.`);
        this.load();
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.error.set(httpErrorMessage(err, 'No se pudo reintentar'));
      },
    });
  }
}
