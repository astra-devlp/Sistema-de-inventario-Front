import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { httpErrorMessage } from '@core/auth/auth.service';
import { DianAdminApi } from '@features/dian/dian-admin.api';
import { PlatformDianAlerts } from '@features/dian/dian-admin.model';
import { SEVERITY_BADGES, SEVERITY_LABELS } from '@features/dian/dian-rules';
import { PageHeader } from '@shared/ui/page-header/page-header';

/** Facturación electrónica de toda la plataforma: el servicio y el cron, y cuántas alertas tiene cada empresa. */
@Component({
  selector: 'app-platform-dian-alerts-page',
  imports: [DatePipe, PageHeader],
  template: `
    <app-page-header title="Facturación electrónica" subtitle="El servicio Dian-Facturacion, su certificado y el cron, y las alertas por empresa.">
      <div actions>
        <button type="button" class="btn btn--outline" [disabled]="loading()" (click)="load()">Actualizar</button>
      </div>
    </app-page-header>
    @if (error()) {
      <p class="auth-error mb-4" role="alert">{{ error() }}</p>
    }
    @if (data(); as d) {
      <p class="hint mb-2">Actualizado {{ d.generated_at | date: 'dd/MM HH:mm' : '-0500' }}</p>
      <section class="card mb-6">
        <div class="toolbar"><h2 class="acc-panel__title">Del servicio</h2></div>
        @if (d.platform.length === 0) {
          <p class="hint p-4">Sin alertas del servicio.</p>
        } @else {
          <ul class="flex flex-col gap-2 p-4">
            @for (alert of d.platform; track alert.key) {
              <li>
                <span class="badge {{ badges[alert.severity] ?? 'badge--info' }}">{{ labels[alert.severity] ?? alert.severity }}</span>
                {{ alert.message }}
              </li>
            }
          </ul>
        }
      </section>
      <section class="card">
        <div class="toolbar"><h2 class="acc-panel__title">Por empresa</h2></div>
        @if (d.companies.length === 0) {
          <p class="hint p-4">Ninguna empresa tiene alertas.</p>
        } @else {
          <div class="table-wrap">
            <table class="table">
              <caption class="sr-only">Alertas de facturación por empresa</caption>
              <thead>
                <tr><th scope="col">Empresa</th><th scope="col">Críticas</th><th scope="col">Advertencias</th><th scope="col">Info</th><th scope="col">Tipos</th></tr>
              </thead>
              <tbody>
                @for (c of d.companies; track c.company_id) {
                  <tr [class.row--error]="(c.counts.critica ?? 0) > 0">
                    <td>{{ c.company_name }}</td>
                    <td>{{ c.counts.critica ?? 0 }}</td>
                    <td>{{ c.counts.advertencia ?? 0 }}</td>
                    <td>{{ c.counts.info ?? 0 }}</td>
                    <td>{{ kinds(c.kinds) }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </section>
    } @else if (loading()) {
      <p class="hint" role="status">Cargando…</p>
    }
  `,
})
export class PlatformDianAlertsPage {
  private readonly api = inject(DianAdminApi);
  protected readonly labels = SEVERITY_LABELS;
  protected readonly badges = SEVERITY_BADGES;
  protected readonly data = signal<PlatformDianAlerts | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);

  constructor() {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.platformAlerts().subscribe({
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

  protected kinds(kinds: Record<string, number>): string {
    return Object.entries(kinds).map(([kind, n]) => `${kind.replace(/_/g, ' ')} (${n})`).join(', ') || '—';
  }
}
