import { HttpErrorResponse } from '@angular/common/http';
import { httpErrorMessage, retryAfterSeconds } from '@core/api/api-error';

export const MIN_PASSWORD = 8;
export const MAX_PASSWORD = 128;

/** Valida el cambio de la propia contraseña con las reglas del back (8 a 128, distinta de la actual). */
export function newPasswordError(current: string, next: string, confirm: string): string | null {
  if (!current) return 'Escribe tu contraseña actual';
  if (next.length < MIN_PASSWORD) return `La contraseña nueva debe tener al menos ${MIN_PASSWORD} caracteres`;
  if (next.length > MAX_PASSWORD) return `La contraseña nueva admite como máximo ${MAX_PASSWORD} caracteres`;
  if (next === current) return 'La contraseña nueva debe ser distinta de la actual';
  if (next !== confirm) return 'La confirmación no coincide con la contraseña nueva';
  return null;
}

/** "en 3 minutos" / "en unos segundos", a partir de los segundos de `Retry-After`. */
export function waitLabel(seconds: number | null): string {
  if (seconds === null) return 'en unos minutos';
  if (seconds < 60) return 'en unos segundos';
  const minutes = Math.ceil(seconds / 60);
  return `en ${minutes} minuto${minutes === 1 ? '' : 's'}`;
}

/** Mensaje del 429 del login y del cambio de contraseña: el correo quedó bloqueado por intentos fallidos. */
export function lockedMessage(error: unknown, fallback: string): string {
  if (error instanceof HttpErrorResponse && error.status === 429) {
    return `Demasiados intentos fallidos con este correo. Intenta de nuevo ${waitLabel(retryAfterSeconds(error))}.`;
  }
  return httpErrorMessage(error, fallback);
}

/** El código de recuperación son exactamente 6 dígitos (se aceptan espacios al pegarlo). */
export function normalizeCode(raw: string): string | null {
  const code = raw.replace(/\s+/g, '');
  return /^\d{6}$/.test(code) ? code : null;
}

/** Valida la contraseña nueva de la recuperación (no hay actual que comparar). */
export function resetPasswordError(next: string, confirm: string): string | null {
  if (next.length < MIN_PASSWORD) return `La contraseña nueva debe tener al menos ${MIN_PASSWORD} caracteres`;
  if (next.length > MAX_PASSWORD) return `La contraseña nueva admite como máximo ${MAX_PASSWORD} caracteres`;
  if (next !== confirm) return 'La confirmación no coincide con la contraseña nueva';
  return null;
}

/**
 * Error del segundo paso del login. 401: código errado, ya usado o reto vencido (a los 5 minutos hay que volver a
 * empezar); 429: bloqueado por códigos errados. `restart` dice si hay que volver a pedir la contraseña.
 */
export function secondFactorError(error: unknown): { message: string; restart: boolean } {
  if (error instanceof HttpErrorResponse && error.status === 429) {
    return {
      message: `Demasiados códigos incorrectos. Intenta de nuevo ${waitLabel(retryAfterSeconds(error))}.`,
      restart: true,
    };
  }
  if (error instanceof HttpErrorResponse && error.status === 401) {
    return {
      message: 'El código no es válido o ya se usó. Si pasaron más de 5 minutos, vuelve a escribir tu contraseña.',
      restart: false,
    };
  }
  return { message: httpErrorMessage(error, 'No se pudo verificar el código'), restart: false };
}
