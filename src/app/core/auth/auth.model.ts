import type { Company } from '@core/company/company.model';

/** Valores exactos que guarda y devuelve la API en `role`. No existe un rol «Cliente». */
export type UserRole = 'Administrador de plataforma' | 'Administrador' | 'Supervisor' | 'Usuario' | 'Bodega';

/** Dueño del software: sin empresa, solo opera `/platform/*`; en los endpoints de negocio recibe 403. */
export const PLATFORM_ROLE: UserRole = 'Administrador de plataforma';

/** Roles de una empresa (los que se pueden crear y asignar desde Usuarios). */
export const COMPANY_ROLES: UserRole[] = ['Administrador', 'Supervisor', 'Usuario', 'Bodega'];

/** Bodega: solo mercancía (productos, stock, compras y proveedores). El back le responde 403 en caja, ventas y clientes. */
export const WAREHOUSE_ROLE: UserRole = 'Bodega';

/** Quienes operan la caja: venta, turno y clientes (todos menos Bodega). */
export const TILL_ROLES: UserRole[] = ['Administrador', 'Supervisor', 'Usuario'];

/** Administrador y Supervisor: dashboard, compras, informe diario. */
export const STAFF_ROLES: UserRole[] = ['Administrador', 'Supervisor'];

/** Registran entradas, traslados y compras: Administrador, Supervisor y Bodega. */
export const STOCK_KEEPER_ROLES: UserRole[] = ['Administrador', 'Supervisor', 'Bodega'];

/** Solo el Administrador de la empresa. */
export const COMPANY_ADMIN_ROLE: UserRole = 'Administrador';

/** Cajero: en la API el valor de `role` es `Usuario`; «Cajero» es solo etiqueta de UI. */
export const COMPANY_CASHIER_ROLE: UserRole = 'Usuario';

/** Supervisor y Cajero (Usuario): operan sin ser admin de empresa. */
export const COMPANY_OPERATOR_ROLES: UserRole[] = ['Supervisor', 'Usuario'];

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  phone: string | null;
  is_active: boolean;
  /** Empresa del usuario; `null` para el administrador de plataforma. */
  company_id: number | null;
  created_at: string;
  updated_at: string;
}

/** Etiqueta para mostrar. «Cajero» es solo del front: el valor que viaja en `role` sigue siendo `Usuario`. */
export function roleLabel(role: UserRole): string {
  return role === 'Usuario' ? 'Cajero' : role;
}

/**
 * Ruta de entrada según rol. Mientras la caja no exista, el personal de empresa entra a Productos;
 * el administrador de plataforma, a su pantalla (la API de negocio le responde 403).
 */
export function homePathForRole(role: UserRole | null | undefined): string {
  if (role === PLATFORM_ROLE) return '/plataforma/empresas';
  return role === WAREHOUSE_ROLE ? '/productos' : '/venta';
}

/** Texto bajo el nombre en UI (topbar, Mi cuenta): «Empresa · Rol». */
export function userContextLabel(user: AuthUser | null | undefined, company: Company | null | undefined): string {
  if (!user) return '—';
  if (user.role === PLATFORM_ROLE) return user.role;
  const name = company?.name.trim();
  return name ? `${name} · ${roleLabel(user.role)}` : roleLabel(user.role);
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
  user: AuthUser;
}

/** Respuesta del login cuando la cuenta tiene doble factor: todavía no hay sesión. */
export interface TwoFactorChallenge {
  two_factor_required: true;
  challenge_token: string;
}

export function isTwoFactorChallenge(response: LoginResponse | TwoFactorChallenge): response is TwoFactorChallenge {
  return (response as TwoFactorChallenge).two_factor_required === true;
}

/** Resultado del primer paso del login: sesión abierta o falta el código del doble factor. */
export type LoginOutcome =
  | { kind: 'session'; response: LoginResponse }
  | { kind: 'second_factor'; challengeToken: string };

/** Estado del doble factor de mi cuenta (`GET /users/me/2fa`). */
export interface TwoFactorStatus {
  enabled: boolean;
  pending: boolean;
  backup_codes_left: number;
  /** El rol puede activarlo (Administrador o Administrador de plataforma). */
  available: boolean;
}

export interface TwoFactorSetup {
  secret: string;
  otpauth_uri: string;
}
