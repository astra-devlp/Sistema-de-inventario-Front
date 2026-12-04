import { Injectable } from '@angular/core';
import { PreloadingStrategy, Route } from '@angular/router';
import { Observable, timer } from 'rxjs';
import { mergeMap } from 'rxjs/operators';

/** Rutas que casi siempre se visitan al entrar: no esperar el delay. */
const HOT = new Set(['venta', 'turno', 'stock', 'productos', 'dashboard']);

/**
 * Precarga selectiva: primero las pantallas de operación; el resto a los 2.5 s.
 * Evita el golpe de `PreloadAllModules` (30+ chunks) peleanando con login/catálogos.
 */
@Injectable({ providedIn: 'root' })
export class DelayedPreloadStrategy implements PreloadingStrategy {
  preload(route: Route, load: () => Observable<unknown>): Observable<unknown> {
    if (route.path && HOT.has(route.path)) return load();
    return timer(2500).pipe(mergeMap(() => load()));
  }
}
