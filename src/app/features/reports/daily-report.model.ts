/** `GET /cash-reports/daily`. Los montos son cadenas decimales y pueden llegar como `"0"` o `"0.00"`, con signo. */
export interface MethodAmounts {
  efectivo: string;
  tarjeta: string;
  transferencia: string;
}

export interface Flow {
  count: number;
  total: string;
  by_method: MethodAmounts;
}

export interface Net {
  total: string;
  by_method: MethodAmounts;
}

/** Abonos de clientes recibidos: no son ventas y no entran al `net`. */
export interface Collections {
  count: number;
  total: string;
  by_method: MethodAmounts;
}

/** Una tarifa de IVA del día (como quedó copiada en los renglones): base e IVA vendidos, anulados y devueltos. */
export interface TaxBreakdown {
  tax_name: string | null;
  tax_rate: string;
  is_exempt: boolean;
  sales_base: string;
  sales_tax: string;
  voids_base: string;
  voids_tax: string;
  returns_base: string;
  returns_tax: string;
  net_base: string;
  net_tax: string;
}

/** Descuentos y obsequios de las ventas del día. */
export interface Discounts {
  lines: number;
  gift_lines: number;
  total: string;
}

export interface CountTotal {
  count: number;
  total: string;
}

/** Entradas y salidas de efectivo del turno que no son ventas ni abonos (sencillo, retiros, gastos menores). */
export interface CashMovementsSummary {
  ingresos: CountTotal;
  retiros: CountTotal;
  gastos: CountTotal;
  /** Ingresos − retiros − gastos. */
  net: string;
}

/** Redondeo del efectivo del día (≤ 0): ya está dentro de la diferencia del cierre. */
export interface CashRoundingSummary {
  sales_count: number;
  sales: string;
  voids_count: number;
  voids: string;
  /** `sales` − `voids`: el efectivo que entró por ventas es `net.by_method.efectivo` + este valor. */
  net: string;
}

/**
 * Ventas, anulaciones, devoluciones y neto de un grupo: la sede, una caja o un turno. Los campos de abonos, IVA y
 * descuentos son opcionales para tolerar un back anterior; `mapDailyReport` los deja siempre presentes.
 */
export interface ReportSection {
  sales: Flow;
  voids: Flow;
  returns: Flow;
  net: Net;
  collections?: Collections;
  /** `net` + abonos por medio: en efectivo, el movimiento real de caja del día. */
  net_with_collections?: Net;
  taxes?: TaxBreakdown[];
  discounts?: Discounts;
  cash_movements?: CashMovementsSummary;
  cash_rounding?: CashRoundingSummary;
}

export interface RegisterReport extends ReportSection {
  cash_register_id: number;
  code: string;
  name: string;
}

export interface ShiftReport extends ReportSection {
  shift_id: number;
  cash_register_id: number;
  register_code: string;
  user_id: number;
  user_name: string;
  status: string;
  opened_at: string;
  closed_at: string | null;
  closed_by_user_id: number | null;
  forced_close: boolean;
  crosses_midnight: boolean;
  opening_cash: string;
  /** Del turno completo, no del día. `null` mientras está abierto. */
  expected_cash: string | null;
  counted_cash: string | null;
  difference: string | null;
}

export interface DailyReport extends ReportSection {
  location_id: number;
  location_name: string;
  date: string;
  timezone: string;
  closed_shifts_count: number;
  closed_shifts_difference: string;
  registers: RegisterReport[];
  shifts: ShiftReport[];
}
