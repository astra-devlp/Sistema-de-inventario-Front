import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { STOCK_KEEPER_ROLES } from '@core/auth/auth.model';
import { AuthService, httpErrorMessage } from '@core/auth/auth.service';
import { formatCop } from '@core/money/money';
import { Location } from '@features/locations/location.model';
import { NO_LOCATION_MESSAGE } from '@features/locations/location-rules';
import { Product, UnitRef } from '@features/products/products.model';
import { Icon } from '@shared/ui/icon/icon';
import { PageHeader } from '@shared/ui/page-header/page-header';
import { formatQuantity } from '../../quantity';
import { STOCK_PAGE_SIZE, StockFacade } from '../../stock.facade';
import { isNegativeQuantity, minimumFor, stockedProducts } from '../../stock-rules';
import {
  MOVEMENT_LABELS,
  MovementType,
  StockAlert,
  StockLevel,
  StockMinimum,
  StockMovement,
  StockValuation,
} from '../../stock.model';
import { InitialStockPanel } from './initial-stock-panel';
import { MinimumModal } from './minimum-modal';
import { MovementKind, MovementModal } from './movement-modal';
import { TransferPanel } from './transfer-panel';

type Tab = 'saldos' | 'movimientos' | 'traslados' | 'inicial';

@Component({
  selector: 'app-stock-page',
  imports: [DatePipe, PageHeader, Icon, MovementModal, InitialStockPanel, MinimumModal, TransferPanel],
  providers: [StockFacade],
  templateUrl: './stock-page.html',
})
export class StockPage {
  private readonly facade = inject(StockFacade);
  protected readonly auth = inject(AuthService);

  protected readonly noLocationMessage = NO_LOCATION_MESSAGE;
  protected readonly formatQuantity = formatQuantity;
  protected readonly isNegativeQuantity = isNegativeQuantity;
  protected readonly formatCop = formatCop;
  protected readonly movementLabels = MOVEMENT_LABELS;
  protected readonly movementTypes = Object.keys(MOVEMENT_LABELS) as MovementType[];

  protected readonly tab = signal<Tab>('saldos');
  protected readonly locations = signal<Location[]>([]);
  protected readonly assigned = signal<number[]>([]);
  protected readonly products = signal<Product[]>([]);
  protected readonly units = signal<UnitRef[]>([]);
  protected readonly levels = signal<Map<number, string>>(new Map());
  /** Saldo, costo promedio y valor de cada producto en la sede elegida. */
  protected readonly levelInfo = signal<Map<number, StockLevel>>(new Map());
  /** Mínimos propios de la sede; sin uno, vale el `min_stock` del producto. */
  protected readonly minimums = signal<Map<number, string>>(new Map());
  /** Alertas que decide el back (`GET /stock/alerts`): stock menor o igual al mínimo que aplica. */
  protected readonly alerts = signal<StockAlert[]>([]);
  protected readonly valuation = signal<StockValuation | null>(null);
  protected readonly minimumFor = signal<Product | null>(null);
  protected readonly movements = signal<StockMovement[]>([]);
  protected readonly hasMore = signal(false);
  protected readonly locationId = signal<number | null>(null);
  protected readonly query = signal('');
  protected readonly movementProduct = signal<number | null>(null);
  protected readonly movementType = signal<MovementType | ''>('');
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly success = signal<string | null>(null);
  protected readonly modal = signal<{ kind: MovementKind; product: Product | null } | null>(null);

  protected readonly isAdmin = computed(() => this.auth.isCompanyAdmin());
  /** Entradas: Administrador o Supervisor. Mermas, ajustes e inventario inicial: solo Administrador. */
  protected readonly canEnter = computed(() => this.auth.hasRole(...STOCK_KEEPER_ROLES));
  /** Traslados: Administrador, Supervisor y Bodega (el inventario inicial sigue siendo solo del Administrador). */
  protected readonly canTransfer = computed(() => this.auth.hasRole(...STOCK_KEEPER_ROLES));
  /** El Administrador elige entre todas las sedes; los demás, entre las que tienen asignadas. */
  protected readonly options = computed(() =>
    this.isAdmin() ? this.locations() : this.locations().filter((l) => this.assigned().includes(l.id)),
  );
  protected readonly location = computed(() => this.options().find((l) => l.id === this.locationId()) ?? null);
  /** Una sede inactiva se puede consultar, pero no recibe movimientos (409). */
  protected readonly canWriteHere = computed(() => this.location()?.is_active === true);
  protected readonly withoutLocation = computed(() => !this.loading() && this.options().length === 0);

  private readonly unitById = computed(() => new Map(this.units().map((u) => [u.id, u])));
  private readonly productById = computed(() => new Map(this.products().map((p) => [p.id, p])));

  protected readonly rows = computed(() => {
    const text = this.query().trim().toLowerCase();
    const levels = this.levels();
    return this.products()
      .filter((p) => !text || p.name.toLowerCase().includes(text) || p.sku.toLowerCase().includes(text))
      .map((product) => {
        const quantity = levels.get(product.id) ?? '0';
        const info = this.levelInfo().get(product.id);
        return {
          product,
          unit: this.unitById().get(product.unit_id),
          quantity,
          minimum: minimumFor(this.minimums().get(product.id), product.min_stock),
          averageCost: info?.average_cost ?? null,
          totalValue: info?.total_value ?? null,
          low: this.lowIds().has(product.id),
        };
      });
  });

