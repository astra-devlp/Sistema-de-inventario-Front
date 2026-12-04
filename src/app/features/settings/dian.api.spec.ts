import { resolutionFromConfig, resolutionPayload, EMPTY_RESOLUTION, type DianConfig } from './dian.api';

describe('resolución de numeración DIAN en el formulario', () => {
  it('manda números enteros, prefijo en mayúsculas y vacíos como null', () => {
    const payload = resolutionPayload({
      ...EMPTY_RESOLUTION,
      number: ' 18760000001 ',
      prefix: 'sett',
      from: '1',
      to: '5000',
      validTo: '2027-12-31',
    });
    expect(payload).toEqual({
      resolution_number: '18760000001',
      resolution_prefix: 'SETT',
      resolution_from: 1,
      resolution_to: 5000,
      resolution_valid_from: null,
      resolution_valid_to: '2027-12-31',
      technical_key: null,
      test_set_id: null,
    });
  });

  it('un rango que no es entero no se manda', () => {
    expect(resolutionPayload({ ...EMPTY_RESOLUTION, from: '1.5', to: 'abc' })).toMatchObject({
      resolution_from: null,
      resolution_to: null,
    });
  });

  it('lee la configuración del servidor como texto', () => {
    const form = resolutionFromConfig({ resolution_from: 990, resolution_to: null, resolution_prefix: 'SETT' } as DianConfig);
    expect(form.from).toBe('990');
    expect(form.to).toBe('');
    expect(form.prefix).toBe('SETT');
  });
});
