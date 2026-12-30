/**
 * Cálculos de la venta: réplica de `sale_rules.py` del back con aritmética entera (`bigint`), sin `number`.
 *
 * El total del carrito es una **vista previa**: la venta la vuelve a calcular el servidor con el precio de ese
 * momento y la respuesta es la que vale. Por renglón, `precio_con_IVA × cantidad` se redondea a 2 decimales con
 * redondeo comercial (mitad hacia arriba, `ROUND_HALF_UP`) y la venta suma los renglones ya redondeados.
 */
export const MAX_LINES = 200;
export const MAX_LINE_QUANTITY = '100000';

const NUMBER_RE = /^\d+(?:\.\d+)?$/;

/** Divide enteros no negativos redondeando la mitad hacia arriba. */
function divRound(numerator: bigint, denominator: bigint): bigint {
  return (numerator * 2n + denominator) / (denominator * 2n);
}

function scaled(value: string, decimals: number): bigint {
  const text = value.trim();
  if (!NUMBER_RE.test(text)) throw new Error(`Número inválido: ${value}`);
  const [int, frac = ''] = text.split('.');
  return BigInt(int) * 10n ** BigInt(decimals) + BigInt(frac.padEnd(decimals, '0').slice(0, decimals));
}

/** Centavos a texto con 2 decimales (`123456n` → `"1234.56"`). */
export function centsToMoney(cents: bigint): string {
  const negative = cents < 0n;
  const abs = negative ? -cents : cents;
  const text = abs.toString().padStart(3, '0');
  return `${negative ? '-' : ''}${text.slice(0, -2)}.${text.slice(-2)}`;
}

/** Texto con hasta 2 decimales a centavos. */
export function moneyToCents(value: string): bigint {
  return scaled(value, 2);
}

/** `price_with_tax × cantidad` a centavos, mitad hacia arriba (precio en centavos × cantidad en milésimas ÷ 1000). */
export function lineTotalCents(priceWithTax: string, quantity: string): bigint {
  return divRound(scaled(priceWithTax, 2) * scaled(quantity, 3), 1000n);
}

export function lineTotal(priceWithTax: string, quantity: string): string {
  return centsToMoney(lineTotalCents(priceWithTax, quantity));
}

export interface LineAmounts {
  base: string;
  tax: string;
  total: string;
}

/**
 * Base e IVA de un renglón, igual que el back: el IVA sale por resta, así que base + IVA es exactamente el total.
 * El front no lo necesita para el carrito (el buscador no trae la tarifa); está para probar la misma regla.
 */
export function lineAmounts(priceWithTax: string, quantity: string, taxRate: string, isExempt: boolean): LineAmounts {
  const total = lineTotalCents(priceWithTax, quantity);
  const rate = scaled(taxRate, 2); // centésimas de punto porcentual: 19 → 1900
  if (isExempt || rate <= 0n) return { base: centsToMoney(total), tax: '0.00', total: centsToMoney(total) };
  const base = divRound(total * 10000n, 10000n + rate);
  return { base: centsToMoney(base), tax: centsToMoney(total - base), total: centsToMoney(total) };
}

// ---- descuentos y obsequios ------------------------------------------------------------------------------

/** Descuento de un renglón: porcentaje, dinero (con IVA) u obsequio (100 %). Solo uno, como en el back. */
export type LineDiscountInput =
  | { kind: 'percent'; value: string }
  | { kind: 'amount'; value: string }
  | { kind: 'gift' };

export type DiscountResult = { ok: true; cents: bigint; percent: string | null } | { ok: false; error: string };

/**
 * Descuento de un renglón sobre su total con IVA sin descontar, como `line_discount` del back: el porcentaje va en
 * (0, 100] con hasta 2 decimales; el dinero, mayor que cero, con hasta 2 decimales y sin pasar del total del renglón.
 * `percent` es el porcentaje efectivo (`null` sin descuento).
 */
