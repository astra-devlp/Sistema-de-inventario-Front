import { describe, expect, it } from 'vitest';
import { movementBody } from './ledger-rules';

describe('movementBody', () => {
  const base = {
    kind: 'gasto',
    concept: 'Publicidad',
    quantity: '6',
    unit_amount: '10000',
    occurred_on: '2026-11-24',
    note: 'Meta',
  };

  it('arma 6 publicidades de 10 mil', () => {
    expect(movementBody(base)).toEqual({
      ok: true,
      value: {
        kind: 'gasto',
        concept: 'Publicidad',
        quantity: '6',
        unit_amount: '10000.00',
        occurred_on: '2026-11-24',
        note: 'Meta',
      },
    });
  });

  it('exige tipo, concepto, cantidad entera y fecha', () => {
    expect(movementBody({ ...base, kind: '' }).ok).toBe(false);
    expect(movementBody({ ...base, concept: ' ' }).ok).toBe(false);
    expect(movementBody({ ...base, quantity: '0' }).ok).toBe(false);
    expect(movementBody({ ...base, quantity: '1.5' }).ok).toBe(false);
    expect(movementBody({ ...base, occurred_on: '' }).ok).toBe(false);
  });
});
