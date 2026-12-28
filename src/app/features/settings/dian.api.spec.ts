import {
  EMPTY_RESOLUTION,
  issuerError,
  issuerFromConfig,
  issuerPayload,
  resolutionFromConfig,
  resolutionPayload,
  type DianConfig,
} from './dian.api';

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

describe('datos del emisor DIAN', () => {
  const server = {
    city_code: '11001',
    tax_regime: null,
    organization_type: '1',
    email: null,
    tax_responsibilities: ['O-13', 'O-15'],
    credit_term_days: 30,
  } as unknown as DianConfig;
  const empty = { cityCode: '', taxRegime: '', organizationType: '', email: '' };

  it('lee lo guardado y deja vacío lo que falta', () => {
    expect(issuerFromConfig(server)).toEqual({ ...empty, cityCode: '11001', organizationType: '1' });
  });

  it('con un back que no los entrega no hay formulario ni campos que enviar', () => {
    const old = { nit: '900123456' } as DianConfig;
    expect(issuerFromConfig(old)).toBeNull();
    expect(issuerPayload(null, old)).toEqual({});
  });

  it('manda los vacíos como null y no borra los datos fiscales que la pantalla no edita', () => {
    expect(issuerPayload({ ...empty, cityCode: ' 05001 ', email: ' a@b.co ' }, server)).toEqual({
      city_code: '05001',
      tax_regime: null,
      organization_type: null,
      email: 'a@b.co',
      tax_responsibilities: ['O-13', 'O-15'],
      credit_term_days: 30,
    });
  });

  it('no inventa datos fiscales si el back no los entrega', () => {
    const payload = issuerPayload(empty, { city_code: null } as DianConfig);
    expect(Object.keys(payload)).toEqual(['city_code', 'tax_regime', 'organization_type', 'email']);
  });

  it('valida municipio y correo, y acepta los vacíos', () => {
    expect(issuerError(empty)).toBeNull();
    expect(issuerError({ ...empty, cityCode: '110' })).toContain('DANE');
    expect(issuerError({ ...empty, email: 'sin-arroba' })).toContain('correo');
  });
});