export function discountCents(listCents: bigint, discount: LineDiscountInput | null | undefined): DiscountResult {
  if (!discount) return { ok: true, cents: 0n, percent: null };
  if (discount.kind === 'gift') return { ok: true, cents: listCents, percent: '100.00' };
  const text = discount.value.trim().replace(',', '.');
  if (!NUMBER_RE.test(text)) return { ok: false, error: 'El descuento no es un número válido' };
  if ((text.split('.')[1]?.replace(/0+$/, '').length ?? 0) > 2) return { ok: false, error: 'El descuento admite como máximo 2 decimales' };
  const value = scaled(text, 2);
  if (discount.kind === 'percent') {
    if (value <= 0n || value > 10000n) return { ok: false, error: 'El descuento en porcentaje debe ser mayor que 0 y como máximo 100' };
    return { ok: true, cents: divRound(listCents * value, 10000n), percent: centsToMoney(value) };
  }
  if (value <= 0n) return { ok: false, error: 'El descuento debe ser mayor que cero' };
  if (value > listCents) return { ok: false, error: `El descuento (${centsToMoney(value)}) supera el total del renglón (${centsToMoney(listCents)})` };
  return { ok: true, cents: value, percent: centsToMoney(divRound(value * 10000n, listCents)) };
}

export interface CartPriceLine {
  /** Precio con IVA de la unidad de venta (la presentación si la hay). */
  priceWithTax: string;
  /** Cantidad en la unidad de venta (presentaciones si la hay). */
  quantity: string;
  discount?: LineDiscountInput | null;
}

/** Total del renglón ya descontado; un descuento inválido no descuenta (la pantalla muestra su error aparte). */
export function lineNetCents(line: CartPriceLine): bigint {
  const list = lineTotalCents(line.priceWithTax, line.quantity);
  const discount = discountCents(list, line.discount);
  return discount.ok ? list - discount.cents : list;
}

/** Total de la vista previa: suma de los renglones, cada uno redondeado por separado y ya descontado. */
export function cartTotal(lines: CartPriceLine[]): string {
  return centsToMoney(lines.reduce((sum, line) => sum + lineNetCents(line), 0n));
}

/** Un producto con precio cero (o negativo, o ilegible) no se puede vender: `producto_sin_precio`. */
export function hasSellablePrice(priceWithTax: string | null | undefined): boolean {
  if (!priceWithTax || !NUMBER_RE.test(priceWithTax.trim())) return false;
  return scaled(priceWithTax, 2) > 0n;
}

// ---- pagos ----------------------------------------------------------------------------------------------

/** `credito`: lo que el cliente queda debiendo. Exige cliente y no es efectivo (no da cambio). */
export type PaymentMethod = 'efectivo' | 'tarjeta' | 'transferencia' | 'credito';

export const CREDIT_NEEDS_CUSTOMER = 'La venta a crédito necesita un cliente: elige a quién se le fía';

export interface PaymentInput {
  method: PaymentMethod;
  /** Tarjeta y transferencia: lo cobrado por ese medio. Efectivo: lo que **entrega** el cliente. */
  amount: string;
}

export interface AppliedPayment {
  method: PaymentMethod;
  /** Lo aplicado a la venta. */
  amount: string;
  /** Solo en efectivo: lo recibido. */
  received: string | null;
}

export type SettleResult =
  | { ok: true; applied: AppliedPayment[]; change: string; /** Redondeo del efectivo (0 o negativo), como `cash_rounding` de la venta. */ rounding?: string }
  | { ok: false; error: string };

/**
 * Reparto de los pagos sobre el total, como `settle_payments`: tarjeta, transferencia y crédito se aplican por su
 * valor y juntas no pueden superar el total; el efectivo cubre lo que falta y el resto es el vuelto. A crédito,
 * hace falta un cliente (el back responde 422 sin él).
 */
/**
 * Efectivo que se cobra por `dueCents` con el redondeo de la empresa (`rounded_cash` del back): hacia abajo al múltiplo
 * de `step` pesos, a favor del cliente. Sin redondeo, o si quedaría en cero, lo exacto.
 */
export function roundedCashCents(dueCents: bigint, step: number | null | undefined): bigint {
  if (!step) return dueCents;
  const unit = BigInt(step) * 100n;
  const rounded = (dueCents / unit) * unit;
  return rounded > 0n ? rounded : dueCents;
}

