import { HttpErrorResponse } from '@angular/common/http';
import { isPlanExpired } from '@core/api/api-error';
import { centsToMoney, moneyToCents } from '@features/sales/sale-math';
import {
  CashMovementsSummary,
  CashRoundingSummary,
  Collections,
  CountTotal,
  DailyReport,
  Discounts,
  Flow,
  MethodAmounts,
  Net,
  RegisterReport,
  ReportSection,
  ShiftReport,
  TaxBreakdown,
} from './daily-report.model';

export const METHOD_LABELS: Record<keyof MethodAmounts, string> = {
  efectivo: 'Efectivo',
  tarjeta: 'Tarjeta',
  transferencia: 'Transferencia',
};

export const METHODS: (keyof MethodAmounts)[] = ['efectivo', 'tarjeta', 'transferencia'];

export const OPEN_SHIFT_LABEL = 'Turno abierto';
export const FULL_SHIFT_NOTE = 'Del turno completo, no solo de este día.';

export const CLOSED_DIFFERENCE_NOTE =
  'Es la suma de las diferencias de los turnos que cerraron este día. Puede no coincidir con la suma de los turnos de la lista, porque un turno puede cerrarse otro día.';

export const MIDNIGHT_NOTE =
  'Un turno que cruza la medianoche aparece en los dos días, cada uno con su parte. El esperado, lo contado y la diferencia son del turno completo.';

export const CASH_NET_NOTE = 'El neto en efectivo es el movimiento de caja del día.';

const MONEY_RE = /^(-?)(\d+)(?:\.(\d+))?$/;
const ZERO = '0.00';

/**
 * Normaliza un monto del informe a texto con 2 decimales y signo: `"0"` y `"0.00"` dan `"0.00"`, `"-1500.5"` da
 * `"-1500.50"`. Devuelve `null` si no es un decimal (el back manda hasta 2 decimales). Nunca pasa por `number`.
 */
export function normalizeReportMoney(raw: unknown): string | null {
  if (typeof raw === 'number') raw = String(raw);
  if (typeof raw !== 'string') return null;
  const match = MONEY_RE.exec(raw.trim());
  if (!match) return null;
  const [, sign, intRaw, fracRaw = ''] = match;
  if (fracRaw.length > 2 && /[1-9]/.test(fracRaw.slice(2))) return null;
  const int = intRaw.replace(/^0+(?=\d)/, '');
  const frac = fracRaw.slice(0, 2).padEnd(2, '0');
  const zero = !/[1-9]/.test(int + frac);
  return `${sign && !zero ? '-' : ''}${int}.${frac}`;
}

function money(raw: unknown): string {
  return normalizeReportMoney(raw) ?? ZERO;
}

function nullableMoney(raw: unknown): string | null {
  return raw === null || raw === undefined ? null : money(raw);
}

function methods(raw: Partial<Record<keyof MethodAmounts, unknown>> | undefined): MethodAmounts {
  return { efectivo: money(raw?.efectivo), tarjeta: money(raw?.tarjeta), transferencia: money(raw?.transferencia) };
}

function count(raw: unknown): number {
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : 0;
}

function flow(raw: Partial<Flow> | undefined): Flow {
  return { count: count(raw?.count), total: money(raw?.total), by_method: methods(raw?.by_method) };
}

function net(raw: Partial<Net> | undefined): Net {
  return { total: money(raw?.total), by_method: methods(raw?.by_method) };
}

function collections(raw: Partial<Collections> | undefined): Collections {
  return { count: count(raw?.count), total: money(raw?.total), by_method: methods(raw?.by_method) };
}

function rate(raw: unknown): string {
  return typeof raw === 'string' || typeof raw === 'number' ? String(raw) : '0';
}

function tax(raw: Partial<TaxBreakdown>): TaxBreakdown {
  return {
    tax_name: raw.tax_name ?? null,
    tax_rate: rate(raw.tax_rate),
    is_exempt: raw.is_exempt === true,
    sales_base: money(raw.sales_base),
    sales_tax: money(raw.sales_tax),
    voids_base: money(raw.voids_base),
    voids_tax: money(raw.voids_tax),
    returns_base: money(raw.returns_base),
    returns_tax: money(raw.returns_tax),
    net_base: money(raw.net_base),
    net_tax: money(raw.net_tax),
  };
}

