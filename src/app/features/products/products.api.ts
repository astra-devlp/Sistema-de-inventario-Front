import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, forkJoin, shareReplay, tap } from 'rxjs';
import { API_URL } from '@core/api/api-url';
import { ImportResult } from './product-import';
import {
  CategoryRef,
  PresentationRef,
  Product,
  ProductCatalogs,
  ProductFilters,
  ProductPayload,
  ProductStats,
  TaxRef,
  UnitRef,
} from './products.model';

@Injectable({ providedIn: 'root' })
export class ProductsApi {
  private readonly http = inject(HttpClient);
  private catalogs$?: Observable<ProductCatalogs>;
  private all$?: Observable<Product[]>;
  private active$?: Observable<Product[]>;

  list(filters: ProductFilters): Observable<Product[]> {
    const query = filters.query.trim();
    if (!query && filters.categoryId === null && filters.isActive === null) {
      if (!this.all$) {
        this.all$ = this.http.get<Product[]>(`${API_URL}/products`).pipe(shareReplay({ bufferSize: 1, refCount: false }));
      }
      return this.all$;
    }
    if (!query && filters.categoryId === null && filters.isActive === true) {
      if (!this.active$) {
        this.active$ = this.http
          .get<Product[]>(`${API_URL}/products/search`, { params: new HttpParams().set('is_active', true) })
          .pipe(shareReplay({ bufferSize: 1, refCount: false }));
      }
      return this.active$;
    }
    let params = new HttpParams();
    if (query) params = params.set('query', query);
    if (filters.categoryId !== null) params = params.set('category_id', filters.categoryId);
    if (filters.isActive !== null) params = params.set('is_active', filters.isActive);
    return this.http.get<Product[]>(`${API_URL}/products/search`, { params });
  }

  stats(): Observable<ProductStats> {
    return this.http.get<ProductStats>(`${API_URL}/products/stats`);
  }

  create(payload: ProductPayload): Observable<Product> {
    return this.http.post<Product>(`${API_URL}/products`, payload).pipe(this.bustLists());
  }

  update(id: number, payload: Partial<ProductPayload>): Observable<Product> {
    return this.http.patch<Product>(`${API_URL}/products/${id}`, payload).pipe(this.bustLists());
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${API_URL}/products/${id}`).pipe(this.bustLists());
  }

  /** Solo lectura: el CRUD de estos catálogos pertenece a otras pantallas. */
  catalogs(): Observable<ProductCatalogs> {
    if (!this.catalogs$) {
      this.catalogs$ = forkJoin({
        categories: this.http.get<CategoryRef[]>(`${API_URL}/categories`),
        units: this.http.get<UnitRef[]>(`${API_URL}/units`),
        presentations: this.http.get<PresentationRef[]>(`${API_URL}/presentations`),
        taxes: this.http.get<TaxRef[]>(`${API_URL}/taxes`),
      }).pipe(shareReplay({ bufferSize: 1, refCount: false }));
    }
    return this.catalogs$;
  }

  /** Invalidar tras crear/editar categorías, unidades, etc. */
  invalidateCatalogs(): void {
    this.catalogs$ = undefined;
  }

  invalidateLists(): void {
    this.all$ = undefined;
    this.active$ = undefined;
  }

  /** Limpia catálogos y listados (p. ej. al cerrar sesión). */
  /**
   * Importa productos desde un Excel o CSV: el archivo va tal cual como cuerpo (sin FormData) y el Back entiende
   * `12.500`, `$12.500` y `12.500,50`. `dryRun` valida sin crear nada. Todo o nada: 422 con los errores por fila.
   */
  importFile(file: Blob, dryRun: boolean): Observable<ImportResult> {
    const params = new HttpParams().set('dry_run', dryRun);
    return this.http
      .post<ImportResult>(`${API_URL}/products/import`, file, { params })
      .pipe(tap((result) => (result.created > 0 ? this.invalidateLists() : undefined)));
  }

  invalidateCache(): void {
    this.invalidateCatalogs();
    this.invalidateLists();
  }

  private bustLists<T>(): (source: Observable<T>) => Observable<T> {
    return tap(() => this.invalidateLists());
  }
}
