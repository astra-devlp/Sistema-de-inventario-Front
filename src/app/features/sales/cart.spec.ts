import {
  needsOpenPrice,
  CartLine,
  addProduct,
  cartPreviewTotal,
  decideLookup,
  lineDiscountError,
  lineKey,
  linePrice,
  linesWithoutListPrice,
  listPrice,
  removeLine,
  setLineDiscount,
  setLineQuantity,
  validateLineQuantity,
} from './cart';
import { PosProduct } from './sale.model';

const product = (id: number, price = '3570.00', name = `Producto ${id}`): PosProduct => ({
  id,
  name,
  sku: `P-${id}`,
  barcode: null,
  brand: null,
  unit_id: 1,
  tax_id: null,
  price_with_tax: price,
});

const line = (p: PosProduct, quantity: string): CartLine => ({ product: p, quantity, unitType: 'Cantidad' });

describe('decideLookup (qué hacer con la búsqueda)', () => {
  it('código o SKU con un solo resultado se agrega directo', () => {
    expect(decideLookup({ match: 'code', items: [product(1)], has_more: false })).toEqual({ action: 'add', product: product(1) });
    expect(decideLookup({ match: 'sku', items: [product(2)], has_more: false })).toEqual({ action: 'add', product: product(2) });
  });

  it('código o SKU con varios resultados se elige de una lista', () => {
    const result = decideLookup({ match: 'code', items: [product(1), product(2)], has_more: false });
    expect(result).toEqual({ action: 'choose', products: [product(1), product(2)], hasMore: false });
  });

  it('por nombre siempre se elige, aunque haya uno solo, y avisa si hay más resultados', () => {
    expect(decideLookup({ match: 'name', items: [product(1)], has_more: false }).action).toBe('choose');
    expect(decideLookup({ match: 'name', items: [product(1), product(2)], has_more: true })).toMatchObject({ hasMore: true });
  });

  it('sin resultados avisa', () => {
    expect(decideLookup({ match: 'none', items: [], has_more: false })).toEqual({ action: 'none' });
    expect(decideLookup({ match: 'name', items: [], has_more: false })).toEqual({ action: 'none' });
  });
});

describe('addProduct', () => {
  it('agrega un renglón nuevo con cantidad 1', () => {
    const result = addProduct([], product(1), 'Cantidad');
    expect(result.ok && result.lines).toEqual([line(product(1), '1')]);
  });

  it('un producto ya agregado suma 1 en su renglón, sin duplicarlo', () => {
    const result = addProduct([line(product(1), '2')], product(1), 'Cantidad');
    expect(result.ok && result.lines).toEqual([line(product(1), '3')]);
  });

  it('suma con decimales sin pasar por number', () => {
    const result = addProduct([{ product: product(1), quantity: '0.1', unitType: 'Peso' }], product(1), 'Peso');
    expect(result.ok && result.lines[0].quantity).toBe('1.1');
  });

  it('un producto con precio cero no se puede vender', () => {
    const result = addProduct([], product(1, '0.00', 'Agua'), 'Cantidad');
    expect(result).toEqual({ ok: false, error: '«Agua» no tiene precio: ponle un precio antes de venderlo' });
  });

  it('respeta el máximo de 200 renglones, pero deja sumar a uno que ya está', () => {
    const full = Array.from({ length: 200 }, (_, i) => line(product(i + 1), '1'));
    expect(addProduct(full, product(999), 'Cantidad')).toEqual({ ok: false, error: 'El carrito admite como máximo 200 renglones' });
    expect(addProduct(full, product(1), 'Cantidad').ok).toBe(true);
  });

  it('no deja pasar de 100000 por renglón', () => {
    const result = addProduct([line(product(1), '100000')], product(1), 'Cantidad');
    expect(result.ok).toBe(false);
  });
});

describe('IMEI opcional en el carrito', () => {
  it('cambiar la cantidad conserva el IMEI del renglón', () => {
    const withImei: CartLine[] = [{ product: product(1), quantity: '1', unitType: 'Cantidad', imei: '356938035643809' }];
    const result = setLineQuantity(withImei, '1', '3');
    expect(result.ok && result.lines[0].imei).toBe('356938035643809');
    expect(result.ok && result.lines[0].quantity).toBe('3');
  });
});

