import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_URL } from '@core/api/api-url';
import {
  Payable,
  PurchaseOrder,
  PurchaseReceivePayload,
  Supplier,
  SupplierAccount,
  SupplierCreatePayload,
  SupplierPayment,
  SupplierPaymentPayload,
  SupplierUpdatePayload,
} from './purchases.model';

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

  getSupplier(id: number): Observable<Supplier> {
    return this.http.get<Supplier>(`${API_URL}/suppliers/${id}`);
  }

  /** Solo los campos que cambian. */
  updateSupplier(id: number, payload: SupplierUpdatePayload): Observable<Supplier> {
    return this.http.patch<Supplier>(`${API_URL}/suppliers/${id}`, payload);
  }

  /** Administrador y Supervisor. */
  payables(): Observable<Payable[]> {
    return this.http.get<Payable[]>(`${API_URL}/suppliers/payables`);
  }

  account(id: number): Observable<SupplierAccount> {
    return this.http.get<SupplierAccount>(`${API_URL}/suppliers/${id}/account`);
  }

  /** Solo el Administrador. Idempotente por `idempotency_key`; 409 si supera el saldo. */
  registerPayment(id: number, payload: SupplierPaymentPayload): Observable<SupplierPayment> {
    return this.http.post<SupplierPayment>(`${API_URL}/suppliers/${id}/payments`, payload);
  }
}
