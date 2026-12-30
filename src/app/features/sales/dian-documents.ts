import { HttpClient, HttpErrorResponse, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_URL } from '@core/api/api-url';

export type DianDocumentType = 'invoice' | 'credit_note' | 'debit_note';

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
  /** Contingencia: el envío se reintenta solo durante 48 horas. */
  transmission_attempts?: number;
  next_attempt_at?: string | null;
  transmission_deadline_at?: string | null;
  last_error?: string | null;
  /** Venció el plazo de 48 horas sin transmitirse. */
  overdue?: boolean;
  /** Nota crédito parcial: la devolución de la que sale. */
  sale_return_id?: number | null;
  /** `null`: aún sin respuesta de la DIAN. El contenedor solo existe si la validó. */
  is_validated?: boolean | null;
}

/** Quedó pendiente de transmisión (202): aún no tiene `track_id` ni archivos. */
export const PENDING_TRANSMISSION = 'pendiente_transmision';

export function isPendingTransmission(doc: Pick<DianDocument, 'status'>): boolean {
  return doc.status === PENDING_TRANSMISSION;
}

export const DOCUMENT_TYPE_LABELS: Record<DianDocumentType, string> = {
  invoice: 'Factura',
  credit_note: 'Nota crédito',
  debit_note: 'Nota débito',
};

export function documentTypeLabel(type: DianDocumentType | null): string {
  return type ? DOCUMENT_TYPE_LABELS[type] : 'Documento';
}

/** Archivos que se descargan de un documento. `attached-document` es el contenedor que se entrega al adquirente. */
export type DianFileKind = 'pdf' | 'xml' | 'application-response' | 'attached-document';

export const FILE_LABELS: Record<DianFileKind, string> = {
  pdf: 'PDF',
  xml: 'XML',
  'application-response': 'Respuesta DIAN',
  'attached-document': 'Contenedor',
};

/** Mensaje de una descarga fallida: «aún no ha respondido» no es un error genérico. */
export function downloadErrorMessage(error: unknown, fallback: string): string | null {
  if (!(error instanceof HttpErrorResponse)) return null;
  const code = error.error?.detail?.code;
  if (code === 'application_response_not_found') return 'La DIAN aún no ha respondido este documento.';
  if (code === 'document_not_validated') return 'La DIAN no validó este documento: no hay contenedor para entregar.';
  return null;
}

/** Estado de un envío por correo (`GET /dian/documents/{track_id}/emails`). */
export interface DianEmailDelivery {
  recipient: string | null;
  status: 'enviado' | 'pendiente' | 'fallido' | 'sin_correo' | 'sin_validacion' | string;
  attempts: number;
  last_error: string | null;
  next_attempt_at: string | null;
  sent_at: string | null;
  requested_by_user_id: number | null;
  created_at: string | null;
}

export const EMAIL_STATUS_LABELS: Record<string, string> = {
  enviado: 'Enviado',
  pendiente: 'Pendiente (se reintenta solo)',
  fallido: 'Falló',
  sin_correo: 'El cliente no tiene correo: agrégalo en su ficha',
  sin_validacion: 'La DIAN no lo validó o es de prueba',
};

/** Concepto de la nota débito (Anexo Técnico 1.9, tabla 13.2.5). */
export const DEBIT_CONCEPTS = [
  { value: '1', label: 'Intereses' },
  { value: '2', label: 'Gastos por cobrar' },
  { value: '3', label: 'Cambio del valor' },
  { value: '4', label: 'Otro' },
] as const;

export interface DebitLine {
  description: string;
  quantity: string;
  /** Sin IVA, con 2 decimales. */
  unit_price: string;
  tax_percent: string;
  tax_excluded: boolean;
}

export interface DebitNotePayload {
  concept: string;
  lines: DebitLine[];
}

/** La factura de la venta (hay a lo sumo una). */
export function invoiceOf(documents: readonly DianDocument[]): DianDocument | null {
  return documents.find((doc) => doc.document_type === 'invoice') ?? null;
}

export function creditNotesOf(documents: readonly DianDocument[]): DianDocument[] {
  return documents.filter((doc) => doc.document_type === 'credit_note');
}

/** Nota crédito que anula la factura completa (sin devolución). */
export function fullCreditNoteOf(documents: readonly DianDocument[]): DianDocument | null {
  return creditNotesOf(documents).find((doc) => !doc.sale_return_id) ?? null;
}

