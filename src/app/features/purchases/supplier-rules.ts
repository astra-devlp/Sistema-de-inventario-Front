import { parseMoney } from '@core/money/money';
import { Supplier, SupplierCreatePayload, SupplierPaymentMethod, SupplierUpdatePayload } from './purchases.model';

export const SUPPLIER_PAYMENT_METHODS: readonly { value: SupplierPaymentMethod; label: string }[] = [
  { value: 'transferencia', label: 'Transferencia' },
  { value: 'efectivo', label: 'Efectivo' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'tarjeta', label: 'Tarjeta' },
  { value: 'otro', label: 'Otro' },
];

export function paymentMethodLabel(method: string): string {
  return SUPPLIER_PAYMENT_METHODS.find((m) => m.value === method)?.label ?? method;
}

export interface SupplierForm {
  name: string;
  phone: string;
  tax_id: string;
  email: string;
  address: string;
  payment_term_days: string;
}

export function supplierForm(supplier: Supplier | null): SupplierForm {
  return {
    name: supplier?.name ?? '',
    phone: supplier?.phone ?? '',
    tax_id: supplier?.tax_id ?? '',
    email: supplier?.email ?? '',
    address: supplier?.address ?? '',
    payment_term_days: String(supplier?.payment_term_days ?? 0),
  };
}

export type SupplierFormResult = { ok: true; payload: SupplierCreatePayload } | { ok: false; error: string };

/** Valida la ficha como el Back: nombre obligatorio, correo válido y plazo entero de 0 a 365 días. */
export function supplierPayload(form: SupplierForm): SupplierFormResult {
  const name = form.name.trim();
  if (!name) return { ok: false, error: 'El nombre es obligatorio' };
  const email = form.email.trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: 'El correo no es válido' };
  const term = form.payment_term_days.trim() || '0';
  if (!/^\d+$/.test(term) || Number(term) > 365) {
    return { ok: false, error: 'El plazo de pago es un número entero de días entre 0 y 365' };
  }
  return {
    ok: true,
    payload: {
      name,
      phone: form.phone.trim() || null,
      tax_id: form.tax_id.trim() || null,
      email: email || null,
      address: form.address.trim() || null,
      payment_term_days: Number(term),
    },
  };
}

/** Lo que cambió respecto del proveedor guardado (el `PATCH` manda solo eso). */
export function supplierChanges(original: Supplier, payload: SupplierCreatePayload): SupplierUpdatePayload {
  const changes: SupplierUpdatePayload = {};
  if (payload.name !== original.name) changes.name = payload.name;
  if (payload.phone !== (original.phone ?? null)) changes.phone = payload.phone;
  if (payload.tax_id !== (original.tax_id ?? null)) changes.tax_id = payload.tax_id;
  if (payload.email !== (original.email ?? null)) changes.email = payload.email;
  if (payload.address !== (original.address ?? null)) changes.address = payload.address;
  if (payload.payment_term_days !== (original.payment_term_days ?? 0)) changes.payment_term_days = payload.payment_term_days;
  return changes;
}

export type PaymentCheck = { ok: true; amount: string } | { ok: false; error: string };

/** Pago a proveedor: mayor que cero, 2 decimales, y fecha no futura (`today` en `YYYY-MM-DD`). */
export function checkSupplierPayment(rawAmount: string, paidOn: string, today: string): PaymentCheck {
  const amount = parseMoney(rawAmount);
  if (!amount.ok) return amount;
  if (/^0+\.00$/.test(amount.value)) return { ok: false, error: 'El valor debe ser mayor que cero' };
  if (paidOn && paidOn > today) return { ok: false, error: 'La fecha del pago no puede ser futura' };
  return { ok: true, amount: amount.value };
}
