import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import './estilos.css';
import { acotar, mesEn, soles, TOPE } from './cuentas.js';
import { fugaces } from './fugaces.js';
import { CHARLAS, PANTALLAS, recibo } from './pantallas.js';

gsap.registerPlugin(ScrollTrigger, SplitText);
const $ = (s, en = document) => en.querySelector(s);
const $$ = (s, en = document) => [...en.querySelectorAll(s)];
const raiz = document.documentElement;
const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches; // se lee al cargar: cambia el alto de las escenas
raiz.classList.toggle('reducido', reducido);
let quieto = reducido;
const traer = import('./escenario.js'); // Three.js viaja aparte y desde el primer momento

/* ---------- El celular: una sola pantalla con un clip por sección ---------- */

const celular = document.createElement('div');
celular.className = 'cel';
celular.innerHTML = `<div class="pantalla">${Object.entries(PANTALLAS).map(([n, h]) => `<div class="clip" data-clip="${n}">${h}</div>`).join('')}</div><i class="isla"></i><span class="reflejo"><i></i></span>`;
const hoja = Object.assign(document.createElement('div'), { className: 'recibo suelto', innerHTML: recibo });
const clip = (n) => $(`[data-clip=${n}]`, celular);

// Hacia dónde mira el celular en cada sección, en grados. Las escenas lo mueven con el scroll.
const poses = {
  inicio: { rx: 4, ry: -20, rz: 3 },
  comparte: { rx: 2, ry: 16, rz: 0 },
  alcanza: { rx: 5, ry: 24, rz: -3 },
  lukia: { rx: 2, ry: -16, rz: 1 },
  guias: { rx: 2, ry: 15, rz: 0 },
  descargar: { rx: 2, ry: -9, rz: 0 },
  gesto: { rx: 0, ry: 0, luz: 9 }, // se suma a la de turno: el golpecito de un toque, el rebote al cambiar, una luz que cruza la constelación
};

/* ---------- Guías: pestañas, pasos y video van juntos ---------- */

const video = $('video', celular);
const pestanas = $$('[role=tab]');
let abierta = pestanas[0], visible = '', pasoVisto = null, repite = null, volviendo = false, escenaGuias = null;
let irA = (y) => scrollTo(0, y);
const pasosDe = () => $$('li', $('#' + abierta.getAttribute('aria-controls')));
video.loop = reducido;

// El scroll marca el paso (x = 1.5 es la mitad del segundo) y el video muestra solo el tramo de ese paso.
function verPaso(x) {
  const pasos = pasosDe(), cual = Math.min(pasos.length - 1, Math.floor(x));
  abierta.style.setProperty('--avance', x / pasos.length);
  pasos.forEach((li, i) => li.style.setProperty('--lleno', acotar(x - i)));
  if (pasoVisto === pasos[cual]) return;
  pasoVisto = pasos[cual];
  pasos.forEach((li, i) => { li.classList.toggle('activo', i === cual); li.classList.toggle('pasado', i < cual); });
  $('.paso-num', celular).textContent = cual + 1;
  $('[data-hueco]', celular).textContent = $('h3', pasoVisto).textContent;
  ponerTramo();
}
function tramoVideo() {
  const pasos = pasosDe(), i = pasos.indexOf(pasoVisto);
  return [Number(pasoVisto.dataset.t), Number(pasos[i + 1]?.dataset.t ?? video.duration)];
}
function ponerTramo() {
  repite?.kill(); repite = null;
  gsap.set(video, { clearProps: 'opacity' });
  if (!video.duration || reducido) return;
  const [de, a] = tramoVideo();
  if (quieto) video.currentTime = a - 0.2; // en pausa queda a la vista cómo termina el paso
  else {
    if (Math.abs(video.currentTime - de) > 0.35) video.currentTime = de; // si venía del paso anterior, sigue de largo
    if (visible === 'guias') video.play().catch(() => {});
  }
}
gsap.ticker.add(() => { // terminado el paso, espera un momento y lo repite
  if (visible !== 'guias' || quieto || reducido || repite || !video.duration || video.seeking) return;
  const [de, a] = tramoVideo();
  if (video.currentTime < a - 0.06) return;
  video.pause();
  repite = gsap.timeline({ onComplete: () => { repite = null; } })
    .to(video, { opacity: 0, duration: 0.25 }, 1.5)
    .add(() => { video.currentTime = de; video.play().catch(() => {}); })
    .to(video, { opacity: 1, duration: 0.3 }, '+=0.12');
});
function ponerVideo() {
  clip('guias').classList.remove('hay');
  video.src = `videos/${abierta.dataset.video}.mp4`; // sin archivo queda el hueco
}
video.addEventListener('loadedmetadata', () => { ponerTramo(); if (reducido && !quieto) video.play().catch(() => {}); });
video.addEventListener('loadeddata', () => clip('guias').classList.add('hay'));
function abrir(t) {
  abierta = t;
  for (const p of pestanas) {
    const si = p === t;
    p.setAttribute('aria-selected', si);
    p.tabIndex = si ? 0 : -1;
    $('#' + p.getAttribute('aria-controls')).hidden = !si;
  }
  ponerVideo();
  verPaso(0);
  if (escenaGuias?.progress > 0.02) { // otra guía empieza por su primer paso
    volviendo = true;
    irA(escenaGuias.start + 2);
    gsap.delayedCall(0.9, () => { volviendo = false; escenaGuias.vars.onUpdate(escenaGuias); });
  }
}
pestanas.forEach((t, i) => {
  t.addEventListener('click', () => {
    abrir(t);
    if (!quieto) gsap.to(poses.guias, { ry: 375, duration: 1.1, ease: 'power3.inOut', overwrite: true, onComplete: () => { poses.guias.ry = 15; } });
  });
  t.addEventListener('keydown', (e) => {
    const a = { ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1, ArrowLeft: i - 1, Home: 0, End: pestanas.length - 1 }[e.key];
    if (a === undefined) return;
    e.preventDefault();
    const otra = pestanas[(a + pestanas.length) % pestanas.length];
    otra.focus();
    abrir(otra);
  });
});

