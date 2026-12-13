import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

// La imagen que se ve al compartir el enlace necesita la dirección completa; Vercel la da al construir.
const sitio = process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://127.0.0.1:4321';

export default defineConfig({ plugins: [tailwindcss(), { name: 'sitio', transformIndexHtml: (html) => html.replaceAll('__SITIO__', sitio) }] });
