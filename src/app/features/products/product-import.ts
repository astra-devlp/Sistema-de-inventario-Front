import { HttpErrorResponse } from '@angular/common/http';
import { httpErrorMessage } from '@core/api/api-error';

/** Límites del Back: más que esto se divide en lotes (cada lote es todo o nada). */
export const MAX_IMPORT_ROWS = 2000;
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

/** Cabeceras de la plantilla, en el orden del contrato (separador `;`, como el Excel en español). */
export const IMPORT_HEADERS = [
  'nombre',
  'sku',
  'categoria',
  'unidad',
  'precio',
  'iva',
  'costo',
  'codigo de barras',
  'marca',
  'descripcion',
  'stock minimo',
  'servicio',
  'precio abierto',
] as const;

/** Plantilla CSV con las cabeceras y una fila de ejemplo. El BOM hace que Excel la abra en UTF-8. */
export function importTemplate(): string {
  const example = ['Arroz 500 g', 'ARR-500', 'Granos', 'Unidad', '2.500', '', '1.900', '', 'Diana', '', '5', 'no', 'no'];
  return `\uFEFF${IMPORT_HEADERS.join(';')}\n${example.join(';')}\n`;
}

/** `ProductImportResponseSchema`. */
export interface ImportResult {
  created: number;
  valid: number;
  dry_run: boolean;
}

/** Error de una fila del archivo: `row` es la fila de la hoja (la cabecera es la 1). */
export interface ImportRowError {
  row: number;
  column: string | null;
  reason: string;
}

/** Errores por fila del 422 (`detail.errors`), o `[]` si el 422 es de otro tipo (archivo ilegible, sin columnas…). */
export function importRowErrors(error: unknown): ImportRowError[] {
  if (!(error instanceof HttpErrorResponse) || error.status !== 422) return [];
  const detail = error.error?.detail;
  const errors = typeof detail === 'object' && detail !== null ? (detail as { errors?: unknown }).errors : undefined;
  if (!Array.isArray(errors)) return [];
  return errors
    .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
    .map((item) => ({
      row: Number(item['row']),
      column: typeof item['column'] === 'string' ? item['column'] : null,
      reason: typeof item['reason'] === 'string' ? item['reason'] : '',
    }));
}

/** Mensaje general del error: el `detail.message` del rechazo por filas, o el detalle de la API. */
export function importErrorMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    const detail = error.error?.detail;
    if (typeof detail === 'object' && detail !== null && typeof (detail as { message?: unknown }).message === 'string') {
      return (detail as { message: string }).message;
    }
    if (error.status === 413) return 'El archivo es demasiado grande: divídelo en lotes de máximo 2000 filas.';
  }
  return httpErrorMessage(error, 'No se pudo importar el archivo');
}

/** Aviso previo si el archivo pasa del tamaño del Back (las filas solo se cuentan en un CSV). */
export function fileTooLarge(size: number): string | null {
  return size > MAX_IMPORT_BYTES ? 'El archivo pasa de 5 MB: divídelo en lotes de máximo 2000 filas.' : null;
}
