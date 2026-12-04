import { Component } from '@angular/core';
import { PageHeader } from '@shared/ui/page-header/page-header';
import { MovementsPanel } from './pages/movements-panel';

/** Libro de caja de Astra: lo que compramos (dominio, publicidad…) y lo que entra. */
@Component({
  selector: 'app-ledger-page',
  imports: [PageHeader, MovementsPanel],
  templateUrl: './ledger-page.html',
})
export class LedgerPage {}
