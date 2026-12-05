import { DashboardSeriesPoint } from './dashboard.model';

export interface WeekChartRow {
  label: string;
  date: string;
  amount: string;
  isToday: boolean;
  /** Alto de la barra como porcentaje del mayor monto entre las dos semanas. */
  height: string;
  /** Alto de la marca del mismo día de la semana anterior; `null` si el back no la entregó. */
  previousHeight: string | null;
  /** El monto se escribe solo en hoy y en el día más fuerte, para que la gráfica no se llene de cifras. */
  showValue: boolean;
}

function amountOf(point: DashboardSeriesPoint | undefined): number {
  return Number(point?.amount) || 0;
}

function percent(value: number, max: number): string {
  return `${Math.round((value / max) * 100)}%`;
}

/**
 * Une la semana en curso (de lunes a hoy) con la anterior (lunes a domingo): el día N de una se compara con el día N
 * de la otra. La API ordena las dos desde el lunes, así que se emparejan por posición. Hoy es el último punto.
 */
export function weekChartRows(
  week: readonly DashboardSeriesPoint[],
  previous: readonly DashboardSeriesPoint[] | undefined,
): WeekChartRow[] {
  const max = Math.max(1, ...week.map(amountOf), ...(previous ?? []).map(amountOf));
  const peak = Math.max(0, ...week.map(amountOf));
  return week.map((point, index) => {
    const amount = amountOf(point);
    const isToday = index === week.length - 1;
    return {
      label: point.label,
      date: point.date,
      amount: point.amount,
      isToday,
      height: percent(amount, max),
      previousHeight: previous?.[index] ? percent(amountOf(previous[index]), max) : null,
      showValue: amount > 0 && (isToday || amount === peak),
    };
  });
}
