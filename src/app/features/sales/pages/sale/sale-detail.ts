import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { catchError, of } from 'rxjs';
import { COMPANY_ADMIN_ROLE } from '@core/auth/auth.model';
import { AuthService, httpErrorMessage } from '@core/auth/auth.service';
import { formatCop } from '@core/money/money';
import { UsersApi } from '@features/users/users.api';
import { formatQuantity } from '../../../stock/quantity';
import { FormsModule } from '@angular/forms';
import { readBlobError, saveResponse } from '@shared/files/download';
import {
  DEBIT_CONCEPTS,
  DebitLine,
  DianDocument,
  DianDocumentsApi,
  DianEmailDelivery,
  DianFileKind,
  EMAIL_STATUS_LABELS,
  FILE_LABELS,
  canCreditNote,
  canCreditReturn,
  canDebitNote,
  checkDebitNote,
  creditNoteOfReturn,
  creditNotesOf,
  documentTypeLabel,
  downloadErrorMessage,
  invoiceOf,
  isPendingTransmission,
  isTrialDocument,
} from '../../dian-documents';
import { ReturnCreated, SaleReturn } from '../../return.model';
import { Sale } from '../../sale.model';
import { SalesApi } from '../../sales.api';
import { PAYMENT_LABELS } from './receipt';
import { ReturnModal } from './return-modal';
import { ReturnReceipt } from './return-receipt';
import { VoidModal } from './void-modal';
import { Modal } from '@shared/ui/modal/modal';

/**
 * Estado de una venta ya emitida (anulada, devuelta, devoluciones) y sus acciones: anular y devolver.
 * Los botones no se ocultan por suposiciones: la API es la que decide si se puede.
 */
@Component({
  selector: 'app-sale-detail',
  imports: [DatePipe, FormsModule, VoidModal, ReturnModal, ReturnReceipt, Modal],
  templateUrl: './sale-detail.html',
})
export class SaleDetail {
  private readonly api = inject(SalesApi);
  private readonly usersApi = inject(UsersApi);
  private readonly auth = inject(AuthService);
  private readonly dianApi = inject(DianDocumentsApi);

  readonly sale = input.required<Sale>();
  /** La venta cambió (anulada, o con una devolución nueva): la pantalla debe mostrar esta versión. */
  readonly changed = output<Sale>();
  /** Factura electrónica de la venta (o null): el comprobante la muestra. */
  readonly invoiceChanged = output<DianDocument | null>();

  protected readonly formatCop = formatCop;
  protected readonly formatQuantity = formatQuantity;
  protected readonly labels = PAYMENT_LABELS;
  /** Colombia no tiene horario de verano: -05:00 todo el año. */
  protected readonly bogota = '-0500';

  protected readonly returns = signal<SaleReturn[]>([]);
  protected readonly returnsError = signal<string | null>(null);
  protected readonly voidOpen = signal(false);
  protected readonly returnOpen = signal(false);
  protected readonly viewing = signal<SaleReturn | null>(null);
  protected readonly viewingNote = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  private readonly names = signal<Map<number, string>>(new Map());

  protected readonly documents = signal<DianDocument[]>([]);
  protected readonly dianError = signal<string | null>(null);
  protected readonly dianBusy = signal(false);
  protected readonly invoice = computed(() => invoiceOf(this.documents()));
  protected readonly creditNotes = computed(() => creditNotesOf(this.documents()));
  protected readonly creditNoteAllowed = computed(() =>
    canCreditNote(this.documents(), this.isVoided(), this.sale().fully_returned),
  );
  protected readonly isTrial = isTrialDocument;
  protected readonly isPending = isPendingTransmission;
  protected readonly docLabel = documentTypeLabel;
  protected readonly fileLabels = FILE_LABELS;
  protected readonly baseFiles: DianFileKind[] = ['pdf', 'xml', 'application-response'];
  protected readonly emailLabels = EMAIL_STATUS_LABELS;
  protected readonly debitConcepts = DEBIT_CONCEPTS;
  protected readonly debitAllowed = computed(() => canDebitNote(this.documents()));

  // Correo del documento (Administrador)
  protected readonly emailDoc = signal<DianDocument | null>(null);
  protected readonly emailAddress = signal('');
  protected readonly emailLog = signal<DianEmailDelivery[]>([]);
  protected readonly emailError = signal<string | null>(null);
  protected readonly emailNotice = signal<string | null>(null);

  // Nota débito (Administrador)
  protected readonly debitOpen = signal(false);
  protected readonly debitConcept = signal('1');
  protected readonly debitLines = signal<DebitLine[]>([]);
  protected readonly debitError = signal<string | null>(null);
  /** Solo el Administrador emite; la API igual lo vuelve a comprobar. */
  protected readonly canInvoice = this.auth.hasRole(COMPANY_ADMIN_ROLE);

