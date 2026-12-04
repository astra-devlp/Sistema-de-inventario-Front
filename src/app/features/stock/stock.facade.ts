import { Injectable, inject } from '@angular/core';
import { Observable, forkJoin, map, of, switchMap } from 'rxjs';
import { AuthService } from '@core/auth/auth.service';
import { Location } from '@features/locations/location.model';
import { LocationsApi } from '@features/locations/locations.api';
import { ProductsApi } from '@features/products/products.api';
import { Product, UnitRef } from '@features/products/products.model';
import { MovementType, StockAlert, StockLevel, StockMovement, StockMinimum, StockValuation } from './stock.model';
import { StockApi } from './stock.api';

export const STOCK_PAGE_SIZE = 100;

export interface StockBootstrap {
  locations: Location[];
  assigned: number[];
  products: Product[];
  units: UnitRef[];
  levels: StockLevel[];
  minimums: StockMinimum[];
  alerts: StockAlert[];
  valuation: StockValuation | null;
  locationId: number | null;
}

export interface StockLevelsBundle {
  levels: StockLevel[];
  minimums: StockMinimum[];
  alerts: StockAlert[];
  valuation: StockValuation;
}

/**
 * Arranque de Stock en una sola ola: sedes (casi siempre en caché) → en paralelo
 * productos + catálogo + saldos/mínimos/alertas/valoración. Antes había dos fases en serie.
 */
@Injectable()
export class StockFacade {
  private readonly stockApi = inject(StockApi);
  private readonly locationsApi = inject(LocationsApi);
  private readonly productsApi = inject(ProductsApi);
  private readonly auth = inject(AuthService);

  bootstrap(): Observable<StockBootstrap> {
    const user = this.auth.user();
    const admin = this.auth.isCompanyAdmin();
    return forkJoin({
      locations: this.locationsApi.list(),
      mine: user ? this.locationsApi.userLocations(user.id) : of({ user_id: 0, location_ids: [] as number[] }),
    }).pipe(
      switchMap(({ locations, mine }) => {
        const assigned = mine.location_ids;
        const options = admin ? locations : locations.filter((l) => assigned.includes(l.id));
        const locationId = (options.find((l) => l.is_default) ?? options[0])?.id ?? null;
        if (locationId === null) {
          return forkJoin({
            products: this.productsApi.list({ query: '', categoryId: null, isActive: null }),
            catalogs: this.productsApi.catalogs(),
          }).pipe(
            map(({ products, catalogs }) => ({
              locations,
              assigned,
              products,
              units: catalogs.units,
              levels: [] as StockLevel[],
              minimums: [] as StockMinimum[],
              alerts: [] as StockAlert[],
              valuation: null,
              locationId,
            })),
          );
        }
        return forkJoin({
          products: this.productsApi.list({ query: '', categoryId: null, isActive: null }),
          catalogs: this.productsApi.catalogs(),
          levels: this.stockApi.levels(locationId),
          minimums: this.stockApi.minimums(locationId),
          alerts: this.stockApi.alerts(locationId),
          valuation: this.stockApi.valuation(locationId),
        }).pipe(
          map(({ products, catalogs, levels, minimums, alerts, valuation }) => ({
            locations,
            assigned,
            products,
            units: catalogs.units,
            levels,
            minimums,
            alerts,
            valuation,
            locationId,
          })),
        );
      }),
    );
  }

  levelsBundle(locationId: number): Observable<StockLevelsBundle> {
    return forkJoin({
      levels: this.stockApi.levels(locationId),
      minimums: this.stockApi.minimums(locationId),
      alerts: this.stockApi.alerts(locationId),
      valuation: this.stockApi.valuation(locationId),
    });
  }

  levels(locationId: number): Observable<StockLevel[]> {
    return this.stockApi.levels(locationId);
  }

  movements(filters: {
    locationId: number | null;
    productId: number | null;
    movementType: MovementType | '';
    offset: number;
  }): Observable<StockMovement[]> {
    return this.stockApi.movements({
      locationId: filters.locationId,
      productId: filters.productId,
      movementType: filters.movementType,
      limit: STOCK_PAGE_SIZE,
      offset: filters.offset,
    });
  }
}
