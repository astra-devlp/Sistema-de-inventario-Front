import { HttpErrorResponse, HttpResponse } from '@angular/common/http';

/** Nombre del archivo de `Content-Disposition` (`attachment; filename="SETT1.pdf"`), o `fallback`. */
export function filenameFromDisposition(header: string | null | undefined, fallback: string): string {
  if (!header) return fallback;
  const star = /filename\*\s*=\s*(?:UTF-8'')?([^;]+)/i.exec(header);
  if (star) {
    try {
      return decodeURIComponent(star[1].trim().replace(/^"|"$/g, ''));
    } catch {
      // Se intenta el `filename` simple.
    }
  }
  const plain = /filename\s*=\s*"?([^";]+)"?/i.exec(header);
  return plain ? plain[1].trim() : fallback;
}

/** Guarda un archivo que llegó por `HttpClient` (con la sesión), no por un `<a href>` directo. */
export function saveBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

export function saveResponse(response: HttpResponse<Blob>, fallback: string): void {
  if (!response.body) return;
  saveBlob(response.body, filenameFromDisposition(response.headers.get('Content-Disposition'), fallback));
}

/**
 * Con `responseType: 'blob'` el cuerpo de un error también llega como `Blob`: se lee como JSON para que
 * `httpErrorMessage` y los `detail.code` funcionen igual que en las demás peticiones.
 */
export async function readBlobError(error: unknown): Promise<unknown> {
  if (!(error instanceof HttpErrorResponse) || !(error.error instanceof Blob)) return error;
  try {
    const body: unknown = JSON.parse(await error.error.text());
    return new HttpErrorResponse({
      error: body,
      headers: error.headers,
      status: error.status,
      statusText: error.statusText,
      url: error.url ?? undefined,
    });
  } catch {
    return error;
  }
}
