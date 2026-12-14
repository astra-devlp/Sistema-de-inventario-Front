import { describe, expect, it } from 'vitest';
import { Subject, throwError } from 'rxjs';
import { ScanQueue, ScanResult } from './scan-queue';

/** Un lector que escanea más rápido de lo que responde la red: cada código queda esperando su propia respuesta. */
function setup() {
  const inFlight = new Map<string, Subject<string>>();
  const handled: Array<[string, ScanResult<string>]> = [];
  let idle = 0;
  const queue = new ScanQueue<string>(
    (code) => {
      const response = new Subject<string>();
      inFlight.set(code, response);
      return response;
    },
    (code, result) => handled.push([code, result]),
    () => idle++,
  );
  const answer = (code: string) => {
    inFlight.get(code)!.next(`producto ${code}`);
    inFlight.get(code)!.complete();
  };
  return { queue, inFlight, handled, answer, idle: () => idle };
}

describe('ScanQueue', () => {
  it('un segundo escaneo mientras el primero espera la red no se pierde y se procesa después, en orden', () => {
    const { queue, inFlight, handled, answer } = setup();
    queue.push('111');
    queue.push('222');
    expect([...inFlight.keys()]).toEqual(['111']);
    expect(queue.busy).toBe(true);

    answer('111');
    expect([...inFlight.keys()]).toEqual(['111', '222']);
    answer('222');

    expect(handled).toEqual([
      ['111', { ok: true, value: 'producto 111' }],
      ['222', { ok: true, value: 'producto 222' }],
    ]);
  });

  it('avisa cuando ya no queda nada por consultar', () => {
    const { queue, answer, idle } = setup();
    queue.push('111');
    queue.push('222');
    answer('111');
    expect(idle()).toBe(0);
    answer('222');
    expect(idle()).toBe(1);
    expect(queue.busy).toBe(false);
  });

  it('un error en un código no detiene los siguientes', () => {
    const handled: Array<[string, ScanResult<string>]> = [];
    const error = new Error('sin red');
    const queue = new ScanQueue<string>(
      (code) => (code === 'malo' ? throwError(() => error) : new Subject<string>()),
      (code, result) => handled.push([code, result]),
      () => undefined,
    );
    queue.push('malo');
    expect(handled).toEqual([['malo', { ok: false, error }]]);
    expect(queue.busy).toBe(false);
  });

  it('una respuesta que termina sin traer nada cuenta como error y la cola sigue', () => {
    const handled: string[] = [];
    const queue = new ScanQueue<string>(
      () => {
        const s = new Subject<string>();
        queueMicrotask(() => s.complete());
        return s;
      },
      (code, result) => handled.push(`${code}:${result.ok}`),
      () => undefined,
    );
    queue.push('a');
    return Promise.resolve().then(() => expect(handled).toEqual(['a:false']));
  });
});
