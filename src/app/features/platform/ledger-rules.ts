import { parseMoney } from '@core/money/money';
import type { MovementBody, MovementKind } from './platform.model';
import type { Result } from './platform-rules';

export interface MovementFormInput {
  kind: string;
  concept: string;
  quantity: string;
  unit_amount: string;
  occurred_on: string;
  note: string;
}

/** Arma el cuerpo: total = cantidad × valor unitario (ej. 6 × 10000). */
export function movementBody(input: MovementFormInput): Result<MovementBody> {
  if (input.kind !== 'ingreso' && input.kind !== 'gasto') {
    return { ok: false, error: 'Elige si es un ingreso o un gasto' };
  }
  const concept = input.concept.trim();
  if (!concept) return { ok: false, error: 'El concepto es obligatorio' };

  const qtyRaw = input.quantity.trim().replace(',', '.');
  // Entera: 6 publicidades, 1 dominio. Sin decimales (evita ver «1.000» como mil).
  if (!/^[1-9]\d*$/.test(qtyRaw)) {
    return { ok: false, error: 'La cantidad debe ser un número entero mayor que 0' };
  }

  const unit = parseMoney(input.unit_amount);
  if (!unit.ok) return unit;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.occurred_on)) {
    return { ok: false, error: 'Elige la fecha del movimiento' };
  }

  const note = input.note.trim();
  return {
    ok: true,
    value: {
      kind: input.kind as MovementKind,
      concept,
      quantity: qtyRaw,
      unit_amount: unit.value,
      occurred_on: input.occurred_on,
      note: note || null,
    },
  };
}
