import { Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { Observable, catchError, filter, forkJoin, map, of } from 'rxjs';
import { AuthService } from '@core/auth/auth.service';
import { DashboardApi } from '@features/dashboard/dashboard.api';
import { CashRegistersApi } from '@features/locations/locations.api';
import { ProductsApi } from '@features/products/products.api';
import { UsersApi } from '@features/users/users.api';
import { OnboardingFacts, dismissedKey, onboardingComplete, onboardingProgress, onboardingSteps } from './onboarding';

/** No se vuelven a consultar los datos más de una vez en este lapso al navegar. */
const REFRESH_MS = 20_000;

/**
 * Tarjeta «Primeros pasos» para el Administrador de una empresa nueva. Se oculta sola al terminar los pasos
 * obligatorios, o cuando el Administrador la cierra (se recuerda por empresa en este navegador).
 */
@Component({
  selector: 'app-onboarding-card',
  imports: [RouterLink],
  template: `
    @if (visible()) {
      <section class="card onboarding" aria-labelledby="onboarding-title">
        <div class="onboarding__head">
          <div>
            <h2 id="onboarding-title" class="onboarding__title">Primeros pasos</h2>
            <p class="hint">{{ progress().done }} de {{ progress().total }} listos. Sigue estos pasos para hacer tu primera venta.</p>
          </div>
          <button type="button" class="btn btn--outline btn--sm" (click)="dismiss()">Ocultar</button>
        </div>
        <div class="onboarding__bar" role="progressbar" [attr.aria-valuenow]="progress().done" aria-valuemin="0"
          [attr.aria-valuemax]="progress().total">
          <span [style.width.%]="(progress().done / progress().total) * 100"></span>
        </div>
        <ol class="onboarding__steps">
          @for (step of steps(); track step.id) {
            <li class="onboarding__step" [class.is-done]="step.done">
              <span class="material-symbols-outlined onboarding__check" aria-hidden="true">
                {{ step.done ? 'check_circle' : 'radio_button_unchecked' }}
              </span>
              <div class="onboarding__text">
                <strong>{{ step.title }}</strong>
                @if (step.optional) { <span class="hint"> (opcional)</span> }
                <span class="hint onboarding__hint">{{ step.hint }}</span>
              </div>
              @if (!step.done) {
                <a class="btn btn--primary btn--sm" [routerLink]="step.link">Ir</a>
              } @else {
                <span class="sr-only">Listo</span>
              }
            </li>
          }
        </ol>
      </section>
    }
  `,
})
export class OnboardingCard {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly cashRegisters = inject(CashRegistersApi);
  private readonly products = inject(ProductsApi);
  private readonly users = inject(UsersApi);
  private readonly dashboard = inject(DashboardApi);

  private readonly facts = signal<OnboardingFacts | null>(null);
  private readonly dismissed = signal(false);
  private lastLoad = 0;

  protected readonly steps = computed(() => {
    const facts = this.facts();
    return facts ? onboardingSteps({ ...facts, company: this.auth.company() }) : [];
  });
  protected readonly progress = computed(() => onboardingProgress(this.steps()));
  protected readonly visible = computed(
    () => this.auth.isCompanyAdmin() && !this.dismissed() && this.steps().length > 0 && !onboardingComplete(this.steps()),
  );

  constructor() {
    effect(() => {
      const company = this.auth.company();
      this.dismissed.set(company ? localStorage.getItem(dismissedKey(company.id)) === '1' : false);
    });
    this.load();
    this.router.events
      .pipe(filter((event) => event instanceof NavigationEnd), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.load());
  }

  private load(): void {
    if (!this.auth.isCompanyAdmin() || this.dismissed()) return;
    if (this.facts() && onboardingComplete(this.steps())) return;
    const now = Date.now();
    if (now - this.lastLoad < REFRESH_MS) return;
    this.lastLoad = now;
    const count = <T>(source: Observable<T>, pick: (value: T) => number) =>
      source.pipe(map(pick), catchError(() => of(null)));
    forkJoin({
      cashRegisters: count(this.cashRegisters.list(), (list) => list.length),
      products: count(this.products.stats(), (stats) => stats.total),
      users: count(this.users.list(), (list) => list.length),
      salesThisYear: count(this.dashboard.snapshot(), (snapshot) => snapshot.year_count),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((facts) => this.facts.set({ ...facts, company: this.auth.company() }));
  }

  protected dismiss(): void {
    const company = this.auth.company();
    if (company) localStorage.setItem(dismissedKey(company.id), '1');
    this.dismissed.set(true);
  }
}
