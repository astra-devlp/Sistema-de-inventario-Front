import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { COMPANY_ADMIN_ROLE, STAFF_ROLES } from '@core/auth/auth.model';
import { AuthService, httpErrorMessage } from '@core/auth/auth.service';
import { formatCop } from '@core/money/money';
import { bogotaToday } from '@features/reports/daily-report';
import { IdempotencyKeys } from '@features/sales/idempotency';
import { Modal } from '@shared/ui/modal/modal';
import { PageHeader } from '@shared/ui/page-header/page-header';
import { PurchasesApi } from '../../purchases.api';
import { Payable, Supplier, SupplierAccount, SupplierPaymentMethod } from '../../purchases.model';
import {
  SUPPLIER_PAYMENT_METHODS,
  SupplierForm,
  checkSupplierPayment,
  paymentMethodLabel,
  supplierChanges,
  supplierForm,
  supplierPayload,
} from '../../supplier-rules';

type PaymentBody = { amount: string; method: SupplierPaymentMethod; reference: string | null; note: string | null; paid_on: string | null };

/**
 * Proveedores con su ficha editable y, para Administrador y Supervisor, la cuenta por pagar (saldo, vencido,
 * compras y pagos). Solo el Administrador registra pagos.
 */
@Component({
  selector: 'app-suppliers-page',
  imports: [DatePipe, FormsModule, Modal, PageHeader, RouterLink],
  templateUrl: './suppliers-page.html',
})
export class SuppliersPage {
  private readonly api = inject(PurchasesApi);
  private readonly auth = inject(AuthService);

  protected readonly formatCop = formatCop;
  protected readonly methods = SUPPLIER_PAYMENT_METHODS;
  protected readonly methodLabel = paymentMethodLabel;

  /** Las cuentas por pagar son de Administrador y Supervisor; Bodega solo ve y edita la ficha. */
  protected readonly seesMoney = computed(() => this.auth.hasRole(...STAFF_ROLES));
  protected readonly canPay = computed(() => this.auth.hasRole(COMPANY_ADMIN_ROLE));

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly suppliers = signal<Supplier[]>([]);
  protected readonly payables = signal<Map<number, Payable>>(new Map());
  protected readonly query = signal('');
  protected readonly rows = computed(() => {
    const text = this.query().trim().toLowerCase();
    return this.suppliers()
      .filter((s) => !text || s.name.toLowerCase().includes(text) || (s.tax_id ?? '').toLowerCase().includes(text))
      .map((supplier) => ({ supplier, payable: this.payables().get(supplier.id) ?? null }));
  });

  // Ficha
  protected readonly editing = signal<Supplier | 'new' | null>(null);
  protected readonly form = signal<SupplierForm>(supplierForm(null));
  protected readonly formError = signal<string | null>(null);
  protected readonly saving = signal(false);

  // Cuenta
  protected readonly account = signal<SupplierAccount | null>(null);
  protected readonly accountError = signal<string | null>(null);
  protected readonly payOpen = signal(false);
  protected readonly payAmount = signal('');
  protected readonly payMethod = signal<SupplierPaymentMethod>('transferencia');
  protected readonly payReference = signal('');
  protected readonly payNote = signal('');
  protected readonly payDate = signal('');
  protected readonly payError = signal<string | null>(null);
  protected readonly paying = signal(false);
  protected readonly paidNotice = signal<string | null>(null);
  protected readonly today = bogotaToday();
  private readonly keys = new IdempotencyKeys<PaymentBody>(undefined, (body) => JSON.stringify(body));

  constructor() {
    this.load();
  }

  protected setField(field: keyof SupplierForm, value: string): void {
    this.form.set({ ...this.form(), [field]: value });
  }

  protected openNew(): void {
    this.form.set(supplierForm(null));
    this.formError.set(null);
    this.editing.set('new');
  }

