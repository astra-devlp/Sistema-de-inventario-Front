import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_URL } from '@core/api/api-url';
import {
  DianAlerts,
  DianCertificate,
  DianRetryReport,
  Habilitation,
  NumberingOverview,
  NumberingRange,
  NumberingRangePayload,
  PendingDocument,
  PlatformDianAlerts,
} from './dian-admin.model';

/** Pantallas del Administrador de la facturación electrónica (`/dian/...`). */
@Injectable({ providedIn: 'root' })
export class DianAdminApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${API_URL}/dian`;

  /** Consulta la salud de Dian-Facturacion: no llamarla más seguido que cada 2 minutos. */
  alerts(locationId: number | null = null): Observable<DianAlerts> {
    const params = locationId ? new HttpParams().set('location_id', locationId) : undefined;
    return this.http.get<DianAlerts>(`${this.base}/alerts`, { params });
  }

  platformAlerts(): Observable<PlatformDianAlerts> {
    return this.http.get<PlatformDianAlerts>(`${API_URL}/platform/dian/alerts`);
  }

  pending(): Observable<PendingDocument[]> {
    return this.http.get<PendingDocument[]>(`${this.base}/pending`);
  }

  retryPending(): Observable<DianRetryReport> {
    return this.http.post<DianRetryReport>(`${this.base}/pending/retry`, {});
  }

  numbering(): Observable<NumberingOverview> {
    return this.http.get<NumberingOverview>(`${this.base}/numbering-ranges`);
  }

  createRange(payload: NumberingRangePayload): Observable<NumberingRange> {
    return this.http.post<NumberingRange>(`${this.base}/numbering-ranges`, payload);
  }

  deleteRange(id: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/numbering-ranges/${id}`);
  }

  habilitation(): Observable<Habilitation> {
    return this.http.get<Habilitation>(`${this.base}/habilitacion`);
  }

  certificate(): Observable<DianCertificate> {
    return this.http.get<DianCertificate>(`${this.base}/certificate`);
  }

  /** El archivo va en base64 sin el prefijo `data:`. Ni el archivo ni la contraseña se guardan en el navegador. */
  uploadCertificate(certificateBase64: string, password: string): Observable<DianCertificate> {
    return this.http.put<DianCertificate>(`${this.base}/certificate`, { certificate_base64: certificateBase64, password });
  }
}
