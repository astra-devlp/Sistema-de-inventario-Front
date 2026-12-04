import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, map, of, throwError } from 'rxjs';
import { ShiftApi } from '@features/cash-shift/shift.api';
import { Shift } from '@features/cash-shift/shift.model';
import { isNoCurrentShift } from '@features/cash-shift/shift-rules';
import { ProductsApi } from '@features/products/products.api';
import type { UnitType } from '@features/products/catalog.model';
import { IdempotencyKeys } from './idempotency';
import {
  PendingCharge,
  clearPendingCharge,
  isDefinitiveError,
  loadPendingCharge,
  pendingPayload,
  savePendingCharge,
} from './pending-charge';
import { Sale, SaleCreatePayload, SaleCreated } from './sale.model';
import { SalesApi } from './sales.api';

export type UnitTypes = Map<number, UnitType>;

export interface SaleBootstrap {
  shift: Shift | null;
  unitTypes: UnitTypes;
}

/**
 * Arranque y cobro de la caja: turno + catálogos, clave de idempotencia y cobro pendiente.
 * La página solo enlaza UI; las reglas de carrito viven en `cart` / `sale-math`.
 */
@Injectable()
export class SaleFacade {
  private readonly api = inject(SalesApi);
  private readonly shiftApi = inject(ShiftApi);
  private readonly productsApi = inject(ProductsApi);
  private readonly keys = new IdempotencyKeys();

  bootstrap(): Observable<SaleBootstrap> {
    return forkJoin({
      shift: this.shiftApi.current().pipe(
        catchError((err: unknown) => (isNoCurrentShift(err) ? of(null) : throwError(() => err))),
      ),
      catalogs: this.productsApi.catalogs().pipe(catchError(() => of(null))),
    }).pipe(
      map(({ shift, catalogs }) => ({
        shift,
        unitTypes: new Map((catalogs?.units ?? []).map((unit) => [unit.id, unit.unit_type])),
      })),
    );
  }

  pendingFor(userId: number | undefined): PendingCharge | null {
    return userId === undefined ? null : loadPendingCharge(userId);
  }

  charge(body: Omit<SaleCreatePayload, 'idempotency_key'>, userId: number | undefined): Observable<SaleCreated> {
    const payload = { idempotency_key: this.keys.keyFor(body), ...body };
    if (userId !== undefined) savePendingCharge(payload, userId);
    return this.api.create(payload);
  }

  retryPending(pending: PendingCharge): Observable<SaleCreated> {
    return this.api.create(pendingPayload(pending));
  }

  /** Venta confirmada o reintento definitivo: limpia pendiente y renueva la clave. */
  finishCharge(): void {
    clearPendingCharge();
    this.keys.renew();
  }

  renewKey(): void {
    this.keys.renew();
  }

  /** 4xx definitivo del primer intento: solo limpia el pendiente (la clave se renueva si hace falta en `key_reused`). */
  clearPending(): void {
    clearPendingCharge();
  }

  discardPending(): void {
    clearPendingCharge();
    this.keys.renew();
  }

  isDefinitiveError(err: unknown): boolean {
    return isDefinitiveError(err);
  }

  findReceipt(code: string): Observable<Sale> {
    return this.api.byReceipt(code);
  }

  lookup(query: string) {
    return this.api.lookup(query);
  }
}
