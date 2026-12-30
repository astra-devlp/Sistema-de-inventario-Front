import type { UnitType } from './catalog.model';

export interface Product {
  id: number;
  name: string;
  category_id: number;
  brand: string | null;
  description: string | null;
  sku: string;
  barcode: string | null;
  unit_id: number;
  presentation_id: number | null;
  /** Decimal en string (`"50000.00"`); number queda por lecturas legacy. */
  cost: string | number | null;
  sale_price: string | number;
  tax_id: number | null;
  price_with_tax: string | number;
  /** Número JSON del back (5, 2.5); hasta 3 decimales si la unidad es de peso, volumen o longitud. */
  min_stock: number;
  is_active: boolean;
  /** Servicio: se vende sin stock y no genera movimientos. Opcional para tolerar un back anterior. */
  is_service?: boolean;
  /** Precio abierto («varios»): la caja digita el precio. */
  is_open_price?: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProductPayload {
  name: string;
  category_id: number;
  sku: string;
  unit_id: number;
  /** Decimal en string (`"50000.00"`). */
  sale_price: string;
  brand: string | null;
  description: string | null;
  barcode: string | null;
  presentation_id: number | null;
  cost: string | null;
  tax_id: number | null;
  /** Cadena decimal ("2.5"): no se pasa por number. */
  min_stock: string;
  is_active: boolean;
  /** Solo se manda si cambia: en un producto con movimientos o ventas el back responde 409. */
  is_service?: boolean;
  is_open_price?: boolean;
}

export interface ProductStats {
  total: number;
  active: number;
  inactive: number;
  categories: number;
}

export interface ProductFilters {
  query: string;
  categoryId: number | null;
  isActive: boolean | null;
}

/** Catálogos de solo lectura que el producto referencia por id. */
export interface CategoryRef {
  id: number;
  name: string;
  is_active: boolean;
}

export interface UnitRef {
  id: number;
  name: string;
  abbreviation: string;
  unit_type: UnitType;
}

export interface PresentationRef {
  id: number;
  name: string;
}

export interface TaxRef {
  id: number;
  name: string;
  rate: string | number;
  is_exempt: boolean;
  is_default: boolean;
}

export interface ProductCatalogs {
  categories: CategoryRef[];
  units: UnitRef[];
  presentations: PresentationRef[];
  taxes: TaxRef[];
}

export function formatMoney(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 2 }).format(Number(value));
}

/**
 * `is_service` e `is_open_price` del formulario: al crear van siempre; al editar, solo los que cambian (cambiar
 * `is_service` en un producto con movimientos o ventas es 409, y no hay por qué mandarlo si no cambia).
 */
export function productFlags(
  editing: Pick<Product, 'is_service' | 'is_open_price'> | null,
  isService: boolean,
  isOpenPrice: boolean,
): Pick<ProductPayload, 'is_service' | 'is_open_price'> {
  if (!editing) return { is_service: isService, is_open_price: isOpenPrice };
  const flags: Pick<ProductPayload, 'is_service' | 'is_open_price'> = {};
  if ((editing.is_service ?? false) !== isService) flags.is_service = isService;
  if ((editing.is_open_price ?? false) !== isOpenPrice) flags.is_open_price = isOpenPrice;
  return flags;
}
