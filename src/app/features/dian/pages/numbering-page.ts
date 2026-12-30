import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { httpErrorMessage } from '@core/auth/auth.service';
import { ConfirmModal } from '@shared/ui/confirm-modal/confirm-modal';
import { PageHeader } from '@shared/ui/page-header/page-header';
import { DianAdminApi } from '../dian-admin.api';
import { NumberingOverview, NumberingRange } from '../dian-admin.model';
import { EMPTY_RANGE, RANGE_STATUS_LABELS, RangeForm, checkRange } from '../dian-rules';
import { DianTabs } from './dian-tabs';

/** Rangos de numeración autorizados por la DIAN: la factura toma el vigente más antiguo con números. */
@Component({
  selector: 'app-dian-numbering-page',
  imports: [FormsModule, PageHeader, DianTabs, ConfirmModal],
  templateUrl: './numbering-page.html',
})
export class DianNumberingPage {
  private readonly api = inject(DianAdminApi);

  protected readonly statusLabels = RANGE_STATUS_LABELS;
  protected readonly data = signal<NumberingOverview | null>(null);
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly formError = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly removing = signal<NumberingRange | null>(null);
  protected form: RangeForm = { ...EMPTY_RANGE };

  constructor() {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.api.numbering().subscribe({
      next: (data) => {
        this.loading.set(false);
        this.data.set(data);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.error.set(httpErrorMessage(err, 'No se pudieron cargar los rangos'));
      },
    });
  }

  protected save(): void {
    const check = checkRange(this.form);
    if (!check.ok) {
      this.formError.set(check.error);
      return;
    }
    if (this.saving()) return;
    this.saving.set(true);
    this.formError.set(null);
    this.api.createRange(check.payload).subscribe({
      next: (range) => {
        this.saving.set(false);
        // La clave técnica no se queda en el formulario.
        this.form = { ...EMPTY_RANGE };
        this.notice.set(`Rango ${range.prefix} ${range.range_from}–${range.range_to} registrado.`);
        this.load();
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.formError.set(httpErrorMessage(err, 'No se pudo registrar el rango'));
      },
    });
  }

  protected remove(): void {
    const range = this.removing();
    if (!range) return;
    this.removing.set(null);
    this.api.deleteRange(range.id).subscribe({
      next: () => {
        this.notice.set(`Rango ${range.prefix} ${range.range_from}–${range.range_to} borrado.`);
        this.load();
      },
      error: (err: unknown) => this.error.set(httpErrorMessage(err, 'No se pudo borrar el rango')),
    });
  }
}
