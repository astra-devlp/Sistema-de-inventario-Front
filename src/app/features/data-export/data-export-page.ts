import { Component, computed, inject, signal } from '@angular/core';
import { httpErrorMessage } from '@core/auth/auth.service';
import { bogotaToday } from '@features/reports/daily-report';
import { PageHeader } from '@shared/ui/page-header/page-header';
import {
  ALL_FOLDERS,
  FOLDERS,
  FolderContent,
  FolderKey,
  recordsLabel,
  selectionSummary,
  toggleFolder,
} from './data-export';
import { DataExportApi } from './data-export.api';

/** Copia descargable de los datos de la empresa (respaldo propio y Habeas Data). */
@Component({
  selector: 'app-data-export-page',
  imports: [PageHeader],
  templateUrl: './data-export-page.html',
})
export class DataExportPage {
  private readonly api = inject(DataExportApi);

  protected readonly folders = FOLDERS;
  protected readonly selected = signal<FolderKey[]>(ALL_FOLDERS);
  protected readonly contents = signal<FolderContent[]>([]);
  protected readonly downloading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly done = signal<string | null>(null);

  protected readonly summary = computed(() => selectionSummary(this.selected(), this.contents()));
  private readonly labels = computed(
    () => new Map(this.contents().map((item) => [item.key, recordsLabel(item.rows)])),
  );

  constructor() {
    this.api.contents().subscribe({
      next: (contents) => this.contents.set(contents),
      error: (err: unknown) => this.error.set(httpErrorMessage(err, 'No se pudo consultar qué hay para exportar')),
    });
  }

  protected rowsOf(key: FolderKey): string {
    return this.labels().get(key) ?? '';
  }

  protected toggle(key: FolderKey): void {
    this.selected.update((selected) => toggleFolder(selected, key));
    this.done.set(null);
  }

  protected download(): void {
    this.downloading.set(true);
    this.error.set(null);
    this.done.set(null);
    this.api.download(this.selected()).subscribe({
      next: (file) => {
        this.downloading.set(false);
        const name = `datos-${bogotaToday()}.zip`;
        const link = document.createElement('a');
        link.href = URL.createObjectURL(file);
        link.download = name;
        link.click();
        URL.revokeObjectURL(link.href);
        this.done.set(`Se descargó ${name}. Guárdalo en un lugar seguro.`);
      },
      error: (err: unknown) => {
        this.downloading.set(false);
        this.error.set(httpErrorMessage(err, 'No se pudo preparar la descarga'));
      },
    });
  }
}
