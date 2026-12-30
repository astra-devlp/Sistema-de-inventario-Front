export interface Supplier {
  id: number;
  name: string;
  phone: string | null;
  tax_id: string | null;
  email?: string | null;
  address?: string | null;
  /** Plazo de pago en días (0 = de contado): define cuándo vence cada compra. */
  payment_term_days?: number;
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
  email?: string | null;
  address?: string | null;
  payment_term_days?: number;
}

/** `PATCH /suppliers/{id}`: solo los campos que cambian. */
export type SupplierUpdatePayload = Partial<SupplierCreatePayload>;

/** Fila de `GET /suppliers/payables`: proveedores con saldo, de mayor a menor. Montos en cadena decimal. */
export interface Payable {
  supplier_id: number;
  name: string;
  purchased: string;
  paid: string;
  balance: string;
}

export interface OrderDebt {
  order_id: number;
  invoice: string | null;
  created_at: string;
  /** Cantidad × costo por renglón; los renglones sin costo no suman. */
  total: string;
  uncosted_lines: number;
  due_on: string;
  overdue: boolean;
  /** Lo que falta de esta compra (los pagos se abonan a lo más viejo). */
  pending: string;
}

export type SupplierPaymentMethod = 'efectivo' | 'transferencia' | 'tarjeta' | 'cheque' | 'otro';

export interface SupplierPayment {
  id: number;
  supplier_id: number;
  user_id: number;
  amount: string;
  method: SupplierPaymentMethod;
  reference: string | null;
  note: string | null;
  paid_on: string;
  created_at: string;
}

/** `GET /suppliers/{id}/account`. */
export interface SupplierAccount {
  supplier: Supplier;
  purchased: string;
  paid: string;
  balance: string;
  /** Saldo de las compras ya vencidas según el plazo del proveedor. */
  overdue: string;
  /** Renglones de compras sin costo: no suman a la deuda hasta tenerlo. */
  uncosted_lines: number;
  orders: OrderDebt[];
  payments: SupplierPayment[];
}

export interface SupplierPaymentPayload {
  idempotency_key: string;
  amount: string;
  method: SupplierPaymentMethod;
  reference: string | null;
  note: string | null;
  /** `YYYY-MM-DD`; sin ella, hoy. No puede ser futura (422). */
  paid_on: string | null;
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