function discounts(raw: Partial<Discounts> | undefined): Discounts {
  return { lines: count(raw?.lines), gift_lines: count(raw?.gift_lines), total: money(raw?.total) };
}

function countTotal(raw: Partial<CountTotal> | undefined): CountTotal {
  return { count: count(raw?.count), total: money(raw?.total) };
}

function cashMovements(raw: Partial<CashMovementsSummary> | undefined): CashMovementsSummary {
  return {
    ingresos: countTotal(raw?.ingresos),
    retiros: countTotal(raw?.retiros),
    gastos: countTotal(raw?.gastos),
    net: money(raw?.net),
  };
}

function cashRounding(raw: Partial<CashRoundingSummary> | undefined): CashRoundingSummary {
  return {
    sales_count: count(raw?.sales_count),
    sales: money(raw?.sales),
    voids_count: count(raw?.voids_count),
    voids: money(raw?.voids),
    net: money(raw?.net),
  };
}

/** Centavos de un monto que puede venir negativo (el neto del día lo es a veces). */
function signedCents(value: string): bigint {
  const text = value.trim();
  return text.startsWith('-') ? -moneyToCents(text.slice(1)) : moneyToCents(text);
}

/**
 * Efectivo que se movió en la caja: ventas, devoluciones y abonos en efectivo + el redondeo del efectivo (≤ 0) +
 * entradas − retiros − gastos.
 */
export function cashMoved(section: ReportSection): string {
  const base = (section.net_with_collections ?? section.net).by_method.efectivo;
  return centsToMoney(
    signedCents(base) + signedCents(section.cash_rounding?.net ?? '0') + signedCents(section.cash_movements?.net ?? '0'),
  );
}

/** Hubo ventas o anulaciones con redondeo del efectivo. */
export function hasCashRounding(section: ReportSection): boolean {
  const r = section.cash_rounding;
  return !!r && r.sales_count + r.voids_count > 0;
}

export const CASH_ROUNDING_NOTE =
  'Redondeo del efectivo: lo que se dejó de cobrar al redondear los pagos en efectivo. Ya está dentro de la diferencia del cierre; el total y el IVA no cambian.';

export function hasCashMovements(section: ReportSection): boolean {
  const m = section.cash_movements;
  return !!m && m.ingresos.count + m.retiros.count + m.gastos.count > 0;
}

export const CASH_MOVEMENTS_NOTE =
  'Esperado al cerrar = base + ventas en efectivo − anuladas − devoluciones + abonos + entradas − retiros − gastos.';

function section(raw: Partial<ReportSection>): ReportSection {
  return {
    sales: flow(raw.sales),
    voids: flow(raw.voids),
    returns: flow(raw.returns),
    net: net(raw.net),
    collections: collections(raw.collections),
    net_with_collections: net(raw.net_with_collections ?? raw.net),
    taxes: (raw.taxes ?? []).map(tax),
    discounts: discounts(raw.discounts),
    cash_movements: cashMovements(raw.cash_movements),
    cash_rounding: cashRounding(raw.cash_rounding),
  };
}

/** Nombre de una tarifa para la tabla de IVA: «IVA 19 (19 %)», «Exento» o «Sin IVA». */
export function taxLabel(row: Pick<TaxBreakdown, 'tax_name' | 'tax_rate' | 'is_exempt'>): string {
  if (row.is_exempt) return row.tax_name ?? 'Exento';
  if (!row.tax_name) return /[1-9]/.test(row.tax_rate) ? `${row.tax_rate} %` : 'Sin IVA';
  return `${row.tax_name} (${row.tax_rate.replace(/\.0+$/, '')} %)`;
}

/** La sección tiene algún dato de abonos, IVA o descuentos que mostrar bajo la tabla de ventas. */
export function hasExtras(section: ReportSection): boolean {
  return (
    (section.collections?.count ?? 0) > 0 ||
    (section.taxes?.length ?? 0) > 0 ||
    (section.discounts?.lines ?? 0) > 0 ||
    hasCashMovements(section) ||
    hasCashRounding(section)
  );
}

export const COLLECTIONS_NOTE =
  'Los abonos de clientes no son ventas y no entran al neto; «Neto con abonos» los suma (en efectivo, el movimiento real de caja).';
export const DISCOUNTS_NOTE = 'El dinero descontado ya está fuera de las ventas del día.';