  protected openEdit(supplier: Supplier): void {
    this.formError.set(null);
    this.form.set(supplierForm(supplier));
    this.editing.set(supplier);
    // La lista puede no traer todos los campos: se trae la ficha completa.
    this.api.getSupplier(supplier.id).subscribe({
      next: (full) => {
        if (this.editing() === supplier) {
          this.form.set(supplierForm(full));
          this.editing.set(full);
        }
      },
      error: () => undefined,
    });
  }

  protected saveSupplier(): void {
    const target = this.editing();
    if (!target || this.saving()) return;
    const result = supplierPayload(this.form());
    if (!result.ok) return this.formError.set(result.error);
    const request =
      target === 'new'
        ? this.api.createSupplier(result.payload)
        : this.api.updateSupplier(target.id, supplierChanges(target, result.payload));
    if (target !== 'new' && Object.keys(supplierChanges(target, result.payload)).length === 0) {
      this.editing.set(null);
      return;
    }
    this.saving.set(true);
    request.subscribe({
      next: () => {
        this.saving.set(false);
        this.editing.set(null);
        this.load();
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.formError.set(httpErrorMessage(err, 'No se pudo guardar el proveedor'));
      },
    });
  }

  protected openAccount(supplier: Supplier): void {
    this.accountError.set(null);
    this.paidNotice.set(null);
    this.payOpen.set(false);
    this.api.account(supplier.id).subscribe({
      next: (account) => this.account.set(account),
      error: (err: unknown) => this.error.set(httpErrorMessage(err, 'No se pudo cargar la cuenta del proveedor')),
    });
  }

  protected startPayment(): void {
    this.payAmount.set('');
    this.payMethod.set('transferencia');
    this.payReference.set('');
    this.payNote.set('');
    this.payDate.set('');
    this.payError.set(null);
    this.paidNotice.set(null);
    this.payOpen.set(true);
  }

  protected submitPayment(): void {
    const account = this.account();
    if (!account || this.paying()) return;
    const check = checkSupplierPayment(this.payAmount(), this.payDate(), this.today);
    if (!check.ok) return this.payError.set(check.error);
    const body: PaymentBody = {
      amount: check.amount,
      method: this.payMethod(),
      reference: this.payReference().trim() || null,
      note: this.payNote().trim() || null,
      paid_on: this.payDate() || null,
    };
    this.paying.set(true);
    this.payError.set(null);
    this.api.registerPayment(account.supplier.id, { idempotency_key: this.keys.keyFor(body), ...body }).subscribe({
      next: (payment) => {
        this.paying.set(false);
        this.keys.renew();
        this.payOpen.set(false);
        this.paidNotice.set(
          payment.method === 'efectivo'
            ? `Pago de ${formatCop(payment.amount)} registrado. Si salió de la caja, regístralo también como salida en el turno.`
            : `Pago de ${formatCop(payment.amount)} registrado.`,
        );
        this.openAccountById(account.supplier.id);
        this.load();
      },
      error: (err: unknown) => {
        this.paying.set(false);
        this.payError.set(httpErrorMessage(err, 'No se pudo registrar el pago'));
      },
    });
  }

  private openAccountById(id: number): void {
    this.api.account(id).subscribe({
      next: (account) => this.account.set(account),
      error: (err: unknown) => this.accountError.set(httpErrorMessage(err, 'No se pudo actualizar la cuenta')),
    });
  }

  private load(): void {
    this.loading.set(true);
    forkJoin({
      suppliers: this.api.listSuppliers(),
      payables: this.seesMoney() ? this.api.payables() : of([] as Payable[]),
    }).subscribe({
      next: ({ suppliers, payables }) => {
        this.suppliers.set(suppliers);
        this.payables.set(new Map(payables.map((p) => [p.supplier_id, p])));
        this.loading.set(false);
        this.error.set(null);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.error.set(httpErrorMessage(err, 'No se pudieron cargar los proveedores'));
      },
    });
  }
}
