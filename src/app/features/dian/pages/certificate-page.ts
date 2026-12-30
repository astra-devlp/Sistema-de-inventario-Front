import { DatePipe } from '@angular/common';
import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { httpErrorMessage } from '@core/auth/auth.service';
import { PageHeader } from '@shared/ui/page-header/page-header';
import { DianAdminApi } from '../dian-admin.api';
import { DianCertificate } from '../dian-admin.model';
import { MAX_CERTIFICATE_BYTES, certificateErrorMessage, isCertificateMissing, stripDataUrl } from '../dian-rules';
import { DianTabs } from './dian-tabs';

/**
 * Certificado de firma (.p12/.pfx). El archivo y la contraseña se leen de los campos al enviar y se limpian
 * después: no quedan en señales, ni en el navegador.
 */
@Component({
  selector: 'app-dian-certificate-page',
  imports: [DatePipe, PageHeader, DianTabs],
  templateUrl: './certificate-page.html',
})
export class DianCertificatePage {
  private readonly api = inject(DianAdminApi);
  private readonly fileInput = viewChild.required<ElementRef<HTMLInputElement>>('certFile');
  private readonly passwordInput = viewChild.required<ElementRef<HTMLInputElement>>('certPassword');

  protected readonly bogota = '-0500';
  protected readonly certificate = signal<DianCertificate | null>(null);
  protected readonly missing = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  constructor() {
    this.api.certificate().subscribe({
      next: (cert) => this.certificate.set(cert),
      error: (err: unknown) => {
        if (isCertificateMissing(err)) this.missing.set(true);
        else this.error.set(httpErrorMessage(err, 'No se pudo cargar el certificado'));
      },
    });
  }

  protected async upload(): Promise<void> {
    const fileEl = this.fileInput().nativeElement;
    const passwordEl = this.passwordInput().nativeElement;
    const file = fileEl.files?.[0];
    const password = passwordEl.value;
    if (!file) return this.error.set('Elige el archivo .p12 o .pfx');
    if (!/\.(p12|pfx)$/i.test(file.name)) return this.error.set('El certificado debe ser un archivo .p12 o .pfx');
    if (file.size > MAX_CERTIFICATE_BYTES) return this.error.set('El certificado pesa más de 64 KB');
    if (!password) return this.error.set('Escribe la contraseña del certificado');
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    const base64 = stripDataUrl(await readAsDataUrl(file));
    passwordEl.value = '';
    this.api.uploadCertificate(base64, password).subscribe({
      next: (cert) => {
        this.saving.set(false);
        fileEl.value = '';
        this.missing.set(false);
        this.certificate.set(cert);
        this.notice.set('Certificado guardado.');
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.error.set(certificateErrorMessage(err) ?? httpErrorMessage(err, 'No se pudo guardar el certificado'));
      },
    });
  }
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
