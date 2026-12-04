import { qrPath } from './qr-path';

describe('qrPath', () => {
  it('arma un trazo cuadrado con margen para la URL de consulta', () => {
    const qr = qrPath('https://catalogo-vpfe.dian.gov.co/document/searchqr?documentkey=abc123')!;
    expect(qr.size).toBeGreaterThanOrEqual(21 + 4);
    expect(qr.d.startsWith('M')).toBe(true);
    // los tres patrones de posición: la esquina superior izquierda siempre es oscura
    expect(qr.d).toContain('M2 2h1v1h-1z');
  });

  it('sin texto no hay QR', () => {
    expect(qrPath('  ')).toBeNull();
  });
});
