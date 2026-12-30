import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { API_URL } from '@core/api/api-url';
import { TwoFactorSetup, TwoFactorStatus } from '@core/auth/auth.model';

/**
 * Doble factor de mi cuenta (`/users/me/2fa`). Los errores aquí son 403 (contraseña o código incorrectos), nunca 401:
 * la sesión sigue. El secreto y los códigos de respaldo salen una sola vez y no se guardan en ningún lado.
 */
@Injectable({ providedIn: 'root' })
export class TwoFactorApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${API_URL}/users/me/2fa`;

  status(): Observable<TwoFactorStatus> {
    return this.http.get<TwoFactorStatus>(this.base);
  }

  /** Crea un secreto nuevo (pendiente hasta `enable`). */
  setup(password: string): Observable<TwoFactorSetup> {
    return this.http.post<TwoFactorSetup>(`${this.base}/setup`, { password });
  }

  /** Confirma con un código de la app; devuelve los 10 códigos de respaldo. */
  enable(code: string): Observable<string[]> {
    return this.http
      .post<{ backup_codes: string[] }>(`${this.base}/enable`, { code })
      .pipe(map((response) => response.backup_codes));
  }

  disable(password: string, code: string): Observable<void> {
    return this.http.post<void>(`${this.base}/disable`, { password, code });
  }
}
