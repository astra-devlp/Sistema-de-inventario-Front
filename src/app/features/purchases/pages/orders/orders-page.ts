import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService, httpErrorMessage } from '@core/auth/auth.service';
import { Location } from '@features/locations/location.model';
import { LocationsApi } from '@features/locations/locations.api';
import { CatalogApi } from '@features/products/catalog.api';
import { Unit, UnitType } from '@features/products/catalog.model';
import { Product } from '@features/products/products.model';
import { ProductsApi } from '@features/products/products.api';
import { formatQuantity } from '@features/stock/quantity';
import { Icon } from '@shared/ui/icon/icon';
import { PageHeader } from '@shared/ui/page-header/page-header';
import { PurchaseDraftLine, buildPurchase } from '../../purchase-lines';
import { PurchasesApi } from '../../purchases.api';
import { Supplier } from '../../purchases.model';
import {
  COVER_DAY_OPTIONS,
  OrderGroup,
  OrderRow,
  SupplierRequest,
  WEEK_OPTIONS,
  buildRequest,
  groupBySupplier,
  orderMessage,
  rowFromSuggestion,
  whatsappUrl,
} from '../../supplier-request';
import { SupplierRequestApi } from '../../supplier-request.api';

interface ReceiveDraft {
  requestId: number;
  invoice: string;
  lines: (PurchaseDraftLine & { name: string })[];
}

/** Pedido sugerido por proveedor, pedidos pendientes y su recepción como compra. */
@Component({
  selector: 'app-orders-page',
  imports: [PageHeader, DatePipe, Icon, RouterLink],
  templateUrl: './orders-page.html',
})
export class OrdersPage {
  private readonly api = inject(SupplierRequestApi);
  private readonly purchasesApi = inject(PurchasesApi);
  private readonly locationsApi = inject(LocationsApi);
  private readonly productsApi = inject(ProductsApi);
  private readonly catalogApi = inject(CatalogApi);
  private readonly auth = inject(AuthService);

  protected readonly formatQuantity = formatQuantity;
  protected readonly weekOptions = WEEK_OPTIONS;
  protected readonly dayOptions = COVER_DAY_OPTIONS;

  protected readonly locations = signal<Location[]>([]);
  protected readonly suppliers = signal<Supplier[]>([]);
  protected readonly products = signal<Product[]>([]);
  private readonly units = signal<Unit[]>([]);
  protected readonly locationId = signal<number | null>(null);
  protected readonly weeks = signal(4);
  protected readonly days = signal(14);
  protected readonly rows = signal<OrderRow[]>([]);
  protected readonly requests = signal<SupplierRequest[]>([]);
  protected readonly receiving = signal<ReceiveDraft | null>(null);
  protected readonly printing = signal<SupplierRequest | null>(null);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  protected readonly companyName = computed(() => this.auth.company()?.name ?? '');
  protected readonly groups = computed(() => groupBySupplier(this.rows(), (id) => this.supplierName(id)));
  protected readonly addable = computed(() => {
    const listed = new Set(this.rows().map((row) => row.productId));
    return this.products().filter((product) => !listed.has(product.id));
  });
  private readonly unitByProduct = computed(() => {
    const units = new Map(this.units().map((unit) => [unit.id, unit]));
    return new Map(this.products().map((product) => [product.id, units.get(product.unit_id)]));
  });

  constructor() {
    this.locationsApi.list().subscribe({
      next: (locations) => {
        const active = locations.filter((location) => location.is_active);
        this.locations.set(active);
        this.locationId.set(active[0]?.id ?? null);
        this.load();
      },
      error: (err: unknown) => this.fail(err, 'No se pudieron cargar las sedes'),
    });
    this.purchasesApi.listSuppliers().subscribe({
      next: (rows) => this.suppliers.set(rows),
      error: (err: unknown) => this.fail(err, 'No se pudieron cargar los proveedores'),
    });
    this.productsApi.list({ query: '', categoryId: null, isActive: true }).subscribe({ next: (rows) => this.products.set(rows) });
    this.catalogApi.units().subscribe({ next: (units) => this.units.set(units) });
    this.loadRequests();
  }

  protected load(): void {
    const locationId = this.locationId();
    this.rows.set([]);
    if (locationId === null) return;
    this.loading.set(true);
    this.api.suggestion(locationId, this.weeks(), this.days()).subscribe({
      next: (rows) => {
        this.loading.set(false);
        this.rows.set(rows.map(rowFromSuggestion));
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.fail(err, 'No se pudo calcular el pedido');
      },
    });
  }

  protected onFilter(filter: 'locationId' | 'weeks' | 'days', event: Event): void {
    this[filter].set(Number((event.target as HTMLSelectElement).value));
    this.load();
  }

  protected patchRow(productId: number, change: Partial<OrderRow>): void {
    this.rows.update((rows) => rows.map((row) => (row.productId === productId ? { ...row, ...change } : row)));
  }

