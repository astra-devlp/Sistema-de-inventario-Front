import type { DianDocument } from '@features/sales/dian-documents';

export type Severity = 'critica' | 'advertencia' | 'info';

export interface DianAlertRule {
  code: string;
  description: string;
}

/** `GET /dian/alerts`: ya viene ordenada de lo más grave a lo menos. */
export interface DianAlert {
  kind: string;
  severity: Severity | string;
  scope: 'empresa' | 'plataforma' | string;
  message: string;
  /** Estable: sirve de `track`. */
  key: string;
  at: string | null;
  document_number: string | null;
  track_id: string | null;
  sale_id: number | null;
  rule_code: string | null;
  rules: DianAlertRule[];
}

export interface DianAlerts {
  generated_at: string;
  counts: Partial<Record<Severity, number>>;
  alerts: DianAlert[];
}

export interface DianRetryReport {
  transmitted: number;
  failed: number;
  overdue: number;
}

export type PendingDocument = DianDocument;

export interface NumberingRange {
  id: number;
  prefix: string;
  range_from: number;
  range_to: number;
  resolution_number: string;
  valid_from: string;
  valid_to: string;
  last_number: number | null;
  next_number: number;
  remaining: number;
  days_left: number;
  status: 'vigente' | 'por_empezar' | 'vencido' | 'agotado' | string;
  in_use: boolean;
  technical_key_configured: boolean;
}

export interface NumberingAlert {
  code: 'pocos_numeros' | 'vence_pronto' | 'sin_rango_vigente' | string;
  message: string;
  range_id: number | null;
  next_range_ready: boolean;
}

export interface NumberingOverview {
  ranges: NumberingRange[];
  alerts: NumberingAlert[];
}

export interface NumberingRangePayload {
  prefix: string;
  range_from: number;
  range_to: number;
  resolution_number: string;
  technical_key: string;
  valid_from: string;
  valid_to: string;
}

export interface HabilitationStep {
  code: 'datos_fiscales' | 'certificado' | 'software' | 'test_set_id' | 'numeracion' | 'set_de_pruebas' | string;
  status: 'completo' | 'pendiente' | 'no_verificable' | string;
  message: string;
}

export interface Habilitation {
  environment: string;
  ready: boolean;
  pending: number;
  steps: HabilitationStep[];
}

export interface DianCertificate {
  subject: string;
  issuer: string;
  serial_number: string;
  not_before: string;
  not_after: string;
  days_left: number;
  status: 'vigente' | 'vencido' | string;
  sha256: string;
  holder_nit: string | null;
  /** `null`: sin verificar. */
  nit_verified: boolean | null;
  uploaded_at: string | null;
}

export interface PlatformDianAlerts {
  generated_at: string;
  platform: DianAlert[];
  companies: { company_id: number; company_name: string; counts: Partial<Record<Severity, number>>; kinds: Record<string, number> }[];
}
