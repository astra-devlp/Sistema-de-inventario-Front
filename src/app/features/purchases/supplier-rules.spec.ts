import { checkSupplierPayment, paymentMethodLabel, supplierChanges, supplierForm, supplierPayload } from './supplier-rules';

const saved = { id: 1, name: 'Distribuidora', phone: '3001234567', tax_id: '900123456', email: null, address: null, payment_term_days: 30 };

describe('proveedores y cuentas por pagar', () => {
  it('valida la ficha: nombre, correo y plazo de 0 a 365', () => {
    const ok = supplierPayload({ ...supplierForm(saved), email: ' compras@dist.co ' });
    expect(ok).toEqual({
      ok: true,
      payload: { name: 'Distribuidora', phone: '3001234567', tax_id: '900123456', email: 'compras@dist.co', address: null, payment_term_days: 30 },
    });
    expect(supplierPayload({ ...supplierForm(saved), name: ' ' }).ok).toBe(false);
    expect(supplierPayload({ ...supplierForm(saved), email: 'malo' }).ok).toBe(false);
    expect(supplierPayload({ ...supplierForm(saved), payment_term_days: '366' }).ok).toBe(false);
    expect(supplierPayload({ ...supplierForm(saved), payment_term_days: '1.5' }).ok).toBe(false);
  });

  it('el PATCH lleva solo lo que cambió', () => {
    const result = supplierPayload({ ...supplierForm(saved), payment_term_days: '0', address: 'Calle 1' });
    if (!result.ok) throw new Error(result.error);
    expect(supplierChanges(saved, result.payload)).toEqual({ payment_term_days: 0, address: 'Calle 1' });
    const same = supplierPayload(supplierForm(saved));
    if (!same.ok) throw new Error(same.error);
    expect(supplierChanges(saved, same.payload)).toEqual({});
  });

  it('el pago es mayor que cero y su fecha no es futura', () => {
    expect(checkSupplierPayment('150000', '', '2026-12-30')).toEqual({ ok: true, amount: '150000.00' });
    expect(checkSupplierPayment('0', '', '2026-12-30').ok).toBe(false);
    expect(checkSupplierPayment('100', '2026-12-31', '2026-12-30')).toEqual({ ok: false, error: 'La fecha del pago no puede ser futura' });
    expect(paymentMethodLabel('cheque')).toBe('Cheque');
  });
});
