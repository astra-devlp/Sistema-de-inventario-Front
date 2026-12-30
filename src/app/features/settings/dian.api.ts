import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_URL } from '@core/api/api-url';

export type DianEnvironment = 'habilitacion' | 'produccion';

export interface DianConfig {
  company_id: number;
  enabled: boolean;
  environment: DianEnvironment;
  nit: string | null;
  dv: string | null;
  software_id: string | null;
  software_pin: string | null;
  test_set_id: string | null;
  resolution_number: string | null;
  resolution_prefix: string | null;
  resolution_from: number | null;
  resolution_to: number | null;
  resolution_valid_from: string | null;
  resolution_valid_to: string | null;
  technical_key: string | null;
  /*
   * Datos del emisor y datos fiscales. Opcionales: un back anterior no los entrega y, además,
   * rechaza con 422 los campos que no conoce, así que solo se envían si vinieron en la lectura.
   */
  /** Municipio del emisor: código DANE de 5 dígitos. */
  city_code?: string | null;
  /** 48 responsable de IVA, 49 no responsable. */
  tax_regime?: string | null;
  /** 1 persona jurídica, 2 persona natural. */
  organization_type?: string | null;
  /** Correo de recepción de facturas electrónicas. */
  email?: string | null;
  tax_responsibilities?: string[];
  credit_term_days?: number | null;
  /** Los secretos nunca vuelven (`null`): estos dicen si ya están guardados. En el `PUT`, `null` los conserva. */
  software_pin_configured?: boolean;
  technical_key_configured?: boolean;
  service_url_configured: boolean;
  service_reachable: boolean | null;
  service_mode: string | null;
  /** Numeración (la calcula el back con el consecutivo de la empresa). */
  next_invoice_number?: string | null;
  remaining_invoice_numbers?: number | null;
  resolution_days_left?: number | null;
  numbering_warning?: string | null;
}

export type DianConfigPayload = Omit<
  DianConfig,
  | 'company_id'
  | 'service_url_configured'
  | 'service_reachable'
  | 'service_mode'
  | 'next_invoice_number'
  | 'remaining_invoice_numbers'
  | 'resolution_days_left'
  | 'numbering_warning'
  | 'software_pin_configured'
  | 'technical_key_configured'
>;

/** Datos de la resolución de numeración tal como se editan en el formulario (texto). */
export interface DianResolutionForm {
  number: string;
  prefix: string;
  from: string;
  to: string;
  validFrom: string;
  validTo: string;
  technicalKey: string;
  testSetId: string;
}

export const EMPTY_RESOLUTION: DianResolutionForm = {
  number: '',
  prefix: '',
  from: '',
  to: '',
  validFrom: '',
  validTo: '',
  technicalKey: '',
  testSetId: '',
};

export function resolutionFromConfig(cfg: DianConfig): DianResolutionForm {
  return {
    number: cfg.resolution_number ?? '',
    prefix: cfg.resolution_prefix ?? '',
    from: cfg.resolution_from === null || cfg.resolution_from === undefined ? '' : String(cfg.resolution_from),
    to: cfg.resolution_to === null || cfg.resolution_to === undefined ? '' : String(cfg.resolution_to),
    validFrom: cfg.resolution_valid_from ?? '',
    validTo: cfg.resolution_valid_to ?? '',
    // La clave técnica no vuelve del servidor: el campo queda vacío y vacío la conserva.
    technicalKey: '',
    testSetId: cfg.test_set_id ?? '',
  };
}

/** Un rango es entero positivo o vacío; cualquier otro texto se manda vacío. */
function wholeOrNull(text: string): number | null {
  const value = text.trim();
  return /^\d{1,15}$/.test(value) ? Number(value) : null;
}

export function resolutionPayload(form: DianResolutionForm) {
  const text = (v: string) => v.trim() || null;
  return {
    resolution_number: text(form.number),
    resolution_prefix: text(form.prefix)?.toUpperCase() ?? null,
    resolution_from: wholeOrNull(form.from),
    resolution_to: wholeOrNull(form.to),
    resolution_valid_from: text(form.validFrom),
    resolution_valid_to: text(form.validTo),
    technical_key: text(form.technicalKey),
    test_set_id: text(form.testSetId),
  };
}

/** Datos del emisor tal como se editan en el formulario (texto; vacío = sin dato). */
export interface DianIssuerForm {
  cityCode: string;
  taxRegime: string;
  organizationType: string;
  email: string;
  /** Responsabilidades del RUT (tabla 13.2.6.1); `null` si el back no las entrega. */
  taxResponsibilities: string[] | null;
  /** Plazo de las ventas a crédito; `null` si el back no lo entrega. */
  creditTermDays: string | null;
}

