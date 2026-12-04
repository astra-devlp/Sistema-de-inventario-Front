import { DianDocument, canCreditNote, creditNotesOf, invoiceOf, isTrialDocument } from './dian-documents';

function doc(partial: Partial<DianDocument>): DianDocument {
  return {
    sale_id: 1,
    document_type: 'invoice',
    document_number: 'SETT1',
    track_id: 't',
    cufe: 'c',
    status: 'STUB_ACCEPTED',
    mode: 'stub',
    issue_date: '2026-12-03',
    payable: '23800.00',
    qr_url: null,
    created_at: null,
    dian_messages: [],
    ...partial,
  };
}

describe('documentos DIAN de una venta', () => {
  it('encuentra la factura y separa las notas crédito', () => {
    const list = [doc({ document_type: 'credit_note', document_number: 'NC1' }), doc({}), doc({ document_type: 'credit_note', document_number: 'NC1-2' })];
    expect(invoiceOf(list)?.document_number).toBe('SETT1');
    expect(creditNotesOf(list).map((d) => d.document_number)).toEqual(['NC1', 'NC1-2']);
  });

  it('sin factura devuelve null', () => {
    expect(invoiceOf([])).toBeNull();
    expect(invoiceOf([doc({ document_type: 'credit_note' })])).toBeNull();
  });

  it('solo un envío real deja de ser prueba', () => {
    expect(isTrialDocument(doc({ mode: 'stub' }))).toBe(true);
    expect(isTrialDocument(doc({ mode: null }))).toBe(true);
    expect(isTrialDocument(doc({ mode: 'live' }))).toBe(false);
  });

  it('la nota crédito solo cuando la venta ya no vale y una sola vez', () => {
    const invoice = [doc({})];
    expect(canCreditNote([], true, false)).toBe(false); // sin factura
    expect(canCreditNote(invoice, false, false)).toBe(false); // venta vigente
    expect(canCreditNote(invoice, true, false)).toBe(true); // anulada
    expect(canCreditNote(invoice, false, true)).toBe(true); // devuelta completa
    expect(canCreditNote([...invoice, doc({ document_type: 'credit_note' })], true, false)).toBe(false);
  });
});
