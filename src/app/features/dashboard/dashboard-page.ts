import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService, httpErrorMessage } from '@core/auth/auth.service';
import { DianAdminApi } from '@features/dian/dian-admin.api';
import { NumberingAlert } from '@features/dian/dian-admin.model';
import { formatCop } from '@core/money/money';
import { formatQuantity } from '@features/stock/quantity';
import { StockAlert } from '@features/stock/stock.model';
import { PageHeader } from '@shared/ui/page-header/page-header';
import { DashboardApi } from './dashboard.api';
import { weekChartRows } from './dashboard-rules';
import { DashboardSnapshot } from './dashboard.model';

@Component({
  selector: 'app-dashboard-page',
  imports: [PageHeader, DecimalPipe, RouterLink],
  templateUrl: './dashboard-page.html',
})
export class DashboardPage {
  private readonly api = inject(DashboardApi);
  private readonly dianApi = inject(DianAdminApi);

  protected readonly formatCop = formatCop;
  protected readonly formatQuantity = formatQuantity;
  protected readonly lowStock = signal<StockAlert[]>([]);
  /** Avisos de numeración DIAN (solo Administrador): pocos números, vence pronto o sin rango vigente. */
  protected readonly numberingAlerts = signal<NumberingAlert[]>([]);
  protected readonly loading = signal(true);
  protected readonly data = signal<DashboardSnapshot | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly weekRows = computed(() => {
    const data = this.data();
    return data ? weekChartRows(data.week_series, data.previous_week_series) : [];
  });
  protected readonly hasWeekSales = computed(() => this.weekRows().some((row) => Number(row.amount) > 0));
  protected readonly hasPrevious = computed(() => this.weekRows().some((row) => row.previousHeight !== null));

  constructor() {
    // Es un aviso: si falla, el dashboard sigue sin él.
    this.api.lowStock().subscribe({ next: (rows) => this.lowStock.set(rows), error: () => this.lowStock.set([]) });
    if (inject(AuthService).isCompanyAdmin()) {
      this.dianApi.numbering().subscribe({ next: (data) => this.numberingAlerts.set(data.alerts), error: () => undefined });
    }
    this.api.snapshot().subscribe({
      next: (data) => {
        this.data.set(data);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.error.set(httpErrorMessage(err, 'No se pudo cargar el dashboard'));
      },
    });
  }

  protected readonly maxQuantity = computed(() => {
    const products = this.data()?.top_products ?? [];
    return Math.max(1, ...products.map((product) => Number(product.quantity) || 0));
  });

  protected share(quantity: string): string {
    return `${Math.round(((Number(quantity) || 0) / this.maxQuantity()) * 100)}%`;
  }
}
