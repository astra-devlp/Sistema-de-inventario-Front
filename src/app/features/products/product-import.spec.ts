import { HttpErrorResponse } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ProductsApi } from './products.api';
import {
  IMPORT_HEADERS,
  MAX_IMPORT_BYTES,
  fileTooLarge,
  importErrorMessage,
  importRowErrors,
  importTemplate,
} from './product-import';

describe('importar productos', () => {
  it('la plantilla trae las cabeceras del contrato separadas por punto y coma', () => {
    const [header] = importTemplate().replace('\uFEFF', '').split('\n');
    expect(header.split(';')).toEqual([...IMPORT_HEADERS]);
  });

  it('lee los errores por fila del 422 y su mensaje', () => {
    const err = new HttpErrorResponse({
      status: 422,
      error: { detail: { message: 'El archivo tiene errores', errors: [{ row: 3, column: 'precio', reason: 'no es un número' }] } },
    });
    expect(importRowErrors(err)).toEqual([{ row: 3, column: 'precio', reason: 'no es un número' }]);
    expect(importErrorMessage(err)).toBe('El archivo tiene errores');
    const plain = new HttpErrorResponse({ status: 422, error: { detail: 'Faltan columnas obligatorias: sku' } });
    expect(importRowErrors(plain)).toEqual([]);
    expect(importErrorMessage(plain)).toBe('Faltan columnas obligatorias: sku');
  });

  it('avisa antes de subir un archivo de más de 5 MB', () => {
    expect(fileTooLarge(MAX_IMPORT_BYTES + 1)).toContain('lotes');
    expect(fileTooLarge(1000)).toBeNull();
  });

  it('manda el archivo tal cual, sin FormData, con dry_run', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const api = TestBed.inject(ProductsApi);
    const backend = TestBed.inject(HttpTestingController);
    const file = new Blob(['nombre;sku\nArroz;A-1'], { type: 'text/csv' });
    api.importFile(file, true).subscribe();
    const req = backend.expectOne((r) => r.url === '/api/products/import');
    expect(req.request.params.get('dry_run')).toBe('true');
    expect(req.request.body).toBe(file);
    req.flush({ created: 0, valid: 1, dry_run: true });
    backend.verify();
  });
});
