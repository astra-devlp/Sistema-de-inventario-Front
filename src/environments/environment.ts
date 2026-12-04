/** Desarrollo: `ng serve` reenvía /api a la API local (proxy.conf.json). */
export const environment = {
  production: false,
  apiUrl: '/api',
  /** Solo dígitos con indicativo (CO). Vacío: se oculta el botón de WhatsApp. */
  supportWhatsapp: '573135600641',
  supportEmail: 'astra.dev.tech@gmail.com',
  /** Sitio público de Astra Dev (la landing): puerta de entrada para conocer el producto y los planes. */
  landingUrl: 'https://astradevlp.com',
};
