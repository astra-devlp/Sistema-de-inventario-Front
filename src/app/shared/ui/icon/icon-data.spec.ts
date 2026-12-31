import { ICONS } from './icon-data';

describe('íconos', () => {
  it('cada ícono tiene trazos y sin la clave interna de Lucide', () => {
    for (const [name, nodes] of Object.entries(ICONS)) {
      expect(nodes.length, name).toBeGreaterThan(0);
      for (const [tag, attrs] of nodes) {
        expect(['path', 'circle', 'line', 'polyline', 'polygon', 'rect', 'ellipse']).toContain(tag);
        expect(attrs).not.toHaveProperty('key');
      }
    }
  });
});
