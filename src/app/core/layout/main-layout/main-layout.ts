import { Component, computed, DestroyRef, HostListener, inject, signal } from '@angular/core';
import { DianAlertsBadge } from '@features/dian/dian-alerts-badge';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { COMPANY_ADMIN_ROLE, PLATFORM_ROLE, WAREHOUSE_ROLE, userContextLabel } from '@core/auth/auth.model';
import { AuthService } from '@core/auth/auth.service';
import { NAV_GROUPS, UPCOMING_NAV, navGroupsForRole } from '@core/navigation/nav.config';
import type { NavGroup } from '@core/navigation/nav.model';
import { ThemeService } from '@core/theme/theme.service';
import { AssistantPanel } from '@features/assistant/assistant-panel';
import { OnboardingCard } from '@features/onboarding/onboarding-card';
import { CashRegistersApi, LocationsApi } from '@features/locations/locations.api';
import { ProductsApi } from '@features/products/products.api';
import { Icon } from '@shared/ui/icon/icon';

@Component({
  selector: 'app-main-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon, AssistantPanel, OnboardingCard],
  templateUrl: './main-layout.html',
})
export class MainLayout {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly locationsApi = inject(LocationsApi);
  private readonly registersApi = inject(CashRegistersApi);
  private readonly productsApi = inject(ProductsApi);
  protected readonly theme = inject(ThemeService);
  protected readonly dianBadge = inject(DianAlertsBadge);

  protected readonly upcoming = UPCOMING_NAV;
  protected readonly platformRole = PLATFORM_ROLE;
  /** Bodega no usa el asistente (el back le responde 403: no ve ventas). */
  protected readonly warehouseRole = WAREHOUSE_ROLE;
  protected readonly user = this.auth.user;
  protected readonly initial = computed(() => (this.user()?.name.trim().charAt(0) || 'U').toUpperCase());
  /** «Empresa · Rol» (plataforma: solo el rol). */
  protected readonly contextLabel = computed(() => userContextLabel(this.user(), this.auth.company()));
  /** Grupos del menú que corresponden al rol (la API sigue siendo la que decide). */
  protected readonly groups = computed(() => navGroupsForRole(NAV_GROUPS, this.user()?.role));

  constructor() {
    // Refuerzo por si el warm del restore aún no corrió (p. ej. navegación interna).
    const user = this.auth.user();
    if (user && user.role !== PLATFORM_ROLE) {
      this.locationsApi.list().subscribe({ error: () => undefined });
      this.registersApi.list().subscribe({ error: () => undefined });
      this.locationsApi.userLocations(user.id).subscribe({ error: () => undefined });
      this.productsApi.catalogs().subscribe({ error: () => undefined });
      this.productsApi.list({ query: '', categoryId: null, isActive: null }).subscribe({ error: () => undefined });
      this.productsApi.list({ query: '', categoryId: null, isActive: true }).subscribe({ error: () => undefined });
    }
    if (user?.role === COMPANY_ADMIN_ROLE) this.dianBadge.start(inject(DestroyRef));
  }

  protected homePath(): string {
    return this.auth.homePath();
  }

  /** Móvil: el menú es un cajón superpuesto. */
  protected readonly drawerOpen = signal(false);
  /** Escritorio: el menú se reduce a solo íconos. */
  protected readonly collapsed = signal(false);
  /** Grupos desplegados (acordeón). Arrancan cerrados. */
  protected readonly expanded = signal<Set<string>>(new Set());
  /** Menú del usuario en la barra superior. */
  protected readonly userMenuOpen = signal(false);

  @HostListener('document:click')
  protected onDocumentClick(): void {
    if (this.userMenuOpen()) this.userMenuOpen.set(false);
  }

  /** Con teclado: Escape cierra el cajón del menú y el menú del usuario. */
  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    if (this.drawerOpen()) this.closeDrawer();
    if (this.userMenuOpen()) this.userMenuOpen.set(false);
  }

  protected toggleDrawer(): void {
    this.drawerOpen.update((v) => !v);
  }

  protected closeDrawer(): void {
    this.drawerOpen.set(false);
  }

  protected toggleCollapsed(): void {
    this.collapsed.update((v) => !v);
  }

  protected isExpanded(id: string): boolean {
    return this.expanded().has(id);
  }

  protected toggleUserMenu(event: Event): void {
    event.stopPropagation();
    this.userMenuOpen.update((open) => !open);
  }

  protected keepUserMenu(event: Event): void {
    event.stopPropagation();
  }

  protected goTo(path: string): void {
    this.userMenuOpen.set(false);
    void this.router.navigateByUrl(path);
  }

  protected logout(): void {
    this.userMenuOpen.set(false);
    this.auth.logout();
    void this.router.navigateByUrl('/login');
  }

  /** Título de bloque solo en el primer ítem de cada sección visible. */
  protected sectionHeading(group: NavGroup): string | null {
    const groups = this.groups();
    const index = groups.findIndex((item) => item.id === group.id);
    if (!group.section || (index > 0 && groups[index - 1].section === group.section)) return null;
    return group.section;
  }

  protected toggleGroup(id: string): void {
    this.expanded.update((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }
}
