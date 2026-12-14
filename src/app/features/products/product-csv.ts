export interface CsvProduct {
  sku: string;
  name: string;
  /** Precio de venta como decimal en string (sin `number`). */
  price: string;
  category: string;
  unit: string;
}

/**
 * Precio escrito como en Colombia o como en inglés, a decimal con 2 cifras: '12.500' y '$ 12.500' son 12500.00,
 * '2.500,50' es 2500.50, '1,5' es 1.50 y '12.75' es 12.75. Si aparecen punto y coma, el último es el decimal; si
 * aparece uno solo, es de miles cuando se repite o le siguen exactamente 3 cifras. Lo que no sea un número da 0.00.
 */
function normalizePrice(raw: string): string {
  const value = raw.replace(/\s|\$|cop/gi, '');
  if (!/^\d[\d.,]*$/.test(value)) return '0.00';
  const decimalAt = decimalSeparatorAt(value);
  const intPart = (decimalAt >= 0 ? value.slice(0, decimalAt) : value).replace(/[.,]/g, '');
  const frac = decimalAt >= 0 ? value.slice(decimalAt + 1).replace(/[.,]/g, '').slice(0, 2) : '';
  return `${intPart.replace(/^0+(?=\d)/, '')}.${frac.padEnd(2, '0')}`;
}

/** Posición del separador decimal, o -1 si todos los puntos y comas son de miles. */
function decimalSeparatorAt(value: string): number {
  const lastDot = value.lastIndexOf('.');
  const lastComma = value.lastIndexOf(',');
  if (lastDot >= 0 && lastComma >= 0) return Math.max(lastDot, lastComma);
  const at = Math.max(lastDot, lastComma);
  if (at < 0) return -1;
  const repeated = value.indexOf(value[at]) !== at;
  const thousands = repeated || value.length - at - 1 === 3;
  return thousands ? -1 : at;
}

/** Excel en español guarda el CSV con punto y coma; "texto delimitado" usa tabulación; en inglés, coma. */
function separatorOf(firstLine: string): string {
  if (firstLine.includes(';')) return ';';
  if (firstLine.includes('\t')) return '\t';
  return ',';
}

/** Celdas de una línea respetando comillas: "3.200,50" es una sola celda aunque el separador sea la coma. */
function splitCells(line: string, separator: string): string[] {
  const cells: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"' && quoted && line[i + 1] === '"') {
      cell += '"';
      i++;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === separator && !quoted) {
      cells.push(cell.trim());
      cell = '';
    } else {
      cell += char;
    }
  }
  cells.push(cell.trim());
  return cells;
}

/** Parsea un CSV de alta de productos. Solo columnas de creación; no actualiza existentes. */
export function parseProductCsv(text: string): CsvProduct[] {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (!lines.length) return [];
  const separator = separatorOf(lines[0]);
  const cells = (line: string) => splitCells(line, separator);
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
