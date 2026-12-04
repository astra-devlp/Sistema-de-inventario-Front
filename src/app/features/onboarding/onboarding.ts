import type { Company } from '@core/company/company.model';

/**
 * Primeros pasos de una empresa nueva: lo mínimo para que el Administrador haga su primera venta sin ayuda.
 * Cada paso se da por hecho mirando los datos reales (no se marca a mano). `null` = no se pudo consultar.
 */
export interface OnboardingFacts {
  company: Company | null;
  cashRegisters: number | null;
  products: number | null;
  users: number | null;
  /** Ventas del año (dashboard): con una ya hubo primera venta. */
  salesThisYear: number | null;
}

export interface OnboardingStep {
  id: 'empresa' | 'caja' | 'productos' | 'equipo' | 'venta';
  title: string;
  hint: string;
  link: string;
  done: boolean;
  optional: boolean;
}

/** Datos de la empresa que van en el recibo: NIT, teléfono, dirección y ciudad. */
export function companyDetailsComplete(company: Company | null): boolean {
  if (!company) return false;
  return [company.tax_id, company.phone, company.address, company.city].every((value) => !!value?.trim());
}

export function onboardingSteps(facts: OnboardingFacts): OnboardingStep[] {
  return [
    {
      id: 'empresa',
      title: 'Completa los datos de la empresa',
      hint: 'NIT, teléfono, dirección y ciudad: salen en cada recibo.',
      link: '/configuracion',
      done: companyDetailsComplete(facts.company),
      optional: false,
    },
    {
      id: 'caja',
      title: 'Crea tu primera caja',
      hint: 'Cada caja tiene su consecutivo de recibos. Se crea dentro de una sede.',
      link: '/sedes',
      done: (facts.cashRegisters ?? 0) > 0,
      optional: false,
    },
    {
      id: 'productos',
      title: 'Carga tus productos',
      hint: 'Uno por uno o importando un archivo. Luego registra su stock inicial.',
      link: '/productos',
      done: (facts.products ?? 0) > 0,
      optional: false,
    },
    {
      id: 'equipo',
      title: 'Invita a tu equipo',
      hint: 'Cajeros, supervisores o bodega, cada uno con su usuario. Puedes hacerlo después.',
      link: '/usuarios',
      done: (facts.users ?? 0) > 1,
      optional: true,
    },
    {
      id: 'venta',
      title: 'Abre el turno y haz tu primera venta',
      hint: 'Abre el turno en tu caja, busca un producto y cobra.',
      link: '/turno',
      done: (facts.salesThisYear ?? 0) > 0,
      optional: false,
    },
  ];
}

/** Terminado cuando están todos los pasos obligatorios. */
export function onboardingComplete(steps: OnboardingStep[]): boolean {
  return steps.every((step) => step.done || step.optional);
}

export function onboardingProgress(steps: OnboardingStep[]): { done: number; total: number } {
  return { done: steps.filter((step) => step.done).length, total: steps.length };
}

export function dismissedKey(companyId: number): string {
  return `astra.primeros-pasos-oculto.${companyId}`;
}
