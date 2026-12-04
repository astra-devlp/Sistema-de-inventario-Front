import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { httpErrorMessage } from '@core/auth/auth.service';
import { parseMoney } from '@core/money/money';
import { Modal } from '@shared/ui/modal/modal';
import { CatalogApi } from '../../../catalog.api';
import { PRICE_LISTS, Presentation, Price, PriceList, PricePayload, ProductOption, Tax, taxLabel, withTax } from '../../../catalog.model';
import { formatMoney } from '../../../products.model';

function optionalMoney(raw: string): { ok: true; value: string | null } | { ok: false; error: string } {
  const text = raw.trim();
  if (!text) return { ok: true, value: null };
  const parsed = parseMoney(text);
  return parsed.ok ? { ok: true, value: parsed.value } : parsed;
}

@Component({
  selector: 'app-price-form-modal',
  imports: [Modal, ReactiveFormsModule],
  templateUrl: './price-form-modal.html',
})
export class PriceFormModal {
  private readonly api = inject(CatalogApi);

  readonly open = input(false);
  readonly price = input<Price | null>(null);
  readonly products = input<ProductOption[]>([]);
  readonly presentations = input<Presentation[]>([]);
  readonly taxes = input<Tax[]>([]);
  readonly closed = output<void>();
  readonly saved = output<void>();

  protected readonly priceLists = PRICE_LISTS;
  protected readonly submitting = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly productOptions = computed(() =>
    this.products().filter((product) => product.is_active || product.id === this.price()?.product_id),
  );

  protected readonly form = new FormGroup({
    product_id: new FormControl('', { nonNullable: true }),
    price_list: new FormControl<PriceList>('Detal', { nonNullable: true }),
    presentation_id: new FormControl('', { nonNullable: true }),
    cost: new FormControl('', { nonNullable: true }),
    margin: new FormControl('', { nonNullable: true }),
    price_without_tax: new FormControl('', { nonNullable: true }),
  });

  private readonly productId = signal('');
  private readonly net = signal('');

  /** IVA del producto elegido; la API calcula y guarda el precio con IVA definitivo. */
  protected readonly productTax = computed(() => {
    const product = this.products().find((item) => String(item.id) === this.productId());
    return product?.tax_id != null ? this.taxes().find((tax) => tax.id === product.tax_id) : undefined;
  });
  protected readonly taxText = computed(() => taxLabel(this.productTax()));
  protected readonly grossPreview = computed(() => {
    const parsed = parseMoney(this.net());
    if (!parsed.ok) return '';
    return formatMoney(withTax(Number(parsed.value), this.productTax()));
  });

  constructor() {
    effect(() => {
      if (!this.open()) return;
      const price = this.price();
      untracked(() => {
        this.error.set(null);
        this.form.reset({
          product_id: price ? String(price.product_id) : '',
          price_list: price?.price_list ?? 'Detal',
          presentation_id: price?.presentation_id ? String(price.presentation_id) : '',
          cost: price?.cost != null ? String(price.cost) : '',
          margin: price?.margin != null ? String(price.margin) : '',
          price_without_tax: price ? String(price.price_without_tax) : '',
        });
        this.productId.set(this.form.controls.product_id.value);
        this.net.set(this.form.controls.price_without_tax.value);
      });
    });

    this.form.controls.product_id.valueChanges.pipe(takeUntilDestroyed()).subscribe((id) => {
      this.productId.set(id);
      if (!this.price() && !this.form.controls.cost.value.trim()) {
        const product = this.products().find((item) => String(item.id) === id);
        if (product?.cost != null) this.form.controls.cost.setValue(String(product.cost));
      }
    });
    this.form.controls.cost.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.applyMargin());
    this.form.controls.margin.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.applyMargin());
    this.form.controls.price_without_tax.valueChanges.pipe(takeUntilDestroyed()).subscribe((value) => this.net.set(value));
  }

  protected submit(): void {
    const raw = this.form.getRawValue();
    if (!raw.product_id) return this.error.set('Selecciona el producto');
    const net = parseMoney(raw.price_without_tax);
    if (!net.ok) return this.error.set(net.error === 'Escribe el monto' ? 'El precio sin IVA es obligatorio' : net.error);
    const cost = optionalMoney(raw.cost);
    if (!cost.ok) return this.error.set(cost.error);
    const margin = optionalMoney(raw.margin);
    if (!margin.ok) return this.error.set(margin.error);

    const payload: PricePayload = {
      product_id: Number(raw.product_id),
      price_list: raw.price_list,
      presentation_id: raw.presentation_id ? Number(raw.presentation_id) : null,
      cost: cost.value,
      margin: margin.value,
      price_without_tax: net.value,
    };
    this.submitting.set(true);
    this.error.set(null);
    const editing = this.price();
    const request = editing ? this.api.updatePrice(editing.id, payload) : this.api.createPrice(payload);
    request.subscribe({
      next: () => {
        this.submitting.set(false);
        this.saved.emit();
      },
      error: (err: unknown) => {
        this.submitting.set(false);
        this.error.set(httpErrorMessage(err, 'No se pudo guardar el precio'));
      },
    });
  }

  /** Con costo y margen se calcula el precio sin IVA; se puede ajustar a mano después. */
  private applyMargin(): void {
    const cost = parseMoney(this.form.controls.cost.value);
    const margin = parseMoney(this.form.controls.margin.value);
    if (!cost.ok || !margin.ok) return;
    const net = Math.round(Number(cost.value) * (1 + Number(margin.value) / 100) * 100) / 100;
    this.form.controls.price_without_tax.setValue(net.toFixed(2));
  }
}
