// Revisa que ningún panel salte. Uso: CHROMIUM=/ruta/al/chromium node docs/readme/revisar.mjs [filtro…]
// Necesita un Chromium y puppeteer-core (en pagina/, o en la carpeta que diga PAGINA): npm i --no-save puppeteer-core
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const aqui = import.meta.dirname;
const modulos = process.env.PAGINA ?? path.join(aqui, '../../pagina');
const puppeteer = createRequire(path.join(modulos, 'package.json'))('puppeteer-core');
const filtros = process.argv.slice(2);
const carpeta = path.join(aqui, 'svg');
const paneles = fs.readdirSync(carpeta).filter((f) => f.endsWith('.svg') && (!filtros.length || filtros.some((x) => f.includes(x))));

const navegador = await puppeteer.launch({ executablePath: process.env.CHROMIUM ?? '/usr/bin/chromium', args: ['--no-sandbox'] });
const pagina = await navegador.newPage();
await pagina.setViewport({ width: 860, height: 1000 });
let fallas = 0;

for (const nombre of paneles) {
  await pagina.setContent(`<style>body{margin:0}svg{display:block}</style>${fs.readFileSync(path.join(carpeta, nombre), 'utf8')}`);
  const problemas = [];

  // 1. La costura: todas las animaciones en el último instante de su vuelta y en el primero de la siguiente.
  //    Las dos fotos tienen que ser iguales.
  const foto = async (corrido) => {
    await pagina.evaluate((c) => {
      for (const a of document.getAnimations()) {
        const { delay, duration } = a.effect.getTiming();
        a.pause();
        a.currentTime = delay + 40 * duration + c;
      }
    }, corrido);
    return (await (await pagina.$('svg')).screenshot({ encoding: 'base64' }));
  };
  const [fin, inicio] = [await foto(-0.5), await foto(0.5)];
  const costura = await pagina.evaluate(async (dos) => {
    const [a, b] = await Promise.all(dos.map(async (x) => {
      const img = new Image();
      img.src = `data:image/png;base64,${x}`;
      await img.decode();
      const lienzo = new OffscreenCanvas(img.width, img.height).getContext('2d');
      lienzo.drawImage(img, 0, 0);
      return lienzo.getImageData(0, 0, img.width, img.height).data;
    }));
    let distintos = 0;
    for (let i = 0; i < a.length; i += 4) if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > 24) distintos++;
    return distintos;
  }, [fin, inicio]);
  if (costura > 12) problemas.push(`la vuelta no empalma: ${costura} píxeles cambian de golpe`);

  // 2. El camino: a 60 cuadros por segundo, nada visible avanza ni aparece de golpe.
  const { cuantas, saltos } = await pagina.evaluate(() => {
    const saltos = [], vistas = new Set();
    const todas = document.getAnimations();
    for (const a of todas) {
      const el = a.effect.target, regla = `${a.animationName} ${a.effect.getTiming().duration}`;
      if (vistas.has(regla)) continue;
      vistas.add(regla);
      const { delay, duration } = a.effect.getTiming(), estilo = getComputedStyle(el);
      let antes = null, peor = { px: 0, o: 0 };
      for (let t = 0; t < duration; t += 1000 / 60) {
        a.currentTime = delay + duration * 40 + t;
        const m = new DOMMatrix(estilo.transform), o = +estilo.opacity;
        if (antes && Math.max(o, antes.o) > 0.05) {
          peor.px = Math.max(peor.px, Math.hypot(m.e - antes.m.e, m.f - antes.m.f) * Math.min(o, antes.o));
          peor.o = Math.max(peor.o, Math.abs(o - antes.o));
        }
        antes = { m, o };
      }
      if (peor.px > 30 || peor.o > 0.16) saltos.push(`${regla}: ${peor.px.toFixed(1)} px y ${peor.o.toFixed(2)} de opacidad en un cuadro`);
    }
    return { cuantas: todas.length, saltos };
  });
  problemas.push(...saltos);
  if (!cuantas) problemas.push('no tiene ninguna animación');

  // 3. Con «reducir movimiento» no se mueve nada: sin animaciones o con todas en pausa.
  await pagina.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  // Se mira el CSS y no `playState`: los pasos de arriba ya pausaron las animaciones por script.
  const siguen = await pagina.evaluate(() => document.getAnimations()
    .filter((a) => getComputedStyle(a.effect.target).animationPlayState.includes('running')).length);
  await pagina.emulateMediaFeatures([]);
  if (siguen) problemas.push(`${siguen} animaciones siguen con «reducir movimiento»`);

  console.log(`${problemas.length ? 'MAL ' : 'bien'} ${nombre} (${cuantas} animaciones)${problemas.map((p) => `\n       ${p}`).join('')}`);
  fallas += problemas.length > 0;
}
await navegador.close();
console.log(`${paneles.length - fallas} de ${paneles.length} paneles sin saltos`);
process.exit(fallas ? 1 : 0);
