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
}

export type DianConfigPayload = Omit<
  DianConfig,
  'company_id' | 'service_url_configured' | 'service_reachable' | 'service_mode'
>;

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
