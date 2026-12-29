import type { UnitType } from '@features/products/catalog.model';
import { formatQuantity, parseQuantity } from '@features/stock/quantity';
import { MAX_PURCHASE_LINES } from './purchase-lines';

export const WEEK_OPTIONS = [2, 4, 8];
export const COVER_DAY_OPTIONS = [7, 14, 30];

/** Una fila de `GET /suppliers/suggestion`. Las cantidades son decimales en cadena. */
export interface Suggestion {
  product_id: number;
  product_name: string;
  sku: string;
  unit: string;
  supplier_id: number | null;
  stock: string;
  minimum: string;
  sold: string;
  pending: string;
  quantity: string;
}

export type RequestStatus = 'pendiente' | 'recibido' | 'cancelado';

export interface SupplierRequest {
  id: number;
  supplier_id: number;
  supplier_name: string;
  supplier_phone: string | null;
  location_id: number;
  location_name: string;
  status: RequestStatus;
  created_at: string;
  lines: { product_id: number; product_name: string; quantity: string }[];
}

export interface SupplierRequestPayload {
  location_id: number;
  items: { product_id: number; quantity: string }[];
}

/** Un renglón del pedido que se está armando: lo sugerido o agregado a mano, con lo que se escribió. */
export interface OrderRow {
  productId: number;
  name: string;
  unit: string;
  supplierId: number | null;
  quantity: string;
  /** `null` en los productos agregados a mano. */
  suggestion: Suggestion | null;
}

export interface OrderGroup {
  supplierId: number | null;
  rows: OrderRow[];
}

export function rowFromSuggestion(suggestion: Suggestion): OrderRow {
  return {
    productId: suggestion.product_id,
    name: suggestion.product_name,
    unit: suggestion.unit,
    supplierId: suggestion.supplier_id,
    quantity: formatQuantity(suggestion.quantity),
    suggestion,
  };
}

/** Un grupo por proveedor, por nombre; lo que no tiene proveedor va al final. */
export function groupBySupplier(rows: OrderRow[], supplierName: (id: number) => string): OrderGroup[] {
  const groups = new Map<number | null, OrderRow[]>();
  for (const row of rows) {
    groups.set(row.supplierId, [...(groups.get(row.supplierId) ?? []), row]);
  }
  const label = (id: number | null) => (id === null ? '' : supplierName(id));
  return [...groups]
    .map(([supplierId, items]) => ({ supplierId, rows: items }))
    .sort((a, b) => Number(a.supplierId === null) - Number(b.supplierId === null) || label(a.supplierId).localeCompare(label(b.supplierId), 'es'));
}

export type RequestResult = { ok: true; payload: SupplierRequestPayload } | { ok: false; errors: string[] };

/** Arma el cuerpo de `POST /suppliers/{id}/requests` con las reglas que el back aplica. */
export function buildRequest(
  locationId: number,
  rows: OrderRow[],
  unitTypeOf: (productId: number) => UnitType | null,
): RequestResult {
  if (rows.length > MAX_PURCHASE_LINES) {
    return { ok: false, errors: [`Un pedido admite como máximo ${MAX_PURCHASE_LINES} productos.`] };
  }
  const errors: string[] = [];
  const items: SupplierRequestPayload['items'] = [];
  for (const row of rows) {
    const quantity = parseQuantity(row.quantity, unitTypeOf(row.productId));
    if (quantity.ok) items.push({ product_id: row.productId, quantity: quantity.value });
    else errors.push(`${row.name}: ${quantity.error}`);
  }
  return errors.length ? { ok: false, errors } : { ok: true, payload: { location_id: locationId, items } };
}

/** El texto que se le envía al proveedor. */
export function orderMessage(request: SupplierRequest, company: string): string {
  const lines = request.lines.map((line) => `- ${formatQuantity(line.quantity)} x ${line.product_name}`);
  const from = company ? ` de ${company}` : '';
  return [`Hola, ${request.supplier_name}. Pedido${from} para la sede ${request.location_name}:`, ...lines, 'Gracias.'].join('\n');
}

/**
 * Enlace de WhatsApp con el pedido escrito. A un celular colombiano de 10 dígitos se le antepone el 57; sin un número
 * utilizable, WhatsApp deja elegir el contacto.
 */
export function whatsappUrl(phone: string | null, message: string): string {
  const digits = (phone ?? '').replace(/\D/g, '');
  const number = digits.length === 10 && digits.startsWith('3') ? `57${digits}` : digits.length >= 11 ? digits : '';
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}
