import { Component, computed, inject, signal } from '@angular/core';
import { Subscription, forkJoin, of } from 'rxjs';
import { COMPANY_ADMIN_ROLE } from '@core/auth/auth.model';
import { AuthService, httpErrorMessage } from '@core/auth/auth.service';
import { formatCop } from '@core/money/money';
import { NO_LOCATION_MESSAGE, needsLocationAssignment } from '@features/locations/location-rules';
import { Location } from '@features/locations/location.model';
import { LocationsApi } from '@features/locations/locations.api';
import { PageHeader } from '@shared/ui/page-header/page-header';
import {
  IDLE_DAYS,
  IdleProduct,
  ProductOrder,
  ProfitReport,
  SalesPatterns,
  activeHours,
  barWidth,
  costedRevenue,
  daysBefore,
  formatMargin,
  formatQuantity,
  hourLabel,
  idleCsv,
  lacksCost,
  orderProducts,
  patternsCsv,
  profitCsv,
  rangeError,
  weekdayLabel,
} from '../../business-report';
import { BusinessReportApi } from '../../business-report.api';
import { bogotaToday } from '../../daily-report';

type Tab = 'ganancia' | 'horas' | 'quietos';

/** Ganancia, ventas por hora y productos quietos (Administrador y Supervisor). Todo lo calcula la API. */
@Component({
  selector: 'app-business-page',
  imports: [PageHeader],
  templateUrl: './business-page.html',
})
export class BusinessPage {
  private readonly api = inject(BusinessReportApi);
  private readonly locationsApi = inject(LocationsApi);
  protected readonly auth = inject(AuthService);
  private request: Subscription | null = null;

  protected readonly formatCop = formatCop;
  protected readonly formatQuantity = formatQuantity;
  protected readonly formatMargin = formatMargin;
  protected readonly weekdayLabel = weekdayLabel;
  protected readonly hourLabel = hourLabel;
  protected readonly barWidth = barWidth;
  protected readonly costedRevenue = costedRevenue;
  protected readonly lacksCost = lacksCost;
  protected readonly noLocationMessage = NO_LOCATION_MESSAGE;
  protected readonly idleDays = IDLE_DAYS;

  protected readonly today = bogotaToday();
  protected readonly tab = signal<Tab>('ganancia');
  protected readonly from = signal(daysBefore(this.today, 29));
  protected readonly to = signal(this.today);
  protected readonly days = signal(30);
  protected readonly order = signal<ProductOrder>('ganancia');
  /** `null`: todas las sedes que puede ver. */
  protected readonly locationId = signal<number | null>(null);
  protected readonly locations = signal<Location[]>([]);
  protected readonly assigned = signal<number[]>([]);
  protected readonly loadingLocations = signal(true);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly profit = signal<ProfitReport | null>(null);
  protected readonly patterns = signal<SalesPatterns | null>(null);
  protected readonly idle = signal<IdleProduct[] | null>(null);

  protected readonly withoutLocation = computed(
    () => !this.loadingLocations() && needsLocationAssignment(this.auth.user(), this.assigned()),
  );
  protected readonly options = computed(() => {
    if (this.auth.hasRole(COMPANY_ADMIN_ROLE)) return this.locations();
    const allowed = new Set(this.assigned());
    return this.locations().filter((l) => allowed.has(l.id));
  });
  protected readonly products = computed(() => orderProducts(this.profit()?.products ?? [], this.order()));
  protected readonly hours = computed(() => activeHours(this.patterns()?.hours ?? []));
  protected readonly hasData = computed(() => {
    if (this.tab() === 'ganancia') return this.products().length > 0;
    if (this.tab() === 'horas') return this.hours().length > 0;
    return (this.idle()?.length ?? 0) > 0;
  });

  constructor() {
    const user = this.auth.user();
    forkJoin({
      locations: this.locationsApi.list(),
      mine:
        user && !this.auth.hasRole(COMPANY_ADMIN_ROLE)
          ? this.locationsApi.userLocations(user.id)
          : of({ user_id: 0, location_ids: [] as number[] }),
    }).subscribe({
      next: ({ locations, mine }) => {
        this.locations.set(locations);
        this.assigned.set(mine.location_ids);
        this.loadingLocations.set(false);
        if (!this.withoutLocation()) this.load();
      },
      error: (err: unknown) => {
        this.loadingLocations.set(false);
        this.error.set(httpErrorMessage(err, 'No se pudieron cargar las sedes'));
      },
    });
  }

  protected setTab(tab: Tab): void {
    this.tab.set(tab);
    this.load();
  }

  protected onLocation(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.locationId.set(value ? Number(value) : null);
    this.load();
  }

  protected onFrom(event: Event): void {
    this.from.set((event.target as HTMLInputElement).value);
    this.load();
  }

  protected onTo(event: Event): void {
    this.to.set((event.target as HTMLInputElement).value);
    this.load();
  }

  protected onDays(event: Event): void {
    this.days.set(Number((event.target as HTMLSelectElement).value));
    this.load();
  }

  protected onOrder(event: Event): void {
    this.order.set((event.target as HTMLSelectElement).value as ProductOrder);
  }

  protected load(): void {
    this.request?.unsubscribe();
    this.loading.set(false);
    const tab = this.tab();
    const location = this.locationId();
    const invalid = tab === 'quietos' ? null : rangeError(this.from(), this.to());
    this.error.set(invalid);
    this.profit.set(null);
    this.patterns.set(null);
    this.idle.set(null);
    if (invalid) return;
    this.loading.set(true);
    const done = <T>(set: (value: T) => void) => ({
      next: (value: T) => {
        this.loading.set(false);
        set(value);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.error.set(httpErrorMessage(err, 'No se pudo cargar el reporte'));
      },
    });
    if (tab === 'ganancia') {
      this.request = this.api.profit(this.from(), this.to(), location).subscribe(done((v) => this.profit.set(v)));
    } else if (tab === 'horas') {
      this.request = this.api
        .salesPatterns(this.from(), this.to(), location)
        .subscribe(done((v) => this.patterns.set(v)));
    } else {
      this.request = this.api.idleProducts(this.days(), location).subscribe(done((v) => this.idle.set(v)));
    }
  }

  /** CSV con BOM y punto y coma: Excel en español lo abre en columnas. */
  protected exportCsv(): void {
    const tab = this.tab();
    let content: string;
    if (tab === 'ganancia') content = profitCsv(this.products());
    else if (tab === 'horas') {
      const patterns = this.patterns();
      if (!patterns) return;
      content = patternsCsv(patterns);
    } else content = idleCsv(this.idle() ?? []);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([`\ufeff${content}`], { type: 'text/csv;charset=utf-8' }));
    link.download = `reporte-${tab}-${this.today}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  }
}