  protected readonly isVoided = computed(() => this.sale().status === 'anulada' || this.sale().voided_at !== null);

  constructor() {
    effect(() => {
      const id = this.sale().id;
      this.loadReturns(id);
      this.loadDocuments(id);
    });
    // Solo el Administrador puede listar usuarios; los demás ven «Usuario #id».
    if (this.auth.hasRole(COMPANY_ADMIN_ROLE)) {
      this.usersApi
        .list()
        .pipe(catchError(() => of([])))
        .subscribe((users) => this.names.set(new Map(users.map((u) => [u.id, u.name]))));
    }
  }

  private loadReturns(saleId: number): void {
    this.returnsError.set(null);
    this.api.returnsOf(saleId).subscribe({
      next: (list) => this.returns.set(list),
      error: (err) => {
        this.returns.set([]);
        this.returnsError.set(httpErrorMessage(err, 'No se pudieron cargar las devoluciones'));
      },
    });
  }

  private loadDocuments(saleId: number): void {
    this.dianError.set(null);
    this.dianApi.listOfSale(saleId).subscribe({
      next: (list) => this.setDocuments(list),
      error: (err) => {
        this.setDocuments([]);
        this.dianError.set(httpErrorMessage(err, 'No se pudo consultar la factura electrónica'));
      },
    });
  }

  private setDocuments(list: DianDocument[]): void {
    this.documents.set(list);
    this.invoiceChanged.emit(invoiceOf(list));
  }

  protected issueInvoice(): void {
    this.emitDian(this.dianApi.invoice(this.sale().id), 'Factura electrónica generada.');
  }

  protected issueCreditNote(): void {
    this.emitDian(this.dianApi.creditNote(this.sale().id), 'Nota crédito generada.');
  }

  /** Código de la devolución de una nota crédito parcial. */
  protected returnCode(id: number | null | undefined): string | null {
    if (!id) return null;
    return this.returns().find((r) => r.id === id)?.return_code ?? `devolución #${id}`;
  }

  protected returnNote(returnId: number): DianDocument | null {
    return creditNoteOfReturn(this.documents(), returnId);
  }

  protected canCreditReturn(returnId: number): boolean {
    return this.canInvoice && canCreditReturn(this.documents(), returnId);
  }

  protected issueReturnCreditNote(returnId: number): void {
    this.emitDian(this.dianApi.creditNote(this.sale().id, returnId), 'Nota crédito de la devolución generada.');
  }

  protected download(doc: DianDocument, kind: DianFileKind): void {
    if (!doc.track_id) return;
    this.dianError.set(null);
    this.dianApi.download(doc.track_id, kind).subscribe({
      next: (response) => saveResponse(response, `${doc.document_number ?? 'documento'}.${kind === 'pdf' ? 'pdf' : 'xml'}`),
      error: async (err: unknown) => {
        const read = await readBlobError(err);
        this.dianError.set(downloadErrorMessage(read, '') ?? httpErrorMessage(read, `No se pudo descargar el ${FILE_LABELS[kind]}`));
      },
    });
  }

  protected openEmail(doc: DianDocument): void {
    if (!doc.track_id) return;
    this.emailDoc.set(doc);
    this.emailAddress.set('');
    this.emailError.set(null);
    this.emailNotice.set(null);
    this.loadEmails(doc.track_id);
  }

