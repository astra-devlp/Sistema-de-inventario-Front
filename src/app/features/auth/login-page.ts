import { Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '@core/auth/auth.service';
import { ThemeService } from '@core/theme/theme.service';
import { lockedMessage, secondFactorError } from '@core/auth/password-rules';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-login-page',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './login-page.html',
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly theme = inject(ThemeService);

  protected readonly landingUrl = environment.landingUrl;
  protected readonly submitting = signal(false);
  protected readonly showPassword = signal(false);
  protected readonly points = [
    { icon: 'inventory_2', label: 'Productos, precios y códigos' },
    { icon: 'warehouse', label: 'Existencias por sede' },
    { icon: 'swap_horiz', label: 'Caja, turnos y recibos' },
  ];
  protected readonly error = signal<string | null>(
    this.route.snapshot.queryParamMap.has('expired') ? 'Tu sesión expiró. Ingresa de nuevo.' : null,
  );

  /** Reto del doble factor (5 minutos); solo vive en memoria mientras se pide el código. */
  protected readonly challenge = signal<string | null>(null);
  protected readonly codeControl = new FormControl('', { nonNullable: true });

  protected readonly form = new FormGroup({
    email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email] }),
    password: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(8)] }),
  });

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.error.set('Revisa el correo y usa una contraseña de al menos 8 caracteres');
      return;
    }

    const { email, password } = this.form.getRawValue();
    this.submitting.set(true);
    this.error.set(null);
    this.auth.login(email.trim(), password).subscribe({
      next: (outcome) => {
        this.submitting.set(false);
        if (outcome.kind === 'second_factor') {
          this.form.controls.password.reset('');
          this.codeControl.reset('');
          this.challenge.set(outcome.challengeToken);
          return;
        }
        this.enter();
      },
      error: (err: unknown) => {
        this.submitting.set(false);
        this.error.set(lockedMessage(err, 'No se pudo iniciar sesión'));
      },
    });
  }

  protected submitCode(): void {
    const challenge = this.challenge();
    const code = this.codeControl.value.replace(/\s+/g, '');
    if (!challenge) return;
    if (code.length < 6 || code.length > 20) {
      this.error.set('Escribe el código de 6 dígitos de tu app o un código de respaldo');
      return;
    }
    this.submitting.set(true);
    this.error.set(null);
    this.auth.loginSecondFactor(challenge, code).subscribe({
      next: () => {
        this.submitting.set(false);
        this.challenge.set(null);
        this.enter();
      },
      error: (err: unknown) => {
        this.submitting.set(false);
        const result = secondFactorError(err);
        this.error.set(result.message);
        if (result.restart) this.challenge.set(null);
        this.codeControl.reset('');
      },
    });
  }

  /** Vuelve al primer paso (otro correo, o el reto venció). */
  protected backToPassword(): void {
    this.challenge.set(null);
    this.codeControl.reset('');
    this.error.set(null);
  }

  private enter(): void {
    // `/` decide Venta vs Turno sin montar la caja si aún no hay turno.
    void this.router.navigateByUrl('/');
  }
}
