export interface DashboardSeriesPoint {
  label: string;
  date: string;
  amount: string;
}

export interface DashboardTopProduct {
  product_id: number;
  name: string;
  quantity: string;
}

export interface DashboardSnapshot {
  today: string;
  today_count: number;
  today_average: string;
  today_change: string;
  week: string;
  week_count: number;
  week_change: string;
  year: string;
  year_count: number;
  week_series: DashboardSeriesPoint[];
  /** Semana anterior completa (lunes a domingo). Ausente si el back aún no la entrega. */
  previous_week_series?: DashboardSeriesPoint[];
  top_products: DashboardTopProduct[];
}