/** Tabla 13.2.6.1 del Anexo Técnico 1.9. R-99-PN («no aplica») va sola. */
export const TAX_RESPONSIBILITIES = [
  { code: 'O-13', label: 'Gran contribuyente' },
  { code: 'O-15', label: 'Autorretenedor' },
  { code: 'O-23', label: 'Agente de retención de IVA' },
  { code: 'O-47', label: 'Régimen simple de tributación' },
  { code: 'R-99-PN', label: 'No aplica (otros)' },
] as const;

export const NOT_APPLICABLE = 'R-99-PN';

/** Marca o desmarca una responsabilidad; R-99-PN excluye a las demás y viceversa. */
export function toggleResponsibility(current: readonly string[], code: string): string[] {
  if (current.includes(code)) return current.filter((c) => c !== code);
  if (code === NOT_APPLICABLE) return [NOT_APPLICABLE];
  return [...current.filter((c) => c !== NOT_APPLICABLE), code];
}

const GUID = /^[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}$/;

/** El Software ID y el TestSetId son GUID del portal de la DIAN; vacíos son válidos. */
export function guidError(label: string, value: string): string | null {
  const text = value.trim();
  return text && !GUID.test(text) ? `${label} es un código del portal de la DIAN como 1a2b3c4d-1a2b-1a2b-1a2b-1a2b3c4d5e6f.` : null;
}

/** El PIN del software: sin espacios, hasta 100 caracteres. */
export function pinError(value: string): string | null {
  const text = value.trim();
  return text && !/^\S{1,100}$/.test(text) ? 'El PIN del software no lleva espacios (hasta 100 caracteres).' : null;
}

/** Resumen de `GET /dian/health` para «probar la conexión» al guardar. */
export function healthSummary(body: Record<string, unknown>): string {
  const mode = typeof body['mode'] === 'string' ? body['mode'] : null;
  const missing = Array.isArray(body['missing']) ? body['missing'].filter((m): m is string => typeof m === 'string') : [];
  const head = mode === 'live' ? 'Conexión con la DIAN: en vivo.' : mode === 'stub' ? 'Conexión con el servicio: modo prueba (no envía a la DIAN).' : 'El servicio de facturación respondió.';
  return missing.length ? `${head} Le falta: ${missing.join(', ')}.` : head;
}

/** `null` si el back no entrega estos datos: la pantalla no los muestra. */
export function issuerFromConfig(cfg: DianConfig): DianIssuerForm | null {
  if (!('city_code' in cfg)) return null;
  return {
    cityCode: cfg.city_code ?? '',
    taxRegime: cfg.tax_regime ?? '',
    organizationType: cfg.organization_type ?? '',
    email: cfg.email ?? '',
    taxResponsibilities: 'tax_responsibilities' in cfg ? [...(cfg.tax_responsibilities ?? [])] : null,
    creditTermDays: 'credit_term_days' in cfg ? (cfg.credit_term_days == null ? '' : String(cfg.credit_term_days)) : null,
  };
}

/** Mensaje si algo no lo aceptaría el back; los campos vacíos son válidos. */
export function issuerError(form: DianIssuerForm): string | null {
  const city = form.cityCode.trim();
  if (city && !/^\d{5}$/.test(city)) return 'El municipio es el código DANE de 5 dígitos (Bogotá: 11001).';
  const email = form.email.trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Revisa el correo de recepción de facturas.';
  const days = form.creditTermDays?.trim();
  if (days && (!/^\d{1,4}$/.test(days) || Number(days) < 1 || Number(days) > 3650)) return 'El plazo de crédito va de 1 a 3650 días.';
  return null;
}

/** Campos que se agregan al `PUT /dian/config`; los que el back no entregó no se mandan (los rechazaría con 422). */
export function issuerPayload(form: DianIssuerForm | null, server: DianConfig | null) {
  if (!form || !server) return {};
  const text = (v: string) => v.trim() || null;
  return {
    city_code: text(form.cityCode),
    tax_regime: text(form.taxRegime),
    organization_type: text(form.organizationType),
    email: text(form.email),
    ...(form.taxResponsibilities !== null ? { tax_responsibilities: form.taxResponsibilities } : {}),
    ...(form.creditTermDays !== null ? { credit_term_days: form.creditTermDays.trim() ? Number(form.creditTermDays.trim()) : null } : {}),
  };
}

@Injectable({ providedIn: 'root' })
export class DianApi {
  private readonly http = inject(HttpClient);

  getConfig(): Observable<DianConfig> {
    return this.http.get<DianConfig>(`${API_URL}/dian/config`);
  }

  saveConfig(payload: DianConfigPayload): Observable<DianConfig> {
    return this.http.put<DianConfig>(`${API_URL}/dian/config`, payload);
  }

  health(): Observable<Record<string, unknown>> {
    return this.http.get<Record<string, unknown>>(`${API_URL}/dian/health`);
  }
}