export function settlePayments(
  total: string,
  payments: PaymentInput[],
  options: { hasCustomer?: boolean; cashRounding?: number | null } = {},
): SettleResult {
  const totalCents = moneyToCents(total);
  const methods = payments.map((p) => p.method);
  if (new Set(methods).size !== methods.length) return { ok: false, error: 'Cada medio de pago puede venir una sola vez' };
  if (payments.length === 0) {
    // Una venta de solo obsequios tiene total cero y no lleva pagos.
    return totalCents === 0n ? { ok: true, applied: [], change: '0.00' } : { ok: false, error: 'Agrega al menos un medio de pago' };
  }

  const amounts = new Map<PaymentMethod, bigint>();
  for (const payment of payments) {
    if (!NUMBER_RE.test(payment.amount.trim()) || (payment.amount.split('.')[1]?.replace(/0+$/, '').length ?? 0) > 2) {
      return { ok: false, error: 'Cada pago debe ser mayor que cero y tener como máximo 2 decimales' };
    }
    const cents = moneyToCents(payment.amount);
    if (cents <= 0n) return { ok: false, error: 'Cada pago debe ser mayor que cero y tener como máximo 2 decimales' };
    amounts.set(payment.method, cents);
  }

  if (amounts.has('credito') && !options.hasCustomer) return { ok: false, error: CREDIT_NEEDS_CUSTOMER };

  const card = amounts.get('tarjeta') ?? 0n;
  const transfer = amounts.get('transferencia') ?? 0n;
  const credit = amounts.get('credito') ?? 0n;
  const cash = amounts.get('efectivo');
  const nonCash = card + transfer + credit;
  if (nonCash > totalCents && credit > 0n) {
    return {
      ok: false,
      error: `Tarjeta, transferencia y crédito suman ${centsToMoney(nonCash)} y superan el total de la venta (${centsToMoney(totalCents)})`,
    };
  }
  if (nonCash > totalCents) {
    return {
      ok: false,
      error: `Los pagos con tarjeta y transferencia suman ${centsToMoney(nonCash)} y superan el total de la venta (${centsToMoney(totalCents)}): solo el efectivo da cambio`,
    };
  }
  const remaining = totalCents - nonCash;
  const applied: AppliedPayment[] = [];
  if (amounts.has('tarjeta')) applied.push({ method: 'tarjeta', amount: centsToMoney(card), received: null });
  if (amounts.has('transferencia')) applied.push({ method: 'transferencia', amount: centsToMoney(transfer), received: null });
  if (amounts.has('credito')) applied.push({ method: 'credito', amount: centsToMoney(credit), received: null });

  if (cash === undefined) {
    if (remaining > 0n) return { ok: false, error: `Los pagos no cubren el total de la venta: faltan ${centsToMoney(remaining)}` };
    return { ok: true, applied, change: '0.00' };
  }
  if (remaining === 0n) {
    return { ok: false, error: 'La venta ya está cubierta con tarjeta y transferencia: no se recibe efectivo' };
  }
  // Con redondeo se cobra lo que falta redondeado hacia abajo; lo aplicado sigue siendo lo exacto (suma el total).
  const charged = roundedCashCents(remaining, options.cashRounding);
  if (cash < charged) {
    return {
      ok: false,
      error: `El efectivo recibido (${centsToMoney(cash)}) no cubre lo que falta por pagar (${centsToMoney(charged)}): faltan ${centsToMoney(charged - cash)}`,
    };
  }
  applied.push({ method: 'efectivo', amount: centsToMoney(remaining), received: centsToMoney(cash) });
  const change = centsToMoney(cash - charged);
  return charged === remaining ? { ok: true, applied, change } : { ok: true, applied, change, rounding: centsToMoney(charged - remaining) };
}

/** Lo que falta por pagar en efectivo si tarjeta y transferencia ya cubren una parte (para el botón «Exacto»). */
export function remainingForCash(total: string, nonCashAmounts: string[], cashRounding: number | null = null): string {
  const paid = nonCashAmounts.reduce((sum, amount) => sum + (NUMBER_RE.test(amount) ? moneyToCents(amount) : 0n), 0n);
  const remaining = moneyToCents(total) - paid;
  return centsToMoney(remaining <= 0n ? 0n : roundedCashCents(remaining, cashRounding));
}

/** Suma dos montos que pueden ser negativos (p. ej. el pago en efectivo + el redondeo, que es 0 o negativo). */
export function addMoney(a: string, b: string): string {
  const cents = (value: string): bigint => {
    const text = value.trim();
    return text.startsWith('-') ? -moneyToCents(text.slice(1)) : moneyToCents(text);
  };
  return centsToMoney(cents(a) + cents(b));
}
