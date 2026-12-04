import qrcode from 'qrcode-generator';

export interface QrPath {
  /** Lado en módulos (incluye el margen). */
  size: number;
  /** Trazo SVG con un cuadrado por módulo oscuro: se pinta con [attr.d], sin innerHTML. */
  d: string;
}

const MARGIN = 2;

/** QR de la consulta DIAN como un solo trazo SVG (nivel de corrección M, como lo usa la representación gráfica). */
export function qrPath(text: string): QrPath | null {
  const value = text.trim();
  if (!value) return null;
  const qr = qrcode(0, 'M');
  qr.addData(value);
  qr.make();
  const count = qr.getModuleCount();
  const parts: string[] = [];
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (qr.isDark(row, col)) parts.push(`M${col + MARGIN} ${row + MARGIN}h1v1h-1z`);
    }
  }
  return { size: count + MARGIN * 2, d: parts.join('') };
}
