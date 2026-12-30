import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { COMPANY_OPERATOR_ROLES } from '@core/auth/auth.model';
import { AuthService, httpErrorMessage } from '@core/auth/auth.service';
import type { CashRounding } from '@core/company/company.model';
import { CompanyService } from '@core/company/company.service';
import { CatalogApi } from '@features/products/catalog.api';
import type { Tax } from '@features/products/catalog.model';
import { Icon } from '@shared/ui/icon/icon';
import {
  DianApi,
  TAX_RESPONSIBILITIES,
  guidError,
  healthSummary,
  pinError,
  toggleResponsibility,
  EMPTY_RESOLUTION,
  issuerError,
  issuerFromConfig,
  issuerPayload,
  resolutionFromConfig,
  resolutionPayload,
  type DianConfig,
  type DianIssuerForm,
  type DianResolutionForm,
} from './dian.api';
import {
  DEFAULT_DEVICES,
  type DeviceId,
  type DeviceRow,
  type DeviceState,
  type DevicesConfig,
  type PanelId,
  type TicketTemplate,
  readDevices,
  readSettings,
  readTicket,
  writeDevices,
  writeSettings,
  writeTicket,
} from './settings.model';

@Component({
  selector: 'app-settings-page',
  imports: [FormsModule, RouterLink, Icon],
  templateUrl: './settings-page.html',
})
export class SettingsPage {
  private readonly auth = inject(AuthService);
  private readonly catalog = inject(CatalogApi);
  private readonly companyApi = inject(CompanyService);
  private readonly dianApi = inject(DianApi);
  private readonly current = readSettings();
  private serverDian: DianConfig | null = null;
  protected readonly taxResponsibilities = TAX_RESPONSIBILITIES;
  /** Si el servidor ya tiene el PIN y la clave técnica (nunca vuelven: el campo vacío los conserva). */
  protected readonly dianSecrets = signal({ pin: false, technicalKey: false });
  protected readonly dianResolution = signal<DianResolutionForm>({ ...EMPTY_RESOLUTION });
  /** `null` mientras el back no entregue los datos del emisor. */
  protected readonly dianIssuer = signal<DianIssuerForm | null>(null);
  protected readonly dianNumbering = signal<{
    next: string | null;
    remaining: number | null;
    daysLeft: number | null;
    warning: string | null;
  } | null>(null);

  protected readonly user = this.auth.user;
  /** Administrador de la empresa: edita la plantilla y los datos de la empresa (en Mi cuenta). */
  protected readonly isCompanyAdmin = computed(() => this.auth.isCompanyAdmin());
  /** Supervisor y Cajero solo ven la plantilla; los datos de la empresa los define el Administrador. */
  protected readonly isStaff = computed(() => this.auth.hasRole(...COMPANY_OPERATOR_ROLES));
  protected readonly canEditTicket = computed(() => this.auth.isCompanyAdmin());

  protected companyName = this.current.companyName;
  protected lowStockAlerts = this.current.lowStockAlerts;

  protected readonly devices = signal(readDevices());
  protected readonly ticket = signal(readTicket());
  protected readonly openPanel = signal<PanelId>(null);
  protected readonly showPreview = signal(false);
  protected readonly saved = signal<string | null>(null);
  protected readonly testMessage = signal<string | null>(null);

  protected readonly taxes = signal<Tax[]>([]);
  protected readonly defaultTaxId = signal<number | null>(this.auth.company()?.default_tax_id ?? null);
  protected readonly savingTax = signal(false);
  protected readonly taxMessage = signal<string | null>(null);
  protected readonly taxError = signal<string | null>(null);

  /** Caja de la empresa: vender sin stock y redondeo del efectivo (solo Administrador). */
  protected readonly allowNegativeStock = signal(this.auth.company()?.allow_negative_stock ?? false);
  protected readonly cashRounding = signal<CashRounding | null>(this.auth.company()?.cash_rounding ?? null);
  protected readonly savingTill = signal(false);
  protected readonly tillMessage = signal<string | null>(null);
  protected readonly tillError = signal<string | null>(null);

  protected onCashRounding(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.cashRounding.set(value === '50' ? 50 : value === '100' ? 100 : null);
    this.tillMessage.set(null);
  }

  protected saveTill(): void {
    if (this.savingTill()) return;
    this.savingTill.set(true);
    this.tillMessage.set(null);
    this.tillError.set(null);
    this.companyApi
      .update({ allow_negative_stock: this.allowNegativeStock(), cash_rounding: this.cashRounding() })
      .subscribe({
        next: (company) => {
          this.savingTill.set(false);
          this.auth.setCompany(company);
          this.allowNegativeStock.set(company.allow_negative_stock ?? false);
          this.cashRounding.set(company.cash_rounding ?? null);
          this.tillMessage.set('Opciones de la caja guardadas.');
        },
        error: (err: unknown) => {
          this.savingTill.set(false);
          this.tillError.set(httpErrorMessage(err, 'No se pudieron guardar las opciones de la caja'));
        },
      });
  }

