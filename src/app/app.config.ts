import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter, withInMemoryScrolling, withPreloading } from '@angular/router';
import { routes } from './app.routes';
import { authInterceptor } from './core/auth/auth.interceptor';
import { AuthService } from './core/auth/auth.service';
import { DelayedPreloadStrategy } from './core/navigation/delayed-preload';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(
      routes,
      withPreloading(DelayedPreloadStrategy),
      withInMemoryScrolling({
        // Al cambiar de módulo, vuelve arriba; el scroll vertical solo si hay overflow.
        scrollPositionRestoration: 'top',
        anchorScrolling: 'enabled',
      }),
    ),
    provideHttpClient(withInterceptors([authInterceptor])),
    // Antes de enrutar se valida la sesión (cookie HttpOnly) con /users/me.
    provideAppInitializer(() => inject(AuthService).restore()),
  ],
};
