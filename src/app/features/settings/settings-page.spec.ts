import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { of } from 'rxjs';
import { AuthService } from '@core/auth/auth.service';
import { API_URL } from '@core/api/api-url';
import { CatalogApi } from '@features/products/catalog.api';
import { SettingsPage } from './settings-page';

const base = {
  company_id: 1,
  enabled: false,
  environment: 'habilitacion',
  nit: '900123456',
  service_url_configured: false,
};

describe('Configuración: datos del emisor DIAN', () => {
  let fixture: ComponentFixture<SettingsPage>;
  let http: HttpTestingController;

  async function open(config: Record<string, unknown>): Promise<HTMLElement> {
    TestBed.configureTestingModule({
      imports: [SettingsPage, HttpClientTestingModule],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            user: signal(null),
            company: signal(null),
            isCompanyAdmin: () => true,
            hasRole: () => false,
            refreshPlan: () => of(null),
          },
        },
        { provide: CatalogApi, useValue: { taxes: () => of([]) } },
      ],
    });
    fixture = TestBed.createComponent(SettingsPage);
    http = TestBed.inject(HttpTestingController);
    http.expectOne(`${API_URL}/dian/config`).flush(config);
    fixture.componentInstance['configure']('dian');
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  async function type(el: HTMLElement, id: string, value: string): Promise<void> {
    const control = el.querySelector<HTMLInputElement | HTMLSelectElement>(`#${id}`)!;
    control.value = value;
    control.dispatchEvent(new Event(control.tagName === 'SELECT' ? 'change' : 'input'));
    await fixture.whenStable();
  }

  function save(): void {
    fixture.componentInstance['saveDian']();
  }

  afterEach(() => localStorage.clear());

  it('muestra los cuatro campos y guarda lo que escribe el Administrador', async () => {
    const el = await open({
      ...base,
      city_code: null,
      tax_regime: null,
      organization_type: null,
      email: null,
    });
    await type(el, 'cfg-dian-city', '11001');
    await type(el, 'cfg-dian-regime', '48');
    await type(el, 'cfg-dian-organization', '2');
    await type(el, 'cfg-dian-email', 'facturas@demo.co');
    save();
    const request = http.expectOne(`${API_URL}/dian/config`);
    expect(request.request.body).toMatchObject({
      city_code: '11001',
      tax_regime: '48',
      organization_type: '2',
      email: 'facturas@demo.co',
    });
  });

  it('no envía nada si el municipio no es un código DANE', async () => {
    const el = await open({ ...base, city_code: null });
    await type(el, 'cfg-dian-city', '11');
    save();
    http.expectNone(`${API_URL}/dian/config`);
  });

  it('muestra la resolución de numeración una sola vez', async () => {
    const el = await open(base);
    expect(el.querySelectorAll('#cfg-dian-res-number')).toHaveLength(1);
  });

  it('con un back anterior no muestra los campos ni los envía', async () => {
    const el = await open(base);
    expect(el.querySelector('#cfg-dian-city')).toBeNull();
    save();
    const body = http.expectOne(`${API_URL}/dian/config`).request.body;
    expect(Object.keys(body)).not.toContain('city_code');
    expect(Object.keys(body)).not.toContain('email');
  });
});
