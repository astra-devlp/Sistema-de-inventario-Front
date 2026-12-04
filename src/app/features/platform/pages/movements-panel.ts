import { Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { httpErrorMessage } from '@core/auth/auth.service';
import { formatCop, moneyInputDisplay, moneyInputValue } from '@core/money/money';
import { formatQuantity } from '@features/stock/quantity';
import { Icon } from '@shared/ui/icon/icon';
import { movementBody } from '../ledger-rules';
import { bogotaToday, formatDay, platformErrorMessage } from '../platform-rules';
import { PlatformApi } from '../platform.api';
import { PlatformLedger, PlatformMovement } from '../platform.model';

/** Libro de caja de Astra: lo que entra (planes) y lo que sale (dominio, publicidad…). */
@Component({
  selector: 'app-movements-panel',
  imports: [Icon, ReactiveFormsModule],
  templateUrl: './movements-panel.html',
})
export class MovementsPanel {
  private readonly api = inject(PlatformApi);

  protected readonly formatCop = formatCop;
  protected readonly formatDay = formatDay;
  protected readonly formatQuantity = formatQuantity;

  protected readonly ledger = signal<PlatformLedger | null>(null);
  protected readonly loading = signal(true);
  protected readonly submitting = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly editingId = signal<number | null>(null);

  protected readonly form = new FormGroup({
    kind: new FormControl('gasto', { nonNullable: true }),
    concept: new FormControl('', { nonNullable: true }),
    quantity: new FormControl('1', { nonNullable: true }),
    unit_amount: new FormControl('', { nonNullable: true }),
    occurred_on: new FormControl(bogotaToday(), { nonNullable: true }),
    note: new FormControl('', { nonNullable: true }),
  });

  protected readonly unitDisplay = signal('');

  constructor() {
    this.load();
  }

  protected onUnitInput(raw: string): void {
    this.unitDisplay.set(moneyInputDisplay(raw));
    this.form.controls.unit_amount.setValue(moneyInputValue(raw));
  }

  protected previewTotal(): string | null {
    const result = movementBody({
      ...this.form.getRawValue(),
      unit_amount: this.form.controls.unit_amount.value,
    });
    if (!result.ok) return null;
    const [qInt = '0', qFrac = ''] = result.value.quantity.split('.');
    const [uInt = '0', uFrac = '00'] = result.value.unit_amount.split('.');
    const qtyMilli = BigInt(qInt) * 1000n + BigInt(qFrac.padEnd(3, '0').slice(0, 3));
    const unitCents = BigInt(uInt) * 100n + BigInt(uFrac.padEnd(2, '0').slice(0, 2));
    const totalCents = (qtyMilli * unitCents) / 1000n;
    const whole = totalCents / 100n;
    const cents = totalCents % 100n;
    return formatCop(`${whole}.${cents.toString().padStart(2, '0')}`);
  }

  protected startEdit(row: PlatformMovement): void {
    this.editingId.set(row.id);
    this.error.set(null);
    this.notice.set(null);
    const unit = moneyInputValue(row.unit_amount);
    this.form.setValue({
      kind: row.kind,
      concept: row.concept,
      quantity: formatQuantity(row.quantity),
      unit_amount: unit,
      occurred_on: row.occurred_on,
      note: row.note ?? '',
    });
    this.unitDisplay.set(moneyInputDisplay(unit));
  }

  protected cancelEdit(): void {
    this.editingId.set(null);
    this.resetForm();
  }

  protected submit(): void {
    if (this.submitting()) return;
    const result = movementBody({
      ...this.form.getRawValue(),
      unit_amount: this.form.controls.unit_amount.value,
    });
    if (!result.ok) {
      this.error.set(result.error);
      return;
    }
    this.submitting.set(true);
    this.error.set(null);
    const id = this.editingId();
    const request = id === null ? this.api.createMovement(result.value) : this.api.updateMovement(id, result.value);
    request.subscribe({
      next: (movement) => {
        this.submitting.set(false);
        const verb = id === null ? 'registrado' : 'actualizado';
        this.notice.set(
          `${movement.kind === 'gasto' ? 'Gasto' : 'Ingreso'} «${movement.concept}» por ${formatCop(movement.amount)} ${verb}.`,
        );
        this.editingId.set(null);
        this.resetForm();
        this.load();
      },
      error: (err: unknown) => {
        this.submitting.set(false);
        this.error.set(
          platformErrorMessage(err, id === null ? 'No se pudo registrar el movimiento' : 'No se pudo actualizar el movimiento'),
        );
      },
    });
  }

  protected remove(movement: PlatformMovement): void {
    if (this.submitting()) return;
    this.submitting.set(true);
    this.error.set(null);
    this.api.deleteMovement(movement.id).subscribe({
      next: () => {
        this.submitting.set(false);
        if (this.editingId() === movement.id) this.cancelEdit();
        this.notice.set(`Movimiento «${movement.concept}» eliminado.`);
        this.load();
      },
      error: (err: unknown) => {
        this.submitting.set(false);
        this.error.set(httpErrorMessage(err, 'No se pudo eliminar el movimiento'));
      },
    });
  }

  private resetForm(): void {
    this.form.setValue({
      kind: 'gasto',
      concept: '',
      quantity: '1',
      unit_amount: '',
      occurred_on: bogotaToday(),
      note: '',
    });
    this.unitDisplay.set('');
  }

  private load(): void {
    this.loading.set(true);
    this.api.ledger().subscribe({
      next: (ledger) => {
        this.ledger.set(ledger);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.error.set(httpErrorMessage(err, 'No se pudo cargar el libro de caja'));
      },
    });
  }
}
