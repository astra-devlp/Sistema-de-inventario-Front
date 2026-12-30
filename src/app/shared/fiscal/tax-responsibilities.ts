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
