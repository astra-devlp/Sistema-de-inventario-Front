import { HttpErrorResponse } from '@angular/common/http';
import { IdempotencyKeys } from '@features/sales/idempotency';
import {
  checkMovement,
  isMovementConflict,
  movementFingerprint,
  movementKindLabel,
  movementNeedsAuthorization,
} from './cash-movements';

describe('entradas y salidas de efectivo del turno', () => {
  it('solo el Cajero pide autorización, y solo para sacar efectivo', () => {
    expect(movementNeedsAuthorization('Usuario', 'retiro')).toBe(true);
    expect(movementNeedsAuthorization('Usuario', 'gasto')).toBe(true);
    expect(movementNeedsAuthorization('Usuario', 'ingreso')).toBe(false);
    expect(movementNeedsAuthorization('Supervisor', 'retiro')).toBe(false);
    expect(movementNeedsAuthorization('Administrador', 'gasto')).toBe(false);
  });

  it('valida monto y motivo como el back', () => {
    expect(checkMovement('20000', 'Sencillo para la caja')).toEqual({ ok: true, amount: '20000.00', reason: 'Sencillo para la caja' });
    expect(checkMovement('0', 'Motivo')).toEqual({ ok: false, error: 'El monto debe ser mayor que cero' });
    expect(checkMovement('10.555', 'Motivo').ok).toBe(false);
    expect(checkMovement('-5', 'Motivo').ok).toBe(false);
    expect(checkMovement('100', '  ab ')).toEqual({ ok: false, error: 'Escribe el motivo (al menos 3 caracteres)' });
    expect(checkMovement('100', 'x'.repeat(501)).ok).toBe(false);
  });

  it('reintentar lo mismo reutiliza la clave; cambiar el contenido la renueva', () => {
    let n = 0;
    const keys = new IdempotencyKeys(() => `clave-${++n}`, movementFingerprint);
    const body = { kind: 'retiro' as const, amount: '100.00', reason: 'Banco' };
    expect(keys.keyFor(body)).toBe('clave-1');
    expect(keys.keyFor({ ...body })).toBe('clave-1');
    expect(keys.keyFor({ ...body, amount: '200.00' })).toBe('clave-2');
  });

  it('nombres y conflicto', () => {
    expect(movementKindLabel('gasto')).toBe('Gasto menor');
    expect(isMovementConflict(new HttpErrorResponse({ status: 409 }))).toBe(true);
    expect(isMovementConflict(new HttpErrorResponse({ status: 422 }))).toBe(false);
  });
});
