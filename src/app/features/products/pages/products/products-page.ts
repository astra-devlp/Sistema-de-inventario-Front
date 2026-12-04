import { Component, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { deleteConflictMessage, isConflict } from '@core/api/api-error';
import { httpErrorMessage } from '@core/auth/auth.service';
import { ConfirmModal } from '@shared/ui/confirm-modal/confirm-modal';
import { Icon } from '@shared/ui/icon/icon';
import { PageHeader } from '@shared/ui/page-header/page-header';
import { parseProductCsv } from '../../product-csv';
import { ProductsApi } from '../../products.api';
import { Product, ProductCatalogs, ProductStats, formatMoney } from '../../products.model';
import { ProductDetailModal } from './modals/product-detail-modal';
import { ProductFormModal } from './modals/product-form-modal';

type ProductModal = 'create' | 'edit' | 'detail' | 'delete' | null;

const EMPTY_CATALOGS: ProductCatalogs = { categories: [], units: [], presentations: [], taxes: [] };

@Component({
  selector: 'app-products-page',
  imports: [PageHeader, Icon, ProductFormModal, ProductDetailModal, ConfirmModal],
  templateUrl: './products-page.html',
})
export class ProductsPage {
  private readonly api = inject(ProductsApi);

  protected readonly products = signal<Product[]>([]);
  protected readonly stats = signal<ProductStats | null>(null);
  protected readonly catalogs = signal<ProductCatalogs>(EMPTY_CATALOGS);
  protected readonly query = signal('');
  protected readonly categoryId = signal<number | null>(null);
  protected readonly isActive = signal<boolean | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly importNote = signal<string | null>(null);
  protected readonly modal = signal<ProductModal>(null);
  protected readonly selected = signal<Product | null>(null);
  /** Producto que no se pudo borrar por tener historial: se propone desactivarlo. */
  protected readonly offer = signal<Product | null>(null);
  protected readonly formatMoney = formatMoney;

  private readonly categoryNames = computed(() => new Map(this.catalogs().categories.map((c) => [c.id, c.name])));
  private readonly taxById = computed(() => new Map(this.catalogs().taxes.map((t) => [t.id, t])));
  private readonly presentationNames = computed(() => new Map(this.catalogs().presentations.map((p) => [p.id, p.name])));

  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    this.api.catalogs().subscribe({
      next: (catalogs) => this.catalogs.set(catalogs),
      error: (err: unknown) => this.error.set(httpErrorMessage(err, 'No se pudieron cargar categorías, unidades e IVA')),
    });
    this.reload();
  }

  protected categoryName(product: Product): string {
    return this.categoryNames().get(product.category_id) ?? '—';
  }

  protected presentationName(product: Product): string {
    return product.presentation_id === null ? 'Unidad suelta' : (this.presentationNames().get(product.presentation_id) ?? '—');
  }

  protected unitName(product: Product): string {
    const unit = this.catalogs().units.find((u) => u.id === product.unit_id);
    return unit ? `${unit.name} (${unit.abbreviation})` : '—';
  }

  protected taxLabel(product: Product): string {
    if (product.tax_id === null) return '—';
    const tax = this.taxById().get(product.tax_id);
    if (!tax) return '—';
    return tax.is_exempt ? 'Exento' : `${Number(tax.rate)}%`;
  }

  protected open(modal: ProductModal, product: Product | null = null): void {
    this.selected.set(product);
    this.modal.set(modal);
  }

  protected close(): void {
    this.modal.set(null);
    this.selected.set(null);
  }

  protected onSearch(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.load(), 250);
  }

  protected onCategory(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.categoryId.set(value === '' ? null : Number(value));
    this.load();
  }

  protected onStatus(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.isActive.set(value === '' ? null : value === 'true');
    this.load();
  }

  protected saved(): void {
    this.close();
    this.reload();
  }

  protected remove(): void {
    const product = this.selected();
    if (!product) return;
    this.api.delete(product.id).subscribe({
      next: () => {
        this.close();
        this.reload();
      },
      error: (err: unknown) => {
        this.close();
        this.error.set(deleteConflictMessage(err, 'No se pudo eliminar el producto'));
        this.offer.set(isConflict(err) && product.is_active ? product : null);
      },
    });
  }

  protected deactivate(): void {
    const product = this.offer();
    if (!product) return;
    this.api.update(product.id, { is_active: false }).subscribe({
      next: () => this.reload(),
      error: (err: unknown) => {
        this.offer.set(null);
        this.error.set(httpErrorMessage(err, 'No se pudo desactivar el producto'));
      },
    });
  }

  protected async onImport(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.importNote.set(null);
    this.error.set(null);
    try {
      const existing = await firstValueFrom(this.api.list({ query: '', categoryId: null, isActive: null }));
      const catalogs = this.catalogs();
      const known = new Set(existing.map((product) => product.sku.trim().toLowerCase()));
      const rows = parseProductCsv(await file.text());
      let added = 0;
      let skipped = 0;
      let omitted = 0;
      for (const row of rows) {
        if (known.has(row.sku.toLowerCase())) {
          skipped++;
          continue;
        }
        const category = catalogs.categories.find((item) => item.name.toLowerCase() === row.category.toLowerCase())
          ?? (row.category ? undefined : catalogs.categories[0]);
        const unit = catalogs.units.find((item) =>
          item.abbreviation.toLowerCase() === row.unit.toLowerCase() || item.name.toLowerCase() === row.unit.toLowerCase(),
        ) ?? (row.unit ? undefined : catalogs.units[0]);
        if (!category || !unit || !row.name || !row.sku) {
          omitted++;
          continue;
        }
        await firstValueFrom(this.api.create({
          name: row.name,
          category_id: category.id,
          sku: row.sku,
          unit_id: unit.id,
          sale_price: row.price,
          brand: null,
          description: null,
          barcode: null,
          presentation_id: null,
          cost: null,
          tax_id: null,
          min_stock: 0,
          is_active: true,
        }));
        known.add(row.sku.toLowerCase());
        added++;
      }
      this.importNote.set(`Importación: ${added} nuevos, ${skipped} ya existían, ${omitted} omitidos.`);
      this.reload();
    } catch (err: unknown) {
      this.error.set(httpErrorMessage(err, 'No se pudo importar el CSV'));
    }
  }

  private reload(): void {
    this.load();
    this.api.stats().subscribe({
      next: (stats) => this.stats.set(stats),
      error: (err: unknown) => this.error.set(httpErrorMessage(err, 'No se pudieron cargar las estadísticas')),
    });
  }

  private load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.offer.set(null);
    this.api.list({ query: this.query(), categoryId: this.categoryId(), isActive: this.isActive() }).subscribe({
      next: (products) => {
        this.products.set(products);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.error.set(httpErrorMessage(err, 'No se pudieron cargar los productos'));
      },
    });
  }
}

