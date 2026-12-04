import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_URL } from '@core/api/api-url';
import { PurchaseOrder, PurchaseReceivePayload, Supplier, SupplierCreatePayload } from './purchases.model';

@Injectable({ providedIn: 'root' })
export class PurchasesApi {
  private readonly http = inject(HttpClient);

  listSuppliers(): Observable<Supplier[]> {
    return this.http.get<Supplier[]>(`${API_URL}/suppliers`);
  }

  createSupplier(payload: SupplierCreatePayload): Observable<Supplier> {
    return this.http.post<Supplier>(`${API_URL}/suppliers`, payload);
  }

  listOrders(): Observable<PurchaseOrder[]> {
    return this.http.get<PurchaseOrder[]>(`${API_URL}/suppliers/orders`);
  }

  getOrder(orderId: number): Observable<PurchaseOrder> {
    return this.http.get<PurchaseOrder>(`${API_URL}/suppliers/orders/${orderId}`);
  }

  /** Recibe una compra con varios productos: entran todos o ninguno. La empresa y el usuario los pone el back. */
  receive(supplierId: number, payload: PurchaseReceivePayload): Observable<PurchaseOrder> {
    return this.http.post<PurchaseOrder>(`${API_URL}/suppliers/${supplierId}/orders`, payload);
  }
}
