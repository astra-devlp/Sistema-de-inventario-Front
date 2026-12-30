import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { httpErrorMessage } from '@core/auth/auth.service';
import { DianDocumentsApi } from '@features/sales/dian-documents';
import { PageHeader } from '@shared/ui/page-header/page-header';
import { DianAdminApi } from '../dian-admin.api';
import { DianAlert, DianAlerts } from '../dian-admin.model';
import { DianTabs } from './dian-tabs';
import { SEVERITY_BADGES, SEVERITY_LABELS, alertAction, splitAlerts } from '../dian-rules';

/** No refrescar más seguido: la llamada consulta la salud de Dian-Facturacion. */
const MIN_REFRESH_MS = 2 * 60 * 1000;

@Component({
  selector: 'app-dian-alerts-page',
  imports: [DatePipe, FormsModule, RouterLink, PageHeader, DianTabs],
  templateUrl: './alerts-page.html',
})
export class DianAlertsPage {
  private readonly api = inject(DianAdminApi);
  private readonly documents = inject(DianDocumentsApi);

  protected readonly severityLabels = SEVERITY_LABELS;
  protected readonly severityBadges = SEVERITY_BADGES;
  protected readonly action = alertAction;
  protected readonly bogota = '-0500';

  protected readonly data = signal<DianAlerts | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly emailFor = signal<string | null>(null);
  protected readonly emailAddress = signal('');
  private lastLoad = 0;

  protected readonly groups = computed(() => splitAlerts(this.data()?.alerts ?? []));
  /** `modo_prueba` va como franja fija, no como tarjeta. */
  protected readonly trialMode = computed(() => this.groups().platform.find((a) => a.kind === 'modo_prueba') ?? null);
  protected readonly platformAlerts = computed(() => this.groups().platform.filter((a) => a.kind !== 'modo_prueba'));

  constructor() {
    this.load(true);
  }

  protected load(force = false): void {
    if (!force && Date.now() - this.lastLoad < MIN_REFRESH_MS) {
      this.notice.set('Las alertas se actualizaron hace menos de 2 minutos.');
      return;
    }
    this.lastLoad = Date.now();
    this.loading.set(true);
    this.error.set(null);
    this.api.alerts().subscribe({
      next: (data) => {
        this.loading.set(false);
        this.data.set(data);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.error.set(httpErrorMessage(err, 'No se pudieron cargar las alertas'));
      },
    });
  }

  protected checkStatus(alert: DianAlert): void {
    if (!alert.track_id || this.busy()) return;
    this.busy.set(true);
    this.documents.refreshStatus(alert.track_id).subscribe({
      next: (doc) => {
        this.busy.set(false);
        this.notice.set(`Estado de ${doc.document_number}: ${doc.status}.`);
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.error.set(httpErrorMessage(err, 'No se pudo consultar el estado'));
      },
    });
  }

  protected retry(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.api.retryPending().subscribe({
      next: (report) => {
        this.busy.set(false);
        this.notice.set(`Reintento: ${report.transmitted} transmitidos, ${report.failed} fallaron, ${report.overdue} vencidos.`);
        this.load(true);
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.error.set(httpErrorMessage(err, 'No se pudo reintentar'));
      },
    });
  }

  protected startEmail(alert: DianAlert): void {
    this.emailFor.set(alert.key);
    this.emailAddress.set('');
  }

  protected resend(alert: DianAlert): void {
    if (!alert.track_id || this.busy()) return;
    this.busy.set(true);
    this.documents.sendEmail(alert.track_id, this.emailAddress().trim() || null).subscribe({
      next: (delivery) => {
        this.busy.set(false);
        this.emailFor.set(null);
        this.notice.set(`Correo ${delivery.status}${delivery.recipient ? ` a ${delivery.recipient}` : ''}.`);
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.error.set(httpErrorMessage(err, 'No se pudo reenviar el correo'));
      },
    });
  }
}
