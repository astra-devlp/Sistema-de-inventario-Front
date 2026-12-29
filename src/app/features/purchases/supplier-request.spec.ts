import { describe, expect, it } from 'vitest';
import { OrderRow, SupplierRequest, buildRequest, groupBySupplier, orderMessage, rowFromSuggestion, whatsappUrl } from './supplier-request';

function row(productId: number, supplierId: number | null, quantity = '1'): OrderRow {
  return { productId, supplierId, quantity, name: `P${productId}`, unit: 'und', suggestion: null };
}

const request: SupplierRequest = {
  id: 1,
  supplier_id: 2,
  supplier_name: 'Distribuidora Norte',
  supplier_phone: '300 123 4567',
  location_id: 3,
  location_name: 'Centro',
  status: 'pendiente',
  created_at: '2026-12-28T10:00:00Z',
  lines: [
    { product_id: 1, product_name: 'Cola', quantity: '12.000' },
    { product_id: 2, product_name: 'Queso', quantity: '2.500' },
  ],
};

describe('pedido sugerido', () => {
  it('convierte la sugerencia en un renglón editable', () => {
    const result = rowFromSuggestion({
      product_id: 1, product_name: 'Cola', sku: 'C', unit: 'und', supplier_id: null,
      stock: '2.000', minimum: '5', sold: '28.000', pending: '0', quantity: '17',
    });
    expect([result.quantity, result.supplierId, result.name]).toEqual(['17', null, 'Cola']);
  });

  it('agrupa por proveedor en orden de nombre y deja al final lo que no tiene', () => {
    const names: Record<number, string> = { 1: 'Zeta', 2: 'Alfa' };
    const groups = groupBySupplier([row(1, null), row(2, 1), row(3, 2), row(4, 1)], (id) => names[id]);
    expect(groups.map((group) => [group.supplierId, group.rows.length])).toEqual([[2, 1], [1, 2], [null, 1]]);
  });

  it('arma el pedido y junta los errores de cantidad', () => {
    const units = () => 'Cantidad' as const;
    expect(buildRequest(3, [row(1, 2, '4')], units)).toEqual({
      ok: true,
      payload: { location_id: 3, items: [{ product_id: 1, quantity: '4' }] },
    });
    const bad = buildRequest(3, [row(1, 2, '1,5'), row(2, 2, '0')], units);
    expect(bad.ok === false && bad.errors.length).toBe(2);
  });

  it('rechaza más de 100 productos', () => {
    const rows = Array.from({ length: 101 }, (_, index) => row(index + 1, 1));
    expect(buildRequest(1, rows, () => null).ok).toBe(false);
  });

  it('escribe el mensaje para el proveedor', () => {
    expect(orderMessage(request, 'Mi Tienda')).toBe(
      'Hola, Distribuidora Norte. Pedido de Mi Tienda para la sede Centro:\n- 12 x Cola\n- 2.5 x Queso\nGracias.',
    );
  });

  it('antepone el 57 a un celular colombiano y sin número deja elegir el contacto', () => {
    expect(whatsappUrl('300 123 4567', 'a b')).toBe('https://wa.me/573001234567?text=a%20b');
    expect(whatsappUrl('+57 300 123 4567', 'x')).toBe('https://wa.me/573001234567?text=x');
    expect(whatsappUrl('604 1234', 'x')).toBe('https://wa.me/?text=x');
    expect(whatsappUrl(null, 'x')).toBe('https://wa.me/?text=x');
  });
});
