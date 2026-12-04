import { CartLine } from './cart';

/**
 * Ventas en espera: el cajero aparta el carrito de un cliente, atiende a otro y lo retoma después.
 *
 * - No reserva stock ni crea nada en el servidor: es solo el carrito. Precio, IVA y stock los vuelve a leer el back
 *   al cobrar, así que una venta retomada nunca cobra un precio viejo.
 * - La clave de idempotencia se crea al cobrar, no aquí: dos ventas en espera nunca comparten clave.
 * - Se guarda por usuario en este navegador (sobrevive a recargar la página). No lleva credenciales ni datos del
 *   cliente final.
 */
export interface HeldSale {
  id: string;
  /** «Venta 1», «Venta 2»… para que el cajero las distinga. */
  label: string;
  /** ISO 8601. */
  heldAt: string;
  lines: CartLine[];
}

export const MAX_HELD_SALES = 5;

export type HoldResult = { ok: true; held: HeldSale[] } | { ok: false; error: string };

function nextLabel(held: HeldSale[]): string {
  const used = new Set(held.map((sale) => sale.label));
  let number = 1;
  while (used.has(`Venta ${number}`)) number += 1;
  return `Venta ${number}`;
}

/** Aparta el carrito actual. Un carrito vacío no se aparta. */
export function holdSale(held: HeldSale[], lines: CartLine[], now: Date, id: string): HoldResult {
  if (lines.length === 0) return { ok: false, error: 'El carrito está vacío' };
  if (held.length >= MAX_HELD_SALES) {
    return { ok: false, error: `Puedes tener como máximo ${MAX_HELD_SALES} ventas en espera` };
  }
  const sale: HeldSale = { id, label: nextLabel(held), heldAt: now.toISOString(), lines };
  return { ok: true, held: [...held, sale] };
}

/**
 * Retoma una venta en espera. Si el carrito actual tiene algo, queda en espera en su lugar (intercambio), así el
 * cajero nunca pierde lo que llevaba.
 */
export function resumeSale(
  held: HeldSale[],
  id: string,
  current: CartLine[],
  now: Date,
  newId: string,
): { lines: CartLine[]; held: HeldSale[] } | null {
  const sale = held.find((item) => item.id === id);
  if (!sale) return null;
  const rest = held.filter((item) => item.id !== id);
  if (current.length === 0) return { lines: sale.lines, held: rest };
  const swapped: HeldSale = { id: newId, label: nextLabel(rest), heldAt: now.toISOString(), lines: current };
  return { lines: sale.lines, held: [...rest, swapped] };
}

export function discardHeld(held: HeldSale[], id: string): HeldSale[] {
  return held.filter((item) => item.id !== id);
}

export function heldStorageKey(userId: number): string {
  return `astra.ventas-en-espera.${userId}`;
}

/** Lee lo guardado; si está dañado o no es una lista de ventas, empieza vacío. */
export function parseHeld(raw: string | null): HeldSale[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return value
      .filter(
        (item): item is HeldSale =>
          typeof item === 'object' &&
          item !== null &&
          typeof item.id === 'string' &&
          typeof item.label === 'string' &&
          typeof item.heldAt === 'string' &&
          Array.isArray(item.lines) &&
          item.lines.length > 0,
      )
      .slice(0, MAX_HELD_SALES);
  } catch {
    return [];
  }
}
