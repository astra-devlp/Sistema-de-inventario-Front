import { Component, ElementRef, HostListener, computed, inject, signal, viewChild } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService, httpErrorMessage } from '@core/auth/auth.service';
import { formatCop, parseMoney } from '@core/money/money';
import { Modal } from '@shared/ui/modal/modal';
import { Shift } from '@features/cash-shift/shift.model';
import { formatQuantity } from '../../../stock/quantity';
import { shortageLines } from '../../../stock/stock-errors';
import { ConfirmModal } from '@shared/ui/confirm-modal/confirm-modal';
import { PageHeader } from '@shared/ui/page-header/page-header';
import {
  CartLine,
  PresentationRef,
  addProduct,
  cartPreviewTotal,
  decideLookup,
  lineDiscountError,
  lineKey,
  linePrice,
  linesWithoutListPrice,
  listPrice,
  needsOpenPrice,
  removeLine,
  setLineDiscount,
  setLineQuantity,
} from '../../cart';
import { authErrorKind, lockSeconds } from '../../authorization';
import { PendingCharge } from '../../pending-charge';
import { HeldSale, discardHeld, heldStorageKey, holdSale, parseHeld, resumeSale } from '../../held-sales';
import { SaleFacade, UnitTypes } from '../../sale.facade';
import { LineDiscountInput, centsToMoney, lineNetCents, lineTotal } from '../../sale-math';
import { saleErrorKind, saleErrorMessage, saleRowErrors } from '../../sale-errors';
import { AuthorizationPayload } from '../../return.model';
import { DianDocument } from '../../dian-documents';
import { DEFAULT_PRICE_LIST, LookupResponse, PRICE_LISTS, PosProduct, PriceList, Sale, SaleItemPayload } from '../../sale.model';
import { ScanQueue, ScanResult } from '../../scan-queue';
import { AuthDialog } from './auth-dialog';
import { ChargeModal, ChargeRequest } from './charge-modal';
import { Receipt } from './receipt';
import { SaleDetail } from './sale-detail';

@Component({
  selector: 'app-sale-page',
  imports: [DatePipe, FormsModule, PageHeader, ChargeModal, Receipt, ConfirmModal, SaleDetail, AuthDialog, Modal],
  providers: [SaleFacade],
  templateUrl: './sale-page.html',
})
export class SalePage {
  private readonly facade = inject(SaleFacade);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchBox');

  protected readonly formatCop = formatCop;
  protected readonly formatQuantity = formatQuantity;
  protected readonly lineTotal = lineTotal;
  protected readonly lineKey = lineKey;
  protected readonly discountError = lineDiscountError;
  protected readonly priceLists = PRICE_LISTS;

  /** Lista de precios de la venta entera. Vuelve a Detal al terminar o vaciar la venta. */
  protected readonly priceList = signal<PriceList>(DEFAULT_PRICE_LIST);

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly shift = signal<Shift | null>(null);
  private readonly unitTypes = signal<UnitTypes>(new Map());

  protected readonly query = signal('');
  protected readonly looking = signal(false);
  protected readonly notice = signal<string | null>(null);
  protected readonly choices = signal<PosProduct[]>([]);
  protected readonly choicesMore = signal(false);

  protected readonly lines = signal<CartLine[]>([]);
  protected readonly qtyErrors = signal<Map<string, string>>(new Map());
  /** Errores del servidor por renglón: posición en el carrito (el índice de la API empieza en 0). */
  protected readonly rowErrors = signal<Map<number, string>>(new Map());
  protected readonly shortages = signal<string[]>([]);

  /** Descuentos u obsequios: el cajero necesita la autorización de un supervisor si pasan del tope de la empresa. */
  protected readonly authOpen = signal(false);
  protected readonly authError = signal<string | null>(null);
  protected readonly authLockedUntil = signal<number | null>(null);
  /** El cobro que el API rechazó pidiendo autorización: se reenvía con las credenciales (que no se guardan). */
  private authRequest: ChargeRequest | null = null;

