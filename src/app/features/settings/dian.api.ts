import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_URL } from '@core/api/api-url';

export type DianEnvironment = 'habilitacion' | 'produccion';

export interface DianConfig {
  company_id: number;
  enabled: boolean;
  environment: DianEnvironment;
  nit: string | null;
  dv: string | null;
  software_id: string | null;
  software_pin: string | null;
  test_set_id: string | null;
  resolution_number: string | null;
  resolution_prefix: string | null;
  resolution_from: number | null;
  resolution_to: number | null;
  resolution_valid_from: string | null;
  resolution_valid_to: string | null;
  technical_key: string | null;
  service_url_configured: boolean;
  service_reachable: boolean | null;
  service_mode: string | null;
  /** Numeración (la calcula el back con el consecutivo de la empresa). */
  next_invoice_number?: string | null;
  remaining_invoice_numbers?: number | null;
  resolution_days_left?: number | null;
  numbering_warning?: string | null;
}

export type DianConfigPayload = Omit<
  DianConfig,
  | 'company_id'
  | 'service_url_configured'
  | 'service_reachable'
  | 'service_mode'
  | 'next_invoice_number'
  | 'remaining_invoice_numbers'
  | 'resolution_days_left'
  | 'numbering_warning'
>;

/** Datos de la resolución de numeración tal como se editan en el formulario (texto). */
export interface DianResolutionForm {
  number: string;
  prefix: string;
  from: string;
  to: string;
  validFrom: string;
  validTo: string;
  technicalKey: string;
  testSetId: string;
}

export const EMPTY_RESOLUTION: DianResolutionForm = {
  number: '',
  prefix: '',
  from: '',
  to: '',
  validFrom: '',
  validTo: '',
  technicalKey: '',
  testSetId: '',
};

export function resolutionFromConfig(cfg: DianConfig): DianResolutionForm {
  return {
    number: cfg.resolution_number ?? '',
    prefix: cfg.resolution_prefix ?? '',
    from: cfg.resolution_from === null || cfg.resolution_from === undefined ? '' : String(cfg.resolution_from),
    to: cfg.resolution_to === null || cfg.resolution_to === undefined ? '' : String(cfg.resolution_to),
    validFrom: cfg.resolution_valid_from ?? '',
    validTo: cfg.resolution_valid_to ?? '',
    technicalKey: cfg.technical_key ?? '',
    testSetId: cfg.test_set_id ?? '',
  };
}

/** Un rango es entero positivo o vacío; cualquier otro texto se manda vacío. */
function wholeOrNull(text: string): number | null {
  const value = text.trim();
  return /^\d{1,15}$/.test(value) ? Number(value) : null;
}

export function resolutionPayload(form: DianResolutionForm) {
  const text = (v: string) => v.trim() || null;
  return {
    resolution_number: text(form.number),
    resolution_prefix: text(form.prefix)?.toUpperCase() ?? null,
    resolution_from: wholeOrNull(form.from),
    resolution_to: wholeOrNull(form.to),
    resolution_valid_from: text(form.validFrom),
    resolution_valid_to: text(form.validTo),
    technical_key: text(form.technicalKey),
    test_set_id: text(form.testSetId),
  };
}

@Injectable({ providedIn: 'root' })
export class DianApi {
  private readonly http = inject(HttpClient);

  getConfig(): Observable<DianConfig> {
    return this.http.get<DianConfig>(`${API_URL}/dian/config`);
  }

  saveConfig(payload: DianConfigPayload): Observable<DianConfig> {
    return this.http.put<DianConfig>(`${API_URL}/dian/config`, payload);
  }

  health(): Observable<Record<string, unknown>> {
    return this.http.get<Record<string, unknown>>(`${API_URL}/dian/health`);
  }
}
