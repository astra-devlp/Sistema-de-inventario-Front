import { describe, expect, it } from 'vitest';
import { DashboardSeriesPoint } from './dashboard.model';
import { weekChartRows } from './dashboard-rules';

function point(label: string, amount: string): DashboardSeriesPoint {
  return { label, date: `2026-12-0${label.length}`, amount };
}

describe('weekChartRows', () => {
  const week = [point('Lun', '100000.00'), point('Mar', '300000.00'), point('Mié', '200000.00')];

  it('marca hoy como el último día y escribe el monto solo en hoy y en el día más fuerte', () => {
    const rows = weekChartRows(week, undefined);
    expect(rows.map((row) => row.isToday)).toEqual([false, false, true]);
    expect(rows.map((row) => row.showValue)).toEqual([false, true, true]);
  });

  it('empareja cada día con el mismo día de la semana anterior', () => {
    const previous = [point('Lun', '50000.00'), point('Mar', '150000.00'), point('Mié', '400000.00'), point('Jue', '0.00')];
    const rows = weekChartRows(week, previous);
    // El mayor monto es el del miércoles anterior (400.000): sirve de 100% para las dos semanas.
    expect(rows.map((row) => row.height)).toEqual(['25%', '75%', '50%']);
    expect(rows.map((row) => row.previousHeight)).toEqual(['13%', '38%', '100%']);
  });

  it('sin semana anterior no dibuja marcas y la escala sale de esta semana', () => {
    const rows = weekChartRows(week, undefined);
    expect(rows.map((row) => row.previousHeight)).toEqual([null, null, null]);
    expect(rows.map((row) => row.height)).toEqual(['33%', '100%', '67%']);
  });

  it('con la semana en cero no divide entre cero ni escribe montos', () => {
    const rows = weekChartRows([point('Lun', '0.00'), point('Mar', '0.00')], [point('Lun', '0.00')]);
    expect(rows.map((row) => row.height)).toEqual(['0%', '0%']);
    expect(rows.every((row) => !row.showValue)).toBe(true);
  });
});
