import { inject } from '@angular/core';
import { CanActivateFn, Router, UrlTree } from '@angular/router';
import { Observable, catchError, map, of } from 'rxjs';
import { ShiftApi } from '@features/cash-shift/shift.api';
import { isNoCurrentShift } from '@features/cash-shift/shift-rules';
import { UserRole } from './auth.model';
import { AuthService, PLAN_EXPIRED_PATH } from './auth.service';

export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (!auth.isLoggedIn()) return router.createUrlTree(['/login']);
  // Con el plan vencido no se opera ningún módulo: solo la pantalla de renovación.
  if (auth.planExpired()) return router.createUrlTree([PLAN_EXPIRED_PATH]);
  return true;
};

/** Pantalla de renovación: solo con sesión y con el plan vencido. */
export const planExpiredGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (!auth.isLoggedIn()) return router.createUrlTree(['/login']);
  if (auth.planExpired()) return true;
  return router.createUrlTree([auth.homePath()]);
};

export const guestGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  if (!auth.isLoggedIn()) return true;
  // Deja que `homeRedirectGuard` elija Venta o Turno sin cargar el chunk de caja a ciegas.
  return inject(Router).createUrlTree(['/']);
};

/**
 * Solo los roles indicados entran; el resto vuelve a su inicio. El menú oculta lo mismo, pero la ruta
 * también se protege porque se puede escribir la URL a mano. La API sigue siendo la que manda (403).
 */
export function roleGuard(...roles: UserRole[]): CanActivateFn {
  return () => {
    const auth = inject(AuthService);
    const router = inject(Router);
    if (!auth.isLoggedIn()) return router.createUrlTree(['/login']);
    if (auth.hasRole(...roles)) return true;
    return router.createUrlTree([auth.homePath()]);
  };
}

/**
 * Entrada del panel: plataforma → su pantalla; con turno abierto → caja; sin turno → Turno.
 * Evita cargar el chunk pesado de `/venta` solo para descubrir un 404 de turno y redirigir.
 */
export const homeRedirectGuard: CanActivateFn = (): Observable<UrlTree> | UrlTree => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (auth.planExpired()) return router.createUrlTree([PLAN_EXPIRED_PATH]);
  if (auth.isPlatformAdmin()) return router.createUrlTree(['/plataforma/empresas']);
  return inject(ShiftApi)
    .current()
    .pipe(
      map(() => router.createUrlTree(['/venta'])),
      catchError((err: unknown) => of(router.createUrlTree([isNoCurrentShift(err) ? '/turno' : '/venta']))),
    );
};