describe('cantidad del renglón', () => {
  it('se valida por unidad: enteras en «Cantidad», hasta 3 decimales en las demás', () => {
    expect(validateLineQuantity('2.5', 'Cantidad')).toEqual({
      ok: false,
      error: 'El producto se maneja por unidades enteras: la cantidad no puede tener decimales',
    });
    expect(validateLineQuantity('2,5', 'Peso')).toEqual({ ok: true, value: '2.5' });
    expect(validateLineQuantity('1.0005', 'Peso').ok).toBe(false);
    expect(validateLineQuantity('0', 'Cantidad').ok).toBe(false);
  });

  it('el máximo es 100000', () => {
    expect(validateLineQuantity('100000', 'Cantidad')).toEqual({ ok: true, value: '100000' });
    expect(validateLineQuantity('100000.001', 'Peso')).toEqual({ ok: false, error: 'La cantidad por renglón no puede superar 100000' });
    expect(validateLineQuantity('100001', 'Cantidad').ok).toBe(false);
  });

  it('setLineQuantity solo cambia el renglón indicado y no toca el carrito si es inválida', () => {
    const lines = [line(product(1), '1'), line(product(2), '1')];
    const ok = setLineQuantity(lines, '2', '5');
    expect(ok.ok && ok.lines.map((l) => l.quantity)).toEqual(['1', '5']);
    expect(setLineQuantity(lines, '2', 'abc').ok).toBe(false);
  });

  it('removeLine quita un renglón', () => {
    expect(removeLine([line(product(1), '1'), line(product(2), '1')], '1').map((l) => l.product.id)).toEqual([2]);
  });
});

describe('cartPreviewTotal', () => {
  it('suma los renglones redondeados: 2 gaseosas + 1 arroz = 11340', () => {
    expect(cartPreviewTotal([line(product(1, '3570.00'), '2'), line(product(2, '4200.00'), '1')])).toBe('11340.00');
  });
});

describe('venta por presentación', () => {
  const caja = { id: 7, name: 'Caja x6', factor: 6, price_with_tax: '19000.00' };

  it('es otro renglón del mismo producto, con su precio y su llave', () => {
    const first = addProduct([], product(1), 'Cantidad');
    const both = first.ok && addProduct(first.lines, product(1), 'Cantidad', caja);
    expect(both && both.ok && both.lines.map(lineKey)).toEqual(['1', '1:7']);
    expect(both && both.ok && linePrice(both.lines[1])).toBe('19000.00');
  });

  it('agregar la misma presentación otra vez suma 1', () => {
    const first = addProduct([], product(1), 'Cantidad', caja);
    const second = first.ok && addProduct(first.lines, product(1), 'Cantidad', caja);
    expect(second && second.ok && second.lines.map((l) => l.quantity)).toEqual(['2']);
  });

  it('la cantidad de una presentación es entera aunque el producto sea de peso', () => {
    expect(validateLineQuantity('1.5', 'Peso', caja).ok).toBe(false);
    expect(validateLineQuantity('2', 'Peso', caja)).toEqual({ ok: true, value: '2' });
  });

  it('la presentación sin precio no se puede vender', () => {
    expect(addProduct([], product(1), 'Cantidad', { ...caja, price_with_tax: '0.00' }).ok).toBe(false);
  });
});

