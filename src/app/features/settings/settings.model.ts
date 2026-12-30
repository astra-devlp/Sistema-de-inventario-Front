import type { IconName } from '@shared/ui/icon/icon';

export const SETTINGS_KEY = 'inventario.settings';
export const DEVICES_KEY = 'inventario.devices';
export const TICKET_KEY = 'inventario.ticketTemplate';

export type DeviceId = 'barcode' | 'scale' | 'printer' | 'dian';
export type PanelId = 'printer' | 'dian' | null;
export type PaperWidth = '58mm' | '80mm';
export type DianEnv = 'habilitacion' | 'produccion';
export type TicketFont = 'small' | 'normal' | 'large';

export interface AppSettings {
  companyName: string;
  lowStockAlerts: boolean;
}

export interface DeviceState {
  connected: boolean;
  endpoint: string;
}

export interface DevicesConfig {
  barcode: DeviceState;
  scale: DeviceState;
  printer: DeviceState & { tcpPort: string; paperWidth: PaperWidth };
  dian: DeviceState & {
    nit: string;
    softwareId: string;
    softwarePin: string;
    environment: DianEnv;
  };
}

export interface TicketTemplate {
  headerExtra: string;
  footer: string;
  fontSize: TicketFont;
  showDateTime: boolean;
  showCustomer: boolean;
  showPaymentMethod: boolean;
  showChange: boolean;
  showReprintLabel: boolean;
}

export interface DeviceRow {
  id: DeviceId;
  title: string;
  detail: string;
  icon: IconName;
  panel: PanelId;
}

export const DEFAULT_DEVICES: DevicesConfig = {
  barcode: { connected: false, endpoint: 'USB-HID' },
  scale: { connected: false, endpoint: 'COM3' },
  printer: {
    connected: false,
    endpoint: '192.168.1.50',
    tcpPort: '9100',
    paperWidth: '80mm',
  },
  dian: {
    connected: false,
    endpoint: 'API REST',
    nit: '',
    softwareId: '',
    softwarePin: '',
    environment: 'habilitacion',
  },
};

export const DEFAULT_TICKET: TicketTemplate = {
  headerExtra: '',
  footer: '¡Gracias por su compra!',
  fontSize: 'normal',
  showDateTime: true,
  showCustomer: true,
  showPaymentMethod: true,
  showChange: true,
  showReprintLabel: true,
};

export function readSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { companyName: 'Mi negocio', lowStockAlerts: true };
    return { companyName: 'Mi negocio', lowStockAlerts: true, ...JSON.parse(raw) };
  } catch {
    return { companyName: 'Mi negocio', lowStockAlerts: true };
  }
}

export function writeSettings(settings: AppSettings): void {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function readDevices(): DevicesConfig {
  try {
    const raw = localStorage.getItem(DEVICES_KEY);
    if (!raw) return structuredClone(DEFAULT_DEVICES);
    const parsed = JSON.parse(raw) as Partial<DevicesConfig>;
    const base = structuredClone(DEFAULT_DEVICES);
    return {
      barcode: { ...base.barcode, ...parsed.barcode },
      scale: { ...base.scale, ...parsed.scale },
      printer: { ...base.printer, ...parsed.printer },
      dian: { ...base.dian, ...parsed.dian, softwarePin: '' },
    };
  } catch {
    return structuredClone(DEFAULT_DEVICES);
  }
}

export function writeDevices(devices: DevicesConfig): void {
  // El PIN del software es un secreto: vive en el servidor, nunca en el navegador.
  localStorage.setItem(DEVICES_KEY, JSON.stringify({ ...devices, dian: { ...devices.dian, softwarePin: '' } }));
}

export function readTicket(): TicketTemplate {
  try {
    const raw = localStorage.getItem(TICKET_KEY);
    if (!raw) return { ...DEFAULT_TICKET };
    return { ...DEFAULT_TICKET, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_TICKET };
  }
}

export function writeTicket(ticket: TicketTemplate): void {
  localStorage.setItem(TICKET_KEY, JSON.stringify(ticket));
}
