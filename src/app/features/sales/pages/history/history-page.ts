import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { httpErrorMessage } from '@core/auth/auth.service';
import { formatCop } from '@core/money/money';
import { CashRegister, Location } from '@features/locations/location.model';
import { CashRegistersApi, LocationsApi } from '@features/locations/locations.api';
import { Icon } from '@shared/ui/icon/icon';
import { Modal } from '@shared/ui/modal/modal';
import { PageHeader } from '@shared/ui/page-header/page-header';
import { Sale, SaleSummary } from '../../sale.model';
import { SalesApi } from '../../sales.api';
import { ActivatedRoute } from '@angular/router';
import { DianDocument } from '../../dian-documents';
import { Receipt } from '../sale/receipt';
import { SaleDetail } from '../sale/sale-detail';

const PAGE = 50;

@Component({
  selector: 'app-history-page',
  imports: [DatePipe, PageHeader, Icon, Modal, Receipt, SaleDetail],
  templateUrl: './history-page.html',
})
export class HistoryPage {
  private readonly api = inject(SalesApi);
  private readonly locationsApi = inject(LocationsApi);
  private readonly registersApi = inject(CashRegistersApi);

  protected readonly formatCop = formatCop;
  protected readonly bogota = '-0500';
  protected readonly rows = signal<SaleSummary[]>([]);
  protected readonly total = signal(0);
  protected readonly offset = signal(0);
  protected readonly locations = signal<Location[]>([]);
  protected readonly registers = signal<CashRegister[]>([]);
  protected readonly locationId = signal<number | null>(null);
  protected readonly registerId = signal<number | null>(null);
  protected readonly receiptCode = signal('');
  protected readonly dateFrom = signal('');
  protected readonly dateTo = signal('');
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly reprint = signal<Sale | null>(null);
  protected readonly reprintError = signal<string | null>(null);
  protected readonly invoice = signal<DianDocument | null>(null);

  constructor() {
    // `?venta=<id>`: abre esa venta (lo usan las alertas de la facturación electrónica).
    const saleId = Number(inject(ActivatedRoute).snapshot.queryParamMap.get('venta'));
    if (Number.isInteger(saleId) && saleId > 0) this.openReceipt({ id: saleId });
    this.locationsApi.list().subscribe({ next: (locations) => this.locations.set(locations) });
    this.registersApi.list().subscribe({ next: (registers) => this.registers.set(registers) });
    this.load();
  }

  protected load(offset = 0): void {
    this.loading.set(true);
    this.error.set(null);
    this.offset.set(offset);
    this.api
      .history({
        locationId: this.locationId(),
        cashRegisterId: this.registerId(),
        receiptCode: this.receiptCode(),
        dateFrom: this.dateFrom(),
        dateTo: this.dateTo(),
        limit: PAGE,
        offset,
      })
      .subscribe({
        next: (page) => {
          this.rows.set(page.items);
          this.total.set(page.total);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.rows.set([]);
          this.loading.set(false);
          this.error.set(httpErrorMessage(err, 'No se pudo cargar el historial de ventas'));
        },
      });
  }

  protected onLocation(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.locationId.set(value ? Number(value) : null);
    this.load();
  }

  protected onRegister(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.registerId.set(value ? Number(value) : null);
    this.load();
  }

  protected onReceipt(event: Event): void {
    this.receiptCode.set((event.target as HTMLInputElement).value);
    this.load();
  }

  protected onDate(field: 'from' | 'to', event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    if (field === 'from') this.dateFrom.set(value);
    else this.dateTo.set(value);
    this.load();
  }

  protected previous(): void {
    this.load(Math.max(0, this.offset() - PAGE));
  }

  protected next(): void {
    this.load(this.offset() + PAGE);
  }

  protected openReceipt(row: Pick<SaleSummary, 'id'>): void {
    this.reprintError.set(null);
    this.invoice.set(null);
    this.api.getSale(row.id).subscribe({
      next: (sale) => this.reprint.set(sale),
      error: (err: unknown) => this.reprintError.set(httpErrorMessage(err, 'No se pudo abrir el recibo')),
    });
  }

  protected print(): void {
    window.print();
  }
}
