import { HttpErrorResponse } from '@angular/common/http';
import { httpErrorMessage, retryAfterSeconds } from '@core/api/api-error';
import { waitLabel } from '@core/auth/password-rules';

/** Código de la app (6 dígitos) o de respaldo: sin espacios ni guiones al pegarlo; `null` si no tiene el largo. */
export function cleanCode(raw: string): string | null {
  const code = raw.replace(/[\s-]+/g, '');
  return code.length >= 6 && code.length <= 20 ? code : null;
}

/** Código de 6 dígitos de la app (la activación no acepta los de respaldo, que aún no existen). */
export function cleanTotp(raw: string): string | null {
  const code = raw.replace(/\s+/g, '');
  return /^\d{6}$/.test(code) ? code : null;
}

/** El secreto en grupos de 4 para escribirlo a mano en la app. */
export function groupSecret(secret: string): string {
  return (secret.replace(/\s+/g, '').match(/.{1,4}/g) ?? []).join(' ');
}

/** Archivo de texto con los códigos de respaldo, para descargarlo o copiarlo. */
export function backupCodesText(codes: readonly string[], account: string, now: Date = new Date()): string {
  const date = now.toLocaleDateString('es-CO', { timeZone: 'America/Bogota' });
  return [
    'Códigos de respaldo del inventario',
    `Cuenta: ${account}`,
    `Generados: ${date}`,
    '',
    'Cada código sirve una sola vez. Guárdalos en un lugar seguro.',
    '',
    ...codes,
    '',
  ].join('\n');
}

/** Error de activar o apagar: 403 (contraseña o código incorrectos), 409 (estado cambió) o 429 (bloqueo). */
export function twoFactorErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof HttpErrorResponse && error.status === 429) {
    return `Demasiados códigos incorrectos. Intenta de nuevo ${waitLabel(retryAfterSeconds(error))}.`;
  }
  return httpErrorMessage(error, fallback);
}
