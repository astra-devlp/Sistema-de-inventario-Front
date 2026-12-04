import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { catchError, of } from 'rxjs';
import { COMPANY_ADMIN_ROLE } from '@core/auth/auth.model';
import { AuthService, httpErrorMessage } from '@core/auth/auth.service';
import { formatCop } from '@core/money/money';
import { UsersApi } from '@features/users/users.api';
import { formatQuantity } from '../../../stock/quantity';
import { DianDocument, DianDocumentsApi, canCreditNote, creditNotesOf, invoiceOf, isTrialDocument } from '../../dian-documents';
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
  imports: [DatePipe, VoidModal, ReturnModal, ReturnReceipt, Modal],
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
        this.notice.set(isTrialDocument(doc) ? `${done} Modo prueba: no se envió a la DIAN.` : done);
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
