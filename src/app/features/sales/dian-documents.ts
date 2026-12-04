import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_URL } from '@core/api/api-url';

export type DianDocumentType = 'invoice' | 'credit_note';

/** Factura o nota crédito guardada en el back (`/dian/...`). `mode = 'stub'`: molde, no se envió a la DIAN. */
export interface DianDocument {
  sale_id: number | null;
  document_type: DianDocumentType | null;
  document_number: string | null;
  track_id: string | null;
  cufe: string | null;
  status: string | null;
  mode: 'stub' | 'live' | null;
  issue_date: string | null;
  /** Cadena decimal del back ("23800.00"). */
  payable: string | null;
  qr_url: string | null;
  created_at: string | null;
  dian_messages: string[];
}

/** La factura de la venta (hay a lo sumo una). */
export function invoiceOf(documents: readonly DianDocument[]): DianDocument | null {
  return documents.find((doc) => doc.document_type === 'invoice') ?? null;
}

export function creditNotesOf(documents: readonly DianDocument[]): DianDocument[] {
  return documents.filter((doc) => doc.document_type === 'credit_note');
}

/** Todo lo que no sea un envío real confirmado se trata como prueba: nunca se presenta como factura válida. */
export function isTrialDocument(doc: DianDocument): boolean {
  return doc.mode !== 'live';
}

/**
 * La nota crédito anula la factura completa: solo si hay factura, aún no tiene nota y la venta ya no vale
 * (anulada o devuelta del todo). El back aplica la misma regla (409 `dian_sale_still_valid`).
 */
export function canCreditNote(documents: readonly DianDocument[], saleVoided: boolean, fullyReturned: boolean): boolean {
  return invoiceOf(documents) !== null && creditNotesOf(documents).length === 0 && (saleVoided || fullyReturned);
}

@Injectable({ providedIn: 'root' })
export class DianDocumentsApi {
  private readonly http = inject(HttpClient);

  listOfSale(saleId: number): Observable<DianDocument[]> {
    return this.http.get<DianDocument[]>(`${API_URL}/dian/sales/${saleId}/documents`);
  }

  invoice(saleId: number): Observable<DianDocument> {
    return this.http.post<DianDocument>(`${API_URL}/dian/sales/${saleId}/invoice`, {});
  }

  /** Pregunta al servicio por el estado del documento y lo guarda. */
  refreshStatus(trackId: string): Observable<DianDocument> {
    return this.http.post<DianDocument>(`${API_URL}/dian/documents/${encodeURIComponent(trackId)}/status`, {});
  }

  creditNote(saleId: number): Observable<DianDocument> {
    return this.http.post<DianDocument>(`${API_URL}/dian/sales/${saleId}/credit-note`, {});
  }
}
