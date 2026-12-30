import { productFlags } from './products.model';
import { isNegativeQuantity, stockedProducts } from '../stock/stock-rules';

describe('servicio y precio abierto del producto', () => {
  it('al crear van siempre; al editar, solo los que cambian', () => {
    expect(productFlags(null, true, false)).toEqual({ is_service: true, is_open_price: false });
    expect(productFlags({ is_service: false, is_open_price: false }, false, false)).toEqual({});
    expect(productFlags({ is_service: false, is_open_price: false }, false, true)).toEqual({ is_open_price: true });
    expect(productFlags({}, true, false)).toEqual({ is_service: true });
  });

  it('los servicios no salen en stock y el saldo negativo se reconoce', () => {
    expect(stockedProducts([{ id: 1, is_service: true }, { id: 2 }]).map((p) => p.id)).toEqual([2]);
    expect(isNegativeQuantity('-3.000')).toBe(true);
    expect(isNegativeQuantity('-0.000')).toBe(false);
    expect(isNegativeQuantity('4')).toBe(false);
  });
});
