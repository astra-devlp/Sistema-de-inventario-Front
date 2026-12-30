import { Component, computed, inject, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { TwoFactorStatus } from '@core/auth/auth.model';
import { AuthService, httpErrorMessage } from '@core/auth/auth.service';
import { qrPath } from '@features/sales/qr-path';
import { TwoFactorApi } from './two-factor.api';
import { backupCodesText, cleanCode, cleanTotp, groupSecret, twoFactorErrorMessage } from './two-factor';

/** Paso de la activación o del apagado; `idle` muestra solo el estado. */
type Step = 'idle' | 'password' | 'scan' | 'codes' | 'disable';

/**
 * Doble factor (TOTP) de mi cuenta, solo si `GET /users/me/2fa` trae `available` (Administrador y Administrador de
 * plataforma). El secreto, el QR y los códigos de respaldo viven solo en este componente mientras se muestran.
 */
@Component({
  selector: 'app-two-factor-panel',
  imports: [ReactiveFormsModule],
  templateUrl: './two-factor-panel.html',
})
export class TwoFactorPanel {
  private readonly api = inject(TwoFactorApi);
  private readonly auth = inject(AuthService);

  protected readonly status = signal<TwoFactorStatus | null>(null);
  protected readonly loadError = signal<string | null>(null);
  protected readonly step = signal<Step>('idle');
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  protected readonly secret = signal<string | null>(null);
  private readonly otpauthUri = signal<string | null>(null);
  protected readonly qr = computed(() => qrPath(this.otpauthUri() ?? ''));
  protected readonly groupedSecret = computed(() => groupSecret(this.secret() ?? ''));
  protected readonly backupCodes = signal<string[]>([]);
  protected readonly copied = signal(false);

  protected readonly password = new FormControl('', { nonNullable: true });
  protected readonly code = new FormControl('', { nonNullable: true });

  constructor() {
    // Solo los dos roles de administrador pueden activarla; al resto ni se le pregunta a la API.
    if (this.auth.isCompanyAdmin() || this.auth.isPlatformAdmin()) this.load();
  }

  private load(): void {
    this.api.status().subscribe({
      next: (status) => {
        this.status.set(status);
        this.loadError.set(null);
      },
      error: (err: unknown) => this.loadError.set(httpErrorMessage(err, 'No se pudo consultar la verificación en dos pasos')),
    });
  }

  protected start(): void {
    this.reset('password');
  }

  protected startDisable(): void {
    this.reset('disable');
  }

  protected cancel(): void {
    this.reset('idle');
    this.forgetSecrets();
  }

  protected submitPassword(): void {
    const password = this.password.value;
    if (!password) {
      this.error.set('Escribe tu contraseña');
      return;
    }
    this.run(this.api.setup(password), 'No se pudo iniciar la activación', (setup) => {
      this.password.reset('');
      this.secret.set(setup.secret);
      this.otpauthUri.set(setup.otpauth_uri);
      this.step.set('scan');
    });
  }

  protected submitEnable(): void {
    const code = cleanTotp(this.code.value);
    if (!code) {
      this.error.set('Escribe el código de 6 dígitos que muestra la app');
      return;
    }
    this.run(this.api.enable(code), 'No se pudo activar', (codes) => {
      this.code.reset('');
      this.secret.set(null);
      this.otpauthUri.set(null);
      this.backupCodes.set(codes);
      this.step.set('codes');
      this.load();
    });
  }

  /** «Ya los guardé»: los códigos se olvidan y no se vuelven a mostrar. */
  protected finishCodes(): void {
    this.forgetSecrets();
    this.reset('idle');
    this.notice.set('Verificación en dos pasos activa. El próximo inicio de sesión te pedirá el código.');
  }

  protected submitDisable(): void {
    const password = this.password.value;
    const code = cleanCode(this.code.value);
    if (!password || !code) {
      this.error.set('Escribe tu contraseña y un código de la app o de respaldo');
      return;
    }
    this.run(this.api.disable(password, code), 'No se pudo apagar', () => {
      this.reset('idle');
      this.notice.set('Verificación en dos pasos apagada.');
      this.load();
    });
  }

  protected async copyCodes(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.codesText());
      this.copied.set(true);
    } catch {
      this.error.set('No se pudo copiar: descárgalos o anótalos a mano');
    }
  }

  protected downloadCodes(): void {
    const blob = new Blob([this.codesText()], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'codigos-de-respaldo.txt';
    link.click();
    URL.revokeObjectURL(url);
  }

  private codesText(): string {
    return backupCodesText(this.backupCodes(), this.auth.user()?.email ?? '');
  }

  private run<T>(request: Observable<T>, fallback: string, done: (value: T) => void): void {
    this.busy.set(true);
    this.error.set(null);
    request.subscribe({
      next: (value) => {
        this.busy.set(false);
        done(value);
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.code.reset('');
        this.error.set(twoFactorErrorMessage(err, fallback));
      },
    });
  }

  private reset(step: Step): void {
    this.step.set(step);
    this.error.set(null);
    this.notice.set(null);
    this.copied.set(false);
    this.password.reset('');
    this.code.reset('');
  }

  private forgetSecrets(): void {
    this.secret.set(null);
    this.otpauthUri.set(null);
    this.backupCodes.set([]);
  }
}
