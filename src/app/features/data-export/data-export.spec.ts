import { describe, expect, it } from 'vitest';
import { ALL_FOLDERS, recordsLabel, selectionSummary, toggleFolder } from './data-export';

describe('exportación de datos', () => {
  const contents = [
    { key: 'stock', rows: 1200 },
    { key: 'clientes', rows: 1 },
  ];

  it('marca y desmarca conservando el orden del catálogo', () => {
    expect(toggleFolder(['ventas'], 'catalogo')).toEqual(['catalogo', 'ventas']);
    expect(toggleFolder(['catalogo', 'ventas'], 'catalogo')).toEqual(['ventas']);
    expect(ALL_FOLDERS).toHaveLength(7);
  });

  it('resume solo lo elegido', () => {
    expect(selectionSummary([], contents)).toBe('Elige al menos una carpeta');
    expect(selectionSummary(['clientes'], contents)).toBe('1 carpeta · 1 registro');
    expect(selectionSummary(['stock', 'clientes'], contents)).toBe('2 carpetas · 1.201 registros');
    expect(selectionSummary(['stock'], [])).toBe('1 carpeta');
    expect(recordsLabel(0)).toBe('0 registros');
  });
});
