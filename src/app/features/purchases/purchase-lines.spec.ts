import type { UnitType } from '@features/products/catalog.model';
import { buildPurchase, emptyLine, MAX_PURCHASE_LINES, type PurchaseDraft } from './purchase-lines';

const UNITS: Record<number, UnitType> = { 1: 'Cantidad', 2: 'Peso' };
const unitTypeOf = (id: number) => UNITS[id] ?? null;

function draft(overrides: Partial<PurchaseDraft> = {}): PurchaseDraft {
  return {
    supplierId: 7,
    locationId: 3,
    invoice: ' FC-1 ',
    lines: [
      { key: 1, productId: 1, quantity: '10', cost: '800,5' },
      { key: 2, productId: 2, quantity: '2.50', cost: '' },
    ],
    ...overrides,
  };
}

describe('buildPurchase', () => {
  it('arma el cuerpo con varios productos, cantidades y costos normalizados', () => {
    expect(buildPurchase(draft(), unitTypeOf)).toEqual({
      ok: true,
      supplierId: 7,
      payload: {
        location_id: 3,
        invoice: 'FC-1',
        items: [
          { product_id: 1, quantity: '10', unit_cost: '800.50' },
          { product_id: 2, quantity: '2.5', unit_cost: null },
        ],
      },
    });
  });

  it('la factura vacía viaja como null', () => {
    const result = buildPurchase(draft({ invoice: '  ' }), unitTypeOf);
    expect(result.ok && result.payload.invoice).toBeNull();
  });

  it('exige proveedor, sede y al menos un producto', () => {
    const result = buildPurchase(draft({ supplierId: null, locationId: null, lines: [] }), unitTypeOf);
    expect(result).toEqual({ ok: false, errors: ['Elige el proveedor.', 'Elige la sede.', 'Agrega al menos un producto.'] });
  });

  it('junta los errores de todos los renglones', () => {
    const result = buildPurchase(
      draft({
        lines: [
          emptyLine(1),
          { key: 2, productId: 1, quantity: '1.5', cost: '' },
          { key: 3, productId: 2, quantity: '0', cost: '' },
          { key: 4, productId: 3, quantity: '1', cost: '-5' },
        ],
      }),
      unitTypeOf,
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors).toEqual([
      'Renglón 1: elige el producto.',
      'Renglón 2: El producto se maneja por unidades enteras: la cantidad no puede tener decimales',
      'Renglón 3: La cantidad debe ser mayor que cero',
      'Renglón 4, costo unitario: El monto no puede ser negativo',
    ]);
  });

  it('un producto no puede repetirse', () => {
    const result = buildPurchase(
      draft({ lines: [{ key: 1, productId: 1, quantity: '1', cost: '' }, { key: 2, productId: 1, quantity: '2', cost: '' }] }),
      unitTypeOf,
    );
    expect(result).toEqual({ ok: false, errors: ['Renglón 2: el producto ya está en otro renglón.'] });
  });

  it('respeta el tope de renglones del back', () => {
    const lines = Array.from({ length: MAX_PURCHASE_LINES + 1 }, (_, i) => ({ key: i, productId: i + 100, quantity: '1', cost: '' }));
    const result = buildPurchase(draft({ lines }), () => 'Cantidad');
    expect(result.ok).toBe(false);
  });
});
