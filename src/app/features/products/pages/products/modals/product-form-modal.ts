import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { httpErrorMessage } from '@core/auth/auth.service';
import { parseMoney } from '@core/money/money';
import { parseQuantity } from '@features/stock/quantity';
import { Modal } from '@shared/ui/modal/modal';
import { ProductsApi } from '../../../products.api';
import { baseFromFinal, priceWithTax } from '../../../tax-price';
import { Product, ProductCatalogs, ProductPayload, formatMoney, productFlags } from '../../../products.model';

const NO_CATALOGS: ProductCatalogs = { categories: [], units: [], presentations: [], taxes: [] };

@Component({
  selector: 'app-product-form-modal',
  imports: [Modal, ReactiveFormsModule],
  templateUrl: './product-form-modal.html',
})
export class ProductFormModal {
  private readonly api = inject(ProductsApi);

  readonly open = input(false);
  readonly product = input<Product | null>(null);
  readonly catalogs = input<ProductCatalogs>(NO_CATALOGS);
  readonly closed = output<void>();
  readonly saved = output<void>();

  protected readonly submitting = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(200)] }),
    category_id: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    brand: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(150)] }),
    description: new FormControl('', { nonNullable: true }),
    sku: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(80)] }),
    barcode: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(80)] }),
    unit_id: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    presentation_id: new FormControl('', { nonNullable: true }),
    cost: new FormControl('', { nonNullable: true }),
    sale_price: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    tax_id: new FormControl('', { nonNullable: true }),
    min_stock: new FormControl('0', { nonNullable: true }),
    is_active: new FormControl('true', { nonNullable: true }),
    is_service: new FormControl(false, { nonNullable: true }),
    is_open_price: new FormControl(false, { nonNullable: true }),
  });

  /** Un servicio no maneja stock: se oculta el stock mínimo. */
  protected readonly isService = signal(false);

  private readonly salePrice = signal('');
  private readonly taxId = signal('');

  /** Tarifa que aplica: la elegida; sin elegir, la por defecto al crear y ninguna al editar («Sin IVA»). */
  private readonly unitId = signal('');
  /** Peso, volumen y longitud admiten un mínimo con decimales (2,5 kg); «Cantidad», solo enteros. */
  protected readonly minStockStep = computed(() =>
    this.catalogs().units.find((u) => String(u.id) === this.unitId())?.unit_type === 'Cantidad' ? '1' : '0.001',
  );

  protected readonly appliedTax = computed(() => {
    const taxes = this.catalogs().taxes;
    if (this.taxId()) return taxes.find((t) => String(t.id) === this.taxId()) ?? null;
    return this.product() ? null : (taxes.find((t) => t.is_default) ?? null);
  });

  /** Escribir el precio con IVA incluido: el formulario calcula el precio sin IVA que se guarda. */
  protected readonly includesTax = signal(false);
  protected readonly finalInput = signal('');

  /** Lo que se cobra en la caja (vista previa; el valor definitivo lo calcula la API). */
  protected readonly priceWithTax = computed(() => {
    const charged = priceWithTax(this.salePrice(), this.appliedTax());
    return charged === null ? '' : formatMoney(charged);
  });

  /** El precio final escrito no sale exacto con esa tarifa: se avisa cuánto se cobrará. */
  protected readonly finalMismatch = computed(() => {
    if (!this.includesTax()) return null;
    const result = baseFromFinal(this.finalInput(), this.appliedTax());
    return result && result.charged !== parseMoneyValue(this.finalInput()) ? formatMoney(result.charged) : null;
  });

  protected setIncludesTax(on: boolean): void {
    this.includesTax.set(on);
    if (on) {
      const charged = priceWithTax(this.salePrice(), this.appliedTax());
      this.finalInput.set(charged ?? '');
    }
  }

  protected onFinalInput(value: string): void {
    this.finalInput.set(value);
    const result = baseFromFinal(value, this.appliedTax());
    if (result) this.form.controls.sale_price.setValue(result.base);
  }

  constructor() {
    effect(() => {
      if (!this.open()) return;
      const product = this.product();
      this.error.set(null);
      this.form.reset({
        name: product?.name ?? '',
        category_id: product ? String(product.category_id) : '',
        brand: product?.brand ?? '',
        description: product?.description ?? '',
        sku: product?.sku ?? '',
        barcode: product?.barcode ?? '',
        unit_id: product ? String(product.unit_id) : '',
        presentation_id: product?.presentation_id ? String(product.presentation_id) : '',
        cost: product?.cost != null ? String(product.cost) : '',
        sale_price: product ? String(product.sale_price) : '',
        tax_id: product?.tax_id ? String(product.tax_id) : '',
        min_stock: product ? String(product.min_stock) : '0',
        is_active: String(product?.is_active ?? true),
        is_service: product?.is_service ?? false,
        is_open_price: product?.is_open_price ?? false,
      });
      this.isService.set(this.form.controls.is_service.value);
      this.salePrice.set(this.form.controls.sale_price.value);
      this.taxId.set(this.form.controls.tax_id.value);
      this.unitId.set(this.form.controls.unit_id.value);
      this.includesTax.set(false);
      this.finalInput.set('');
    });
    this.form.controls.sale_price.valueChanges.subscribe((value) => this.salePrice.set(value));
    this.form.controls.unit_id.valueChanges.subscribe((value) => this.unitId.set(value));
    this.form.controls.tax_id.valueChanges.subscribe((value) => {
      this.taxId.set(value);
      // Con el precio final escrito, cambiar la tarifa recalcula el precio sin IVA, no lo que se cobra.
      if (this.includesTax()) this.onFinalInput(this.finalInput());
    });
    this.form.controls.is_service.valueChanges.subscribe((value) => this.isService.set(value));
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      const c = this.form.controls;
      if (c.name.invalid) this.error.set('El nombre es obligatorio');
      else if (c.category_id.invalid) this.error.set('Selecciona una categoría');
      else if (c.sku.invalid) this.error.set('El SKU es obligatorio');
      else if (c.unit_id.invalid) this.error.set('Selecciona una unidad de medida');
      else if (c.sale_price.invalid) this.error.set('El precio de venta es obligatorio');
      else this.error.set('Revisa los campos del formulario');
      return;
    }

    const raw = this.form.getRawValue();
    if (!raw.name.trim()) return this.error.set('El nombre es obligatorio');
    if (!raw.sku.trim()) return this.error.set('El SKU es obligatorio');

    const sale = parseMoney(raw.sale_price);
    if (!sale.ok) return this.error.set(sale.error);
    const unitType = this.catalogs().units.find((u) => String(u.id) === raw.unit_id)?.unit_type;
    let minStock = '0';
    if (!raw.is_service && raw.min_stock.trim()) {
      const parsedMin = parseQuantity(raw.min_stock, unitType, true);
      if (!parsedMin.ok) return this.error.set(`Stock mínimo: ${parsedMin.error}`);
      minStock = parsedMin.value;
    }
    let cost: string | null = null;
    if (raw.cost.trim()) {
      const parsedCost = parseMoney(raw.cost);
      if (!parsedCost.ok) return this.error.set(parsedCost.error);
      cost = parsedCost.value;
    }

    const payload: ProductPayload = {
      name: raw.name.trim(),
      category_id: Number(raw.category_id),
      sku: raw.sku.trim(),
      unit_id: Number(raw.unit_id),
      sale_price: sale.value,
      brand: raw.brand.trim() || null,
      description: raw.description.trim() || null,
      barcode: raw.barcode.trim() || null,
      presentation_id: raw.presentation_id ? Number(raw.presentation_id) : null,
      cost,
      tax_id: raw.tax_id ? Number(raw.tax_id) : null,
      min_stock: raw.is_service ? '0' : minStock,
      is_active: raw.is_active === 'true',
      ...productFlags(this.product(), raw.is_service, raw.is_open_price),
    };

    this.submitting.set(true);
    this.error.set(null);
    const editing = this.product();
    const request = editing ? this.api.update(editing.id, payload) : this.api.create(payload);
    request.subscribe({
      next: () => {
        this.submitting.set(false);
        this.saved.emit();
      },
      error: (err: unknown) => {
        this.submitting.set(false);
        this.error.set(httpErrorMessage(err, 'No se pudo guardar el producto'));
      },
    });
  }
}

function parseMoneyValue(raw: string): string | null {
  const parsed = parseMoney(raw);
  return parsed.ok ? parsed.value : null;
}
