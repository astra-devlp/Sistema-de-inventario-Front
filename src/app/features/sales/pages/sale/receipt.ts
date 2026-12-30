import { DatePipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { formatCop } from '@core/money/money';
import { formatQuantity } from '../../../stock/quantity';
import { PaymentMethod, addMoney } from '../../sale-math';
import { DianDocument, isTrialDocument } from '../../dian-documents';
import { qrPath } from '../../qr-path';
import { Sale, SaleLine } from '../../sale.model';

export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  efectivo: 'Efectivo',
  tarjeta: 'Tarjeta',
  transferencia: 'Transferencia',
  credito: 'Crédito',
};

const DOCUMENT_LABELS: Record<string, string> = { comprobante_interno: 'Comprobante interno' };

/**
 * Comprobante de la venta, pensado para papel térmico de 80 mm (ver `styles/receipt.css`). Todo sale de la respuesta
 * del back; el encabezado tolera un `issuer` nulo o con campos nulos (recibos anteriores a la copia de datos).
 */
@Component({
  selector: 'app-receipt',
  imports: [DatePipe],
  templateUrl: './receipt.html',
})
export class Receipt {
  readonly sale = input.required<Sale>();
  /** Factura electrónica de la venta, si ya se emitió. En modo prueba se marca como no válida. */
  readonly invoice = input<DianDocument | null>(null);

  protected readonly formatCop = formatCop;
  protected readonly formatQuantity = formatQuantity;
  protected readonly paymentLabels = PAYMENT_LABELS;
  /** Colombia no tiene horario de verano: -05:00 todo el año. */
  protected readonly bogota = '-0500';

  protected readonly documentLabel = computed(() => DOCUMENT_LABELS[this.sale().document_type] ?? 'Comprobante interno');
  protected readonly issuer = computed(() => this.sale().issuer);
  protected readonly invoiceQr = computed(() => qrPath(this.invoice()?.qr_url ?? ''));
  protected readonly issuerName = computed(() => this.issuer()?.legal_name || this.issuer()?.name || null);
  protected readonly issuerPlace = computed(() => [this.issuer()?.address, this.issuer()?.city].filter(Boolean).join(' · '));
  /** Con redondeo del efectivo: la línea «Redondeo» y el efectivo cobrado (pago en efectivo + redondeo). */
  protected readonly cashRounding = computed(() => {
    const rounding = this.sale().cash_rounding;
    const cash = this.sale().payments.find((p) => p.method === 'efectivo');
    if (!rounding || !/[1-9]/.test(rounding) || !cash) return null;
    return { rounding, charged: addMoney(cash.amount, rounding) };
  });
  protected readonly hasSaleDiscount = computed(() => Number(this.sale().discount_total ?? 0) > 0);
  protected readonly trialInvoice = computed(() => {
    const invoice = this.invoice();
    return invoice !== null && isTrialDocument(invoice);
  });
  protected readonly voided = computed(() => this.sale().status === 'anulada' || this.sale().voided_at !== null);

  /** El renglón tuvo un descuento u obsequio (los recibos anteriores no traen el campo). */
  protected hasDiscount(line: SaleLine): boolean {
    return Number(line.discount_amount ?? 0) > 0;
  }
}
