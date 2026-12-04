export interface CsvProduct {
  sku: string;
  name: string;
  /** Precio de venta como decimal en string (sin `number`). */
  price: string;
  category: string;
  unit: string;
}

function normalizePrice(raw: string): string {
  const value = raw.trim().replace(',', '.');
  if (!value || Number.isNaN(Number(value))) return '0';
  const [intPart, frac = ''] = value.split('.');
  const cleanInt = (intPart.replace(/^0+(?=\d)/, '') || '0').replace(/[^\d-]/g, '') || '0';
  const cleanFrac = frac.replace(/\D/g, '').slice(0, 2);
  return cleanFrac ? `${cleanInt}.${cleanFrac.padEnd(2, '0')}` : `${cleanInt}.00`;
}

/** Parsea un CSV de alta de productos. Solo columnas de creación; no actualiza existentes. */
export function parseProductCsv(text: string): CsvProduct[] {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (!lines.length) return [];
  const cells = (line: string) => line.split(',').map((cell) => cell.trim().replace(/^"|"$/g, ''));
  const header = cells(lines[0]).map((cell) => cell.toLowerCase());
  const index = (names: string[]) => header.findIndex((cell) => names.includes(cell));
  const hasHeader = index(['sku', 'codigo', 'código', 'code']) >= 0 || index(['nombre', 'name']) >= 0;
  const start = hasHeader ? 1 : 0;
  const skuAt = hasHeader ? Math.max(index(['sku', 'codigo', 'código', 'code']), 0) : 0;
  const nameAt = hasHeader ? Math.max(index(['nombre', 'name']), 1) : 1;
  const priceAt = hasHeader ? Math.max(index(['precio', 'venta', 'sale_price']), 2) : 2;
  const categoryAt = hasHeader ? index(['categoria', 'categoría', 'category']) : -1;
  const unitAt = hasHeader ? index(['unidad', 'unit']) : -1;
  return lines
    .slice(start)
    .map((line) => {
      const cols = cells(line);
      return {
        sku: cols[skuAt] ?? '',
        name: cols[nameAt] ?? '',
        price: normalizePrice(cols[priceAt] ?? '0'),
        category: categoryAt >= 0 ? (cols[categoryAt] ?? '') : '',
        unit: unitAt >= 0 ? (cols[unitAt] ?? '') : '',
      };
    })
    .filter((row) => row.sku && row.name);
}
