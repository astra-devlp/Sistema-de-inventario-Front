import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, shareReplay, tap } from 'rxjs';
import { API_URL } from '@core/api/api-url';
import {
  CashRegister,
  CashRegisterCreatePayload,
  CashRegisterUpdatePayload,
  Location,
  LocationCreatePayload,
  LocationUpdatePayload,
  UserLocations,
} from './location.model';

@Injectable({ providedIn: 'root' })
export class LocationsApi {
  private readonly http = inject(HttpClient);
  private list$?: Observable<Location[]>;
  private readonly userLocations$ = new Map<number, Observable<UserLocations>>();

  list(): Observable<Location[]> {
    if (!this.list$) {
      this.list$ = this.http.get<Location[]>(`${API_URL}/locations`).pipe(shareReplay({ bufferSize: 1, refCount: false }));
    }
    return this.list$;
  }

  create(payload: LocationCreatePayload): Observable<Location> {
    return this.http.post<Location>(`${API_URL}/locations`, payload).pipe(this.bust());
  }

  update(id: number, payload: LocationUpdatePayload): Observable<Location> {
    return this.http.patch<Location>(`${API_URL}/locations/${id}`, payload).pipe(this.bust());
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${API_URL}/locations/${id}`).pipe(this.bust());
  }

  /** Sedes en las que el usuario opera la caja. Quien no es Administrador solo consulta las propias. */
  userLocations(userId: number): Observable<UserLocations> {
    let cached = this.userLocations$.get(userId);
    if (!cached) {
      cached = this.http
        .get<UserLocations>(`${API_URL}/users/${userId}/locations`)
        .pipe(shareReplay({ bufferSize: 1, refCount: false }));
      this.userLocations$.set(userId, cached);
    }
    return cached;
  }

  /** Reemplaza la lista completa: lo que no viene se le quita al usuario. */
  setUserLocations(userId: number, locationIds: number[]): Observable<UserLocations> {
    return this.http.put<UserLocations>(`${API_URL}/users/${userId}/locations`, { location_ids: locationIds }).pipe(
      tap(() => this.userLocations$.delete(userId)),
    );
  }

  invalidateCache(): void {
    this.list$ = undefined;
    this.userLocations$.clear();
  }

  private bust<T>(): (source: Observable<T>) => Observable<T> {
    return tap(() => this.invalidateCache());
  }
}

@Injectable({ providedIn: 'root' })
export class CashRegistersApi {
  private readonly http = inject(HttpClient);
  private list$?: Observable<CashRegister[]>;

  /** El Administrador ve todas; los demás, solo las de sus sedes asignadas. */
  list(): Observable<CashRegister[]> {
    if (!this.list$) {
      this.list$ = this.http
        .get<CashRegister[]>(`${API_URL}/cash-registers`)
        .pipe(shareReplay({ bufferSize: 1, refCount: false }));
    }
    return this.list$;
  }

  create(payload: CashRegisterCreatePayload): Observable<CashRegister> {
    return this.http.post<CashRegister>(`${API_URL}/cash-registers`, payload).pipe(this.bust());
  }

  update(id: number, payload: CashRegisterUpdatePayload): Observable<CashRegister> {
    return this.http.patch<CashRegister>(`${API_URL}/cash-registers/${id}`, payload).pipe(this.bust());
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${API_URL}/cash-registers/${id}`).pipe(this.bust());
  }

  invalidateCache(): void {
    this.list$ = undefined;
  }

  private bust<T>(): (source: Observable<T>) => Observable<T> {
    return tap(() => this.invalidateCache());
  }
}
