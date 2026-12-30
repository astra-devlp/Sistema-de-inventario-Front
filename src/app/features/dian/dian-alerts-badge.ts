import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription, timer } from 'rxjs';
import { DianAdminApi } from './dian-admin.api';
import { alertBadge } from './dian-rules';

/** El contrato pide no consultar las alertas más seguido que cada 2 minutos: el menú lo hace cada 5. */
export const BADGE_REFRESH_MS = 5 * 60 * 1000;

/** Insignia del menú con las alertas críticas y de advertencia de la facturación electrónica. */
@Injectable({ providedIn: 'root' })
export class DianAlertsBadge {
  private readonly api = inject(DianAdminApi);
  readonly count = signal(0);
  private running: Subscription | null = null;

  start(destroyRef: DestroyRef): void {
    if (this.running) return;
    this.running = timer(0, BADGE_REFRESH_MS)
      .pipe(takeUntilDestroyed(destroyRef))
      .subscribe(() =>
        this.api.alerts().subscribe({
          next: (data) => this.count.set(alertBadge(data.counts)),
          // Sin facturación configurada o sin red: sin insignia, sin ruido.
          error: () => this.count.set(0),
        }),
      );
    destroyRef.onDestroy(() => (this.running = null));
  }
}
