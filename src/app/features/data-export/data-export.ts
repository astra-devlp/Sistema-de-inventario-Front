/** Exportación de los datos de la empresa: qué carpetas trae el ZIP y el resumen de lo elegido. Sin Angular. */

/** `key` es el grupo de `GET /export` y el nombre de la carpeta dentro del ZIP. */
export const FOLDERS = [
  { key: 'catalogo', title: 'Catálogo', detail: 'Productos, categorías, precios, códigos de barras e IVA' },
  { key: 'stock', title: 'Stock', detail: 'Existencias por sede, movimientos, mínimos y traslados' },
  { key: 'clientes', title: 'Clientes', detail: 'Datos de tus clientes y sus abonos' },
  { key: 'ventas', title: 'Ventas', detail: 'Ventas, pagos, devoluciones y turnos de caja' },
  { key: 'compras', title: 'Compras', detail: 'Proveedores, compras y pedidos' },
  { key: 'dian', title: 'DIAN', detail: 'Configuración, documentos emitidos y sus archivos XML y PDF' },
  { key: 'empresa', title: 'Empresa', detail: 'Datos del negocio, sedes, cajas, usuarios y bitácora' },
] as const;

export type FolderKey = (typeof FOLDERS)[number]['key'];

export interface FolderContent {
  key: string;
  rows: number;
}

export const ALL_FOLDERS: FolderKey[] = FOLDERS.map((folder) => folder.key);

/** Marca o desmarca una carpeta y conserva el orden del catálogo. */
export function toggleFolder(selected: FolderKey[], key: FolderKey): FolderKey[] {
  return ALL_FOLDERS.filter((folder) => (folder === key ? !selected.includes(key) : selected.includes(folder)));
}

const count = (value: number, one: string, many: string) =>
  `${value.toLocaleString('es-CO')} ${value === 1 ? one : many}`;

export function recordsLabel(rows: number): string {
  return count(rows, 'registro', 'registros');
}

/** Lo que va a bajar: «2 carpetas · 1.240 registros». Sin conteos todavía, solo las carpetas. */
export function selectionSummary(selected: FolderKey[], contents: FolderContent[]): string {
  if (selected.length === 0) return 'Elige al menos una carpeta';
  const folders = count(selected.length, 'carpeta', 'carpetas');
  if (contents.length === 0) return folders;
  const rows = contents
    .filter((item) => (selected as string[]).includes(item.key))
    .reduce((total, item) => total + item.rows, 0);
  return `${folders} · ${recordsLabel(rows)}`;
}
