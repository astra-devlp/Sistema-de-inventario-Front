import {
  EMPTY_RESOLUTION,
  issuerError,
  issuerFromConfig,
  guidError,
  healthSummary,
  issuerPayload,
  pinError,
  toggleResponsibility,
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
  const empty = { cityCode: '', taxRegime: '', organizationType: '', email: '', taxResponsibilities: null, creditTermDays: null };

  it('lee lo guardado y deja vacío lo que falta', () => {
    expect(issuerFromConfig(server)).toEqual({ ...empty, cityCode: '11001', organizationType: '1', taxResponsibilities: ['O-13', 'O-15'], creditTermDays: '30' });
  });

  it('con un back que no los entrega no hay formulario ni campos que enviar', () => {
    const old = { nit: '900123456' } as DianConfig;
    expect(issuerFromConfig(old)).toBeNull();
    expect(issuerPayload(null, old)).toEqual({});
  });

  it('manda los vacíos como null y los datos fiscales editados', () => {
    const form = { ...empty, cityCode: ' 05001 ', email: ' a@b.co ', taxResponsibilities: ['O-13', 'O-15'], creditTermDays: '30' };
    expect(issuerPayload(form, server)).toEqual({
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

describe('datos fiscales, secretos y conexión DIAN', () => {
  it('R-99-PN va sola', () => {
    expect(toggleResponsibility(['O-13'], 'O-15')).toEqual(['O-13', 'O-15']);
    expect(toggleResponsibility(['O-13', 'O-15'], 'R-99-PN')).toEqual(['R-99-PN']);
    expect(toggleResponsibility(['R-99-PN'], 'O-47')).toEqual(['O-47']);
    expect(toggleResponsibility(['O-47'], 'O-47')).toEqual([]);
  });

  it('el plazo de crédito vacío se manda null y fuera de rango no pasa', () => {
    const base = { cityCode: '', taxRegime: '', organizationType: '', email: '', taxResponsibilities: [], creditTermDays: '' };
    expect(issuerPayload(base, {} as DianConfig)).toMatchObject({ tax_responsibilities: [], credit_term_days: null });
    expect(issuerError({ ...base, creditTermDays: '0' })).toContain('plazo');
    expect(issuerError({ ...base, creditTermDays: '3651' })).toContain('plazo');
  });

  it('valida los GUID del portal y el PIN', () => {
    expect(guidError('El Software ID', '')).toBeNull();
    expect(guidError('El Software ID', '1a2b3c4d-1a2b-1a2b-1a2b-1a2b3c4d5e6f')).toBeNull();
    expect(guidError('El Software ID', 'abc')).toContain('Software ID');
    expect(pinError('12 34')).toContain('PIN');
  });

  it('la clave técnica guardada no vuelve al formulario', () => {
    expect(resolutionFromConfig({ technical_key: null, technical_key_configured: true } as DianConfig).technicalKey).toBe('');
  });

  it('resume la salud del servicio', () => {
    expect(healthSummary({ mode: 'stub' })).toContain('modo prueba');
    expect(healthSummary({ mode: 'live', missing: ['certificado'] })).toBe('Conexión con la DIAN: en vivo. Le falta: certificado.');
  });
});
