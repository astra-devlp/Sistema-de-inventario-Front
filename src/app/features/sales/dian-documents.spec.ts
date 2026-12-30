import { HttpErrorResponse } from '@angular/common/http';
import {
  DianDocument,
  canCreditNote,
  canCreditReturn,
  canDebitNote,
  checkDebitNote,
  creditNoteOfReturn,
  creditNotesOf,
  documentTypeLabel,
  downloadErrorMessage,
  invoiceOf,
  isPendingTransmission,
  isTrialDocument,
} from './dian-documents';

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

describe('notas parciales, débito y archivos', () => {
  const doc = (over: Partial<DianDocument>): DianDocument => ({
    sale_id: 1, document_type: 'invoice', document_number: 'SETT1', track_id: 't1', cufe: 'c', status: 'aceptado', mode: 'live',
    issue_date: '2026-12-30', payable: '100.00', qr_url: null, created_at: null, dian_messages: [], ...over,
  });

  it('una devolución tiene una sola nota crédito y no hay parcial si la factura ya se anuló', () => {
    const invoice = doc({});
    const partial = doc({ document_type: 'credit_note', document_number: 'NC1', track_id: 't2', sale_return_id: 5 });
    expect(canCreditReturn([invoice], 5)).toBe(true);
    expect(canCreditReturn([invoice, partial], 5)).toBe(false);
    expect(canCreditReturn([invoice, partial], 6)).toBe(true);
    expect(creditNoteOfReturn([invoice, partial], 5)?.document_number).toBe('NC1');
    const full = doc({ document_type: 'credit_note', track_id: 't3', sale_return_id: null });
    expect(canCreditReturn([invoice, full], 6)).toBe(false);
    expect(canDebitNote([invoice, full])).toBe(false);
    expect(canDebitNote([invoice, partial])).toBe(true);
    expect(canDebitNote([doc({ status: 'pendiente_transmision', track_id: null })])).toBe(false);
  });

  it('valida la nota débito como el Back', () => {
    const line = { description: 'Intereses de mora', quantity: '1', unit_price: '5000', tax_percent: '19', tax_excluded: false };
    expect(checkDebitNote('1', [line])).toEqual({ ok: true, payload: { concept: '1', lines: [line] } });
    expect(checkDebitNote('5', [line]).ok).toBe(false);
    expect(checkDebitNote('1', [{ ...line, description: 'ab' }]).ok).toBe(false);
    expect(checkDebitNote('1', [{ ...line, unit_price: '10.555' }]).ok).toBe(false);
    expect(checkDebitNote('1', [{ ...line, tax_percent: '101' }]).ok).toBe(false);
    const excluded = checkDebitNote('4', [{ ...line, tax_excluded: true, tax_percent: '19' }]);
    expect(excluded.ok && excluded.payload.lines[0].tax_percent).toBe('0');
  });

  it('«la DIAN aún no ha respondido» no es un error genérico', () => {
    const err = new HttpErrorResponse({ status: 404, error: { detail: { code: 'application_response_not_found', message: 'x' } } });
    expect(downloadErrorMessage(err, '')).toBe('La DIAN aún no ha respondido este documento.');
    expect(downloadErrorMessage(new HttpErrorResponse({ status: 500 }), '')).toBeNull();
    expect(documentTypeLabel('debit_note')).toBe('Nota débito');
    expect(isPendingTransmission({ status: 'pendiente_transmision' })).toBe(true);
  });
});
