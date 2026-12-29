import { describe, expect, it } from 'vitest';
import {
  ProductProfit,
  activeHours,
  daysBefore,
  formatQuantity,
  idleCsv,
  orderProducts,
  profitCsv,
  rangeError,
  costedRevenue,
  lacksCost,
} from './business-report';

function product(overrides: Partial<ProductProfit>): ProductProfit {
  return {
    id: 1,
    name: 'Arroz',
    sku: 'A1',
    category: 'Granos',
    quantity: '2.000',
    revenue: '2000.00',
    cost: '1200.00',
    profit: '800.00',
    margin: '40.0',
    revenue_without_cost: '0.00',
    ...overrides,
  };
}

describe('reportes del negocio', () => {
  it('valida el rango de fechas', () => {
    expect(rangeError('2026-01-01', '2026-01-31')).toBeNull();
    expect(rangeError('2026-02-02', '2026-02-01')).toContain('anterior');
    expect(rangeError('2025-01-01', '2026-01-02')).toContain('366');
    expect(rangeError('', '2026-01-02')).toContain('fechas');
  });

  it('cuenta días hacia atrás cruzando de mes', () => {
    expect(daysBefore('2026-03-01', 1)).toBe('2026-02-28');
  });

  it('muestra las cantidades sin ceros sobrantes', () => {
    expect(formatQuantity('2.000')).toBe('2');
    expect(formatQuantity('1.500')).toBe('1,5');
  });

  it('ordena por ganancia o por lo más vendido', () => {
    const list = [product({ id: 1, profit: '900.00', quantity: '1' }), product({ id: 2, profit: '10.00', quantity: '9' })];
    expect(orderProducts(list, 'ganancia').map((p) => p.id)).toEqual([1, 2]);
    expect(orderProducts(list, 'vendidos').map((p) => p.id)).toEqual([2, 1]);
  });

  it('recorta las horas sin ventas solo en los extremos', () => {
    const hours = [0, 1, 0, 2, 0].map((count, bucket) => ({ bucket, count, total: '0' }));
    expect(activeHours(hours).map((h) => h.bucket)).toEqual([1, 2, 3]);
    expect(activeHours([{ bucket: 0, count: 0, total: '0' }])).toEqual([]);
  });

  it('el CSV usa punto y coma y coma decimal, y no deja pasar fórmulas en los nombres', () => {
    const [, row] = profitCsv([product({ name: '=1+1 "x"', profit: '-10.50' })]).split('\r\n');
    expect(row).toBe('"A1";"\'=1+1 ""x""";"Granos";2,000;2000,00;1200,00;-10,50;40,0;0,00');
  });

  it('el CSV de productos quietos dice cuando nunca se vendió', () => {
    const csv = idleCsv([{ id: 1, name: 'Sal', sku: 'S', stock: '3.000', value: null, last_sale: null }]);
    expect(csv.split('\r\n')[1]).toBe('"S";"Sal";3,000;;"Sin ventas"');
  });
});

describe('cuenta de la ganancia', () => {
  const figures = {
    quantity: '11.000',
    revenue: '35000.00',
    cost: '10000.00',
    profit: '5000.00',
    margin: '33.3',
    revenue_without_cost: '20000.00',
  };

  it('las ventas con costo menos el costo dan la ganancia', () => {
    expect(costedRevenue(figures)).toBe('15000.00');
    expect(costedRevenue({ ...figures, revenue: '-500.50', revenue_without_cost: '0.00' })).toBe('-500.50');
  });

  it('sin costo no se muestra un cero', () => {
    expect(lacksCost({ ...figures, cost: '0.00', profit: '0.00', margin: null })).toBe(true);
    expect(lacksCost(figures)).toBe(false);
    expect(lacksCost({ ...figures, cost: '-100.00', profit: '-50.00', margin: null })).toBe(false);
  });
});