/* ---------- Conversaciones con Lukia, dentro del celular ---------- */

const hilo = $('#hilo', celular), chatEstado = $('#chat-estado', celular), campo = $('.escribe .chico', celular);
const INVITA = campo.textContent, charlas = Object.keys(CHARLAS);
let turno = 0; // al empezar otra conversación, la anterior deja de escribir
let sola = true, sigue = 0; // sola: va pasando de pregunta en pregunta hasta que alguien elige una
async function conversar(cual) {
  const mio = ++turno, elegida = !sola;
  const cortada = async (ms) => { if (!quieto) await new Promise((r) => setTimeout(r, ms)); return mio !== turno; };
  sigue = (charlas.indexOf(cual) + 1) % charlas.length;
  $$('[data-charla]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.charla === cual));
  campo.textContent = INVITA;
  if (hilo.children.length && !quieto) {
    gsap.to([...hilo.children], { y: -28, autoAlpha: 0, duration: 0.35, stagger: 0.04, ease: 'power2.in' });
    if (await cortada(550)) return;
  }
  hilo.replaceChildren();
  const espera = Object.assign(document.createElement('div'), { className: 'burbuja ella espera' });
  for (const [quien, texto] of [['ella', '¡Hola! Soy Lukia, tu amiga para la plata.'], ...CHARLAS[cual]]) {
    if (quien === 'espera') {
      if (quieto) continue;
      espera.innerHTML = `<i></i><i></i><i></i>${texto}`;
      hilo.append(espera);
      chatEstado.textContent = 'Escribiendo…';
    } else {
      if (quien === 'yo' && !quieto) {
        campo.classList.add('escrito');
        for (let n = 1; n <= texto.length; n++) {
          campo.textContent = texto.slice(0, n);
          campo.scrollLeft = 9e3;
          if (await cortada(30)) return campo.classList.remove('escrito');
        }
        await cortada(260);
        campo.classList.remove('escrito');
        if (mio !== turno) return;
        campo.textContent = INVITA;
      }
      espera.remove();
      chatEstado.textContent = 'Tu amiga para la plata';
      const b = document.createElement('div');
      b.className = `burbuja ${quien} ${texto.includes('grafico') ? 'ancha' : ''}`;
      b.innerHTML = texto;
      hilo.append(b);
      if (quien === 'ella' && elegida) $('#respuesta').textContent = b.firstChild.textContent; // lo que oye un lector de pantalla
    }
    hilo.scrollTo({ top: hilo.scrollHeight, behavior: quieto ? 'auto' : 'smooth' });
    if (await cortada(quien === 'espera' ? 1200 : 800)) return;
  }
  if (sola && !quieto && !(await cortada(5200)) && !quieto) conversar(charlas[sigue]);
}
$$('[data-charla]').forEach((b) => b.addEventListener('click', () => { sola = false; conversar(b.dataset.charla); }));

/* ---------- Bucles: lo que hace el celular solo, mientras nadie mueve la página ---------- */

const toqueEn = (tl, punto, x, y, t) => tl.set(punto, { left: x, top: y }, t).fromTo(punto, { scale: 2.2, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 0.25, ease: 'power2.out' }, t).to(punto, { scale: 1.7, autoAlpha: 0, duration: 0.25 }, t + 0.3);

// De Inicio a Reportes y de vuelta: termina como empieza, por eso no se nota dónde se repite.
function bucleInicio() {
  const c = clip('inicio'), punto = $('.toque', c), casa = $('[data-b=casa]', c), reportes = $('[data-b=reportes]', c), tab = $$('.tab .i', c);
  const tl = gsap.timeline({ repeat: -1, paused: true, defaults: { duration: 0.6, ease: 'power3.inOut' } });
  const tocar = (x, t) => { toqueEn(tl, punto, x, '95%', t); tl.to(poses.gesto, { rx: 1.8, duration: 0.12, ease: 'power2.out' }, t + 0.2).to(poses.gesto, { rx: 0, duration: 0.6, ease: 'back.out(2.5)' }, t + 0.32); };
  const prender = (a, b, t) => tl.to(tab[a], { color: '#A6A3C4', duration: 0.25 }, t).to(tab[b], { color: '#C4B5FD', duration: 0.25 }, t);
  gsap.set(reportes, { xPercent: 100 });
  tocar('70.5%', 2.2);
  prender(0, 3, 2.5);
  tl.to(casa, { xPercent: -30 }, 2.55).to(reportes, { xPercent: 0 }, 2.55)
    .from($$('.dona circle', c), { strokeDasharray: '0 252', duration: 0.9, stagger: 0.09, ease: 'power2.out' }, 2.8)
    .from($$('li', c), { x: 22, autoAlpha: 0, duration: 0.4, stagger: 0.07, ease: 'power2.out' }, 3)
    .from($$('.dias i', c), { scaleY: 0, duration: 0.6, stagger: 0.04, ease: 'back.out(1.6)' }, 3.2);
  tocar('10%', 6.8);
  prender(3, 0, 7.1);
  tl.to(casa, { xPercent: 0 }, 7.15).to(reportes, { xPercent: 100 }, 7.15).to({}, { duration: 1.2 });
  return tl;
}
const bucles = { inicio: bucleInicio() };
function animar(si) {
  if (si) bucles[visible]?.play(0); else bucles[visible]?.pause(0);
  if (visible === 'guias') { if (!si) { video.pause(); repite?.kill(); repite = null; } else if (!video.src) ponerVideo(); else if (reducido) video.play().catch(() => {}); else ponerTramo(); }
  if (visible === 'lukia' && sola) { if (si || !hilo.children.length) conversar(charlas[sigue]); else if (!quieto) turno++; }
}

/* ---------- Al llegar a otra sección, la pantalla cambia (justo cuando el celular da la espalda) ---------- */

function alCambiar(n) {
  animar(false);
  visible = n;
  $$('.clip', celular).forEach((c) => c.classList.toggle('ver', c.dataset.clip === n));
  if (n === 'guias' && !video.src) ponerVideo();
  if (n === 'lukia' && quieto && !hilo.children.length) conversar(charlas[sigue]);
  if (quieto) return;
  animar(true);
  gsap.fromTo(poses.gesto, { ry: 9 }, { ry: 0, duration: 1.1, ease: 'elastic.out(1, .5)' });
}

/* ---------- Escenas guiadas por el scroll ---------- */

const alcance = (trigger, extra) => ({ trigger, start: 'top top', end: 'bottom bottom', scrub: 0.5, ...extra });

function escenaComparte(h) {
  const c = (n) => $(`[data-c=${n}]`, celular), pasos = $$('#comparte .paso'), p = poses.comparte;
  const tl = gsap.timeline({ defaults: { duration: 0.5, ease: 'power2.out' }, paused: reducido, scrollTrigger: reducido ? undefined : alcance('#comparte .alta') });
  const toque = $('.toque', clip('comparte'));
  const tocar = (x, y, t) => toqueEn(tl, toque, x, y, t);
  const pasar = (de, a, t) => tl.to(c(de), { autoAlpha: 0, duration: 0.25 }, t).fromTo(c(a), { autoAlpha: 0, y: 22 }, { autoAlpha: 1, y: 0 }, t + 0.15);
  const cambioPaso = (i, t) => tl.to(pasos[i - 1], { autoAlpha: 0, y: -40, duration: 0.4, ease: 'power2.in' }, t).fromTo(pasos[i], { autoAlpha: 0, y: 60 }, { autoAlpha: 1, y: 0 }, t + 0.35);

  gsap.set([c('leyendo'), c('constancia'), c('anotado'), c('casa'), hoja], { autoAlpha: 0 });
  gsap.set(c('hoja'), { yPercent: 110 });
  // el tercer paso comparte lado con el primero; el segundo habla desde el otro
  tl.to(p, { ry: 4, duration: 1.6 }, 0);
  tocar('50%', '60%', 0.7);
  tl.to(c('hoja'), { yPercent: 0 }, 1.15);
  tocar('21%', '85%', 1.9);

  // la constancia se despega de la pantalla y sale hacia quien mira
  cambioPaso(1, 2.4);
  tl.to(c('hoja'), { yPercent: 110 }, 2.4)
    .set(hoja, { autoAlpha: 1 }, 2.4).set($('.copia', celular), { autoAlpha: 0 }, 2.4)
    .to(p, { ry: -24, rx: 6, duration: 1.4, ease: 'power2.inOut' }, 2.4)
    .fromTo(h.position, { x: 0, y: 150, z: 20 }, { x: innerWidth < 1024 ? -12 : -150, y: 70, z: innerWidth < 1024 ? 90 : 190, duration: 1.4, ease: 'power2.inOut' }, 2.4)
    .to(h.rotation, { y: 0.5, z: 0.1, duration: 1.4, ease: 'power2.inOut' }, 2.4);
  pasar('pago', 'leyendo', 2.9);
  tl.fromTo($('.haz', hoja), { top: '0%', autoAlpha: 0 }, { top: '96%', autoAlpha: 1, duration: 1.1, ease: 'none' }, 3.9)
    .to($('.haz', hoja), { autoAlpha: 0, duration: 0.15 }, 5)
    .to($('.monto', hoja), { scale: 1.16, color: '#7C3AED', duration: 0.3 }, 4.4)
    // y vuelve a entrar, ya en LukIA
    .to(h.position, { x: 0, y: 60, z: 22, duration: 0.9, ease: 'power3.in' }, 5.2)
    .to(h.rotation, { y: 0, z: 0, duration: 0.9 }, 5.2)
    .to(h.scale, { x: 0.35, y: 0.35, duration: 0.9, ease: 'power3.in' }, 5.2)
    .to(hoja, { autoAlpha: 0, duration: 0.15 }, 6)
    .to(p, { ry: 8, rx: 2, duration: 1.4, ease: 'power2.inOut' }, 5.6);
  pasar('leyendo', 'constancia', 5.95);

  tocar('50%', '85.5%', 7.3);
  cambioPaso(2, 7.5);
  pasar('constancia', 'anotado', 7.7);
  tl.from($('.visto', celular), { scale: 0.2, rotation: -60, ease: 'back.out(2.5)' }, 7.8);
  pasar('anotado', 'casa', 8.8);
  tl.from($('.nueva', c('casa')), { scale: 0.8, autoAlpha: 0, y: -24, ease: 'back.out(2)' }, 9.3)
    .to(p, { ry: -6, duration: 1 }, 9).to({}, { duration: 0.6 });
  if (reducido) tl.progress(1);
}

const FECHA = new Intl.DateTimeFormat('es-PE', { weekday: 'long', day: 'numeric', month: 'long' });
function escenaAlcanza() {
  const raizA = $('#alcanza'), v = Object.fromEntries([...$$('[data-v]', clip('alcanza')), ...$$('[data-v]', raizA)].map((e) => [e.dataset.v, e]));
  const textos = $$('.estado', raizA), vara = $('.vara i', celular), orden = ['entra', 'aviso', 'sale'];
  const decir = (e, texto) => { if (e.textContent !== texto) e.textContent = texto; };
  let dia = 0;
  const ver = (x) => {
    const m = mesEn(acotar((x - 0.05) / 0.87)), falta = TOPE - m.gastado;
    poses.alcanza.ry = 24 - 30 * x; poses.alcanza.rx = 5 - 7 * x;
    vara.style.transform = `scaleX(${acotar(m.gastado / TOPE)})`;
    decir(v.cifra, `S/ ${Math.abs(falta)}`);
    decir(v.dia, falta < 0 ? `te pasaste, al ${m.dia} de diciembre` : `te quedan, al ${m.dia} de diciembre`);
    decir(v.diario, `Gastas unos ${soles(m.diario)} al día y tienes ${soles(m.tengo)}`);
    decir(v.salio, soles(m.gastado));
    decir(v.queda, falta < 0 ? `Te pasaste por ${soles(-falta)}` : `Te quedan ${soles(falta)}`);
    decir(v.mensaje, m.alcanza ? 'Vas bien: a este ritmo tu plata te dura hasta el 31 de diciembre.' : `A este ritmo te quedas sin plata el día ${m.hasta}.`);
    if (dia !== m.dia) { dia = m.dia; v.fecha.textContent = FECHA.format(new Date(2026, 11, dia)); }
    decir(v.pill, m.alcanza ? 'Te alcanza' : 'Ojo');
    v.pill.classList.toggle('ojo', !m.alcanza);
    if (raizA.dataset.estado !== m.estado) {
      if (raizA.dataset.estado && !quieto) gsap.fromTo(poses.gesto, { luz: -1.8 }, { luz: 2.4, duration: 1.1, ease: 'power1.out', overwrite: 'auto' }); // la constelación acusa el cambio
      raizA.dataset.estado = celular.dataset.estado = m.estado;
      textos.forEach((t, i) => t.classList.toggle('activo', i === orden.indexOf(m.estado)));
    }
  };
  ver(reducido ? 0.35 : 0);
  if (!reducido) ScrollTrigger.create(alcance('#alcanza .alta', { scrub: false, onUpdate: (s) => ver(s.progress) }));
}

function escenaPasos() {
  verPaso(0);
  if (reducido) return;
  const ver = (s) => { if (!volviendo) verPaso(s.progress * pasosDe().length); };
  escenaGuias = ScrollTrigger.create(alcance('#guias .alta', { scrub: false, onUpdate: ver, onRefresh: ver }));
}

function titulosGigantes() {
  for (const t of $$('.gigante')) {
    const s = SplitText.create(t, { type: 'words, chars' });
    gsap.to(s.words, { yPercent: -70, autoAlpha: 0, stagger: 0.12, ease: 'power1.in', scrollTrigger: { trigger: t, start: 'top 6%', end: 'bottom 8%', scrub: 0.4 } });
    gsap.from(s.chars, { yPercent: (i) => 60 + (i % 4) * 45, rotation: (i) => (i % 2 ? 9 : -9), autoAlpha: 0, stagger: 0.04, ease: 'power2.out', scrollTrigger: { trigger: t, start: 'top 95%', end: 'top 35%', scrub: 0.4 } });
  }
}

/* ---------- Camino a Google Play: una constelación que se enciende hasta donde vamos ---------- */

const ruta = $('.ruta'), hitos = $$('.ruta li'), luz = $('.luz');
const ahora = hitos.findIndex((h) => h.classList.contains('ahora'));
let cortes = [];
function trazarRuta() {
  const r = ruta.getBoundingClientRect();
  const puntos = $$('.astro', ruta).map((a) => { const q = a.getBoundingClientRect(); return [q.left + q.width / 2 - r.left, q.top + q.height / 2 - r.top]; });
  const camino = (ps) => 'M' + ps.map((q) => q.join(' ')).join('L');
  $('.falta').setAttribute('d', camino(puntos.slice(ahora)));
  luz.setAttribute('d', camino(puntos.slice(0, ahora + 1)));
  let suma = 0;
  const largos = puntos.slice(0, ahora + 1).map((q, i, l) => (suma += i ? Math.hypot(q[0] - l[i - 1][0], q[1] - l[i - 1][1]) : 0));
  cortes = largos.map((l) => l / suma);
}
const encender = (p) => {
  luz.style.strokeDashoffset = 1 - p;
  hitos.forEach((h, i) => h.classList.toggle('prendida', i <= ahora && p > 0 && p >= cortes[i] - 0.01));
};

/* ---------- Entradas y salidas: cada sección a su manera ---------- */

function entradas() {
  const al = (trigger, start = 'top 80%') => ({ trigger, start, toggleActions: 'play none none reverse' });
  // el texto de la portada se va antes que el celular
  if (innerWidth >= 1024) gsap.to('#inicio h1, .tras-h1', { y: -90, autoAlpha: 0, stagger: 0.06, ease: 'power1.in', scrollTrigger: { trigger: '#inicio', start: 'bottom 135%', end: 'bottom 70%', scrub: 0.4 } });
  // Lukia: las preguntas llegan como mensajes
  SplitText.create('#lukia h2', { type: 'lines', mask: 'lines', linesClass: 'renglon', autoSplit: true, onSplit: (s) => gsap.from(s.lines, { yPercent: 110, duration: 1, stagger: 0.1, ease: 'power4.out', scrollTrigger: al('#lukia h2') }) });
  gsap.from('.preguntas div', { x: -70, scale: 0.7, autoAlpha: 0, transformOrigin: '0 100%', duration: 0.8, stagger: 0.16, ease: 'back.out(1.5)', scrollTrigger: al('.preguntas') });
  // Guías: los pasos se acomodan de derecha a izquierda, en fila
  if (innerWidth >= 1024) gsap.from('#g-instalar li', { x: 90, autoAlpha: 0, duration: 0.9, stagger: 0.1, ease: 'power3.out', scrollTrigger: al('#guias .pestanas') });
  // Lucas e IA: el texto se enciende al ritmo de quien lee
  for (const p of $$('#porque p')) gsap.from(SplitText.create(p, { type: 'words', aria: 'none' }).words, { opacity: 0.16, stagger: 0.1, ease: 'none', scrollTrigger: { trigger: p, start: 'top 82%', end: 'bottom 52%', scrub: 0.3 } });
  // Preguntas: las líneas se abren
  gsap.from('.duda', { scaleX: 0.6, autoAlpha: 0, transformOrigin: '0 50%', duration: 0.8, stagger: 0.07, ease: 'power3.out', scrollTrigger: al('.dudas') });
  // Descargar: las letras llegan sueltas, como las estrellas, y arman la frase
  gsap.from(SplitText.create('#descargar h2', { type: 'words, chars' }).chars, { x: () => gsap.utils.random(-260, 260), y: () => gsap.utils.random(-180, 180), rotation: () => gsap.utils.random(-70, 70), scale: 0.3, autoAlpha: 0, duration: 1.3, stagger: { each: 0.018, from: 'random' }, ease: 'power3.out', scrollTrigger: al('#descargar h2', 'top 85%') });
}

// La portada: primero llegan las estrellas, después el título, el texto, el botón y el menú.
let entro = false;
function entrada() {
  if (entro) return;
  entro = true;
  raiz.classList.remove('cargando');
  if (reducido) return;
  fugaces(true);
  const tl = gsap.timeline({ delay: 0.9 });
  SplitText.create('h1', { type: 'lines', mask: 'lines', linesClass: 'renglon', autoSplit: true, onSplit: (s) => gsap.from(s.lines, { yPercent: 110, duration: 1.2, delay: 0.9, stagger: 0.12, ease: 'power4.out' }) });
  tl.from('.sigue-h1', { autoAlpha: 0, y: 24, duration: 0.9, stagger: 0.14, ease: 'power3.out' }, 0.55)
    .from('header', { yPercent: -100, autoAlpha: 0, duration: 0.9, ease: 'power3.out' }, 0.9);
  addEventListener('scroll', () => tl.timeScale(4), { once: true, passive: true });
}

/* ---------- Descargar y compartir ---------- */

const aviso = $('#aviso');
function avisar(html) {
  aviso.innerHTML = html;
  gsap.killTweensOf(aviso);
  gsap.timeline().fromTo(aviso, { y: 40, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: quieto ? 0 : 0.5, ease: 'back.out(1.6)' }).to(aviso, { autoAlpha: 0, duration: 0.3 }, 9);
}
$$('a[href$=".apk"]').forEach((a) => a.addEventListener('click', () => avisar(/Android/.test(navigator.userAgent)
  ? 'Descargando LukIA. Cuando termine, <a href="#guias">sigue la guía para instalarla</a>.'
  : 'Este archivo es para Android. Desde tu celular es más fácil: <a href="#descargar">escanea el código QR</a>.')));
$('#compartir').addEventListener('click', async () => {
  const datos = { title: 'LukIA', text: 'Lleva la cuenta de tu plata casi sin anotar nada.', url: new URL('.', location.href).href };
  if (navigator.share) return navigator.share(datos).catch(() => {}); // cancelar no es un error
  await navigator.clipboard.writeText(datos.url).then(() => avisar('Enlace copiado. Pégalo donde quieras.'), () => avisar(`Copia este enlace: ${datos.url}`));
});

/* ---------- Arranque ---------- */

async function arrancar() {
  setTimeout(entrada, 1800); // con internet lento el texto no espera a las estrellas
  const [{ crearEscenario }] = await Promise.all([traer, document.fonts.ready]); // las letras se parten con la fuente ya puesta
  const escenario = crearEscenario({ celular, recibo: hoja, poses, alCambiar });
  escenaComparte(escenario.recibo);
  escenaAlcanza();
  escenaPasos();
  trazarRuta();
  raiz.classList.add('lista');
  entrada();

  if (reducido) encender(1);
  else {
    titulosGigantes();
    entradas();
    ScrollTrigger.create({ trigger: hitos[0], start: 'center 70%', endTrigger: hitos[ahora], end: 'center 62%', onUpdate: (s) => encender(s.progress) });
  }

  // El scroll suave es para rueda y teclado; en pantallas táctiles manda el del sistema.
  const lenis = reducido ? null : new Lenis({ anchors: { offset: 0 }, lerp: 0.11 });
  lenis?.on('scroll', ScrollTrigger.update);
  if (lenis) irA = (y) => lenis.scrollTo(y, { duration: 0.8 });
  gsap.ticker.lagSmoothing(0);

  const portada = $('#inicio'), angosto = matchMedia('(max-width: 1023px)');
  const avancePortada = () => {
    const r = portada.getBoundingClientRect();
    if (!angosto.matches) return acotar(-r.top / (r.height - innerHeight));
    const a = $$('[data-telefono=inicio]').at(-1).getBoundingClientRect(); // 0 arriba del todo, 1 con el celular centrado
    return acotar(scrollY / (scrollY + a.top + a.height / 2 - innerHeight / 2));
  };
  gsap.ticker.add((t) => { lenis?.raf(t * 1000); escenario.pintar(t, { quieto, avance: avancePortada() }); });

  addEventListener('resize', () => escenario.medir());
  new ResizeObserver(trazarRuta).observe(ruta);
  // abrir una pregunta o cambiar de guía mueve lo que sigue
  const recalcular = gsap.delayedCall(0.25, () => ScrollTrigger.refresh()).pause();
  new ResizeObserver(() => recalcular.restart(true)).observe(document.body);

  const b = $('.pausa');
  const decir = () => {
    const dice = quieto ? 'Activar las animaciones' : 'Pausar las animaciones';
    b.setAttribute('aria-label', dice); b.title = dice;
    $('use', b).setAttribute('href', quieto ? '#i-seguir' : '#i-pausa');
    raiz.classList.toggle('quieto', quieto);
  };
  b.addEventListener('click', () => { quieto = !quieto; decir(); animar(!quieto); fugaces(!quieto); });
  decir();

  const enlaces = $$('header nav a');
  const seccion = new IntersectionObserver((es) => es.forEach((e) => {
    const a = enlaces.find((l) => l.hash === '#' + e.target.id);
    if (a) e.isIntersecting ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current');
  }), { rootMargin: '-50% 0px -50% 0px' });
  $$('main > section').forEach((s) => seccion.observe(s));
}
arrancar();
