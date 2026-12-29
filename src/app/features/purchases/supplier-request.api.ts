import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_URL } from '@core/api/api-url';
import { Suggestion, SupplierRequest, SupplierRequestPayload } from './supplier-request';

/** Recibir un pedido es `PurchasesApi.receive` con `request_id`: una compra normal. */
@Injectable({ providedIn: 'root' })
export class SupplierRequestApi {
  private readonly http = inject(HttpClient);

  suggestion(locationId: number, weeks: number, days: number): Observable<Suggestion[]> {
    const params = new HttpParams().set('location_id', locationId).set('weeks', weeks).set('days', days);
    return this.http.get<Suggestion[]>(`${API_URL}/suppliers/suggestion`, { params });
  }

  list(): Observable<SupplierRequest[]> {
    return this.http.get<SupplierRequest[]>(`${API_URL}/suppliers/requests`);
  }

  create(supplierId: number, payload: SupplierRequestPayload): Observable<SupplierRequest> {
    return this.http.post<SupplierRequest>(`${API_URL}/suppliers/${supplierId}/requests`, payload);
  }

  cancel(requestId: number): Observable<SupplierRequest> {
    return this.http.post<SupplierRequest>(`${API_URL}/suppliers/requests/${requestId}/cancel`, {});
  }
}
