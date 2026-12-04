import { describe, expect, it } from 'vitest';
import type { Company } from '@core/company/company.model';
import { OnboardingFacts, companyDetailsComplete, dismissedKey, onboardingComplete, onboardingProgress, onboardingSteps } from './onboarding';

const company = {
  id: 3, name: 'Tienda Nueva', tax_id: '900123456-1', phone: '3001234567', address: 'Calle 1 # 2-3', city: 'Bogotá',
} as Company;

const empty: OnboardingFacts = { company: null, cashRegisters: null, products: null, users: null, salesThisYear: null };

describe('primeros pasos', () => {
  it('una empresa recién creada no tiene ningún paso hecho', () => {
    const steps = onboardingSteps({ ...empty, company: { ...company, phone: null, address: null } as Company, users: 1 });
    expect(steps.map((step) => step.done)).toEqual([false, false, false, false, false]);
    expect(onboardingComplete(steps)).toBe(false);
    expect(onboardingProgress(steps)).toEqual({ done: 0, total: 5 });
  });

  it('los datos de la empresa exigen NIT, teléfono, dirección y ciudad sin espacios vacíos', () => {
    expect(companyDetailsComplete(company)).toBe(true);
    expect(companyDetailsComplete({ ...company, city: '  ' })).toBe(false);
    expect(companyDetailsComplete(null)).toBe(false);
  });

  it('cada paso mira los datos reales', () => {
    const steps = onboardingSteps({ company, cashRegisters: 1, products: 12, users: 3, salesThisYear: 1 });
    expect(steps.every((step) => step.done)).toBe(true);
    expect(steps.map((step) => step.link)).toEqual(['/configuracion', '/sedes', '/productos', '/usuarios', '/turno']);
  });

  it('invitar al equipo es opcional: sin él igual queda terminado', () => {
    const steps = onboardingSteps({ company, cashRegisters: 1, products: 1, users: 1, salesThisYear: 4 });
    expect(steps.find((step) => step.id === 'equipo')?.done).toBe(false);
    expect(onboardingComplete(steps)).toBe(true);
  });

  it('lo que no se pudo consultar cuenta como pendiente', () => {
    expect(onboardingComplete(onboardingSteps({ ...empty, company }))).toBe(false);
  });

  it('ocultarlo es por empresa', () => {
    expect(dismissedKey(1)).not.toBe(dismissedKey(2));
  });
});
