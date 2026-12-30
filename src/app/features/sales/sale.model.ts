import type { PaymentMethod } from './sale-math';
import type { AuthorizationPayload } from './return.model';

/** Presentación vendible de un producto (caja, paquete…): `factor` unidades por presentación y su precio con IVA. */
export interface PosPresentation {
  id: number;
  name: string;
  packaging: string;
  factor: number;
  price_with_tax: string;
  /** Precio con IVA en Mayorista/Distribuidor (el propio o factor × el de la unidad). Solo las listas con precio. */
  list_prices?: Partial<Record<PriceList, string>>;
}

/** Lista de precios de la venta entera. Detal es la de siempre (`price_with_tax`). */
export type PriceList = 'Detal' | 'Mayorista' | 'Distribuidor';
export const PRICE_LISTS: PriceList[] = ['Detal', 'Mayorista', 'Distribuidor'];
export const DEFAULT_PRICE_LIST: PriceList = 'Detal';

/** `PosProductSchema`: `stock` (en unidades) y `location_id` solo vienen con turno abierto. El stock es informativo. */
export interface PosProduct {
  id: number;
  name: string;
  sku: string;
  barcode: string | null;
  brand: string | null;
  unit_id: number;
  tax_id: number | null;
  price_with_tax: string;
  stock?: string;
  /** Solo viene si el código escaneado es el de una presentación: se agrega esa, no la unidad. */
  presentation?: PosPresentation;
  /** Solo viene si el producto tiene presentaciones vendibles, de menor a mayor factor. */
  presentations?: PosPresentation[];
  /** Servicio: se vende sin control de stock (no se muestra ni limita la cantidad). */
  is_service?: boolean;
  /** Precio abierto («varios»): la caja digita el precio por unidad con IVA. */
  is_open_price?: boolean;
  /** Precio por unidad con IVA en Mayorista/Distribuidor; sin la lista aquí, no se vende con ella. */
  list_prices?: Partial<Record<PriceList, string>>;
}

export type MatchKind = 'code' | 'sku' | 'name' | 'none';

export interface LookupResponse {
  match: MatchKind;
  items: PosProduct[];
  has_more: boolean;
  location_id?: number;
}

export interface SaleItemPayload {
  product_id: number;
  /** Con `presentation_id`: número de presentaciones (entero). Si no, unidades del producto. */
  quantity: string;
  imei?: string;
  presentation_id?: number;
  /** A lo sumo uno de los tres: descuento en porcentaje, en dinero (con IVA) u obsequio. */
  discount_percent?: string;
  discount_amount?: string;
  gift?: boolean;
  /** Solo para un producto de precio abierto (y para él obligatorio): precio por unidad con IVA. */
  unit_price?: string;
}

/** Tipo de la tarjeta, para la factura electrónica; sin él la factura dice «otro». Solo con `tarjeta`. */
export type CardType = 'credito' | 'debito';

export interface SalePaymentPayload {
  method: PaymentMethod;
  amount: string;
  reference?: string;
  card_type?: CardType;
}

/** Cuerpo cerrado de `POST /sales`: sin precios, totales, sede ni caja. */
export interface SaleCreatePayload {
  idempotency_key: string;
  items: SaleItemPayload[];
  /** Vacío solo si el total es cero (todo obsequio). */
  payments: SalePaymentPayload[];
  customer_id: number | null;
  /** Solo si no es Detal (sin él, el back vende en Detal). */
  price_list?: PriceList;
  /** Credenciales de un supervisor: solo si el API las pide (descuento mayor al tope u obsequio). No se guardan. */
  authorization?: AuthorizationPayload;
}

export interface Issuer {
  name: string | null;
  legal_name: string | null;
  tax_id: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
}

export interface SaleLine {
  id: number;
  line_number: number;
  product_id: number;
  product_name: string;
  product_sku: string;
  /** En unidades del producto (la que baja el stock y se devuelve), también en una presentación. */
  quantity: string;
  /** Precio de la unidad de venta: el de la presentación si la hay. */
  unit_price_with_tax: string;
  tax_name: string | null;
  tax_rate: string;
  is_exempt: boolean;
  line_base: string;
  line_tax: string;
  line_total: string;
  /** Cantidad ya devuelta: se puede devolver `quantity − returned_quantity`. */
  returned_quantity: string;
  imei?: string;
  presentation_id?: number | null;
  presentation_name?: string | null;
  /** Unidades por presentación (1 si se vendió la unidad). */
  presentation_factor?: number;
  /** Presentaciones vendidas, o igual a `quantity` si se vendió por unidad. */
  sold_quantity?: string;
  /** Descuento del renglón en dinero con IVA; `line_total` ya lo descuenta. */
  discount_amount?: string;
  discount_percent?: string | null;
  /** Total del renglón antes del descuento. */
  list_total?: string;
}

export interface SalePayment {
  method: PaymentMethod;
  /** Lo aplicado a la venta. */
  amount: string;
  /** Efectivo entregado por el cliente. */
  received: string | null;
  reference: string | null;
  card_type?: CardType | null;
  /** Ya devuelto por este medio: se puede devolver `amount − refunded_amount`. */
  refunded_amount: string;
}

export interface TaxSummary {
  tax_name: string | null;
  tax_rate: string;
  is_exempt: boolean;
  base: string;
  tax: string;
}

export interface Sale {
  id: number;
  document_type: string;
  legal_notice: string;
  /** Puede venir con todo en `null` en recibos anteriores a la copia de datos. */
  issuer: Issuer | null;
  receipt_code: string;
  status: string;
  created_at: string;
  customer: { id: number; name: string; document_type: string | null; document: string | null } | null;
  lines: SaleLine[];
  payments: SalePayment[];
  subtotal: string;
  tax_total: string;
  total: string;
  change_amount: string;
  /** Redondeo del efectivo (0 o negativo). Efectivo cobrado = pago en efectivo + este valor. */
  cash_rounding?: string;
  /** Lista con la que se vendió (Detal si no viene). */
  price_list?: PriceList;
  taxes: TaxSummary[];
  /** Suma de descuentos y obsequios, con IVA. */
  discount_total?: string;
  discount_authorized_by_user_id?: number | null;
  voided_at: string | null;
  voided_by_user_id: number | null;
  void_authorized_by_user_id: number | null;
  void_reason: string | null;
  /** Todos los renglones devueltos por completo: la venta sigue `completada`. */
  fully_returned: boolean;
  /** Pasó el plazo de devolución: solo un Administrador autoriza. */
  return_window_expired: boolean;
}

/** Fila de `GET /sales`. Sin renglones ni pagos. */
export interface SaleSummary {
  id: number;
  receipt_code: string;
  created_at: string;
  location_id: number;
  location_name: string;
  cash_register_id: number;
  cash_register_code: string;
  user_id: number;
  user_name: string;
  customer_name: string | null;
  total: string;
  status: string;
}

export interface SaleHistory {
  items: SaleSummary[];
  total: number;
  limit: number;
  offset: number;
}

/** 201: venta nueva. 200: la misma venta ya creada (reintento con la misma clave). */
export interface SaleCreated {
  sale: Sale;
  replay: boolean;
}
