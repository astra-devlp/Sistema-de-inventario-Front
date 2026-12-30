import { HttpErrorResponse, HttpHeaders, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { secondFactorError } from '@core/auth/password-rules';
import { TwoFactorApi } from './two-factor.api';
import { backupCodesText, cleanCode, cleanTotp, groupSecret, twoFactorErrorMessage } from './two-factor';

describe('doble factor', () => {
  it('limpia el código de la app y el de respaldo', () => {
    expect(cleanTotp(' 123 456 ')).toBe('123456');
    expect(cleanTotp('12345')).toBeNull();
    expect(cleanTotp('abcdef')).toBeNull();
    expect(cleanCode('abcd-efgh')).toBe('abcdefgh');
    expect(cleanCode('12345')).toBeNull();
    expect(cleanCode('x'.repeat(21))).toBeNull();
  });

  it('agrupa el secreto de 4 en 4 para escribirlo a mano', () => {
    expect(groupSecret('JBSWY3DPEHPK3PXP')).toBe('JBSW Y3DP EHPK 3PXP');
    expect(groupSecret('')).toBe('');
  });

  it('el archivo de respaldo trae la cuenta y todos los códigos', () => {
    const text = backupCodesText(['aaaa1111', 'bbbb2222'], 'admin@demo.co', new Date('2026-12-30T15:00:00Z'));
    expect(text).toContain('admin@demo.co');
    expect(text).toContain('aaaa1111\nbbbb2222');
    expect(text).toContain('una sola vez');
  });

  it('el 429 dice cuánto esperar y el 403 muestra el detalle de la API', () => {
    const locked = new HttpErrorResponse({ status: 429, headers: new HttpHeaders({ 'Retry-After': '900' }) });
    expect(twoFactorErrorMessage(locked, 'x')).toContain('en 15 minutos');
    const wrong = new HttpErrorResponse({ status: 403, error: { detail: 'Código incorrecto' } });
    expect(twoFactorErrorMessage(wrong, 'x')).toBe('Código incorrecto');
  });

  it('en el login, el 429 vuelve al primer paso y el 401 deja reintentar el código', () => {
    const locked = new HttpErrorResponse({ status: 429, headers: new HttpHeaders({ 'Retry-After': '30' }) });
    expect(secondFactorError(locked)).toEqual({ message: expect.stringContaining('en unos segundos'), restart: true });
    const wrong = new HttpErrorResponse({ status: 401, error: { detail: 'x' } });
    expect(secondFactorError(wrong).restart).toBe(false);
  });

  describe('TwoFactorApi', () => {
    let api: TwoFactorApi;
    let backend: HttpTestingController;

    beforeEach(() => {
      TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
      api = TestBed.inject(TwoFactorApi);
      backend = TestBed.inject(HttpTestingController);
    });

    afterEach(() => backend.verify());

    it('manda contraseña y código a las rutas de mi cuenta', () => {
      api.setup('clave').subscribe();
      expect(backend.expectOne('/api/users/me/2fa/setup').request.body).toEqual({ password: 'clave' });

      let codes: string[] = [];
      api.enable('123456').subscribe((c) => (codes = c));
      backend.expectOne('/api/users/me/2fa/enable').flush({ backup_codes: ['a', 'b'] });
      expect(codes).toEqual(['a', 'b']);

      api.disable('clave', 'abcd1234').subscribe();
      expect(backend.expectOne('/api/users/me/2fa/disable').request.body).toEqual({ password: 'clave', code: 'abcd1234' });
    });
  });
});