  protected readonly chargeOpen = signal(false);
  protected readonly charging = signal(false);
  protected readonly chargeError = signal<string | null>(null);

  /** Cobro enviado sin respuesta definitiva (red caída o 5xx): puede o no haberse cobrado. */
  protected readonly pending = signal<PendingCharge | null>(null);
  protected readonly discardOpen = signal(false);

  protected readonly receipt = signal<Sale | null>(null);
  /** Factura electrónica de la venta mostrada (la carga el detalle). */
  protected readonly receiptInvoice = signal<DianDocument | null>(null);
  protected readonly receiptNote = signal<string | null>(null);
  protected readonly receiptQuery = signal('');
  protected readonly receiptBusy = signal(false);
  protected readonly receiptError = signal<string | null>(null);

  /** Ventas en espera de este cajero (solo el carrito; ver held-sales.ts). */
  protected readonly held = signal<HeldSale[]>([]);
  protected readonly holdError = signal<string | null>(null);
  protected readonly canHold = computed(
    () => this.lines().length > 0 && this.pending() === null && !this.charging() && !this.chargeOpen(),
  );

  protected readonly total = computed(() => cartPreviewTotal(this.lines(), this.priceList()));
  protected readonly discountErrors = computed(
    () =>
      new Map(
        this.lines().flatMap((line) => {
          const e = lineDiscountError(line, this.priceList());
          return e ? [[lineKey(line), e] as [string, string]] : [];
        }),
      ),
  );
  /** Renglones sin precio en la lista elegida: el back los rechazaría (`sin_precio_en_lista`). */
  protected readonly missingListPrice = computed(
    () => new Set(linesWithoutListPrice(this.lines(), this.priceList()).map((line) => lineKey(line))),
  );
  protected readonly canCharge = computed(
    () =>
      this.lines().length > 0 &&
      this.qtyErrors().size === 0 &&
      this.discountErrors().size === 0 &&
      this.missingListPrice().size === 0 &&
      !this.charging() &&
      this.shift() !== null &&
      this.pending() === null,
  );

  constructor() {
    this.facade.bootstrap().subscribe({
      next: ({ shift, unitTypes }) => {
        if (shift === null) {
          void this.router.navigate(['/turno']);
          return;
        }
        this.shift.set(shift);
        this.unitTypes.set(unitTypes);
        this.finishLoading();
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.error.set(httpErrorMessage(err, 'No se pudo cargar el turno'));
      },
    });
  }

  private finishLoading(): void {
    this.loading.set(false);
    this.pending.set(this.facade.pendingFor(this.auth.user()?.id));
    this.held.set(parseHeld(this.heldKey() ? localStorage.getItem(this.heldKey()!) : null));
    this.focusSearch();
  }

  // ---- ventas en espera ----

  private heldKey(): string | null {
    const id = this.auth.user()?.id;
    return id === undefined ? null : heldStorageKey(id);
  }