  protected taxLabel(tax: Tax): string {
    return `${tax.name} (${tax.is_exempt ? 'exento' : `${Number(tax.rate)}%`})`;
  }

  protected onDefaultTax(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.defaultTaxId.set(value ? Number(value) : null);
    this.taxMessage.set(null);
    this.taxError.set(null);
  }

  protected saveDefaultTax(): void {
    const taxId = this.defaultTaxId();
    if (taxId === null || this.savingTax()) return;
    this.savingTax.set(true);
    this.taxMessage.set(null);
    this.taxError.set(null);
    this.companyApi.setDefaultTax(taxId).subscribe({
      next: (company) => {
        this.savingTax.set(false);
        this.auth.setCompany(company);
        this.defaultTaxId.set(company.default_tax_id);
        this.taxMessage.set('IVA por defecto actualizado.');
      },
      error: (err: unknown) => {
        this.savingTax.set(false);
        this.taxError.set(httpErrorMessage(err, 'No se pudo cambiar el IVA por defecto'));
      },
    });
  }

  protected readonly connectedCount = computed(
    () => this.rows.filter((row) => this.devices()[row.id].connected).length,
  );

  protected readonly business = computed(() => {
    const c = this.auth.company();
    return {
      name: (c?.name ?? '').trim() || '—',
      nit: (c?.tax_id ?? '').trim() || '—',
      phone: (c?.phone ?? '').trim() || '—',
      address: (c?.address ?? '').trim() || '—',
      city: (c?.city ?? '').trim() || '—',
    };
  });

  protected readonly rows: DeviceRow[] = [
    {
      id: 'barcode',
      title: 'Lector de código de barras',
      detail: 'USB-HID',
      icon: 'barcode',
      panel: null,
    },
    {
      id: 'scale',
      title: 'Balanza digital',
      detail: 'Puerto serie',
      icon: 'ruler',
      panel: null,
    },
    {
      id: 'printer',
      title: 'Impresora de tickets',
      detail: 'Red / TCP',
      icon: 'printer',
      panel: 'printer',
    },
    {
      id: 'dian',
      title: 'DIAN (servidor · Dian-Facturacion)',
      detail: 'API REST interna',
      icon: 'shield',
      panel: 'dian',
    },
  ];

  constructor() {
    // Datos al día de la empresa para la vista previa del ticket.
    this.auth.refreshPlan().subscribe();
    // El IVA es global y solo se lee; lo único que elige la empresa es cuál es el suyo por defecto.
    if (this.auth.isCompanyAdmin()) {
      this.catalog.taxes().subscribe({
        next: (taxes) => this.taxes.set(taxes),
        error: (err: unknown) => this.taxError.set(httpErrorMessage(err, 'No se pudieron cargar las tarifas de IVA')),
      });
      this.dianApi.getConfig().subscribe({
        next: (cfg) => this.applyServerDian(cfg),
        error: () => {
          /* sin migración / servicio: se mantiene el borrador local */
        },
      });
    }
  }

  private applyServerDian(cfg: DianConfig): void {
    this.serverDian = cfg;
    this.dianResolution.set(resolutionFromConfig(cfg));
    this.dianIssuer.set(issuerFromConfig(cfg));
    this.dianSecrets.set({ pin: !!cfg.software_pin_configured, technicalKey: !!cfg.technical_key_configured });
    this.dianNumbering.set({
      next: cfg.next_invoice_number ?? null,
      remaining: cfg.remaining_invoice_numbers ?? null,
      daysLeft: cfg.resolution_days_left ?? null,
      warning: cfg.numbering_warning ?? null,
    });
    this.devices.update((current) => ({
      ...current,
      dian: {
        ...current.dian,
        connected: cfg.enabled && !!cfg.service_url_configured,
        nit: cfg.nit ?? '',
        softwareId: cfg.software_id ?? '',
        // El PIN no vuelve del servidor; el campo vacío lo conserva.
        softwarePin: '',
        environment: cfg.environment,
      },
    }));
  }

  protected device(id: DeviceId): DeviceState {
    return this.devices()[id];
  }

  protected statusLabel(id: DeviceId): string {
    return this.device(id).connected ? 'Conectado' : 'Desconectado';
  }

  protected toggleConnect(id: DeviceId): void {
    this.devices.update((current) => ({
      ...current,
      [id]: { ...current[id], connected: !current[id].connected },
    }));
    this.persistDevices();
    this.flash(
      this.device(id).connected
        ? `${this.rowTitle(id)} conectado en este equipo.`
        : `${this.rowTitle(id)} desconectado.`,
    );
  }

