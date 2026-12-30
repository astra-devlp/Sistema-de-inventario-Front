import { HttpErrorResponse } from '@angular/common/http';
import { filenameFromDisposition, readBlobError } from './download';

describe('descargas con la sesión', () => {
  it('toma el nombre de Content-Disposition', () => {
    expect(filenameFromDisposition('attachment; filename="SETT1.pdf"', 'x')).toBe('SETT1.pdf');
    expect(filenameFromDisposition("attachment; filename*=UTF-8''Factura%201.xml", 'x')).toBe('Factura 1.xml');
    expect(filenameFromDisposition(null, 'documento.pdf')).toBe('documento.pdf');
  });

  it('lee el JSON del error que llegó como Blob', async () => {
    const blob = new Blob([JSON.stringify({ detail: { code: 'application_response_not_found', message: 'Sin respuesta' } })]);
    const read = (await readBlobError(new HttpErrorResponse({ status: 404, error: blob }))) as HttpErrorResponse;
    expect(read.status).toBe(404);
    expect(read.error.detail.code).toBe('application_response_not_found');
  });
});