  private readonly lowIds = computed(() => new Set(this.alerts().map((alert) => alert.product_id)));

  constructor() {
    this.facade.bootstrap().subscribe({
      next: (data) => {
        this.locations.set(data.locations);
        this.assigned.set(data.assigned);
        // Los servicios no manejan stock: no salen en existencias, entradas, mermas, ajustes ni traslados.
        this.products.set(stockedProducts(data.products));
        this.units.set(data.units);
        this.locationId.set(data.locationId);
        this.applyLevels(data.levels, data.minimums, data.alerts, data.valuation);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.error.set(httpErrorMessage(err, 'No se pudo cargar el stock'));
      },
    });
  }

  private applyLevels(
    levels: StockLevel[],
    minimums: StockMinimum[],
    alerts: StockAlert[],
    valuation: StockValuation | null,
  ): void {
    this.levels.set(new Map(levels.map((l) => [l.product_id, l.quantity])));
    this.levelInfo.set(new Map(levels.map((l) => [l.product_id, l])));
    this.minimums.set(new Map(minimums.map((m) => [m.product_id, m.min_quantity])));
    this.alerts.set(alerts);
    this.valuation.set(valuation);
  }

  protected productName(id: number): string {
    return this.productById().get(id)?.name ?? `Producto ${id}`;
  }

  protected unitLabel(product: Product): string {
    return this.unitById().get(product.unit_id)?.abbreviation ?? '';
  }

  protected setTab(tab: Tab): void {
    this.tab.set(tab);
    this.reload();
  }

  protected onLocation(event: Event): void {
    this.locationId.set(Number((event.target as HTMLSelectElement).value));
    this.reload();
  }

  protected onQuery(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  protected onMovementProduct(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.movementProduct.set(value ? Number(value) : null);
    this.reload();
  }

  protected onMovementType(event: Event): void {
    this.movementType.set((event.target as HTMLSelectElement).value as MovementType | '');
    this.reload();
  }

  protected showHistory(product: Product): void {
    this.movementProduct.set(product.id);
    this.setTab('movimientos');
  }

  protected open(kind: MovementKind, product: Product | null): void {
    this.success.set(null);
    this.modal.set({ kind, product });
  }

  protected saved(message: string): void {
    this.modal.set(null);
    this.success.set(message);
    this.reload();
  }

  protected initialSaved(): void {
    this.success.set('Inventario inicial cargado.');
    this.setTab('saldos');
  }

  protected loadMore(): void {
    this.fetchMovements(this.movements().length);
  }

  /** CSV del filtro actual (producto, tipo y sede). No cambia los saldos. */
  protected exportMovements(): void {
    const header = 'fecha,producto,tipo,cantidad,motivo';
    const lines = this.movements().map((movement) => {
      const cells = [
        movement.created_at,
        this.productName(movement.product_id),
        this.movementLabels[movement.movement_type],
        movement.quantity,
        movement.reason || '',
      ];
      return cells.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(',');
    });
    const blob = new Blob([`\ufeff${[header, ...lines].join('\n')}`], { type: 'text/csv;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'kardex.csv';
    link.click();
    URL.revokeObjectURL(link.href);
  }

  protected reload(): void {
    const locationId = this.locationId();
    this.error.set(null);
    if (locationId === null) return;
    if (this.tab() === 'movimientos') {
      this.fetchMovements(0);
      return;
    }
    if (this.tab() === 'traslados') {
      this.fetchLevels(locationId);
      return;
    }
    this.facade.levelsBundle(locationId).subscribe({
      next: ({ levels, minimums, alerts, valuation }) => this.applyLevels(levels, minimums, alerts, valuation),
      error: (err: unknown) => this.error.set(httpErrorMessage(err, 'No se pudieron cargar los saldos')),
    });
  }

  protected openMinimum(product: Product): void {
    this.success.set(null);
    this.minimumFor.set(product);
  }

  protected minimumSaved(message: string): void {
    this.minimumFor.set(null);
    this.success.set(message);
    this.reload();
  }

  protected transferSaved(message: string): void {
    this.success.set(message);
    this.fetchLevels(this.locationId()!);
  }

  protected currentMinimum(product: Product): string {
    return minimumFor(this.minimums().get(product.id), product.min_stock);
  }

  private fetchLevels(locationId: number): void {
    this.facade.levels(locationId).subscribe({
      next: (levels) => {
        this.levels.set(new Map(levels.map((l) => [l.product_id, l.quantity])));
        this.levelInfo.set(new Map(levels.map((l) => [l.product_id, l])));
      },
      error: (err: unknown) => this.error.set(httpErrorMessage(err, 'No se pudieron cargar los saldos')),
    });
  }

  private fetchMovements(offset: number): void {
    this.facade
      .movements({
        locationId: this.locationId(),
        productId: this.movementProduct(),
        movementType: this.movementType(),
        offset,
      })
      .subscribe({
        next: (page) => {
          this.movements.set(offset === 0 ? page : [...this.movements(), ...page]);
          this.hasMore.set(page.length === STOCK_PAGE_SIZE);
        },
        error: (err: unknown) => this.error.set(httpErrorMessage(err, 'No se pudo cargar el historial')),
      });
  }
}
