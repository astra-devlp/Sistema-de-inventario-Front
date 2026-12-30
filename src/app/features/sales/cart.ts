import type { UnitType } from '@features/products/catalog.model';
import { LineDiscountInput, MAX_LINES, MAX_LINE_QUANTITY, cartTotal, discountCents, hasSellablePrice, lineTotalCents } from './sale-math';
import { addQuantity, compareQuantity, parseQuantity } from '../stock/quantity';
import { DEFAULT_PRICE_LIST, LookupResponse, PosPresentation, PosProduct, PriceList } from './sale.model';

export interface CartLine {
  product: PosProduct;
  /** Cadena decimal: nunca `number`. Con `presentation`, número de presentaciones (entero). */
  quantity: string;
  unitType: UnitType | null;
  /** Opcional. Vacío si no aplica. */
  imei?: string;
  /** Si se vende por presentación (caja, paquete…); si no, por unidad. */
  presentation?: PresentationRef;
  /** Descuento u obsequio del renglón. */
  discount?: LineDiscountInput;
  /** Precio por unidad con IVA que digitó la caja (producto de precio abierto). */
  openPrice?: string;
}

/** Lo que el carrito recuerda de una presentación. */
export type PresentationRef = Pick<PosPresentation, 'id' | 'name' | 'factor' | 'price_with_tax' | 'list_prices'>;

/** Identidad de un renglón: producto y presentación (la unidad y una caja del mismo producto son dos renglones). */
export function lineKey(line: { product: { id: number }; presentation?: { id: number } | null; openPrice?: string }): string {
  // Precio abierto: el mismo producto a otro precio es otro renglón.
  if (line.openPrice) return `${line.product.id}@${line.openPrice}`;
  return line.presentation ? `${line.product.id}:${line.presentation.id}` : `${line.product.id}`;
}

type PricedLine = Pick<CartLine, 'product' | 'presentation' | 'openPrice' | 'discount'>;

/**
 * Precio con IVA en la lista de la venta, o `null` si el renglón no tiene precio en ella (el back responde
 * `sin_precio_en_lista`). El precio abierto y el obsequio no dependen de la lista.
 */
export function listPrice(line: PricedLine, priceList: PriceList = DEFAULT_PRICE_LIST): string | null {
  if (line.openPrice) return line.openPrice;
  if (priceList === DEFAULT_PRICE_LIST) return line.presentation?.price_with_tax ?? line.product.price_with_tax;
  const own = line.presentation ? line.presentation.list_prices?.[priceList] : line.product.list_prices?.[priceList];
  return own ?? null;
}

/** Precio con IVA de la unidad de venta: el de la presentación si la hay; sin precio en la lista, 0. */
export function linePrice(line: PricedLine, priceList: PriceList = DEFAULT_PRICE_LIST): string {
  return listPrice(line, priceList) ?? '0.00';
}

/** Renglones que no se pueden vender con la lista elegida (los obsequios sí: no cobran). */
export function linesWithoutListPrice(lines: readonly CartLine[], priceList: PriceList): CartLine[] {
  return lines.filter((line) => line.discount?.kind !== 'gift' && listPrice(line, priceList) === null);
}

/** El producto pide el precio en la caja antes de agregarlo (precio abierto y sin presentación). */
export function needsOpenPrice(product: PosProduct, presentation?: PresentationRef): boolean {
  return product.is_open_price === true && !presentation;
}

export type CartResult = { ok: true; lines: CartLine[] } | { ok: false; error: string };

/** Valida una cantidad del carrito: por unidad (enteras si es «Cantidad»), hasta 3 decimales y máximo 100000. */
export function validateLineQuantity(
  raw: string,
  unitType: UnitType | null,
  presentation?: PresentationRef,
): { ok: true; value: string } | { ok: false; error: string } {
  // Las presentaciones se venden completas, sea cual sea la unidad del producto.
  const parsed = parseQuantity(raw, presentation ? 'Cantidad' : unitType);
  if (!parsed.ok) return parsed;
  if (compareQuantity(parsed.value, MAX_LINE_QUANTITY) > 0) {
    return { ok: false, error: `La cantidad por renglón no puede superar ${MAX_LINE_QUANTITY}` };
  }
  // En unidades base (presentaciones × factor) el renglón tampoco puede pasar del máximo.
  if (presentation && BigInt(parsed.value) * BigInt(presentation.factor) > BigInt(MAX_LINE_QUANTITY)) {
    return { ok: false, error: `La cantidad por renglón no puede superar ${MAX_LINE_QUANTITY} unidades` };
  }
  return parsed;
}

/**
 * Agrega una unidad del producto (o una presentación): si ya está en el carrito suma 1 a su renglón. Un renglón por
 * producto y presentación.
 */
