import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PageHeader } from '@shared/ui/page-header/page-header';
import {
  ImportRowError,
  fileTooLarge,
  importErrorMessage,
  importRowErrors,
  importTemplate,
} from '../../product-import';
import { ProductsApi } from '../../products.api';

/**
 * Importar productos (Administrador, Supervisor y Bodega): primero se valida el archivo en el Back (`dry_run`) y
 * solo si no tiene errores se importa de verdad. Todo o nada: si una fila falla, no se crea ninguna.
 */
@Component({
  selector: 'app-import-page',
  imports: [PageHeader, RouterLink],
  templateUrl: './import-page.html',
})
export class ImportPage {
  private readonly api = inject(ProductsApi);

  protected readonly file = signal<File | null>(null);
  protected readonly checking = signal(false);
  protected readonly importing = signal(false);
  protected readonly ready = signal<number | null>(null);
  protected readonly created = signal<number | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly rowErrors = signal<ImportRowError[]>([]);

  protected onFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    input.value = '';
    this.reset();
    if (!file) return;
    this.file.set(file);
    const tooLarge = fileTooLarge(file.size);
    if (tooLarge) {
      this.error.set(tooLarge);
      return;
    }
    this.checking.set(true);
    this.api.importFile(file, true).subscribe({
      next: (result) => {
        this.checking.set(false);
        this.ready.set(result.valid);
      },
      error: (err: unknown) => {
        this.checking.set(false);
        this.fail(err);
      },
    });
  }

  protected confirm(): void {
    const file = this.file();
    if (!file || this.importing()) return;
    this.importing.set(true);
    this.error.set(null);
    this.api.importFile(file, false).subscribe({
      next: (result) => {
        this.importing.set(false);
        this.ready.set(null);
        this.created.set(result.created);
        this.file.set(null);
      },
      error: (err: unknown) => {
        this.importing.set(false);
        this.ready.set(null);
        this.fail(err);
      },
    });
  }

  protected downloadTemplate(): void {
    const blob = new Blob([importTemplate()], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'plantilla-productos.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  private fail(err: unknown): void {
    this.rowErrors.set(importRowErrors(err));
    this.error.set(importErrorMessage(err));
  }

  private reset(): void {
    this.file.set(null);
    this.ready.set(null);
    this.created.set(null);
    this.error.set(null);
    this.rowErrors.set([]);
  }
}
