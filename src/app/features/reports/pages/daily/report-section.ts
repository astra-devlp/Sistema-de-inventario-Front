import { Component, input } from '@angular/core';
import { formatCop } from '@core/money/money';
import { ReportSection } from '../../daily-report.model';
import { COLLECTIONS_NOTE, DISCOUNTS_NOTE, METHODS, METHOD_LABELS, taxLabel } from '../../daily-report';

/** Ventas, anulaciones, devoluciones, neto, abonos, IVA por tarifa y descuentos de un grupo (la sede, una caja o un turno). */
@Component({
  selector: 'app-report-section',
  templateUrl: './report-section.html',
})
export class ReportSectionTable {
  readonly section = input.required<ReportSection>();
  readonly caption = input('');

  protected readonly formatCop = formatCop;
  protected readonly methods = METHODS;
  protected readonly labels = METHOD_LABELS;
  protected readonly taxLabel = taxLabel;
  protected readonly collectionsNote = COLLECTIONS_NOTE;
  protected readonly discountsNote = DISCOUNTS_NOTE;
}
