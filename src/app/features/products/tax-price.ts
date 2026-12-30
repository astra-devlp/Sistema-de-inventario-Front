import { parseMoney } from '@core/money/money';

/**
 * El precio de venta del producto se guarda **sin IVA** y la caja le suma el IVA. Aquí se calcula, en centavos
 * enteros (nunca con `number` sobre dinero), el precio que se cobra y, al revés, el precio sin IVA que da un
 * precio final escrito con IVA incluido.
 */

function toCents(value: string): bigint {
  const [int, frac = ''] = value.split('.');
  return BigInt(int) * 100n + BigInt(frac.padEnd(2, '0').slice(0, 2));
}

function fromCents(cents: bigint): string {
  const int = cents / 100n;
  const frac = (cents % 100n).toString().padStart(2, '0');
  return `${int}.${frac}`;
}

/** `"19.00"` → 1900 puntos básicos; `null` si no es una tarifa válida. */
function basisPoints(rate: string | number): bigint | null {
  const text = String(rate).trim();
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(text)) return null;
  return toCents(text);
}

/** Divide redondeando la mitad hacia arriba (valores no negativos). */
function divRound(numerator: bigint, denominator: bigint): bigint {
  return (numerator * 2n + denominator) / (denominator * 2n);
}

export interface TaxRate {
  rate: string | number;
  is_exempt: boolean;
}

/** Precio que se cobra en la caja: el precio sin IVA más el IVA. `null` si el precio no es válido. */
export function priceWithTax(base: string, tax: TaxRate | null): string | null {
  const parsed = parseMoney(base);
  if (!parsed.ok) return null;
  const bp = tax && !tax.is_exempt ? basisPoints(tax.rate) : 0n;
  if (bp === null) return null;
  return fromCents(divRound(toCents(parsed.value) * (10000n + bp), 10000n));
}

export interface BaseFromFinal {
  /** Precio sin IVA que se guarda. */
  base: string;
  /** Lo que se cobrará con ese precio: puede diferir un centavo si el precio final no sale exacto. */
  charged: string;
}

/** Precio sin IVA para un precio final con IVA incluido. Busca el que da exactamente ese final si existe. */
export function baseFromFinal(final: string, tax: TaxRate | null): BaseFromFinal | null {
  const parsed = parseMoney(final);
  if (!parsed.ok) return null;
  const bp = tax && !tax.is_exempt ? basisPoints(tax.rate) : 0n;
  if (bp === null) return null;
  const finalCents = toCents(parsed.value);
  const guess = divRound(finalCents * 10000n, 10000n + bp);
  const chargedOf = (cents: bigint) => divRound(cents * (10000n + bp), 10000n);
  for (const candidate of [guess, guess - 1n, guess + 1n]) {
    if (candidate >= 0n && chargedOf(candidate) === finalCents) return { base: fromCents(candidate), charged: parsed.value };
  }
  return { base: fromCents(guess), charged: fromCents(chargedOf(guess)) };
}
