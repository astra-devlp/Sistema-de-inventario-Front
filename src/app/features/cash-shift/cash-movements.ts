import { HttpErrorResponse } from '@angular/common/http';
import { COMPANY_CASHIER_ROLE, type UserRole } from '@core/auth/auth.model';
import { parseMoney } from '@core/money/money';
import { AuthorizationPayload } from '@features/sales/return.model';

/** `ingreso` suma efectivo al turno; `retiro` (a la caja fuerte o al banco) y `gasto` (gasto menor) lo restan. */
export type CashMovementKind = 'ingreso' | 'retiro' | 'gasto';

/** `CashMovementSchema` del back. `amount` es cadena decimal. */
export interface CashMovement {
  id: number;
  shift_id: number;
  user_id: number;
  authorized_by_user_id: number | null;
  kind: CashMovementKind;
  amount: string;
  reason: string;
  created_at: string;
}

export interface CashMovementPayload {
  idempotency_key: string;
  kind: CashMovementKind;
  amount: string;
  reason: string;
  authorization?: AuthorizationPayload;
}

export const MOVEMENT_KINDS: readonly { value: CashMovementKind; label: string; hint: string }[] = [
  { value: 'ingreso', label: 'Entrada', hint: 'Entra efectivo que no es venta ni abono (por ejemplo, sencillo).' },
  { value: 'retiro', label: 'Retiro', hint: 'Sale efectivo hacia la caja fuerte o el banco.' },
  { value: 'gasto', label: 'Gasto menor', hint: 'Un gasto pequeño pagado con la plata de la caja.' },
];

export function movementKindLabel(kind: CashMovementKind): string {
  return MOVEMENT_KINDS.find((k) => k.value === kind)?.label ?? kind;
}

/** Las entradas suman y las salidas restan (solo para el signo de cada renglón: no se muestran totales). */
export function isOutflow(kind: CashMovementKind): boolean {
  return kind !== 'ingreso';
}

/** Un Cajero necesita la autorización de un Supervisor o Administrador para sacar efectivo; ellos se autorizan solos. */
export function movementNeedsAuthorization(role: UserRole | null | undefined, kind: CashMovementKind): boolean {
  return isOutflow(kind) && role === COMPANY_CASHIER_ROLE;
}

export type MovementCheck = { ok: true; amount: string; reason: string } | { ok: false; error: string };

/** Monto mayor que cero con 2 decimales y motivo de 3 a 500 caracteres, como los valida el back. */
export function checkMovement(rawAmount: string, rawReason: string): MovementCheck {
  const amount = parseMoney(rawAmount);
  if (!amount.ok) return { ok: false, error: amount.error };
  if (/^0+\.00$/.test(amount.value)) return { ok: false, error: 'El monto debe ser mayor que cero' };
  const reason = rawReason.trim();
  if (reason.length < 3) return { ok: false, error: 'Escribe el motivo (al menos 3 caracteres)' };
  if (reason.length > 500) return { ok: false, error: 'El motivo admite como máximo 500 caracteres' };
  return { ok: true, amount: amount.value, reason };
}

/** Huella del movimiento para reutilizar la clave solo si se reintenta exactamente lo mismo. */
export function movementFingerprint(body: { kind: CashMovementKind; amount: string; reason: string }): string {
  return JSON.stringify([body.kind, body.amount, body.reason]);
}

/** 409 «No tienes un turno abierto…» (o la clave ya se usó con otro contenido). */
export function isMovementConflict(error: unknown): boolean {
  return error instanceof HttpErrorResponse && error.status === 409;
}
