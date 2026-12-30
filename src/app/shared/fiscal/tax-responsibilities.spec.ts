import { NOT_APPLICABLE, TAX_RESPONSIBILITIES, toggleResponsibility } from './tax-responsibilities';

describe('responsabilidades fiscales', () => {
  it('son las de la tabla 13.2.6.1 y R-99-PN excluye a las demás', () => {
    expect(TAX_RESPONSIBILITIES.map((r) => r.code)).toEqual(['O-13', 'O-15', 'O-23', 'O-47', 'R-99-PN']);
    expect(toggleResponsibility(['O-13', 'O-23'], NOT_APPLICABLE)).toEqual([NOT_APPLICABLE]);
  });
});
