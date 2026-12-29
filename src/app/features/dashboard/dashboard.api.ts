import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_URL } from '@core/api/api-url';
import { StockAlert } from '@features/stock/stock.model';
import { DashboardSnapshot } from './dashboard.model';

@Injectable({ providedIn: 'root' })
export class DashboardApi {
  private readonly http = inject(HttpClient);

  snapshot(): Observable<DashboardSnapshot> {
    return this.http.get<DashboardSnapshot>(`${API_URL}/dashboard`);
  }

  /** Productos en su mínimo o por debajo, en todas las sedes activas. */
  lowStock(): Observable<StockAlert[]> {
    return this.http.get<StockAlert[]>(`${API_URL}/stock/alerts`);
  }
}
