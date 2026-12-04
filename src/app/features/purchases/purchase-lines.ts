import { parseMoney } from '@core/money/money';
import type { UnitType } from '@features/products/catalog.model';
import { parseQuantity } from '@features/stock/quantity';
import type { PurchaseReceivePayload } from './purchases.model';

/** Igual que `MAX_LINES` de `supplier/application/receive_purchase.py` en el back. */
export const MAX_PURCHASE_LINES = 100;
export const MAX_INVOICE_LENGTH = 40;

/** Un renglón del formulario, tal como se escribe (cadenas sin validar). */
export interface PurchaseDraftLine {
  /** Identifica el renglón en la pantalla; no viaja a la API. */
  key: number;
  productId: number | null;
  quantity: string;
  cost: string;
}

export interface PurchaseDraft {
  supplierId: number | null;
  locationId: number | null;
  invoice: string;
  lines: PurchaseDraftLine[];
}

export type PurchaseResult = { ok: true; supplierId: number; payload: PurchaseReceivePayload } | { ok: false; errors: string[] };

export function emptyLine(key: number): PurchaseDraftLine {
  return { key, productId: null, quantity: '1', cost: '' };
}

/**
 * Valida el formulario y arma el cuerpo de `POST /suppliers/{id}/orders`. Reproduce lo que el back rechaza (sin
 * productos, producto repetido, cantidad no válida para la unidad) para no enviar lo que ya se sabe inválido; la API
 * sigue siendo quien decide. Junta todos los errores de renglón en una sola respuesta.
 */
export function buildPurchase(draft: PurchaseDraft, unitTypeOf: (productId: number) => UnitType | null): PurchaseResult {
  const errors: string[] = [];
  if (!draft.supplierId) errors.push('Elige el proveedor.');
  if (!draft.locationId) errors.push('Elige la sede.');
  const invoice = draft.invoice.trim();
  if (invoice.length > MAX_INVOICE_LENGTH) errors.push(`La factura admite como máximo ${MAX_INVOICE_LENGTH} caracteres.`);

  if (draft.lines.length === 0) errors.push('Agrega al menos un producto.');
  if (draft.lines.length > MAX_PURCHASE_LINES) errors.push(`Una compra admite como máximo ${MAX_PURCHASE_LINES} productos.`);

  const items: PurchaseReceivePayload['items'] = [];
  const seen = new Set<number>();
  draft.lines.forEach((line, index) => {
    const label = `Renglón ${index + 1}`;
    if (!line.productId) {
      errors.push(`${label}: elige el producto.`);
      return;
    }
    if (seen.has(line.productId)) {
      errors.push(`${label}: el producto ya está en otro renglón.`);
      return;
    }
    seen.add(line.productId);
    const quantity = parseQuantity(line.quantity, unitTypeOf(line.productId));
    if (!quantity.ok) {
      errors.push(`${label}: ${quantity.error}`);
      return;
    }
    let unitCost: string | null = null;
    if (line.cost.trim()) {
      const cost = parseMoney(line.cost);
      if (!cost.ok) {
        errors.push(`${label}, costo unitario: ${cost.error}`);
        return;
      }
      unitCost = cost.value;
    }
    items.push({ product_id: line.productId, quantity: quantity.value, unit_cost: unitCost });
  });

  if (errors.length > 0 || !draft.supplierId || !draft.locationId) return { ok: false, errors };
  return { ok: true, supplierId: draft.supplierId, payload: { location_id: draft.locationId, invoice: invoice || null, items } };
}
