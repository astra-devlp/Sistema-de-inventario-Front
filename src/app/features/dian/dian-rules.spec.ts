import { HttpErrorResponse } from '@angular/common/http';
import { DianAlert } from './dian-admin.model';
import { EMPTY_RANGE, alertAction, alertBadge, certificateErrorMessage, checkRange, splitAlerts, stepLink, stripDataUrl } from './dian-rules';

const alert = (over: Partial<DianAlert>): DianAlert => ({
  kind: 'rechazo', severity: 'critica', scope: 'empresa', message: 'm', key: 'k', at: null,
  document_number: null, track_id: null, sale_id: null, rule_code: null, rules: [], ...over,
});

describe('alertas DIAN', () => {
  it('cada tipo ofrece su acción y las de plataforma ninguna', () => {
    expect(alertAction(alert({ kind: 'notificacion' }))).toBe('rules');
    expect(alertAction(alert({ kind: 'contingencia_vencida' }))).toBe('pending');
    expect(alertAction(alert({ kind: 'correo_fallido' }))).toBe('email');
    expect(alertAction(alert({ kind: 'numeracion' }))).toBe('numbering');
    expect(alertAction(alert({ kind: 'certificado_por_vencer' }))).toBe('certificate');
    expect(alertAction(alert({ kind: 'servicio_caido', scope: 'plataforma' }))).toBe('none');
  });

  it('la insignia cuenta críticas y advertencias', () => {
    expect(alertBadge({ critica: 2, advertencia: 1, info: 5 })).toBe(3);
    expect(alertBadge({})).toBe(0);
  });

  it('separa las de la empresa de las del servicio', () => {
    const groups = splitAlerts([alert({ key: 'a' }), alert({ key: 'b', scope: 'plataforma' })]);
    expect(groups.company.map((a) => a.key)).toEqual(['a']);
    expect(groups.platform.map((a) => a.key)).toEqual(['b']);
  });
});

describe('rangos de numeración', () => {
  const form = { prefix: 'sett', range_from: '1', range_to: '5000', resolution_number: '18760000001', technical_key: 'abc', valid_from: '2026-01-01', valid_to: '2027-01-01' };

  it('arma el payload con el prefijo en mayúsculas y números enteros', () => {
    const check = checkRange(form);
    expect(check.ok && check.payload).toEqual({ ...form, prefix: 'SETT', range_from: 1, range_to: 5000 });
  });

  it('rechaza lo que el Back rechaza', () => {
    expect(checkRange({ ...form, prefix: 'SETT1' }).ok).toBe(false);
    expect(checkRange({ ...form, range_from: '10', range_to: '5' }).ok).toBe(false);
    expect(checkRange({ ...form, range_to: '1000000000' }).ok).toBe(false);
    expect(checkRange({ ...form, resolution_number: '18A' }).ok).toBe(false);
    expect(checkRange({ ...form, valid_to: '2025-01-01' }).ok).toBe(false);
    expect(checkRange(EMPTY_RANGE).ok).toBe(false);
  });
});

describe('habilitación y certificado', () => {
  it('cada paso pendiente lleva a su pantalla', () => {
    expect(stepLink({ code: 'certificado' })).toBe('/facturacion/certificado');
    expect(stepLink({ code: 'numeracion' })).toBe('/facturacion/numeracion');
    expect(stepLink({ code: 'software' })).toBe('/configuracion');
    expect(stepLink({ code: 'set_de_pruebas' })).toBeNull();
  });

  it('quita el prefijo data: y explica el 503 de la llave', () => {
    expect(stripDataUrl('data:application/x-pkcs12;base64,QUJD')).toBe('QUJD');
    const err = new HttpErrorResponse({ status: 503, error: { detail: { code: 'dian_certificate_key_missing' } } });
    expect(certificateErrorMessage(err)).toContain('soporte');
  });
});
