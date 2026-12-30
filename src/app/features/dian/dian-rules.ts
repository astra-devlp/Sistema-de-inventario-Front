import { HttpErrorResponse } from '@angular/common/http';
import { DianAlert, HabilitationStep, NumberingRangePayload } from './dian-admin.model';

export const SEVERITY_LABELS: Record<string, string> = { critica: 'Crítica', advertencia: 'Advertencia', info: 'Información' };
export const SEVERITY_BADGES: Record<string, string> = { critica: 'badge--danger', advertencia: 'badge--warning', info: 'badge--info' };

export type AlertAction = 'rules' | 'pending' | 'email' | 'numbering' | 'certificate' | 'none';

/** Qué ofrecer según el tipo de alerta (contrato de la fase 7). Las de plataforma no tienen acciones. */
export function alertAction(alert: Pick<DianAlert, 'kind' | 'scope'>): AlertAction {
  if (alert.scope === 'plataforma') return 'none';
  if (alert.kind === 'rechazo' || alert.kind === 'notificacion') return 'rules';
  if (['contingencia_por_vencer', 'contingencia_vencida', 'transmision_fallando'].includes(alert.kind)) return 'pending';
  if (alert.kind === 'correo_fallido') return 'email';
  if (alert.kind === 'numeracion') return 'numbering';
  if (alert.kind.startsWith('certificado_')) return 'certificate';
  return 'none';
}

/** Insignia del menú: críticas + advertencias. */
export function alertBadge(counts: Partial<Record<string, number>>): number {
  return (counts['critica'] ?? 0) + (counts['advertencia'] ?? 0);
}

export function splitAlerts(alerts: readonly DianAlert[]): { company: DianAlert[]; platform: DianAlert[] } {
  return {
    company: alerts.filter((a) => a.scope !== 'plataforma'),
    platform: alerts.filter((a) => a.scope === 'plataforma'),
  };
}

export const RANGE_STATUS_LABELS: Record<string, string> = {
  vigente: 'Vigente',
  por_empezar: 'Por empezar',
  vencido: 'Vencido',
  agotado: 'Agotado',
};

export interface RangeForm {
  prefix: string;
  range_from: string;
  range_to: string;
  resolution_number: string;
  technical_key: string;
  valid_from: string;
  valid_to: string;
}

export const EMPTY_RANGE: RangeForm = {
  prefix: '',
  range_from: '',
  range_to: '',
  resolution_number: '',
  technical_key: '',
  valid_from: '',
  valid_to: '',
};

export type RangeCheck = { ok: true; payload: NumberingRangePayload } | { ok: false; error: string };

/** Valida el rango como el Back: prefijo 1-4 letras o números, números 1-999.999.999, desde ≤ hasta, fechas. */
export function checkRange(form: RangeForm): RangeCheck {
  const prefix = form.prefix.trim().toUpperCase();
  if (!/^[A-Z0-9]{1,4}$/.test(prefix)) return { ok: false, error: 'El prefijo son de 1 a 4 letras o números' };
  const from = Number(form.range_from);
  const to = Number(form.range_to);
  const valid = (n: number) => Number.isInteger(n) && n >= 1 && n <= 999_999_999;
  if (!valid(from) || !valid(to)) return { ok: false, error: 'Los números del rango van de 1 a 999.999.999' };
  if (from > to) return { ok: false, error: 'El número inicial no puede ser mayor que el final' };
  const resolution = form.resolution_number.trim();
  if (!/^\d{1,14}$/.test(resolution)) return { ok: false, error: 'El número de resolución son de 1 a 14 dígitos' };
  const key = form.technical_key.trim();
  if (!key) return { ok: false, error: 'Escribe la clave técnica del rango' };
  if (!form.valid_from || !form.valid_to) return { ok: false, error: 'Escribe la vigencia (desde y hasta)' };
  if (form.valid_from > form.valid_to) return { ok: false, error: 'La vigencia termina antes de empezar' };
  return {
    ok: true,
    payload: {
      prefix,
      range_from: from,
      range_to: to,
      resolution_number: resolution,
      technical_key: key,
      valid_from: form.valid_from,
      valid_to: form.valid_to,
    },
  };
}

export const STEP_LABELS: Record<string, string> = {
  datos_fiscales: 'Datos fiscales',
  certificado: 'Certificado de firma',
  software: 'Software (id y PIN)',
  test_set_id: 'Set de pruebas (TestSetId)',
  numeracion: 'Rango de numeración',
  set_de_pruebas: 'Set de pruebas aprobado',
};

/** Pantalla a la que lleva cada paso de la habilitación. */
export function stepLink(step: Pick<HabilitationStep, 'code'>): string | null {
  switch (step.code) {
    case 'datos_fiscales':
    case 'software':
    case 'test_set_id':
      return '/configuracion';
    case 'certificado':
      return '/facturacion/certificado';
    case 'numeracion':
      return '/facturacion/numeracion';
    default:
      return null;
  }
}

export const MAX_CERTIFICATE_BYTES = 64 * 1024;

/** Base64 de un archivo sin el prefijo `data:…;base64,`. */
export function stripDataUrl(dataUrl: string): string {
  const comma = dataUrl.indexOf(',');
  return comma === -1 ? dataUrl : dataUrl.slice(comma + 1);
}

/** 503 `dian_certificate_key_missing`: el servidor aún no puede guardar certificados. */
export function certificateErrorMessage(error: unknown): string | null {
  if (!(error instanceof HttpErrorResponse)) return null;
  if (error.error?.detail?.code === 'dian_certificate_key_missing') return 'El servidor aún no puede guardar certificados; avisa a soporte.';
  return null;
}

/** 404 `dian_certificate_not_found`: no hay certificado todavía (no es un error). */
export function isCertificateMissing(error: unknown): boolean {
  return error instanceof HttpErrorResponse && error.status === 404;
}
