import type { Company } from '@core/company/company.model';
import type { Tax, Unit, UnitType } from '@features/products/catalog.model';

export type Plan = 'prueba' | 'mensual' | 'anual';

/** `GET /platform/companies`: lo mismo que `/companies/me` más las fechas de la fila. */
export type PlatformCompany = Company & { created_at: string; updated_at: string };

/** `PUT /platform/companies/{id}/plan`: los dos con valor, o los dos `null` (sin vencimiento). */
export interface PlanBody {
  plan: Plan | null;
  plan_expires_at: string | null;
}

/** `POST /platform/companies`. La contraseña inicial solo existe en este objeto, armado al enviar. */
export interface CompanyCreateBody {
  name: string;
  tax_id: string | null;
  legal_name: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  plan: Plan;
  plan_expires_at: string;
  admin_name: string;
  admin_email: string;
  admin_password: string;
}

/** `PATCH /platform/companies/{id}`: es cerrado; el plan va por `PUT …/plan`. */
export interface CompanyPatchBody {
  name: string;
  tax_id: string | null;
  legal_name: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
}

export interface UnitBody {
  name: string;
  abbreviation: string;
  unit_type: UnitType;
}

/** El IVA ya no lleva `is_default`: `POST` lo ignora y `PATCH` responde 422. */
export interface TaxBody {
  name: string;
  rate: string;
  is_exempt: boolean;
}

/** Administrador de una empresa (`GET /platform/companies/{id}/admins`). */
export interface PlatformAdmin {
  id: number;
  name: string;
  email: string;
}

/** Movimiento del libro de caja de Astra (`/platform/movements`). */
export type MovementKind = 'ingreso' | 'gasto';

export interface PlatformMovement {
  id: number;
  kind: MovementKind;
  concept: string;
  quantity: string;
  unit_amount: string;
  amount: string;
  occurred_on: string;
  note: string | null;
  company_id: number | null;
  created_by: number | null;
  created_at: string;
}

export interface PlatformLedger {
  items: PlatformMovement[];
  ingresos: string;
  gastos: string;
  balance: string;
}

export interface MovementBody {
  kind: MovementKind;
  concept: string;
  quantity: string;
  unit_amount: string;
  occurred_on: string;
  note: string | null;
}

export type { Tax, Unit };
