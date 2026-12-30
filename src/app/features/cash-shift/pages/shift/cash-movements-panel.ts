import { DatePipe } from '@angular/common';
import { Component, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService, httpErrorMessage } from '@core/auth/auth.service';
import { formatCop } from '@core/money/money';
import { authErrorKind, lockSeconds } from '@features/sales/authorization';
import { IdempotencyKeys } from '@features/sales/idempotency';
import { AuthDialog } from '@features/sales/pages/sale/auth-dialog';
import { AuthorizationPayload } from '@features/sales/return.model';
import {
  CashMovement,
  CashMovementKind,
  MOVEMENT_KINDS,
  checkMovement,
  isMovementConflict,
  isOutflow,
  movementFingerprint,
  movementKindLabel,
  movementNeedsAuthorization,
} from '../../cash-movements';
import { ShiftApi } from '../../shift.api';

type MovementBody = { kind: CashMovementKind; amount: string; reason: string };

/**
 * Entradas y salidas de efectivo de un turno. Con `canRegister` (mi turno abierto) muestra además el formulario.
 * Nunca muestra totales ni «saldo de caja»: el cierre es a ciegas y el Back no entrega el esperado.
 */
@Component({
  selector: 'app-cash-movements-panel',
  imports: [DatePipe, FormsModule, AuthDialog],
  templateUrl: './cash-movements-panel.html',
})
export class CashMovementsPanel {
  private readonly api = inject(ShiftApi);
  private readonly auth = inject(AuthService);

  readonly shiftId = input.required<number>();
  readonly canRegister = input(false);
  /** Nombre de un usuario por id (la página ya los conoce si es Supervisor o Administrador). */
  readonly userName = input<(id: number) => string>((id) => `Usuario #${id}`);

  protected readonly kinds = MOVEMENT_KINDS;
  protected readonly kindLabel = movementKindLabel;
  protected readonly isOutflow = isOutflow;
  protected readonly formatCop = formatCop;

  protected readonly movements = signal<CashMovement[]>([]);
  protected readonly loadError = signal<string | null>(null);
  protected readonly formOpen = signal(false);
  protected readonly kind = signal<CashMovementKind>('ingreso');
  protected readonly amount = signal('');
  protected readonly reason = signal('');
  protected readonly saving = signal(false);
  protected readonly formError = signal<string | null>(null);
  protected readonly saved = signal<string | null>(null);

  protected readonly authOpen = signal(false);
  protected readonly authError = signal<string | null>(null);
  protected readonly lockedUntil = signal<number | null>(null);

  private readonly keys = new IdempotencyKeys<MovementBody>(undefined, movementFingerprint);
  private pending: MovementBody | null = null;

  constructor() {
    effect(() => this.load(this.shiftId()));
  }

  protected selfName(id: number): string {
    return id === this.auth.user()?.id ? 'Tú' : this.userName()(id);
  }

  protected openForm(): void {
    this.formOpen.set(true);
    this.saved.set(null);
    this.formError.set(null);
  }

  protected cancel(): void {
    this.formOpen.set(false);
    this.resetForm();
  }

  protected submit(): void {
    this.formError.set(null);
    const check = checkMovement(this.amount(), this.reason());
    if (!check.ok) {
      this.formError.set(check.error);
      return;
    }
    const body: MovementBody = { kind: this.kind(), amount: check.amount, reason: check.reason };
    this.pending = body;
    if (movementNeedsAuthorization(this.auth.user()?.role, body.kind)) {
      this.authError.set(null);
      this.authOpen.set(true);
      return;
    }
    this.send(body);
  }

  protected authorize(authorization: AuthorizationPayload): void {
    if (this.pending) this.send(this.pending, authorization);
  }

  protected closeAuth(): void {
    this.authOpen.set(false);
    this.authError.set(null);
  }

  private send(body: MovementBody, authorization?: AuthorizationPayload): void {
    this.saving.set(true);
    const payload = { idempotency_key: this.keys.keyFor(body), ...body, ...(authorization ? { authorization } : {}) };
    this.api.registerMovement(payload).subscribe({
      next: (movement) => {
        this.saving.set(false);
        this.keys.renew();
        this.pending = null;
        this.authOpen.set(false);
        this.formOpen.set(false);
        this.resetForm();
        this.saved.set(`${movementKindLabel(movement.kind)} de ${formatCop(movement.amount)} registrada.`);
        this.load(this.shiftId());
      },
      error: (err: unknown) => {
        this.saving.set(false);
        const kind = authErrorKind(err);
        if (kind === 'required') {
          this.authError.set(null);
          this.authOpen.set(true);
          return;
        }
        if (kind === 'invalid') {
          this.authError.set('Autorización no válida');
          return;
        }
        if (kind === 'rate_limited' && this.authOpen()) {
          this.lockedUntil.set(Date.now() + lockSeconds(err) * 1000);
          return;
        }
        this.authOpen.set(false);
        // Con un 409 (sin turno, o la clave ya se usó para otro) la próxima vez va con una clave nueva.
        if (isMovementConflict(err)) this.keys.renew();
        this.formError.set(httpErrorMessage(err, 'No se pudo registrar el movimiento'));
      },
    });
  }

  private resetForm(): void {
    this.kind.set('ingreso');
    this.amount.set('');
    this.reason.set('');
    this.formError.set(null);
    this.pending = null;
  }

  private load(shiftId: number): void {
    this.api.movements(shiftId).subscribe({
      next: (list) => {
        this.movements.set(list);
        this.loadError.set(null);
      },
      error: (err: unknown) => this.loadError.set(httpErrorMessage(err, 'No se pudieron cargar las entradas y salidas')),
    });
  }
}
