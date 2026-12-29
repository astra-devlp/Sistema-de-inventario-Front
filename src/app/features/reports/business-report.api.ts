import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_URL } from '@core/api/api-url';
import { IdleProduct, ProfitReport, SalesPatterns } from './business-report';

/** Solo lectura. Sin `locationId`, todas las sedes que el usuario puede ver. */
@Injectable({ providedIn: 'root' })
export class BusinessReportApi {
  private readonly http = inject(HttpClient);

  profit(from: string, to: string, locationId: number | null): Observable<ProfitReport> {
    return this.http.get<ProfitReport>(`${API_URL}/reports/profit`, { params: this.range(from, to, locationId) });
  }

  salesPatterns(from: string, to: string, locationId: number | null): Observable<SalesPatterns> {
    const params = this.range(from, to, locationId);
    return this.http.get<SalesPatterns>(`${API_URL}/reports/sales-patterns`, { params });
  }

  idleProducts(days: number, locationId: number | null): Observable<IdleProduct[]> {
    const params = this.scope(new HttpParams().set('days', days), locationId);
    return this.http.get<IdleProduct[]>(`${API_URL}/reports/idle-products`, { params });
  }

  private range(from: string, to: string, locationId: number | null): HttpParams {
    return this.scope(new HttpParams().set('date_from', from).set('date_to', to), locationId);
  }

  private scope(params: HttpParams, locationId: number | null): HttpParams {
    return locationId === null ? params : params.set('location_id', locationId);
  }
}