  protected removeRow(productId: number): void {
    this.rows.update((rows) => rows.filter((row) => row.productId !== productId));
  }

  protected addProduct(event: Event): void {
    const select = event.target as HTMLSelectElement;
    const product = this.products().find((item) => item.id === Number(select.value));
    select.value = '';
    if (!product) return;
    const unit = this.unitByProduct().get(product.id)?.abbreviation ?? '';
    this.rows.update((rows) => [
      ...rows,
      { productId: product.id, name: product.name, unit, supplierId: null, quantity: '1', suggestion: null },
    ]);
  }

  protected save(group: OrderGroup): void {
    const locationId = this.locationId();
    if (group.supplierId === null || locationId === null) return;
    const result = buildRequest(locationId, group.rows, (id) => this.unitType(id));
    if (!result.ok) {
      this.fail(null, result.errors.join(' '));
      return;
    }
    this.start();
    this.api.create(group.supplierId, result.payload).subscribe({
      next: (request) => {
        this.saving.set(false);
        const saved = new Set(group.rows.map((row) => row.productId));
        this.rows.update((rows) => rows.filter((row) => !saved.has(row.productId)));
        this.notice.set(`Pedido a ${request.supplier_name} guardado. Envíalo desde la lista de pedidos.`);
        this.loadRequests();
      },
      error: (err: unknown) => this.fail(err, 'No se pudo guardar el pedido'),
    });
  }

  protected whatsapp(request: SupplierRequest): string {
    return whatsappUrl(request.supplier_phone, orderMessage(request, this.companyName()));
  }

  /** La hoja se pinta y el navegador la imprime o la guarda como PDF. */
  protected print(request: SupplierRequest): void {
    this.printing.set(request);
    setTimeout(() => window.print());
  }

  protected cancel(request: SupplierRequest): void {
    if (!window.confirm(`¿Cancelar el pedido a ${request.supplier_name}?`)) return;
    this.start();
    this.api.cancel(request.id).subscribe({
      next: () => this.done('Pedido cancelado.'),
      error: (err: unknown) => this.fail(err, 'No se pudo cancelar el pedido'),
    });
  }

  protected openReceive(request: SupplierRequest): void {
    this.receiving.set({
      requestId: request.id,
      invoice: '',
      lines: request.lines.map((line) => ({
        key: line.product_id,
        productId: line.product_id,
        name: line.product_name,
        quantity: formatQuantity(line.quantity),
        cost: '',
      })),
    });
  }

  protected patchReceive(key: number, change: { quantity?: string; cost?: string }): void {
    this.receiving.update((draft) =>
      draft ? { ...draft, lines: draft.lines.map((line) => (line.key === key ? { ...line, ...change } : line)) } : null,
    );
  }

  protected removeReceive(key: number): void {
    this.receiving.update((draft) => (draft ? { ...draft, lines: draft.lines.filter((line) => line.key !== key) } : null));
  }

  protected setInvoice(event: Event): void {
    const invoice = (event.target as HTMLInputElement).value;
    this.receiving.update((draft) => (draft ? { ...draft, invoice } : null));
  }

  protected receive(request: SupplierRequest): void {
    const draft = this.receiving();
    if (!draft) return;
    const result = buildPurchase(
      { supplierId: request.supplier_id, locationId: request.location_id, invoice: draft.invoice, lines: draft.lines },
      (id) => this.unitType(id),
    );
    if (!result.ok) {
      this.fail(null, result.errors.join(' '));
      return;
    }
    this.start();
    this.purchasesApi.receive(result.supplierId, { ...result.payload, request_id: request.id }).subscribe({
      next: (order) => {
        this.receiving.set(null);
        this.done(`La compra entró al stock de ${order.location_name}: ${order.lines.length} ${order.lines.length === 1 ? 'producto' : 'productos'}.`);
        this.load();
      },
      error: (err: unknown) => this.fail(err, 'No se pudo recibir el pedido'),
    });
  }

  protected supplierName(id: number): string {
    return this.suppliers().find((supplier) => supplier.id === id)?.name ?? 'Proveedor';
  }

  private unitType(productId: number): UnitType | null {
    return this.unitByProduct().get(productId)?.unit_type ?? null;
  }

  private loadRequests(): void {
    this.api.list().subscribe({
      next: (rows) => this.requests.set(rows),
      error: (err: unknown) => this.fail(err, 'No se pudieron cargar los pedidos'),
    });
  }

  private start(): void {
    this.saving.set(true);
    this.error.set(null);
    this.notice.set(null);
  }

  private done(notice: string): void {
    this.saving.set(false);
    this.notice.set(notice);
    this.loadRequests();
  }

  private fail(err: unknown, fallback: string): void {
    this.saving.set(false);
    this.notice.set(null);
    this.error.set(err ? httpErrorMessage(err, fallback) : fallback);
  }
}
