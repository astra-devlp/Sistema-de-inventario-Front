/** `GET /companies/me`. El plan `null` es una empresa sin vencimiento. */
export interface Company {
  id: number;
  name: string;
  tax_id: string | null;
  legal_name: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  is_active: boolean;
  default_tax_id: number | null;
  return_window_days: number;
  plan: 'prueba' | 'mensual' | 'anual' | null;
  plan_expires_at: string | null;
  plan_expired: boolean;
  /** La caja vende aunque el saldo no alcance (el stock queda negativo). Opcional para tolerar un back anterior. */
  allow_negative_stock?: boolean;
  /** Redondeo del efectivo que se cobra, hacia abajo. `null`: sin redondeo. */
  cash_rounding?: CashRounding | null;
}

export type CashRounding = 50 | 100;

/** Lo que el Administrador de la empresa puede cambiar en `PATCH /companies/me`. */
export interface CompanyUpdatePayload {
  name?: string;
  phone?: string | null;
  address?: string | null;
  city?: string | null;
  /** Días calendario en que una venta admite devoluciones (0 a 365; 0: solo el mismo día). */
  return_window_days?: number;
  allow_negative_stock?: boolean;
  cash_rounding?: CashRounding | null;
}
