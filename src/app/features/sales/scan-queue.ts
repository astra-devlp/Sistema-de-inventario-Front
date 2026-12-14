import { Observable } from 'rxjs';

export type ScanResult<T> = { ok: true; value: T } | { ok: false; error: unknown };

/**
 * Códigos escaneados en la caja, consultados uno a la vez y en el orden en que llegaron.
 *
 * El lector teclea el código y Enter mucho más rápido de lo que responde la red: un código que llega mientras otro
 * espera respuesta se guarda en la cola, nunca se descarta. Así el cliente no se lleva un producto sin pagar.
 */
export class ScanQueue<T> {
  private readonly pending: string[] = [];
  private inFlight = false;

  constructor(
    private readonly lookup: (code: string) => Observable<T>,
    private readonly handle: (code: string, result: ScanResult<T>) => void,
    private readonly idle: () => void,
  ) {}

  /** Hay un código consultándose o esperando turno. */
  get busy(): boolean {
    return this.inFlight;
  }

  push(code: string): void {
    this.pending.push(code);
    if (!this.inFlight) this.next();
  }

  private next(): void {
    const code = this.pending.shift();
    if (code === undefined) {
      this.inFlight = false;
      this.idle();
      return;
    }
    this.inFlight = true;
    let answered = false;
    const finish = (result: ScanResult<T>) => {
      if (answered) return;
      answered = true;
      this.handle(code, result);
      this.next();
    };
    this.lookup(code).subscribe({
      next: (value) => finish({ ok: true, value }),
      error: (error: unknown) => finish({ ok: false, error }),
      complete: () => finish({ ok: false, error: new Error('La búsqueda terminó sin respuesta') }),
    });
  }
}