/** La nota crédito parcial de una devolución, si ya se emitió (una devolución tiene una sola). */
export function creditNoteOfReturn(documents: readonly DianDocument[], returnId: number): DianDocument | null {
  return creditNotesOf(documents).find((doc) => doc.sale_return_id === returnId) ?? null;
}

/** Nota crédito parcial de una devolución: con factura, sin anularla del todo y sin nota de esa devolución. */
export function canCreditReturn(documents: readonly DianDocument[], returnId: number): boolean {
  return invoiceOf(documents) !== null && fullCreditNoteOf(documents) === null && creditNoteOfReturn(documents, returnId) === null;
}

/** Nota débito: solo a una factura vigente (no anulada con su nota crédito completa). */
export function canDebitNote(documents: readonly DianDocument[]): boolean {
  const invoice = invoiceOf(documents);
  return invoice !== null && !isPendingTransmission(invoice) && fullCreditNoteOf(documents) === null;
}

export type DebitCheck = { ok: true; payload: DebitNotePayload } | { ok: false; error: string };

/** Valida la nota débito como el Back: descripción 3-300, cantidad > 0 (3 decimales), precio sin IVA > 0 (2). */
export function checkDebitNote(concept: string, lines: readonly DebitLine[]): DebitCheck {
  if (!/^[1-4]$/.test(concept)) return { ok: false, error: 'Elige el concepto de la nota débito' };
  if (lines.length === 0) return { ok: false, error: 'Agrega al menos una línea' };
  if (lines.length > 100) return { ok: false, error: 'La nota débito admite como máximo 100 líneas' };
  const clean: DebitLine[] = [];
  for (const [index, line] of lines.entries()) {
    const n = index + 1;
    const description = line.description.trim();
    if (description.length < 3 || description.length > 300) return { ok: false, error: `Línea ${n}: la descripción va de 3 a 300 caracteres` };
    const quantity = line.quantity.trim().replace(',', '.');
    if (!/^\d+(\.\d{1,3})?$/.test(quantity) || !/[1-9]/.test(quantity)) return { ok: false, error: `Línea ${n}: la cantidad debe ser mayor que cero (hasta 3 decimales)` };
    const price = line.unit_price.trim().replace(',', '.');
    if (!/^\d+(\.\d{1,2})?$/.test(price) || !/[1-9]/.test(price)) return { ok: false, error: `Línea ${n}: el precio sin IVA debe ser mayor que cero (hasta 2 decimales)` };
    const tax = line.tax_excluded ? '0' : line.tax_percent.trim().replace(',', '.') || '0';
    if (!/^\d+(\.\d{1,2})?$/.test(tax) || Number(tax) > 100) return { ok: false, error: `Línea ${n}: el IVA va de 0 a 100 %` };
    clean.push({ description, quantity, unit_price: price, tax_percent: tax, tax_excluded: line.tax_excluded });
  }
  return { ok: true, payload: { concept, lines: clean } };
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

  /** Sin `saleReturnId` anula la factura completa; con él, la nota parcial de esa devolución. 202: pendiente. */
  creditNote(saleId: number, saleReturnId?: number): Observable<DianDocument> {
    const body = saleReturnId ? { sale_return_id: saleReturnId } : {};
    return this.http.post<DianDocument>(`${API_URL}/dian/sales/${saleId}/credit-note`, body);
  }

  debitNote(saleId: number, payload: DebitNotePayload): Observable<DianDocument> {
    return this.http.post<DianDocument>(`${API_URL}/dian/sales/${saleId}/debit-note`, payload);
  }

  /** El archivo con la sesión (un `<a href>` directo no la lleva). */
  download(trackId: string, kind: DianFileKind): Observable<HttpResponse<Blob>> {
    return this.http.get(`${API_URL}/dian/documents/${encodeURIComponent(trackId)}/${kind}`, {
      observe: 'response',
      responseType: 'blob',
    });
  }

  /** Reenvía al cliente (o a `email`). */
  sendEmail(trackId: string, email: string | null): Observable<DianEmailDelivery> {
    return this.http.post<DianEmailDelivery>(
      `${API_URL}/dian/documents/${encodeURIComponent(trackId)}/email`,
      email ? { email } : {},
    );
  }

  emails(trackId: string): Observable<DianEmailDelivery[]> {
    return this.http.get<DianEmailDelivery[]>(`${API_URL}/dian/documents/${encodeURIComponent(trackId)}/emails`);
  }
}