  protected sendEmail(): void {
    const doc = this.emailDoc();
    if (!doc?.track_id) return;
    const email = this.emailAddress().trim() || null;
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      this.emailError.set('El correo no es válido');
      return;
    }
    this.emailError.set(null);
    this.dianApi.sendEmail(doc.track_id, email).subscribe({
      next: (delivery) => {
        this.emailNotice.set(`${EMAIL_STATUS_LABELS[delivery.status] ?? delivery.status}${delivery.recipient ? ` · ${delivery.recipient}` : ''}`);
        this.loadEmails(doc.track_id!);
      },
      error: (err) => this.emailError.set(httpErrorMessage(err, 'No se pudo enviar el correo')),
    });
  }

  private loadEmails(trackId: string): void {
    this.dianApi.emails(trackId).subscribe({
      next: (list) => this.emailLog.set(list),
      error: (err) => this.emailError.set(httpErrorMessage(err, 'No se pudo cargar la bitácora de correos')),
    });
  }

  protected openDebit(): void {
    this.debitConcept.set('1');
    this.debitLines.set([{ description: '', quantity: '1', unit_price: '', tax_percent: '19', tax_excluded: false }]);
    this.debitError.set(null);
    this.debitOpen.set(true);
  }

  protected addDebitLine(): void {
    this.debitLines.set([...this.debitLines(), { description: '', quantity: '1', unit_price: '', tax_percent: '19', tax_excluded: false }]);
  }

  protected removeDebitLine(index: number): void {
    this.debitLines.set(this.debitLines().filter((_, i) => i !== index));
  }

  protected setDebitLine(index: number, field: keyof DebitLine, value: string | boolean): void {
    this.debitLines.set(this.debitLines().map((line, i) => (i === index ? { ...line, [field]: value } : line)));
  }

  protected submitDebit(): void {
    const check = checkDebitNote(this.debitConcept(), this.debitLines());
    if (!check.ok) {
      this.debitError.set(check.error);
      return;
    }
    if (this.dianBusy()) return;
    this.dianBusy.set(true);
    this.debitError.set(null);
    this.dianApi.debitNote(this.sale().id, check.payload).subscribe({
      next: (doc) => {
        this.dianBusy.set(false);
        this.debitOpen.set(false);
        this.notice.set(this.emittedNotice(doc, 'Nota débito generada.'));
        this.loadDocuments(this.sale().id);
      },
      error: (err) => {
        this.dianBusy.set(false);
        this.debitError.set(httpErrorMessage(err, 'No se pudo generar la nota débito'));
      },
    });
  }

  /** 202 `pendiente_transmision`: no es un error; el mensaje dice el número reservado y que se reintenta solo. */
  private emittedNotice(doc: DianDocument, done: string): string {
    if (isPendingTransmission(doc)) return doc.dian_messages[0] ?? `${done} Quedó pendiente de transmisión: se reintenta solo.`;
    return isTrialDocument(doc) ? `${done} Modo prueba: no se envió a la DIAN.` : done;
  }

  protected refreshStatus(doc: DianDocument): void {
    if (!doc.track_id || this.dianBusy()) return;
    this.dianBusy.set(true);
    this.dianError.set(null);
    this.dianApi.refreshStatus(doc.track_id).subscribe({
      next: (updated) => {
        this.dianBusy.set(false);
        this.notice.set(`Estado de ${updated.document_number}: ${updated.status}.`);
        this.loadDocuments(this.sale().id);
      },
      error: (err) => {
        this.dianBusy.set(false);
        this.dianError.set(httpErrorMessage(err, 'No se pudo consultar el estado'));
      },
    });
  }

  private emitDian(request: ReturnType<DianDocumentsApi['invoice']>, done: string): void {
    if (this.dianBusy()) return;
    this.dianBusy.set(true);
    this.dianError.set(null);
    request.subscribe({
      next: (doc) => {
        this.dianBusy.set(false);
        this.notice.set(this.emittedNotice(doc, done));
        this.loadDocuments(this.sale().id);
      },
      error: (err) => {
        this.dianBusy.set(false);
        this.dianError.set(httpErrorMessage(err, 'No se pudo generar el documento'));
        // Si ya estaba facturada (409), se relee para mostrar la factura existente.
        this.loadDocuments(this.sale().id);
      },
    });
  }

  protected who(id: number | null): string {
    if (id === null) return '—';
    return this.names().get(id) ?? `Usuario #${id}`;
  }

  protected openReturn(id: number): void {
    const known = this.returns().find((r) => r.id === id);
    this.viewingNote.set(null);
    if (known) {
      this.viewing.set(known);
      return;
    }
    this.api.getReturn(id).subscribe({
      next: (saleReturn) => this.viewing.set(saleReturn),
      error: (err) => this.notice.set(httpErrorMessage(err, 'No se pudo abrir la devolución')),
    });
  }

  protected onVoided(sale: Sale): void {
    this.voidOpen.set(false);
    this.notice.set('Venta anulada.');
    this.changed.emit(sale);
  }

  /** El servidor dice que la venta ya cambió (p. ej. ya estaba anulada): se vuelve a leer. */
  protected refresh(): void {
    this.api.getSale(this.sale().id).subscribe({
      next: (sale) => this.changed.emit(sale),
      error: () => undefined,
    });
  }

  protected onReturned(created: ReturnCreated): void {
    this.returnOpen.set(false);
    this.viewing.set(created.saleReturn);
    this.viewingNote.set(created.replay ? 'Esta devolución ya estaba registrada: es el mismo comprobante, no se devolvió otra vez.' : null);
    this.notice.set(null);
    this.loadReturns(this.sale().id);
    this.refresh();
  }

  protected print(): void {
    window.print();
  }
}
