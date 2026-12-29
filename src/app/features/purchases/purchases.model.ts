export interface Supplier {
  id: number;
  name: string;
  phone: string | null;
  tax_id: string | null;
  created_at?: string;
}

/** Hoy solo existe `recibida`: la compra entra al stock al guardarla. */
export type PurchaseStatus = 'recibida';

export interface PurchaseOrderLine {
  product_id: number;
  product_name: string;
  /** Decimal en cadena (`"10.000"`). */
  quantity: string;
  /** Decimal en cadena (`"800.50"`) o `null` si no se informó. */
  unit_cost: string | null;
}

export interface PurchaseOrder {
  id: number;
  supplier_id: number;
  supplier_name: string;
  location_id: number;
  location_name: string;
  invoice: string | null;
  status: PurchaseStatus;
  created_at: string;
  lines: PurchaseOrderLine[];
}

export interface SupplierCreatePayload {
  name: string;
  phone: string | null;
  tax_id: string | null;
}

export interface PurchaseReceiveLinePayload {
  product_id: number;
  quantity: string;
  unit_cost: string | null;
}

export interface PurchaseReceivePayload {
  location_id: number;
  invoice: string | null;
  items: PurchaseReceiveLinePayload[];
  /** Pedido pendiente que llegó con esta compra. */
  request_id?: number;
}