describe('descuentos del renglón', () => {
  const lines = [line(product(1, '1000.00'), '2')];

  it('porcentaje, dinero y obsequio entran en el total de la vista previa', () => {
    const pct = setLineDiscount(lines, '1', { kind: 'percent', value: '10' });
    expect(pct.ok && cartPreviewTotal(pct.lines)).toBe('1800.00');
    const amount = setLineDiscount(lines, '1', { kind: 'amount', value: '500' });
    expect(amount.ok && cartPreviewTotal(amount.lines)).toBe('1500.00');
    const gift = setLineDiscount(lines, '1', { kind: 'gift' });
    expect(gift.ok && cartPreviewTotal(gift.lines)).toBe('0.00');
  });

  it('un descuento inválido no se aplica y quitarlo lo borra', () => {
    expect(setLineDiscount(lines, '1', { kind: 'percent', value: '101' }).ok).toBe(false);
    expect(setLineDiscount(lines, '1', { kind: 'amount', value: '2001' }).ok).toBe(false);
    const applied = setLineDiscount(lines, '1', { kind: 'gift' });
    const removed = applied.ok && setLineDiscount(applied.lines, '1', null);
    expect(removed && removed.ok && removed.lines[0].discount).toBeUndefined();
  });

  it('lineDiscountError detecta un descuento en dinero que dejó de caber al bajar la cantidad', () => {
    const row: CartLine = { ...line(product(1, '1000.00'), '1'), discount: { kind: 'amount', value: '1500' } };
    expect(lineDiscountError(row)).toContain('supera');
    expect(lineDiscountError({ ...row, discount: { kind: 'amount', value: '500' } })).toBeNull();
  });
});

describe('precio abierto y servicios en el carrito', () => {
  const open = { id: 7, name: 'Varios', sku: 'VAR', barcode: null, brand: null, unit_id: 1, tax_id: null, price_with_tax: '0.00', is_open_price: true };

  it('pide el precio y no se vende por presentación', () => {
    expect(needsOpenPrice(open)).toBe(true);
    expect(addProduct([], open, 'Cantidad').ok).toBe(false);
    const pres = { id: 1, name: 'Caja', factor: 10, price_with_tax: '100.00' };
    expect(addProduct([], open, 'Cantidad', pres).ok).toBe(false);
  });

  it('el mismo producto a otro precio es otro renglón; al mismo precio suma', () => {
    const first = addProduct([], open, 'Cantidad', undefined, '5000.00');
    if (!first.ok) throw new Error(first.error);
    expect(linePrice(first.lines[0])).toBe('5000.00');
    const same = addProduct(first.lines, open, 'Cantidad', undefined, '5000.00');
    if (!same.ok) throw new Error(same.error);
    expect(same.lines.length).toBe(1);
    expect(same.lines[0].quantity).toBe('2');
    const other = addProduct(same.lines, open, 'Cantidad', undefined, '7000.00');
    if (!other.ok) throw new Error(other.error);
    expect(other.lines.length).toBe(2);
    expect(cartPreviewTotal(other.lines)).toBe('17000.00');
  });
});

describe('listas de precio', () => {
  const product = {
    id: 7, name: 'Arroz', sku: 'A', barcode: null, brand: null, unit_id: 1, tax_id: null,
    price_with_tax: '1200.00', list_prices: { Mayorista: '1100.00' },
  } as PosProduct;
  const box = { id: 3, name: 'Caja', factor: 12, price_with_tax: '13000.00', list_prices: { Mayorista: '12000.00' } };

  it('toma el precio de la lista y Detal es el de siempre', () => {
    expect(listPrice({ product }, 'Detal')).toBe('1200.00');
    expect(listPrice({ product }, 'Mayorista')).toBe('1100.00');
    expect(listPrice({ product, presentation: box }, 'Mayorista')).toBe('12000.00');
    expect(listPrice({ product }, 'Distribuidor')).toBeNull();
    expect(listPrice({ product, openPrice: '900.00' }, 'Distribuidor')).toBe('900.00');
  });

  it('marca los renglones sin precio en la lista, salvo los obsequios', () => {
    const lines: CartLine[] = [
      { product, quantity: '2', unitType: 'Cantidad' },
      { product: { ...product, id: 8, list_prices: {} }, quantity: '1', unitType: 'Cantidad' },
      { product: { ...product, id: 9, list_prices: {} }, quantity: '1', unitType: 'Cantidad', discount: { kind: 'gift' } },
    ];
    expect(linesWithoutListPrice(lines, 'Mayorista').map((l) => l.product.id)).toEqual([8]);
    expect(cartPreviewTotal(lines.slice(0, 1), 'Mayorista')).toBe('2200.00');
    expect(cartPreviewTotal(lines.slice(0, 1))).toBe('2400.00');
  });
});
