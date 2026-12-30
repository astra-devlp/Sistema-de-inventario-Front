import { IdempotencyKeys, newIdempotencyKey, requestFingerprint } from './idempotency';
import { SaleCreatePayload } from './sale.model';

type Body = Omit<SaleCreatePayload, 'idempotency_key'>;

const base: Body = {
  items: [
    { product_id: 1, quantity: '2' },
    { product_id: 2, quantity: '0.5' },
  ],
  payments: [
    { method: 'tarjeta', amount: '100', reference: 'AP-1' },
    { method: 'efectivo', amount: '50' },
  ],
  customer_id: null,
};

function counter() {
  let n = 0;
  return () => `clave-${++n}`;
}

describe('requestFingerprint (misma normalización que el back)', () => {
  it('ignora ceros de más y el orden de los pagos', () => {
    const same: Body = {
      items: [
        { product_id: 1, quantity: '2.000' },
        { product_id: 2, quantity: '0.50' },
      ],
      payments: [
        { method: 'efectivo', amount: '50.00' },
        { method: 'tarjeta', amount: '100.0', reference: 'AP-1' },
      ],
      customer_id: null,
    };
    expect(requestFingerprint(same)).toBe(requestFingerprint(base));
  });

  it.each<[string, Body]>([
    ['otra cantidad', { ...base, items: [{ product_id: 1, quantity: '3' }, base.items[1]] }],
    ['otro orden de renglones', { ...base, items: [base.items[1], base.items[0]] }],
    ['un renglón menos', { ...base, items: [base.items[0]] }],
    ['otro monto', { ...base, payments: [base.payments[0], { method: 'efectivo', amount: '60' }] }],
    ['otro medio', { ...base, payments: [{ method: 'transferencia', amount: '100', reference: 'AP-1' }, base.payments[1]] }],
    ['otra referencia', { ...base, payments: [{ method: 'tarjeta', amount: '100', reference: 'AP-2' }, base.payments[1]] }],
    ['otro cliente', { ...base, customer_id: 7 }],
    [
      'otro IMEI',
      {
        ...base,
        items: [{ product_id: 1, quantity: '2', imei: '111' }, base.items[1]],
      },
    ],
  ])('cambia con %s', (_name, other) => {
    expect(requestFingerprint(other)).not.toBe(requestFingerprint(base));
  });

  it('el IMEI vacío no cambia la huella (igual que el back)', () => {
    const withEmpty = {
      ...base,
      items: [
        { product_id: 1, quantity: '2', imei: '  ' },
        base.items[1],
      ],
    };
    expect(requestFingerprint(withEmpty)).toBe(requestFingerprint(base));
  });
});

describe('requestFingerprint con presentación y descuentos', () => {
  const withExtras = (extra: Record<string, unknown>): Body => ({ ...base, items: [{ product_id: 1, quantity: '2', ...extra }, base.items[1]] });

  it('sin presentación ni descuento no cambia la huella de siempre', () => {
    expect(requestFingerprint(withExtras({}))).toBe(requestFingerprint(base));
  });

  it('presentación, descuento y obsequio cambian la huella', () => {
    const plain = requestFingerprint(base);
    expect(requestFingerprint(withExtras({ presentation_id: 7 }))).not.toBe(plain);
    expect(requestFingerprint(withExtras({ discount_percent: '10' }))).not.toBe(plain);
    expect(requestFingerprint(withExtras({ gift: true }))).not.toBe(plain);
    expect(requestFingerprint(withExtras({ discount_percent: '10' }))).not.toBe(requestFingerprint(withExtras({ discount_amount: '10' })));
  });

  it('el descuento se normaliza como dinero', () => {
    expect(requestFingerprint(withExtras({ discount_percent: '10' }))).toBe(requestFingerprint(withExtras({ discount_percent: '10.00' })));
  });
});

describe('IdempotencyKeys', () => {
  it('reutiliza la clave con un cuerpo idéntico (reintento tras fallo de red o 5xx)', () => {
    const keys = new IdempotencyKeys(counter());
    const first = keys.keyFor(base);
    expect(keys.keyFor(base)).toBe(first);
    expect(keys.keyFor(structuredClone(base))).toBe(first);
  });

  it('reutiliza la clave aunque el mismo contenido se escriba distinto', () => {
    const keys = new IdempotencyKeys(counter());
    const first = keys.keyFor(base);
    const rewritten: Body = {
      ...base,
      items: [
        { product_id: 1, quantity: '2.000' },
        { product_id: 2, quantity: '0.500' },
      ],
    };
    expect(keys.keyFor(rewritten)).toBe(first);
  });

  it('genera una clave nueva si cambia el carrito o los pagos', () => {
    const keys = new IdempotencyKeys(counter());
    const first = keys.keyFor(base);
    const changedCart = keys.keyFor({ ...base, items: [{ product_id: 1, quantity: '3' }, base.items[1]] });
    expect(changedCart).not.toBe(first);
    const changedPayment = keys.keyFor({ ...base, payments: [{ method: 'efectivo', amount: '999' }] });
    expect(changedPayment).not.toBe(changedCart);
  });

  it('si el cuerpo vuelve a ser el de antes, la clave anterior ya no sirve: se pidió una nueva', () => {
    const keys = new IdempotencyKeys(counter());
    const first = keys.keyFor(base);
    keys.keyFor({ ...base, customer_id: 9 });
    expect(keys.keyFor(base)).not.toBe(first);
  });

  it('se renueva tras una venta confirmada, aunque el siguiente cuerpo sea idéntico', () => {
    const keys = new IdempotencyKeys(counter());
    const first = keys.keyFor(base);
    keys.renew();
    expect(keys.keyFor(base)).not.toBe(first);
  });
});

describe('newIdempotencyKey', () => {
  it('es un UUID válido para el back: 8 a 64 caracteres de letras, números, guion y guion bajo', () => {
    const key = newIdempotencyKey();
    expect(key).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
    expect(newIdempotencyKey()).not.toBe(key);
  });
});

describe('huella con precio abierto y tipo de tarjeta', () => {
  it('el precio digitado y el tipo de tarjeta cambian la huella; 5000 y 5000.00 son lo mismo', () => {
    const base = { items: [{ product_id: 1, quantity: '1' }], payments: [{ method: 'tarjeta' as const, amount: '5000' }], customer_id: null };
    const open = { ...base, items: [{ product_id: 1, quantity: '1', unit_price: '5000' }] };
    expect(requestFingerprint(open)).not.toBe(requestFingerprint(base));
    expect(requestFingerprint(open)).toBe(requestFingerprint({ ...base, items: [{ product_id: 1, quantity: '1', unit_price: '5000.00' }] }));
    expect(requestFingerprint({ ...base, payments: [{ method: 'tarjeta', amount: '5000', card_type: 'debito' }] })).not.toBe(
      requestFingerprint(base),
    );
  });
});

describe('huella con lista de precios', () => {
  it('solo cambia si la lista no es Detal', () => {
    const body = { items: [{ product_id: 1, quantity: '1' }], payments: [], customer_id: null };
    expect(requestFingerprint({ ...body, price_list: 'Detal' })).toBe(requestFingerprint(body));
    expect(requestFingerprint({ ...body, price_list: 'Mayorista' })).not.toBe(requestFingerprint(body));
  });
});
