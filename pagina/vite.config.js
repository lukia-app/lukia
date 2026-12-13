import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

// La imagen que se ve al compartir el enlace necesita la dirección completa: SITIO la da GitHub Pages y la otra, Vercel.
const sitio = process.env.SITIO || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://127.0.0.1:4321');

// base relativa: la misma página funciona en la raíz de un dominio y dentro de /lukia/ en GitHub Pages.
export default defineConfig({ base: './', plugins: [tailwindcss(), { name: 'sitio', transformIndexHtml: (html) => html.replaceAll('__SITIO__', sitio) }] });