export function addProduct(
  lines: CartLine[],
  product: PosProduct,
  unitType: UnitType | null,
  presentation?: PresentationRef,
  openPrice?: string,
): CartResult {
  if (product.is_open_price && presentation) {
    return { ok: false, error: `«${product.name}» es de precio abierto: se vende por unidad, no por presentación` };
  }
  if (product.is_open_price && !openPrice) {
    return { ok: false, error: `«${product.name}» es de precio abierto: escribe su precio` };
  }
  const price = openPrice ?? presentation?.price_with_tax ?? product.price_with_tax;
  if (!hasSellablePrice(price)) {
    return { ok: false, error: `«${product.name}» no tiene precio: ponle un precio antes de venderlo` };
  }
  const candidate = { product, presentation, openPrice };
  const key = lineKey(candidate);
  const index = lines.findIndex((line) => lineKey(line) === key);
  if (index === -1) {
    if (lines.length >= MAX_LINES) return { ok: false, error: `El carrito admite como máximo ${MAX_LINES} renglones` };
    const added: CartLine = {
      product,
      quantity: '1',
      unitType,
      ...(presentation ? { presentation } : {}),
      ...(openPrice ? { openPrice } : {}),
    };
    return { ok: true, lines: [...lines, added] };
  }
  const quantity = addQuantity(lines[index].quantity, '1');
  const checked = validateLineQuantity(quantity, lines[index].unitType, presentation);
  if (!checked.ok) return { ok: false, error: `${product.name}: ${checked.error}` };
  return { ok: true, lines: lines.map((line, i) => (i === index ? { ...line, quantity: checked.value } : line)) };
}

/** Cambia la cantidad de un renglón tras validarla. */
export function setLineQuantity(lines: CartLine[], key: string, raw: string): CartResult {
  const index = lines.findIndex((line) => lineKey(line) === key);
  if (index === -1) return { ok: true, lines };
  const checked = validateLineQuantity(raw, lines[index].unitType, lines[index].presentation);
  if (!checked.ok) return { ok: false, error: checked.error };
  return { ok: true, lines: lines.map((line, i) => (i === index ? { ...line, quantity: checked.value } : line)) };
}

/** Pone o quita (`null`) el descuento de un renglón. Valida contra el total del renglón; el back es quien manda. */
export function setLineDiscount(
  lines: CartLine[],
  key: string,
  discount: LineDiscountInput | null,
  priceList: PriceList = DEFAULT_PRICE_LIST,
): CartResult {
  const index = lines.findIndex((line) => lineKey(line) === key);
  if (index === -1) return { ok: true, lines };
  const line = lines[index];
  if (discount) {
    const checked = discountCents(lineTotalCents(linePrice(line, priceList), line.quantity), discount);
    if (!checked.ok) return { ok: false, error: checked.error };
  }
  const { discount: _previous, ...rest } = line;
  return { ok: true, lines: lines.map((row, i) => (i === index ? (discount ? { ...rest, discount } : rest) : row)) };
}

export function removeLine(lines: CartLine[], key: string): CartLine[] {
  return lines.filter((line) => lineKey(line) !== key);
}

/** Error del descuento de un renglón con su cantidad actual (p. ej. un descuento en dinero que dejó de caber), o `null`. */
export function lineDiscountError(line: CartLine, priceList: PriceList = DEFAULT_PRICE_LIST): string | null {
  if (!line.discount) return null;
  const checked = discountCents(lineTotalCents(linePrice(line, priceList), line.quantity), line.discount);
  return checked.ok ? null : checked.error;
}

/** El carrito tiene algún descuento u obsequio (el cajero puede necesitar la autorización de un supervisor). */
export function hasDiscounts(lines: CartLine[]): boolean {
  return lines.some((line) => line.discount !== undefined);
}

/** Total de la vista previa del carrito. */
export function cartPreviewTotal(lines: CartLine[], priceList: PriceList = DEFAULT_PRICE_LIST): string {
  return cartTotal(lines.map((line) => ({ priceWithTax: linePrice(line, priceList), quantity: line.quantity, discount: line.discount })));
}

export type LookupDecision =
  | { action: 'add'; product: PosProduct; presentation?: PosPresentation }
  | { action: 'choose'; products: PosProduct[]; hasMore: boolean }
  | { action: 'none' };

/**
 * Qué hacer con la respuesta del buscador: `code` o `sku` con un solo resultado se agrega directo; `name`, o
 * varios resultados, se muestra la lista para elegir; `none` avisa. (Los 409 llegan como error, no aquí.)
 */
export function decideLookup(response: LookupResponse): LookupDecision {
  if (response.match === 'none' || response.items.length === 0) return { action: 'none' };
  if ((response.match === 'code' || response.match === 'sku') && response.items.length === 1) {
    const product = response.items[0];
    // Un código de presentación llega con `presentation`: se agrega esa, no la unidad.
    return product.presentation ? { action: 'add', product, presentation: product.presentation } : { action: 'add', product };
  }
  return { action: 'choose', products: response.items, hasMore: response.has_more };
}
