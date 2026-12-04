import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { httpErrorMessage } from '@core/auth/auth.service';
import { Location } from '@features/locations/location.model';
import { LocationsApi } from '@features/locations/locations.api';
import { CatalogApi } from '@features/products/catalog.api';
import { Unit, UnitType } from '@features/products/catalog.model';
import { Product, formatMoney } from '@features/products/products.model';
import { ProductsApi } from '@features/products/products.api';
import { formatQuantity } from '@features/stock/quantity';
import { Icon } from '@shared/ui/icon/icon';
import { PageHeader } from '@shared/ui/page-header/page-header';
import { MAX_PURCHASE_LINES, PurchaseDraftLine, buildPurchase, emptyLine } from './purchase-lines';
import { PurchasesApi } from './purchases.api';
import { PurchaseOrder, Supplier } from './purchases.model';

@Component({
  selector: 'app-purchases-page',
  imports: [PageHeader, DatePipe, Icon],
  templateUrl: './purchases-page.html',
  styles: `
    .purchase-forms {
      align-items: start;
    }

    .purchase-forms > .card {
      min-width: 0;
      width: 100%;
    }

    .purchase-lines {
      display: grid;
      gap: 0.5rem;
    }

    .purchase-line {
      display: grid;
      grid-template-columns: minmax(0, 3fr) minmax(0, 1fr) minmax(0, 1fr) auto;
      gap: 0.5rem;
      align-items: end;
    }

    .purchase-detail td {
      background: var(--surface-muted, transparent);
    }

    .purchase-actions {
      display: flex;
      justify-content: flex-end;
    }

    @media (max-width: 860px) {
      .purchase-line {
        grid-template-columns: 1fr 1fr;
      }

      .purchase-line > :first-child {
        grid-column: 1 / -1;
      }

      .purchase-actions .btn {
        width: 100%;
      }
    }
  `,
})
export class PurchasesPage {
  private readonly api = inject(PurchasesApi);
  private readonly locationsApi = inject(LocationsApi);
  private readonly productsApi = inject(ProductsApi);
  private readonly catalogApi = inject(CatalogApi);

  protected readonly suppliers = signal<Supplier[]>([]);
  protected readonly orders = signal<PurchaseOrder[]>([]);
  protected readonly locations = signal<Location[]>([]);
  protected readonly products = signal<Product[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly name = signal('');
  protected readonly phone = signal('');
  protected readonly taxId = signal('');
  protected readonly supplierId = signal<number | null>(null);
  protected readonly locationId = signal<number | null>(null);
  protected readonly invoice = signal('');
  protected readonly lines = signal<PurchaseDraftLine[]>([emptyLine(1)]);
  protected readonly expandedId = signal<number | null>(null);
  protected readonly saving = signal(false);
  protected readonly maxLines = MAX_PURCHASE_LINES;
  protected readonly formatQuantity = formatQuantity;
  protected readonly formatMoney = formatMoney;
  private nextKey = 2;
  private readonly units = signal<Unit[]>([]);
  private readonly unitTypeByProduct = computed(() => {
    const byUnit = new Map(this.units().map((unit) => [unit.id, unit.unit_type]));
    return new Map(this.products().map((product) => [product.id, byUnit.get(product.unit_id) ?? null]));
  });

  constructor() {
    this.locationsApi.list().subscribe({ next: (locations) => this.locations.set(locations) });
    this.productsApi.list({ query: '', categoryId: null, isActive: true }).subscribe({ next: (products) => this.products.set(products) });
    this.catalogApi.units().subscribe({ next: (units) => this.units.set(units) });
    this.reload();
  }

  protected reload(): void {
    this.api.listSuppliers().subscribe({
      next: (rows) => this.suppliers.set(rows),
      error: (err: unknown) => this.error.set(httpErrorMessage(err, 'No se pudieron cargar los proveedores')),
    });
    this.api.listOrders().subscribe({
      next: (rows) => this.orders.set(rows),
      error: () => this.orders.set([]),
    });
  }

  protected createSupplier(): void {
    this.error.set(null);
    this.api.createSupplier({
      name: this.name().trim(),
      phone: this.phone().trim() || null,
      tax_id: this.taxId().trim() || null,
    }).subscribe({
      next: () => {
        this.name.set('');
        this.phone.set('');
        this.taxId.set('');
        this.notice.set('Proveedor guardado.');
        this.reload();
      },
      error: (err: unknown) => this.error.set(httpErrorMessage(err, 'No se pudo guardar el proveedor')),
    });
  }

  protected addLine(): void {
    if (this.lines().length >= MAX_PURCHASE_LINES) return;
    this.lines.update((lines) => [...lines, emptyLine(this.nextKey++)]);
  }

  protected removeLine(key: number): void {
    this.lines.update((lines) => (lines.length > 1 ? lines.filter((line) => line.key !== key) : lines));
  }

  protected patchLine(key: number, change: Partial<Omit<PurchaseDraftLine, 'key'>>): void {
    this.lines.update((lines) => lines.map((line) => (line.key === key ? { ...line, ...change } : line)));
  }

  protected unitLabel(productId: number | null): string {
    const product = this.products().find((item) => item.id === productId);
    return this.units().find((unit) => unit.id === product?.unit_id)?.abbreviation ?? '';
  }

  protected toggle(order: PurchaseOrder): void {
    this.expandedId.update((id) => (id === order.id ? null : order.id));
  }

  protected receive(): void {
    const result = buildPurchase(
      { supplierId: this.supplierId(), locationId: this.locationId(), invoice: this.invoice(), lines: this.lines() },
      (productId): UnitType | null => this.unitTypeByProduct().get(productId) ?? null,
    );
    if (!result.ok) {
      this.notice.set(null);
      this.error.set(result.errors.join(' '));
      return;
    }
    this.error.set(null);
    this.saving.set(true);
    this.api.receive(result.supplierId, result.payload).subscribe({
      next: (order) => {
        this.saving.set(false);
        this.notice.set(`La compra entró al stock de ${order.location_name}: ${order.lines.length} producto(s).`);
        this.invoice.set('');
        this.lines.set([emptyLine(this.nextKey++)]);
        this.expandedId.set(order.id);
        this.reload();
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.error.set(httpErrorMessage(err, 'No se pudo registrar la compra'));
      },
    });
  }
}