function register(raw: RegisterReport): RegisterReport {
  return { ...section(raw), cash_register_id: raw.cash_register_id, code: raw.code, name: raw.name };
}

function shift(raw: ShiftReport): ShiftReport {
  return {
    ...section(raw),
    shift_id: raw.shift_id,
    cash_register_id: raw.cash_register_id,
    register_code: raw.register_code,
    user_id: raw.user_id,
    user_name: raw.user_name,
    status: raw.status,
    opened_at: raw.opened_at,
    closed_at: raw.closed_at ?? null,
    closed_by_user_id: raw.closed_by_user_id ?? null,
    forced_close: raw.forced_close === true,
    crosses_midnight: raw.crosses_midnight === true,
    opening_cash: money(raw.opening_cash),
    expected_cash: nullableMoney(raw.expected_cash),
    counted_cash: nullableMoney(raw.counted_cash),
    difference: nullableMoney(raw.difference),
  };
}

/** Respuesta de la API a un informe con todos los montos normalizados y las listas siempre presentes. */
export function mapDailyReport(raw: DailyReport): DailyReport {
  return {
    ...section(raw),
    location_id: raw.location_id,
    location_name: raw.location_name,
    date: raw.date,
    timezone: raw.timezone,
    closed_shifts_count: count(raw.closed_shifts_count),
    closed_shifts_difference: money(raw.closed_shifts_difference),
    registers: (raw.registers ?? []).map(register),
    shifts: (raw.shifts ?? []).map(shift),
  };
}

/** Hoy en Bogotá (`YYYY-MM-DD`). Colombia no tiene horario de verano: UTC−5 todo el año. */
export function bogotaToday(now: Date = new Date()): string {
  return new Date(now.getTime() - 5 * 3600 * 1000).toISOString().slice(0, 10);
}

/** `YYYY-MM-DD` válido como fecha de calendario. */
export function isValidReportDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

/** Día sin movimientos: todo en cero. Se muestra con ceros, no como error. */
export function isEmptyDay(report: DailyReport): boolean {
  return (
    report.sales.count === 0 &&
    report.voids.count === 0 &&
    report.returns.count === 0 &&
    report.registers.length === 0 &&
    report.shifts.length === 0 &&
    (report.collections?.count ?? 0) === 0
  );
}

export function isOpenShift(shift: Pick<ShiftReport, 'status'>): boolean {
  return shift.status === 'abierto';
}

/** Estado del turno para la tabla: abierto, cerrado o cerrado por otra persona (forzado). */
export function shiftStateLabel(shift: Pick<ShiftReport, 'status' | 'forced_close'>): string {
  if (isOpenShift(shift)) return 'Abierto';
  return shift.forced_close ? 'Cerrado (forzado)' : 'Cerrado';
}

/** Esperado, contado o diferencia: `null` solo mientras el turno está abierto. */
export function shiftCashLabel(value: string | null): string | null {
  return value === null ? OPEN_SHIFT_LABEL : null;
}

/** Diferencia con su sentido: positivo sobra, negativo falta. */
export function differenceLabel(value: string | null): string | null {
  if (value === null) return null;
  if (!/[1-9]/.test(value)) return 'Cuadra';
  return value.startsWith('-') ? 'Falta' : 'Sobra';
}

export type ReportErrorKind = 'forbidden' | 'not_found' | 'invalid' | 'other';

/**
 * Qué falló al pedir el informe. Ninguno cierra la sesión (solo el 401 lo hace): el 403 del Cajero y el 404 de una
 * sede ajena se muestran donde ocurrieron. El 403 del plan vencido lo maneja el interceptor.
 */
export function reportErrorKind(error: unknown): ReportErrorKind {
  if (!(error instanceof HttpErrorResponse) || isPlanExpired(error)) return 'other';
  if (error.status === 403) return 'forbidden';
  if (error.status === 404) return 'not_found';
  if (error.status === 422) return 'invalid';
  return 'other';
}

export const REPORT_ERRORS: Record<Exclude<ReportErrorKind, 'other'>, string> = {
  forbidden: 'Tu rol no puede consultar el informe diario.',
  not_found: 'Esa sede no existe o no la tienes asignada: elige una de tu lista.',
  invalid: 'La fecha o la sede no son válidas.',
};