  private saveHeld(held: HeldSale[]): void {
    this.held.set(held);
    const key = this.heldKey();
    if (!key) return;
    if (held.length === 0) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(held));
  }

  protected heldTotal(sale: HeldSale): string {
    return cartPreviewTotal(sale.lines);
  }

  @HostListener('document:keydown.f8', ['$event'])
  protected holdShortcut(event: Event): void {
    event.preventDefault();
    if (this.canHold()) this.hold();
  }

  protected hold(): void {
    if (!this.canHold()) return;
    const result = holdSale(this.held(), this.lines(), new Date(), crypto.randomUUID());
    if (!result.ok) {
      this.holdError.set(result.error);
      return;
    }
    this.holdError.set(null);
    this.saveHeld(result.held);
    this.clear();
  }

  protected resume(id: string): void {
    if (this.pending() !== null || this.charging()) return;
    const result = resumeSale(this.held(), id, this.lines(), new Date(), crypto.randomUUID());
    if (!result) return;
    this.holdError.set(null);
    this.saveHeld(result.held);
    this.clear();
    this.lines.set(result.lines);
  }

  protected discard(id: string): void {
    this.saveHeld(discardHeld(this.held(), id));
  }

  protected focusSearch(): void {
    setTimeout(() => this.searchInput()?.nativeElement.focus());
  }

  private unitTypeOf(product: PosProduct) {
    return this.unitTypes().get(product.unit_id) ?? null;
  }

  private resetServerErrors(): void {
    this.rowErrors.set(new Map());
    this.shortages.set([]);
  }

  // ---- búsqueda y escaneo ----

  /** Códigos escaneados: se consultan uno a la vez y en orden; ninguno se pierde aunque la red vaya lenta. */
  private readonly scans = new ScanQueue<LookupResponse>(
    (code) => this.facade.lookup(code),
    (code, result) => this.onLookup(code, result),
    () => {
      this.looking.set(false);
      this.focusSearch();
    },
  );

  /**
   * Enter (el lector de códigos teclea el código y Enter): la casilla queda vacía de una vez para el siguiente
   * escaneo y el código entra a la cola.
   */
  protected search(): void {
    const q = this.query().trim();
    if (!q) return;
    this.query.set('');
    if (!this.scans.busy) {
      // Una tanda nueva de escaneos: se limpian los avisos y opciones de la anterior.
      this.notice.set(null);
      this.choices.set([]);
    }
    this.looking.set(true);
    this.scans.push(q);
  }

  /** Lo que se hace con la respuesta de un código, según `match`. Los avisos de una misma tanda se suman. */
  private onLookup(q: string, result: ScanResult<LookupResponse>): void {
    if (!result.ok) {
      // El 409 de producto inactivo trae su propio mensaje: se muestra tal cual.
      this.addNotice(`${httpErrorMessage(result.error, 'No se pudo buscar el producto')} («${q}»)`);
      return;
    }
    const decision = decideLookup(result.value);
    if (decision.action === 'add') this.add(decision.product, decision.presentation);
    else if (decision.action === 'choose') {
      this.choices.set(decision.products);
      this.choicesMore.set(decision.hasMore);
    } else this.addNotice(`Sin resultados para «${q}»`);
  }

  private addNotice(text: string): void {
    const current = this.notice();
    this.notice.set(current ? `${current} · ${text}` : text);
  }

  protected choose(product: PosProduct, presentation?: PresentationRef): void {
    this.choices.set([]);
    this.add(product, presentation);
    this.focusSearch();
  }

  /** Producto de precio abierto esperando que la caja digite su precio. */
  protected readonly openPriceFor = signal<PosProduct | null>(null);
  protected readonly openPriceValue = signal('');
  protected readonly openPriceError = signal<string | null>(null);

  protected confirmOpenPrice(): void {
    const product = this.openPriceFor();
    if (!product) return;
    const parsed = parseMoney(this.openPriceValue());
    if (!parsed.ok) return this.openPriceError.set(parsed.error);
    if (/^0+\.00$/.test(parsed.value)) return this.openPriceError.set('El precio debe ser mayor que cero');
    this.openPriceFor.set(null);
    this.add(product, undefined, parsed.value);
    this.focusSearch();
  }

  protected cancelOpenPrice(): void {
    this.openPriceFor.set(null);
    this.focusSearch();
  }

  private add(product: PosProduct, presentation?: PresentationRef, openPrice?: string): void {
    if (!openPrice && needsOpenPrice(product, presentation)) {
      this.openPriceValue.set('');
      this.openPriceError.set(null);
      this.openPriceFor.set(product);
      return;
    }
    const result = addProduct(this.lines(), product, this.unitTypeOf(product), presentation, openPrice);
    if (!result.ok) {
      this.notice.set(result.error);
      return;
    }
    this.receipt.set(null);
    this.receiptInvoice.set(null);
    this.receiptNote.set(null);
    this.lines.set(result.lines);
    this.resetServerErrors();
  }

  // ---- carrito ----

  protected changeQuantity(line: CartLine, event: Event): void {
    const input = event.target as HTMLInputElement;
    const key = lineKey(line);
    const result = setLineQuantity(this.lines(), key, input.value);
    const errors = new Map(this.qtyErrors());
    if (result.ok) {
      errors.delete(key);
      this.lines.set(result.lines);
      this.resetServerErrors();
      input.value = result.lines.find((l) => lineKey(l) === key)?.quantity ?? input.value;
    } else {
      errors.set(key, result.error);
    }
    this.qtyErrors.set(errors);
  }

  protected changeImei(line: CartLine, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    const key = lineKey(line);
    this.lines.set(this.lines().map((row) => (lineKey(row) === key ? { ...row, imei: value } : row)));
  }

  // ---- descuentos y obsequios (por renglón; los valida el back y, si pasan del tope, los autoriza un supervisor) ----

  /** El tipo de descuento de un renglón: ninguno, porcentaje, dinero u obsequio. */
  protected discountKind(line: CartLine): 'none' | 'percent' | 'amount' | 'gift' {
    return line.discount?.kind ?? 'none';
  }

  protected discountValue(line: CartLine): string {
    return line.discount && line.discount.kind !== 'gift' ? line.discount.value : '';
  }

  /** Precio × cantidad antes del descuento, y el total ya descontado, para mostrar los dos. */
  protected listTotal(line: CartLine): string {
    return lineTotal(linePrice(line, this.priceList()), line.quantity);
  }

  protected netTotal(line: CartLine): string {
    return centsToMoney(lineNetCents({ priceWithTax: linePrice(line, this.priceList()), quantity: line.quantity, discount: line.discount }));
  }

  /** Precio del renglón en la lista de la venta; `null` si no lo tiene. */
  protected priceOf(line: CartLine): string | null {
    return listPrice(line, this.priceList());
  }

  /** Precio que muestra la búsqueda: el de la lista elegida, o `null` si el producto no está en ella. */
  protected searchPrice(item: { price_with_tax: string; list_prices?: Partial<Record<PriceList, string>> }): string | null {
    const list = this.priceList();
    return list === DEFAULT_PRICE_LIST ? item.price_with_tax : (item.list_prices?.[list] ?? null);
  }

  protected changePriceList(value: string): void {
    if (!PRICE_LISTS.includes(value as PriceList)) return;
    this.priceList.set(value as PriceList);
    this.resetServerErrors();
  }

  protected changeDiscountKind(line: CartLine, event: Event): void {
    const kind = (event.target as HTMLSelectElement).value as 'none' | 'percent' | 'amount' | 'gift';
    const discount: LineDiscountInput | null =
      kind === 'none' ? null : kind === 'gift' ? { kind: 'gift' } : { kind, value: this.discountValue(line) };
    this.applyDiscount(line, discount);
  }

  protected changeDiscountValue(line: CartLine, event: Event): void {
    const kind = line.discount?.kind;
    if (kind !== 'percent' && kind !== 'amount') return;
    const value = (event.target as HTMLInputElement).value.trim();
    this.applyDiscount(line, value === '' ? { kind, value: '' } : { kind, value });
  }

  /** Guarda el descuento aunque todavía sea inválido (se muestra su error); el cobro se bloquea mientras lo sea. */
  private applyDiscount(line: CartLine, discount: LineDiscountInput | null): void {
    const key = lineKey(line);
    const checked = setLineDiscount(this.lines(), key, discount, this.priceList());
    const next = checked.ok
      ? checked.lines
      : this.lines().map((row) => (lineKey(row) === key && discount ? { ...row, discount } : row));
    this.lines.set(next);
    this.resetServerErrors();
  }

  protected remove(line: CartLine): void {
    const key = lineKey(line);
    this.lines.set(removeLine(this.lines(), key));
    const errors = new Map(this.qtyErrors());
    errors.delete(key);
    this.qtyErrors.set(errors);
    this.resetServerErrors();
    this.focusSearch();
  }

  protected clear(): void {
    this.lines.set([]);
    this.priceList.set(DEFAULT_PRICE_LIST);
    this.qtyErrors.set(new Map());
    this.resetServerErrors();
    this.focusSearch();
  }

  // ---- cobro ----

  protected openCharge(): void {
    if (!this.canCharge()) return;
    this.chargeError.set(null);
    this.chargeOpen.set(true);
  }

  protected closeCharge(): void {
    if (this.charging()) return;
    this.chargeOpen.set(false);
    this.focusSearch();
  }

  /**
   * Envía la venta. La clave de idempotencia es una por intento: se reutiliza solo si el cuerpo es idéntico (reintento
   * tras un fallo de red o un 5xx) y se renueva al confirmarse la venta.
   */
  protected charge(request: ChargeRequest, authorization?: AuthorizationPayload): void {
    if (this.charging()) return;
    const body = {
      items: this.lines().map((line): SaleItemPayload => this.itemOf(line)),
      payments: request.payments,
      customer_id: request.customerId,
      ...(this.priceList() !== DEFAULT_PRICE_LIST ? { price_list: this.priceList() } : {}),
      ...(authorization ? { authorization } : {}),
    };
    this.charging.set(true);
    this.chargeError.set(null);
    const userId = this.auth.user()?.id;
    this.facade.charge(body, userId).subscribe({
      next: ({ sale, replay }) => {
        this.finishSale(sale, replay);
        this.chargeOpen.set(false);
      },
      error: (err) => {
        this.charging.set(false);
        if (this.facade.isDefinitiveError(err)) {
          this.facade.clearPending();
          if (this.askAuthorization(err, request)) return;
          this.authOpen.set(false);
          this.authRequest = null;
          this.handleChargeError(err);
          return;
        }
        this.chargeOpen.set(false);
        this.pending.set(this.facade.pendingFor(userId));
        this.notice.set(saleErrorMessage(err));
      },
    });
  }

  /** Lo que viaja de un renglón: la presentación y el descuento solo si los tiene. */
  private itemOf(line: CartLine): SaleItemPayload {
    const discount = line.discount;
    const imei = line.imei?.trim();
    return {
      product_id: line.product.id,
      quantity: line.quantity,
      ...(imei ? { imei } : {}),
      ...(line.presentation ? { presentation_id: line.presentation.id } : {}),
      ...(line.openPrice ? { unit_price: line.openPrice } : {}),
      ...(discount?.kind === 'percent' ? { discount_percent: discount.value } : {}),
      ...(discount?.kind === 'amount' ? { discount_amount: discount.value } : {}),
      ...(discount?.kind === 'gift' ? { gift: true } : {}),
    };
  }

  // ---- autorización de un supervisor (descuento sobre el tope u obsequio) ----

  /**
   * 403 «requiere la autorización» (o credenciales malas, o 429): abre el diálogo y recuerda el cobro para reenviarlo
   * con las credenciales. Nunca cierra sesión: el 403 no es sesión vencida.
   */
  private askAuthorization(err: unknown, request: ChargeRequest): boolean {
    const kind = authErrorKind(err);
    if (kind === 'none') return false;
    this.chargeOpen.set(false);
    this.authRequest = request;
    this.authError.set(kind === 'required' ? null : saleErrorMessage(err, 'Autorización no válida'));
    if (kind === 'rate_limited') this.authLockedUntil.set(Date.now() + lockSeconds(err) * 1000);
    this.authOpen.set(true);
    return true;
  }

  protected authorize(credentials: AuthorizationPayload): void {
    const request = this.authRequest;
    if (!request) return;
    this.authError.set(null);
    this.charge(request, credentials);
  }

  protected cancelAuthorization(): void {
    if (this.charging()) return;
    this.authOpen.set(false);
    this.authError.set(null);
    this.authRequest = null;
    this.focusSearch();
  }

  private finishSale(sale: Sale, replay: boolean): void {
    this.authOpen.set(false);
    this.authError.set(null);
    this.authLockedUntil.set(null);
    this.authRequest = null;
    this.charging.set(false);
    this.facade.finishCharge();
    this.pending.set(null);
    this.receipt.set(sale);
    this.receiptInvoice.set(null);
    this.receiptNote.set(replay ? 'Esta venta ya estaba registrada: es el mismo comprobante, no se vendió otra vez.' : null);
    this.lines.set([]);
    this.priceList.set(DEFAULT_PRICE_LIST);
    this.qtyErrors.set(new Map());
    this.resetServerErrors();
    this.focusSearch();
  }

  /** Reintenta el cobro sin confirmar con la misma clave: si ya se había cobrado, el back devuelve esa venta (200). */
  protected retryPending(): void {
    const pending = this.pending();
    if (!pending || this.charging()) return;
    this.charging.set(true);
    this.notice.set(null);
    this.facade.retryPending(pending).subscribe({
      next: ({ sale, replay }) => this.finishSale(sale, replay),
      error: (err) => {
        this.charging.set(false);
        if (this.facade.isDefinitiveError(err)) {
          this.facade.finishCharge();
          this.pending.set(null);
        }
        this.notice.set(saleErrorMessage(err, 'No se pudo confirmar el cobro'));
      },
    });
  }

  protected askDiscard(): void {
    this.discardOpen.set(true);
  }

  /** El usuario confirma que no se cobró: se descarta y se puede volver a vender. */
  protected discardPending(): void {
    this.facade.discardPending();
    this.pending.set(null);
    this.discardOpen.set(false);
    this.focusSearch();
  }

  private handleChargeError(err: unknown): void {
    const kind = saleErrorKind(err);
    const names = new Map(this.lines().map((line) => [line.product.id, line.product.name]));
    const nameOf = (id: number | undefined) => (id === undefined ? 'Producto' : (names.get(id) ?? `Producto ${id}`));
    switch (kind) {
      case 'no_shift':
        void this.router.navigate(['/turno']);
        return;
      case 'stock':
      case 'rows':
        this.chargeOpen.set(false);
        this.rowErrors.set(saleRowErrors(err));
        this.shortages.set(kind === 'stock' ? shortageLines(err, nameOf) : []);
        this.notice.set(saleErrorMessage(err, 'Hay renglones con error: no se guardó nada'));
        this.focusSearch();
        return;
      case 'key_reused':
        this.facade.renewKey();
        this.chargeError.set(saleErrorMessage(err));
        return;
      default:
        this.chargeError.set(saleErrorMessage(err));
    }
  }

  // ---- comprobante ----

  protected print(): void {
    window.print();
  }

  protected newSale(): void {
    this.receipt.set(null);
    this.receiptInvoice.set(null);
    this.receiptNote.set(null);
    this.focusSearch();
  }

  protected findReceipt(): void {
    const code = this.receiptQuery().trim();
    if (!code || this.receiptBusy()) return;
    this.receiptBusy.set(true);
    this.receiptError.set(null);
    this.facade.findReceipt(code).subscribe({
      next: (sale) => {
        this.receiptBusy.set(false);
        this.receipt.set(sale);
        this.receiptInvoice.set(null);
        this.receiptNote.set(null);
        this.receiptQuery.set('');
      },
      error: (err) => {
        this.receiptBusy.set(false);
        this.receiptError.set(httpErrorMessage(err, 'No se pudo consultar el comprobante'));
      },
    });
  }
}
