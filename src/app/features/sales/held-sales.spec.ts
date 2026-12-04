import { describe, expect, it } from 'vitest';
import { CartLine } from './cart';
import { MAX_HELD_SALES, discardHeld, heldStorageKey, holdSale, parseHeld, resumeSale } from './held-sales';
import { PosProduct } from './sale.model';

const NOW = new Date('2026-12-04T15:30:00Z');

function line(id: number, quantity = '1'): CartLine {
  const product = { id, name: `Producto ${id}`, price_with_tax: '1000.00' } as PosProduct;
  return { product, quantity, unitType: 'Cantidad' };
}

describe('ventas en espera', () => {
  it('aparta el carrito con un nombre consecutivo', () => {
    const first = holdSale([], [line(1)], NOW, 'a');
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const second = holdSale(first.held, [line(2)], NOW, 'b');
    expect(second.ok && second.held.map((sale) => sale.label)).toEqual(['Venta 1', 'Venta 2']);
  });

  it('no aparta un carrito vacío ni pasa del máximo', () => {
    expect(holdSale([], [], NOW, 'a')).toEqual({ ok: false, error: 'El carrito está vacío' });
    let held = [] as ReturnType<typeof parseHeld>;
    for (let i = 0; i < MAX_HELD_SALES; i++) {
      const result = holdSale(held, [line(i)], NOW, `id-${i}`);
      if (result.ok) held = result.held;
    }
    const over = holdSale(held, [line(99)], NOW, 'x');
    expect(over.ok).toBe(false);
  });

  it('retoma una venta y, si había carrito, lo deja en espera en su lugar', () => {
    const held = [{ id: 'a', label: 'Venta 1', heldAt: NOW.toISOString(), lines: [line(1, '3')] }];
    const empty = resumeSale(held, 'a', [], NOW, 'n');
    expect(empty?.lines[0].quantity).toBe('3');
    expect(empty?.held).toEqual([]);

    const swapped = resumeSale(held, 'a', [line(7)], NOW, 'n');
    expect(swapped?.lines[0].product.id).toBe(1);
    expect(swapped?.held).toHaveLength(1);
    expect(swapped?.held[0]).toMatchObject({ id: 'n', label: 'Venta 1', lines: [line(7)] });
  });

  it('una venta que ya no existe no cambia nada', () => {
    expect(resumeSale([], 'nada', [line(1)], NOW, 'n')).toBeNull();
  });

  it('descarta una venta en espera', () => {
    const held = [
      { id: 'a', label: 'Venta 1', heldAt: NOW.toISOString(), lines: [line(1)] },
      { id: 'b', label: 'Venta 2', heldAt: NOW.toISOString(), lines: [line(2)] },
    ];
    expect(discardHeld(held, 'a').map((sale) => sale.id)).toEqual(['b']);
  });

  it('se guarda por usuario y lo dañado se ignora', () => {
    expect(heldStorageKey(7)).not.toBe(heldStorageKey(8));
    expect(parseHeld(null)).toEqual([]);
    expect(parseHeld('{malo')).toEqual([]);
    expect(parseHeld('{"id":1}')).toEqual([]);
    const good = [{ id: 'a', label: 'Venta 1', heldAt: NOW.toISOString(), lines: [line(1)] }];
    expect(parseHeld(JSON.stringify([...good, { id: 'b', lines: [] }]))).toEqual(good);
  });
});
