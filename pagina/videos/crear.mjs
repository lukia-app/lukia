// Arma los videos provisionales de las guías con HyperFrames y los deja en public/videos/.
// Uso: npm run videos            (todos)
//      npm run videos -- hablar  (solo uno)
// Las pantallas salen de src/pantallas.js y src/estilos.css: si la app cambia allá, cambia aquí.
// Cada video empieza y termina en el mismo cuadro, para que la vuelta no se note.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inicio, PANTALLAS } from '../src/pantallas.js';

const aqui = dirname(fileURLToPath(import.meta.url)), raiz = join(aqui, '..');
const leer = (r) => readFileSync(join(raiz, r), 'utf8');
const DURA = 12, ANCHO = 786, ALTO = 1682; // misma proporción que la pantalla del celular 3D (300 × 642)

const iconos = leer('index.html').match(/<svg hidden>[\s\S]*?\n<\/svg>/)[0];
const estilos = leer('src/estilos.css').replace('@import "tailwindcss";', '').replace('@theme {', ':root {').replaceAll('url(/fuentes/', 'url(fuentes/');
const i = (n) => `<svg class="i"><use href="#i-${n}"/></svg>`;
const capa = (n, html, clase = '') => `<div class="capa ${clase}" data-e="${n}">${html}</div>`;
// Las capas de "comparte" ya existen en la página: se reutilizan tal cual.
const deComparte = PANTALLAS.comparte.replaceAll('data-c=', 'data-e=').replace('<i class="toque"></i>', '');
const alcanza = PANTALLAS.alcanza.replace(/^<div class="capa">|<\/div>$/g, '');
const cabeza = (t) => `<div class="fila">${i('cerrar')}<h4 class="sub">${t}</h4></div>`;
const burbuja = (n, quien, html, clase = '') => `<div class="burbuja ${quien} ${clase}" data-e="${n}">${html}</div>`;
const pastillas = (cual) => ['Comida y menú', 'Pasajes', 'Universidad', 'Celular e internet', 'Salidas', 'Compras', 'Salud', 'Otros'].map((c) => `<span class="${c === cual ? 'si' : ''}">${c}</span>`).join('');
const FRASE = 'Menú 8 lucas efectivo';
const letras = (t) => [...t].map((l) => `<span class="l">${l}</span>`).join('');
const onda = (n, cuantas = 22) => `<div class="onda" data-e="${n}">${'<i></i>'.repeat(cuantas)}</div>`;

// La fila recién anotada ya está arriba desde el principio: así el final del video calza con su inicio.
const filas = inicio.match(/<div class="fila (?:nueva)?"><span class="loseta">[\s\S]*?S\/\s[\d.]+<\/span><\/div>/g);
const INICIO_EFECTIVO = inicio.replace(filas.join(''), '@').replace(/<div class="fila nueva">[\s\S]*(?=<div class="tab">)/, filas[2].replace('"fila ', '"fila recien ').replace('ayer', 'hoy') + filas[0].replace(' nueva', '') + filas[1]);