  protected configure(panel: PanelId): void {
    this.openPanel.update((current) => (panel != null && current === panel ? null : panel));
    this.testMessage.set(null);
    this.showPreview.set(false);
    if (panel) {
      queueMicrotask(() => {
        const el = document.getElementById(`cfg-${panel}-panel`);
        if (!el) return;
        // Solo hace scroll si el panel no cabe en la vista.
        const rect = el.getBoundingClientRect();
        const viewH = window.innerHeight || document.documentElement.clientHeight;
        if (rect.bottom > viewH - 16 || rect.top < 72) {
          el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      });
    }
  }

  protected patchPrinter(partial: Partial<DevicesConfig['printer']>): void {
    this.devices.update((current) => ({
      ...current,
      printer: { ...current.printer, ...partial },
    }));
  }

  protected patchTicket(partial: Partial<TicketTemplate>): void {
    if (!this.canEditTicket()) return;
    this.ticket.update((current) => ({ ...current, ...partial }));
  }

  protected patchResolution(partial: Partial<DianResolutionForm>): void {
    this.dianResolution.update((current) => ({ ...current, ...partial }));
  }

  protected patchIssuer(partial: Partial<DianIssuerForm>): void {
    this.dianIssuer.update((current) => (current ? { ...current, ...partial } : current));
  }

  protected toggleResponsibility(code: string): void {
    this.dianIssuer.update((current) =>
      current?.taxResponsibilities ? { ...current, taxResponsibilities: toggleResponsibility(current.taxResponsibilities, code) } : current,
    );
  }

  protected patchDian(partial: Partial<DevicesConfig['dian']>): void {
    this.devices.update((current) => ({
      ...current,
      dian: { ...current.dian, ...partial },
    }));
  }

  protected saveGeneral(): void {
    writeSettings({
      companyName: this.companyName.trim() || 'Mi negocio',
      lowStockAlerts: this.lowStockAlerts,
    });
    this.flash('Preferencias generales guardadas en este dispositivo.');
  }

  protected saveTicketTemplate(): void {
    if (!this.canEditTicket()) return;
    const printer = this.devices().printer;
    this.devices.update((current) => ({
      ...current,
      printer: {
        ...printer,
        endpoint: printer.endpoint.trim() || DEFAULT_DEVICES.printer.endpoint,
        tcpPort: printer.tcpPort.trim() || '9100',
      },
    }));
    this.persistDevices();
    writeTicket(this.ticket());
    this.flash('Plantilla de ticket guardada.');
  }

  protected togglePreview(): void {
    this.showPreview.update((v) => !v);
  }

  protected printTest(): void {
    const printer = this.devices().printer;
    if (!printer.connected) {
      this.testMessage.set('Conecta la impresora antes de imprimir una prueba.');
      return;
    }
    this.testMessage.set(
      `Prueba enviada a ${printer.endpoint}:${printer.tcpPort} (${printer.paperWidth}).`,
    );
  }

  protected saveDian(): void {
    if (!this.auth.isCompanyAdmin()) {
      this.flash('Solo el Administrador guarda la configuración DIAN en el servidor.');
      return;
    }
    const issuer = this.dianIssuer();
    const dian = this.devices().dian;
    const invalid =
      (issuer && issuerError(issuer)) ||
      guidError('El Software ID', dian.softwareId) ||
      guidError('El TestSetId', this.dianResolution().testSetId) ||
      pinError(dian.softwarePin);
    if (invalid) {
      this.flash(invalid);
      return;
    }
    const payload = {
      enabled: dian.connected,
      environment: dian.environment,
      nit: dian.nit.trim() || null,
      dv: this.serverDian?.dv ?? null,
      software_id: dian.softwareId.trim() || null,
      software_pin: dian.softwarePin.trim() || null,
      ...resolutionPayload(this.dianResolution()),
      ...issuerPayload(issuer, this.serverDian),
    };
    this.dianApi.saveConfig(payload).subscribe({
      next: (cfg) => {
        this.applyServerDian(cfg);
        this.persistDevices();
        if (!cfg.service_url_configured) {
          this.flash('Config DIAN guardada. Falta DIAN_SERVICE_URL en el servidor para conectar con la DIAN.');
          return;
        }
        // Probar la conexión al guardar: así se sabe enseguida si el servicio responde y qué le falta.
        this.flash('Config DIAN guardada. Probando la conexión…');
        this.dianApi.health().subscribe({
          next: (body) => this.flash(`Config DIAN guardada. ${healthSummary(body)}`),
          error: (err: unknown) => this.flash(httpErrorMessage(err, 'Config DIAN guardada, pero el servicio de facturación no respondió')),
        });
      },
      error: (err: unknown) => {
        this.flash(httpErrorMessage(err, 'No se pudo guardar DIAN en el servidor'));
      },
    });
  }

  private persistDevices(): void {
    writeDevices(this.devices());
  }

  private flash(message: string): void {
    this.saved.set(message);
  }

  private rowTitle(id: DeviceId): string {
    return this.rows.find((row) => row.id === id)?.title ?? id;
  }
}
