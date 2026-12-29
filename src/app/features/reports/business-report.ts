/**
 * Reportes del negocio: modelo y lógica sin Angular. Montos y cantidades llegan como cadenas decimales y no pasan por
 * `number`, salvo para ordenar y para el ancho de las barras.
 */

export interface ProfitFigures {
  quantity: string;
  /** Ventas menos devoluciones, sin IVA. */
  revenue: string;
  cost: string;
  profit: string;
  /** Porcentaje; `null` si nada de lo vendido tenía costo. */
  margin: string | null;
  revenue_without_cost: string;
}

export interface ProfitGroup extends ProfitFigures {
  id: number;
  name: string;
}

export interface ProductProfit extends ProfitGroup {
  sku: string;
  category: string;
}

export interface ProfitReport {
  total: ProfitFigures;
  products: ProductProfit[];
  categories: ProfitGroup[];
  locations: ProfitGroup[];
}

export interface Bucket {
  bucket: number;
  count: number;
  /** Con IVA. */
  total: string;
}

export interface SalesPatterns {
  hours: Bucket[];
  weekdays: Bucket[];
}

export interface IdleProduct {
  id: number;
  name: string;
  sku: string;
  stock: string;
  value: string | null;
  last_sale: string | null;
}

export type ProductOrder = 'ganancia' | 'vendidos';

export const IDLE_DAYS = [15, 30, 60, 90, 180];
export const MAX_RANGE_DAYS = 366;

const WEEKDAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const DAY_MS = 24 * 3600 * 1000;

/** `bucket` 1 es lunes. */
export function weekdayLabel(bucket: number): string {
  return WEEKDAYS[bucket - 1] ?? '';
}

export function hourLabel(bucket: number): string {
  return `${String(bucket).padStart(2, '0')}:00`;
}

/** El día `days` días antes de `date` (`YYYY-MM-DD`). */
export function daysBefore(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) - days * DAY_MS).toISOString().slice(0, 10);
}

/** `null` si el rango sirve; si no, el motivo. */
export function rangeError(from: string, to: string): string | null {
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  if (Number.isNaN(start) || Number.isNaN(end)) return 'Elige las dos fechas.';
  if (end < start) return 'La fecha final no puede ser anterior a la inicial.';
  if ((end - start) / DAY_MS >= MAX_RANGE_DAYS) return `El rango no puede pasar de ${MAX_RANGE_DAYS} días.`;
  return null;
}

/** `"2.000"` → `"2"`, `"1.500"` → `"1,5"`. */
export function formatQuantity(value: string): string {
  const [int, frac = ''] = value.split('.');
  const decimals = frac.replace(/0+$/, '');
  return decimals ? `${int},${decimals}` : int;
}

export function formatMargin(value: string | null): string {
  return value === null ? '—' : `${value.replace('.', ',')} %`;
}

/** Centavos de un monto con signo (`"-1500.50"`), sin pasar por `number`. */
function cents(value: string): bigint {
  const [int, frac = ''] = value.replace('-', '').split('.');
  const amount = BigInt(int) * 100n + BigInt(frac.padEnd(2, '0').slice(0, 2));
  return value.startsWith('-') ? -amount : amount;
}

/** La parte de las ventas que sí tiene costo: la que entra en `ganancia = ventas − costo`. */
export function costedRevenue(figures: ProfitFigures): string {
  const amount = cents(figures.revenue) - cents(figures.revenue_without_cost);
  const absolute = amount < 0n ? -amount : amount;
  return `${amount < 0n ? '-' : ''}${absolute / 100n}.${String(absolute % 100n).padStart(2, '0')}`;
}

/** `true` si nada de la fila tenía costo: un `$ 0` de costo o ganancia sería falso. */
export function lacksCost(figures: ProfitFigures): boolean {
  return figures.margin === null && cents(figures.cost) === 0n && cents(figures.profit) === 0n;
}

export function orderProducts(products: ProductProfit[], order: ProductOrder): ProductProfit[] {
  const key = order === 'vendidos' ? 'quantity' : 'profit';
  return [...products].sort((a, b) => Number(b[key]) - Number(a[key]) || a.name.localeCompare(b.name, 'es'));
}

/** Ancho de barra (0 a 100) frente al mayor de la serie. */
export function barWidth(bucket: Bucket, series: Bucket[]): number {
  const max = Math.max(...series.map((item) => Number(item.total)), 0);
  return max > 0 ? Math.round((Number(bucket.total) / max) * 100) : 0;
}

/** Solo las horas entre la primera y la última con ventas. */
export function activeHours(hours: Bucket[]): Bucket[] {
  const first = hours.findIndex((hour) => hour.count > 0);
  if (first === -1) return [];
  let last = hours.length - 1;
  while (hours[last].count === 0) last--;
  return hours.slice(first, last + 1);
}

/** Una celda de texto. Lo que Excel leería como fórmula va precedido de un apóstrofo. */
function textCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

/** Número para el Excel en español de Colombia: coma decimal y sin separador de miles. */
function numberCell(value: string | number | null): string {
  return value === null ? '' : String(value).replace('.', ',');
}

function csv(header: string[], rows: string[][]): string {
  return [header.map(textCell), ...rows].map((row) => row.join(';')).join('\r\n');
}

export function profitCsv(products: ProductProfit[]): string {
  return csv(
    ['SKU', 'Producto', 'Categoría', 'Cantidad', 'Ventas sin IVA', 'Costo', 'Ganancia', 'Margen %', 'Vendido sin costo'],
    products.map((p) => [
      textCell(p.sku),
      textCell(p.name),
      textCell(p.category),
      ...[p.quantity, p.revenue, p.cost, p.profit, p.margin, p.revenue_without_cost].map(numberCell),
    ]),
  );
}

export function patternsCsv(patterns: SalesPatterns): string {
  const rows = (series: Bucket[], label: (bucket: number) => string, group: string) =>
    series.map((b) => [textCell(group), textCell(label(b.bucket)), numberCell(b.count), numberCell(b.total)]);
  return csv(
    ['Agrupado por', 'Valor', 'Ventas', 'Total con IVA'],
    [...rows(patterns.weekdays, weekdayLabel, 'Día'), ...rows(patterns.hours, hourLabel, 'Hora')],
  );
}

export function idleCsv(products: IdleProduct[]): string {
  return csv(
    ['SKU', 'Producto', 'Existencias', 'Valor al costo', 'Última venta'],
    products.map((p) => [
      textCell(p.sku),
      textCell(p.name),
      numberCell(p.stock),
      numberCell(p.value),
      textCell(p.last_sale ?? 'Sin ventas'),
    ]),
  );
}
