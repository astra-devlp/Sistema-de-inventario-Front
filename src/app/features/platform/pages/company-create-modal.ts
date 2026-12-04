import { Component, ElementRef, effect, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Modal } from '@shared/ui/modal/modal';
import {
  PLANS,
  PLAN_END_NOTE,
  type Plan,
  createCompanyBody,
  expiryDayForPlan,
  formatDay,
  platformErrorMessage,
} from '../platform-rules';
import { PlatformApi } from '../platform.api';
import { PlatformCompany } from '../platform.model';

/**
 * Alta de empresa: el plan fija el vencimiento (15 días / mes / año). Crea el primer Administrador.
 * La contraseña inicial se lee al enviar y se borra en ese instante.
 */
@Component({
  selector: 'app-company-create-modal',
  imports: [Modal, ReactiveFormsModule],
  templateUrl: './company-create-modal.html',
})
export class CompanyCreateModal {
  private readonly api = inject(PlatformApi);

  readonly open = input(false);
  readonly closed = output<void>();
  readonly saved = output<PlatformCompany>();

  protected readonly plans = PLANS;
  protected readonly planNote = PLAN_END_NOTE;
  protected readonly submitting = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly expiresLabel = signal('');

  private readonly passwordField = viewChild<ElementRef<HTMLInputElement>>('password');

  protected readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true }),
    legal_name: new FormControl('', { nonNullable: true }),
    tax_id: new FormControl('', { nonNullable: true }),
    phone: new FormControl('', { nonNullable: true }),
    address: new FormControl('', { nonNullable: true }),
    city: new FormControl('', { nonNullable: true }),
    plan: new FormControl('prueba', { nonNullable: true }),
    expires_on: new FormControl('', { nonNullable: true }),
    admin_name: new FormControl('', { nonNullable: true }),
    admin_email: new FormControl('', { nonNullable: true }),
  });

  constructor() {
    effect(() => {
      if (!this.open()) return;
      untracked(() => {
        this.error.set(null);
        this.form.reset();
        this.form.controls.plan.setValue('prueba');
        this.applyPlanExpiry('prueba');
        this.clearPassword();
      });
    });
    this.form.controls.plan.valueChanges.pipe(takeUntilDestroyed()).subscribe((plan) => this.applyPlanExpiry(plan));
  }

  private applyPlanExpiry(plan: string): void {
    if (!PLANS.some((item) => item.value === plan)) {
      this.form.controls.expires_on.setValue('');
      this.expiresLabel.set('');
      return;
    }
    const day = expiryDayForPlan(plan as Plan);
    this.form.controls.expires_on.setValue(day ?? '');
    this.expiresLabel.set(day ? formatDay(day) : '');
  }

  private clearPassword(): void {
    const field = this.passwordField()?.nativeElement;
    if (field) field.value = '';
  }

  protected dismiss(): void {
    this.clearPassword();
    this.closed.emit();
  }

  protected submit(): void {
    if (this.submitting()) return;
    const field = this.passwordField()?.nativeElement;
    const password = field?.value ?? '';
    const result = createCompanyBody(this.form.getRawValue(), password);
    if (!result.ok) {
      this.error.set(result.error);
      return;
    }
    if (field) field.value = '';
    this.submitting.set(true);
    this.error.set(null);
    this.api.createCompany(result.value).subscribe({
      next: (company) => {
        this.submitting.set(false);
        this.saved.emit(company);
      },
      error: (err: unknown) => {
        this.submitting.set(false);
        this.error.set(platformErrorMessage(err, 'No se pudo crear la empresa'));
      },
    });
  }
}