const VIDEOS = {
  instalar: {
    html: `
      ${capa('web', `<div class="barra">${i('lock')}<span>github.com</span></div>
        <div class="sitio"><svg class="logo"><use href="#logo"/></svg><h4>LukIA</h4><span class="chico">Lleva la cuenta de tu plata casi sin anotar nada</span><div class="btn">Descargar para Android</div></div>
        <div class="dialogo" data-e="confirma"><strong>¿Confirmas que quieres descargar desde este sitio?</strong><span class="chico">Asegúrate de que <em>github.com</em> sea de confianza</span><div class="botones"><span>Cancelar</span><b>Descargar</b></div></div>
        <div class="bajada caja" data-e="bajada"><div class="fila"><span class="loseta">${i('bajar')}</span><div><strong class="mini">lukia.apk</strong><div class="chico" data-e="peso">37.9 MB</div></div></div><div class="vara"><i data-e="avance"></i></div></div>`)}
      ${capa('permiso', `<h4>Instalar apps desconocidas</h4>
        <div class="caja fila"><span class="loseta">${i('globo')}</span><div><strong class="mini">Chrome</strong><div class="chico">Navegador</div></div></div>
        <div class="caja fila"><div style="max-width:11.5em"><strong class="mini">Permitir desde esta fuente</strong></div><span class="llave" data-e="llave"><i data-e="perilla"></i></span></div>
        <span class="chico">Solo se pide la primera vez. Puedes quitar el permiso después de instalar.</span>`)}
      ${capa('protect', `<div class="dialogo alto"><span class="chico fila">${i('escudo')}Google Play Protect</span>
          <div class="pilas"><strong data-e="pregunta">¿Quieres enviar una app para un control de seguridad?</strong><strong data-e="segura">Esta app parece segura</strong></div>
          <div class="caja fila"><span class="loseta noche"><svg class="logo"><use href="#logo"/></svg></span><strong class="mini">LukIA</strong><span class="sello" data-e="sello">${i('check')}</span></div>
          <div class="vara"><i data-e="analisis"></i></div>
          <div class="pilas"><b class="celeste" data-e="b-analizar">Analizar app</b><b class="celeste" data-e="b-instalar">Instalar</b></div></div>`, 'centro oscuro')}
      ${capa('abre', `<svg class="logo enorme" data-e="logo"><use href="#logo"/></svg><h4 data-e="nombre">LukIA</h4><span class="chico" data-e="entra">Entra con tu cuenta de Google</span>`, 'centro')}`,
    guion: () => {
      fuera('confirma', 'bajada', 'permiso', 'protect', 'abre', 'segura', 'sello', 'b-instalar');
      gsap.set(e('confirma'), { y: 60 });
      tocar('50%', '62%', 0.5);
      entra('confirma', 0.75); tocar('73%', '83.5%', 1.5); sale('confirma', 1.8);
      entra('bajada', 1.95); tl.fromTo(e('avance'), { scaleX: 0 }, { scaleX: 1, duration: 0.8, ease: 'power1.inOut' }, 2.05);
      cambiar('web', 'permiso', 2.85);
      tocar('83%', '35.5%', 4.2);
      tl.to(e('llave'), { backgroundColor: '#7C3AED', duration: 0.3 }, 4.45).to(e('perilla'), { x: 20, duration: 0.4, ease: 'back.out(2)' }, 4.45);
      cambiar('permiso', 'protect', 5.85);
      tocar('50%', '66.5%', 6.9);
      tl.fromTo(e('analisis'), { scaleX: 0 }, { scaleX: 1, duration: 1, ease: 'power1.inOut' }, 7.2);
      sale('pregunta', 8.1); entra('segura', 8.25); brota('sello', 8.3);
      sale('b-analizar', 8.2); entra('b-instalar', 8.35);
      tocar('50%', '66.5%', 9.3);
      cambiar('protect', 'abre', 9.6);
      tl.fromTo(e('logo'), { scale: 0.4, rotation: -20 }, { scale: 1, rotation: 0, duration: 0.8, ease: 'back.out(1.8)' }, 9.7)
        .fromTo([e('nombre'), e('entra')], { y: 24, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.5, stagger: 0.15 }, 10);
      tl.set(e('bajada'), { autoAlpha: 0 }, 11);
      cambiar('abre', 'web', 11.35, true);
    },
  },

  compartir: {
    html: `${deComparte}
      ${capa('repetida', `${cabeza('Tu constancia')}<div class="caja pila"><div class="pastillas"><span class="si">Gasto</span><span>Ingreso</span></div><span class="monto negativo grande">− S/ 23.00</span><span class="chico">Rosa Quispe M.<br>Yape, sábado 12 de diciembre, 10:35 a. m.</span></div>
        <div class="alerta" data-e="alerta">${i('cuidado')}<span>Esta constancia ya está anotada.</span></div><div class="abajo"><div class="btn">Entendido</div></div>`)}`,
    guion: () => {
      fuera('leyendo', 'constancia', 'anotado', 'casa', 'repetida');
      gsap.set(e('hoja'), { yPercent: 110 });
      const abrirHoja = (t) => { tocar('50%', '57.5%', t); tl.to(e('hoja'), { yPercent: 0, duration: 0.5 }, t + 0.35); };
      abrirHoja(1.5);
      tl.to('.luk', { scale: 1.14, duration: 0.35, yoyo: true, repeat: 3, ease: 'sine.inOut' }, 2.6);
      tocar('19%', '87%', 4.1);
      cambiar('pago', 'leyendo', 4.4); tl.set(e('hoja'), { yPercent: 110 }, 4.75).to(e('hoja'), { autoAlpha: 0, duration: 0.25 }, 4.4).set(e('hoja'), { autoAlpha: 1 }, 4.8);
      tl.to('.logo-vivo', { scale: 1.12, duration: 0.35, yoyo: true, repeat: 3, ease: 'sine.inOut' }, 4.5);
      cambiar('leyendo', 'constancia', 5.85);
      tocar('50%', '86%', 7.3);
      cambiar('constancia', 'anotado', 7.65); tl.fromTo('.visto', { scale: 0.2, rotation: -60 }, { scale: 1, rotation: 0, duration: 0.6, ease: 'back.out(2.5)' }, 7.75);
      cambiar('anotado', 'repetida', 8.9);
      tl.fromTo(e('alerta'), { scale: 0.85, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 0.5, ease: 'back.out(2)' }, 9.4);
      tocar('50%', '93%', 10.9);
      cambiar('repetida', 'pago', 11.25, true);
    },
  },

  efectivo: {
    html: `${capa('casa', INICIO_EFECTIVO)}
      ${capa('anotar', `${cabeza('Anotar efectivo')}<div class="caja pila"><strong class="mini">¿Qué pagaste o te dieron?</strong>
          <div class="campo"><span class="frase">${letras(FRASE)}</span><b class="micro">${i('mic')}</b></div><span class="chico">Escríbelo como se lo contarías a un pata, o toca el micrófono y dilo.</span></div>
        <div class="abajo"><div class="btn" data-e="siguiente">Siguiente</div></div>`)}
      ${capa('revisa', `${cabeza('Anotar efectivo')}<div class="fila brillo">${i('chispas')}<strong class="mini">LukIA entendió esto. ¿Está bien?</strong></div>
        <div class="caja pila"><div class="pastillas"><span class="si">Gasto</span><span>Ingreso</span></div><span class="monto negativo grande" data-e="monto">− S/ 8.00</span><span class="chico">Menú, efectivo, hoy</span>
          <strong class="mini">¿En qué fue?</strong><div class="pastillas">${pastillas('Comida y menú')}</div></div>
        <div class="abajo"><div class="btn">Guardar</div><div class="btn hueco">Corregir</div></div>`)}
      ${capa('anotado', `<span class="visto">${i('check')}</span><h4>Anotado</h4>`, 'centro')}`,
    guion: () => {
      fuera('anotar', 'revisa', 'anotado');
      tl.to('.tab b', { scale: 1.14, duration: 0.4, yoyo: true, repeat: 3, ease: 'sine.inOut' }, 0.3);
      tocar('50%', '93.5%', 2.2);
      cambiar('casa', 'anotar', 2.6);
      gsap.set('.l', { opacity: 0 });
      tl.to('.l', { opacity: 1, duration: 0.01, stagger: 0.12 }, 3.4);
      tocar('50%', '93%', 6.6);
      cambiar('anotar', 'revisa', 7.1);
      brota('monto', 7.35);
      tocar('50%', '85.5%', 9.1);
      cambiar('revisa', 'anotado', 9.45); tl.fromTo('.visto', { scale: 0.2, rotation: -60 }, { scale: 1, rotation: 0, duration: 0.6, ease: 'back.out(2.5)' }, 9.55);
      cambiar('anotado', 'casa', 10.5, true);
      tl.fromTo('.recien', { backgroundColor: 'rgba(124, 58, 237, 0)' }, { backgroundColor: 'rgba(124, 58, 237, .35)', duration: 0.35, yoyo: true, repeat: 1, ease: 'sine.inOut' }, 11.1);
    },
  },

  hablar: {
    html: `${capa('casa', alcanza)}
      ${capa('chat', `<div class="fila cabeza"><span class="loseta foto">${i('chispas')}</span><div><strong>Lukia</strong><div class="chico">Tu amiga para la plata</div></div></div>
        <div class="hilo"><div data-e="rollo" class="rollo">
          ${burbuja('b1', 'ella', '¿Cuánta plata tienes hoy, más o menos? Súmale lo de Yape, tus tarjetas y el efectivo.')}
          ${burbuja('b2', 'yo', 'Tengo 304 soles')}
          ${burbuja('b3', 'yo', `¿Me alcanza para salir el sábado?`)}
          ${burbuja('b4', 'ella', `Sí, si no pasas de S/ 30.${onda('habla')}`)}
          ${burbuja('b5', 'yo', 'Dame mi balance del mes')}
          ${burbuja('b6', 'ella', `<div class="balance"><b>Balance de diciembre</b><p>Entró<span class="positivo">+ S/ 640.00</span></p><p>Salió<span class="negativo">− S/ 336.00</span></p><p>Quedó<span>S/ 304.00</span></p></div><span class="chico">Descárgalo o mándalo:</span><div class="formatos"><span>Imagen</span><span>Página</span><span>Excel</span></div>`, 'ancha')}
        </div></div>
        <div class="fila escribe"><span class="chico pilas"><span data-e="escribele">Escríbele a Lukia</span><span data-e="escucho">Te escucho…</span></span>${onda('oye', 14)}<b class="micro" data-e="micro">${i('mic')}</b></div>`, 'chat')}`,
    antes: () => {
      const v = { fecha: 'lunes, 21 de diciembre', pill: 'Te alcanza', mensaje: 'Vas bien: a este ritmo tu plata te dura hasta el 31 de diciembre.', diario: 'Gastas unos S/ 16.00 al día y tienes S/ 304.00', salio: 'S/ 336.00', queda: 'Te quedan S/ 164.00' };
      for (const [k, t] of Object.entries(v)) document.querySelector(`[data-v=${k}]`).textContent = t;
      document.querySelector('[data-e=casa] .vara i').style.transform = 'scaleX(.672)';
      document.querySelector('[data-e=casa] .caja.fila').dataset.e = 'pregunta';
    },
    guion: () => {
      fuera('chat', 'b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'escucho', 'oye');
      tl.to(e('pregunta'), { borderColor: '#C4B5FD', scale: 1.03, duration: 0.45, yoyo: true, repeat: 3, ease: 'sine.inOut' }, 0.2);
      tocar('45%', '41%', 1.95);
      cambiar('casa', 'chat', 2.3);
      const decir = (n, t) => tl.fromTo(e(n), { autoAlpha: 0, y: 26, scale: 0.95 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.45, ease: 'back.out(1.4)' }, t);
      const ondear = (n, t, dura) => tl.fromTo(e(n).children, { scaleY: 0.2 }, { scaleY: (k) => 0.45 + 0.55 * Math.abs(Math.sin(k * 1.7)), duration: 0.24, yoyo: true, repeat: 2 * Math.round(dura / 0.48) - 1, stagger: 0.025, ease: 'sine.inOut' }, t);
      decir('b1', 2.75); decir('b2', 4.5);
      tocar('86.5%', '92.5%', 5.9);
      tl.to(e('micro'), { backgroundColor: '#FB7185', scale: 1.12, duration: 0.25 }, 6.15).to(e('escribele'), { autoAlpha: 0, duration: 0.15 }, 6.15).to([e('escucho'), e('oye')], { autoAlpha: 1, duration: 0.2 }, 6.2);
      ondear('oye', 6.2, 0.96);
      tl.to(e('micro'), { backgroundColor: '#7C3AED', scale: 1, duration: 0.25 }, 7.4).to([e('escucho'), e('oye')], { autoAlpha: 0, duration: 0.15 }, 7.4).to(e('escribele'), { autoAlpha: 1, duration: 0.2 }, 7.5);
      decir('b3', 7.4); decir('b4', 7.95); ondear('habla', 8.1, 0.96);
      decir('b5', 9.05); decir('b6', 9.7);
      tl.to(e('rollo'), { y: () => -Math.max(0, e('rollo').scrollHeight - e('rollo').parentElement.clientHeight + 34), duration: 0.6, ease: 'power2.inOut' }, 9.55);
      tl.fromTo('.formatos span', { scale: 0.7, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 0.4, stagger: 0.1, ease: 'back.out(2)' }, 10.05);
      cambiar('chat', 'casa', 11.35, true);
    },
  },
};

// Corre dentro de la composición, antes del guion. Al final todo vuelve al cuadro 0.
const ayudas = `
  const tl = gsap.timeline({ paused: true, defaults: { duration: 0.45, ease: 'power3.out' } });
  const e = (n) => document.querySelector('[data-e="' + n + '"]');
  const fuera = (...ns) => gsap.set(ns.map(e), { autoAlpha: 0 });
  const entra = (n, t) => tl.fromTo(e(n), { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0 }, t);
  const sale = (n, t) => tl.to(e(n), { autoAlpha: 0, duration: 0.2, ease: 'power2.in' }, t);
  const brota = (n, t) => tl.fromTo(e(n), { scale: 0.4, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 0.5, ease: 'back.out(2.2)' }, t);
  // Como en Android: la pantalla nueva entra por la derecha encima de la anterior; al volver, la de encima se va.
  gsap.set('.capa', { zIndex: 0 });
  const cambiar = (de, a, t, volver) => {
    const m = { duration: 0.5, ease: 'power3.inOut', immediateRender: false };
    tl.set(e(volver ? de : a), { zIndex: 5 }, t).set(e(a), { autoAlpha: 1 }, t)
      .fromTo(e(de), { xPercent: 0 }, { xPercent: volver ? 102 : -28, ...m }, t)
      .fromTo(e(a), { xPercent: volver ? -28 : 102 }, { xPercent: 0, ...m }, t)
      .set(e(de), { autoAlpha: 0, xPercent: 0 }, t + 0.5).set([e(de), e(a)], { zIndex: 0 }, t + 0.5);
  };
  const dedo = document.querySelector('.toque');
  const tocar = (x, y, t) => tl.set(dedo, { left: x, top: y }, t).fromTo(dedo, { scale: 2.2, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 0.22, immediateRender: false }, t).to(dedo, { scale: 1.8, autoAlpha: 0, duration: 0.3 }, t + 0.26);
`;

const pagina = (n, v) => `<!doctype html>
<html lang="es-PE"><head><meta charset="utf-8"><title>${n}</title>
<style>
*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; border: 0 solid; animation: none !important; transition: none !important; }
[hidden] { display: none !important; } svg { display: block; } ol, ul { list-style: none; }
${estilos}
html, body { width: ${ANCHO}px; height: ${ALTO}px; overflow: hidden; background: #0C0D22; font-family: Jakarta, sans-serif; }
#escena { position: relative; width: ${ANCHO}px; height: ${ALTO}px; overflow: hidden; background: #0C0D22; }
.pantalla { width: 300px; height: 642px; border-radius: 0; font-size: 16px; font-weight: 500; color: var(--texto); transform: scale(2.62); transform-origin: 0 0; }
.capa { background: var(--fondo); box-shadow: 0 0 2.5em rgba(0, 0, 0, .45); } .toque { z-index: 9; } .capa.pago { background: #EEF1F6; } .burbuja { animation: none; }
.logo { width: 4.2em; height: 4.7em; } .logo.enorme { width: 7em; height: 7.9em; } .loseta .logo { width: 1.6em; height: 1.8em; }
.barra { display: flex; align-items: center; gap: .5em; padding: .6em 1em; border-radius: 9em; background: var(--alta); font-size: .85em; } .barra .i { color: var(--entra); }
.sitio { flex: 1; display: grid; justify-items: center; align-content: center; gap: .7em; text-align: center; padding-bottom: 6em; } .sitio .btn { margin-top: .6em; padding-inline: 1.6em; }
.dialogo { position: absolute; inset: auto .8em 2.4em; display: grid; gap: .8em; padding: 1.4em 1.3em; border-radius: 1.7em; background: #2B2C33; line-height: 1.35; box-shadow: 0 1em 4em rgba(0, 0, 0, .6); text-align: left; }
.dialogo em { font-style: normal; color: #B4C8FF; } .botones { display: flex; justify-content: flex-end; align-items: center; gap: 1.4em; font-size: .85em; color: #B4C8FF; font-weight: 700; } .botones b { padding: .7em 1.3em; border-radius: 9em; background: #B4C8FF; color: #10162C; }
.dialogo.alto { position: relative; inset: auto; width: 100%; padding: 1.6em 1.2em; text-align: center; } .dialogo.alto > .fila { justify-content: center; } .dialogo.alto > .fila .i { margin: 0; } .dialogo.alto .caja { background: #1D1E24; border-color: #3A3B44; }
.oscuro { background: #0A0A12; } .noche { background: var(--fondo); }
.pilas { display: grid; align-items: center; } .pilas > * { grid-area: 1 / 1; }
.celeste { padding: .9em; border-radius: .8em; background: #D3E2FF; color: #10162C; font-size: .88em; }
.sello { display: grid; place-items: center; width: 1.6em; height: 1.6em; border-radius: 50%; background: var(--entra); color: #06281c; } .sello .i { width: 1em; height: 1em; stroke-width: 3.5; }
.bajada { position: absolute; inset: auto 1.1em 2.4em; background: var(--alta); }
.llave { width: 3.1em; height: 1.85em; padding: .2em; border-radius: 9em; background: #3A3D5E; } .llave i { display: block; width: 1.45em; height: 1.45em; border-radius: 50%; background: #fff; }
.alerta { display: flex; align-items: center; gap: .6em; padding: .8em .9em; border: 1px solid #7A5B16; border-radius: 1em; background: #2A2213; font-size: .8em; } .alerta .i { color: var(--aviso); }
.campo { display: flex; align-items: flex-end; justify-content: space-between; gap: .6em; min-height: 5.6em; } .frase { align-self: flex-start; font-size: 1.12em; line-height: 1.5; }
.micro { display: grid; place-items: center; flex: none; width: 3em; height: 3em; border-radius: 50%; background: var(--principal); color: #fff; } .escribe .micro { width: 2.4em; height: 2.4em; }
.brillo { color: var(--brillo); } .recien { border-radius: 1em; box-shadow: 0 0 0 .4em transparent; }
.rollo { display: flex; flex-direction: column; gap: .7em; } .hilo { justify-content: flex-start; }
.onda { display: flex; align-items: center; gap: .18em; height: 1.5em; } .burbuja .onda { margin-top: .5em; } .onda i { width: .17em; height: 100%; border-radius: 1em; background: var(--brillo); } .escribe .onda { margin-left: .4em; } .escribe .onda + b { margin-left: auto; }
.balance { display: grid; gap: .4em; padding: .8em; border-radius: .9em; background: var(--fondo); margin-bottom: .6em; } .balance p { display: flex; justify-content: space-between; font-size: .9em; color: var(--suave); } .balance span { font-weight: 800; color: var(--texto); } .balance .positivo { color: var(--entra); } .balance .negativo { color: var(--sale); }
.formatos { display: flex; gap: .4em; margin-top: .6em; } .formatos span { flex: 1; padding: .55em 0; border-radius: 9em; background: var(--alta); color: var(--brillo); text-align: center; font-size: .84em; font-weight: 700; }
</style></head>
<body>
${iconos.replace('</svg>\n', '</svg>\n').replace(/<\/svg>$/, `
  <symbol id="i-globo" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M12 2a14.500 14.500 0 0 0 0 20 14.500 14.500 0 0 0 0-20M2 12h20"/></symbol>
  <symbol id="i-escudo" viewBox="0 0 24 24"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.500-1.200 6.240-2.720a1.170 1.170 0 0 1 1.520 0C14.510 3.810 17 5 19 5a1 1 0 0 1 1 1z"/></symbol>
  <symbol id="i-cuidado" viewBox="0 0 24 24"><path d="m21.730 18-8-14a2 2 0 0 0-3.480 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.730-3M12 9v4M12 17h.01"/></symbol>
</svg>`)}
<div id="escena" data-composition-id="${n}" data-start="0" data-width="${ANCHO}" data-height="${ALTO}" data-duration="${DURA}" data-fps="60">
  <div class="pantalla">${v.html}<i class="toque"></i></div>
</div>
<script src="gsap.min.js"></script>
<script>
document.fonts.ready.then(() => {
  ${v.antes ? `(${v.antes})();` : ''}${ayudas}
  (${v.guion})();
  tl.to({}, { duration: 0.001 }, ${DURA - 0.001});
  window.__timelines = window.__timelines || {};
  window.__timelines['${n}'] = tl;
});
</script>
</body></html>`;

const pedidos = process.argv.slice(2).filter((a) => a in VIDEOS);
mkdirSync(join(raiz, 'public/videos'), { recursive: true });
for (const n of pedidos.length ? pedidos : Object.keys(VIDEOS)) {
  const dir = join(aqui, '.salida', n);
  mkdirSync(join(dir, 'fuentes'), { recursive: true });
  for (const f of ['500Medium', '700Bold', '800ExtraBold']) copyFileSync(join(raiz, `public/fuentes/PlusJakartaSans_${f}.woff2`), join(dir, `fuentes/PlusJakartaSans_${f}.woff2`));
  copyFileSync(join(raiz, 'node_modules/gsap/dist/gsap.min.js'), join(dir, 'gsap.min.js'));
  writeFileSync(join(dir, 'index.html'), pagina(n, VIDEOS[n]));
  if (process.env.SOLO_HTML) continue;
  execFileSync(join(raiz, 'node_modules/.bin/hyperframes'), ['render', dir, '-o', join(dir, 'salida.mp4'), '--fps', '60', '--crf', '12', '--quiet'], { stdio: 'inherit', env: { ...process.env, HYPERFRAMES_NO_TELEMETRY: '1', HYPERFRAMES_NO_UPDATE_CHECK: '1' } });
  // cuadro clave donde empieza cada paso (data-t en index.html): así el scroll salta al instante
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', join(dir, 'salida.mp4'), '-c:v', 'libx264', '-preset', 'slow', '-crf', '21', '-pix_fmt', 'yuv420p', '-force_key_frames', '3,6,7.5,9', '-an', '-movflags', '+faststart', join(raiz, `public/videos/${n}.mp4`)], { stdio: 'inherit' });
}
