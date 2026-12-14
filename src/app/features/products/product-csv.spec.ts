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

  it('Excel en español: separa por punto y coma y lee el punto de miles', () => {
    expect(parseProductCsv('sku;nombre;precio\nA-1;Arroz;12.500\nB-2;Aceite;$ 1.250.000\nC-3;Pan;2.500,50')).toEqual([
      { sku: 'A-1', name: 'Arroz', price: '12500.00', category: '', unit: '' },
      { sku: 'B-2', name: 'Aceite', price: '1250000.00', category: '', unit: '' },
      { sku: 'C-3', name: 'Pan', price: '2500.50', category: '', unit: '' },
    ]);
  });

  it('sin encabezado y con punto y coma también lee el precio colombiano', () => {
    expect(parseProductCsv('SKU1;Arroz;12.500')).toEqual([
      { sku: 'SKU1', name: 'Arroz', price: '12500.00', category: '', unit: '' },
    ]);
  });

  it('con comas: el signo $ y el precio entre comillas no se pierden', () => {
    expect(parseProductCsv('sku,nombre,precio\nA-1,Arroz,$12.500\nB-2,Leche,"3.200,50"\nC-3,Sal,"1,500"')).toEqual([
      { sku: 'A-1', name: 'Arroz', price: '12500.00', category: '', unit: '' },
      { sku: 'B-2', name: 'Leche', price: '3200.50', category: '', unit: '' },
      { sku: 'C-3', name: 'Sal', price: '1500.00', category: '', unit: '' },
    ]);
  });

  it('coma decimal sola y precio inválido', () => {
    expect(parseProductCsv('sku;nombre;precio\nA-1;Granel;1,5\nB-2;Raro;abc\nC-3;Vacío;')).toEqual([
      { sku: 'A-1', name: 'Granel', price: '1.50', category: '', unit: '' },
      { sku: 'B-2', name: 'Raro', price: '0.00', category: '', unit: '' },
      { sku: 'C-3', name: 'Vacío', price: '0.00', category: '', unit: '' },
    ]);
  });
});
