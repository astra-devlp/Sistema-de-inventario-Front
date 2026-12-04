import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { httpErrorMessage } from '@core/auth/auth.service';
import { formatCop } from '@core/money/money';
import { PageHeader } from '@shared/ui/page-header/page-header';
import { DashboardApi } from './dashboard.api';
import { DashboardSnapshot } from './dashboard.model';

@Component({
  selector: 'app-dashboard-page',
  imports: [PageHeader, DecimalPipe],
  templateUrl: './dashboard-page.html',
})
export class DashboardPage {
  private readonly api = inject(DashboardApi);

  protected readonly formatCop = formatCop;
  protected readonly loading = signal(true);
  protected readonly data = signal<DashboardSnapshot | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly maxAmount = computed(() => {
    const series = this.data()?.week_series ?? [];
    return Math.max(1, ...series.map((point) => Number(point.amount) || 0));
  });

  constructor() {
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

  protected width(amount: string): string {
    return `${Math.round(((Number(amount) || 0) / this.maxAmount()) * 100)}%`;
  }
}
