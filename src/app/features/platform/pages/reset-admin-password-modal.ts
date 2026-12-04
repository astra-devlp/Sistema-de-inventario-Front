import { Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Modal } from '@shared/ui/modal/modal';
import { platformErrorMessage } from '../platform-rules';
import { PlatformApi } from '../platform.api';
import { PlatformAdmin, PlatformCompany } from '../platform.model';

@Component({
  selector: 'app-reset-admin-password-modal',
  imports: [Modal, ReactiveFormsModule],
  templateUrl: './reset-admin-password-modal.html',
})
export class ResetAdminPasswordModal {
  private readonly api = inject(PlatformApi);

  readonly open = input(false);
  readonly company = input<PlatformCompany | null>(null);
  readonly closed = output<void>();
  readonly saved = output<string>();

  protected readonly admins = signal<PlatformAdmin[]>([]);
  protected readonly loading = signal(false);
  protected readonly submitting = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly form = new FormGroup({
    user_id: new FormControl('', { nonNullable: true }),
    new_password: new FormControl('', { nonNullable: true }),
  });

  constructor() {
    effect(() => {
      if (!this.open()) return;
      const company = this.company();
      untracked(() => {
        this.error.set(null);
        this.form.reset({ user_id: '', new_password: '' });
        this.admins.set([]);
        if (!company) return;
        this.loading.set(true);
        this.api.companyAdmins(company.id).subscribe({
          next: (admins) => {
            this.admins.set(admins);
            this.loading.set(false);
            if (admins.length === 1) this.form.controls.user_id.setValue(String(admins[0].id));
          },
          error: (err: unknown) => {
            this.loading.set(false);
            this.error.set(platformErrorMessage(err, 'No se pudieron cargar los administradores'));
          },
        });
      });
    });
  }

  protected submit(): void {
    const company = this.company();
    if (!company || this.submitting()) return;
    const userId = Number(this.form.controls.user_id.value);
    const password = this.form.controls.new_password.value;
    if (!Number.isInteger(userId) || userId <= 0) {
      this.error.set('Elige un administrador');
      return;
    }
    if (password.length < 8 || password.length > 128) {
      this.error.set('La contraseña debe tener entre 8 y 128 caracteres');
      return;
    }
    this.submitting.set(true);
    this.error.set(null);
    this.api.resetAdminPassword(company.id, userId, password).subscribe({
      next: () => {
        this.submitting.set(false);
        const admin = this.admins().find((a) => a.id === userId);
        this.saved.emit(admin?.email ?? 'administrador');
        this.form.controls.new_password.setValue('');
      },
      error: (err: unknown) => {
        this.submitting.set(false);
        this.error.set(platformErrorMessage(err, 'No se pudo resetear la contraseña'));
      },
    });
  }
}
