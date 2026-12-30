import { baseFromFinal, priceWithTax } from './tax-price';

const iva19 = { rate: '19.00', is_exempt: false };

describe('precio con y sin IVA', () => {
  it('el precio guardado es sin IVA: 11.900 se cobra 14.161', () => {
    expect(priceWithTax('11900', iva19)).toBe('14161.00');
    expect(priceWithTax('11900', null)).toBe('11900.00');
    expect(priceWithTax('11900', { rate: '19.00', is_exempt: true })).toBe('11900.00');
    expect(priceWithTax('abc', iva19)).toBeNull();
  });

  it('del precio final con IVA saca el precio sin IVA que lo da exacto', () => {
    expect(baseFromFinal('11900', iva19)).toEqual({ base: '10000.00', charged: '11900.00' });
    expect(baseFromFinal('14161', iva19)).toEqual({ base: '11900.00', charged: '14161.00' });
    const odd = baseFromFinal('1000', iva19)!;
    expect(priceWithTax(odd.base, iva19)).toBe(odd.charged);
    expect(baseFromFinal('5000', { rate: '5.00', is_exempt: false })?.charged).toBe('5000.00');
  });
});
