import { parseProductCsv } from './product-csv';

describe('parseProductCsv', () => {
  it('lee encabezado en español y omite filas sin sku o nombre', () => {
    const rows = parseProductCsv(`sku,nombre,precio,categoria,unidad
A-1,Agua,1500,Bebidas,Und
,SinSku,10,Bebidas,Und
B-2,,20,Bebidas,Und
C-3,Cola,2500.5,Bebidas,Und
`);
    expect(rows).toEqual([
      { sku: 'A-1', name: 'Agua', price: '1500.00', category: 'Bebidas', unit: 'Und' },
      { sku: 'C-3', name: 'Cola', price: '2500.50', category: 'Bebidas', unit: 'Und' },
    ]);
  });

  it('sin encabezado usa columnas fijas sku,nombre,precio', () => {
    expect(parseProductCsv('X-1,Jabón,3200\nY-2,Pan,1,50')).toEqual([
      { sku: 'X-1', name: 'Jabón', price: '3200.00', category: '', unit: '' },
      { sku: 'Y-2', name: 'Pan', price: '1.00', category: '', unit: '' },
    ]);
  });

  it('acepta BOM y precio con punto decimal', () => {
    expect(parseProductCsv('\uFEFFsku,nombre,precio\nZ-1,Arroz,12.75')).toEqual([
      { sku: 'Z-1', name: 'Arroz', price: '12.75', category: '', unit: '' },
    ]);
  });
});
