import { gsap } from 'gsap';

/* Estrellas fugaces: cada una elige su lugar, ángulo, largo, velocidad y tono.
   El cielo se reparte en 12 zonas barajadas, así dos seguidas nunca salen del mismo sitio. */

const TONOS = ['#DDD6FE', '#C4B5FD', '#A78BFA', '#9F7AFF', '#A5B4FC'];
const { random, shuffle } = gsap.utils;
const libres = Array.from({ length: 8 }, () => {
  const e = document.createElement('i');
  e.className = 'fugaz';
  e.ariaHidden = 'true';
  document.body.prepend(e);
  return e;
});
let zonas = [], lado = 1, espera;

function lanzar(cerca, angulo) {
  const e = libres.pop();
  if (!e) return;
  if (!zonas.length) zonas = shuffle([...Array(12).keys()]);
  const zona = zonas.pop(), W = innerWidth, H = innerHeight;
  const x = ((zona % 4) + random(0.1, 0.9)) * (W / 4), y = (Math.floor(zona / 4) + random(0, 0.8)) * (H / 3);
  // cerca (0 a 1): las próximas son largas, gruesas y brillantes; las lejanas, cortas y tenues
  const largo = gsap.utils.interpolate(45, Math.min(260, W * 0.42), cerca) * random(0.8, 1.2);
  const viaje = largo * random(2.2, 3.4), dura = random(1, 1.5) + (1 - cerca) * 0.7;
  const dx = (Math.cos(angulo) * viaje) / 2, dy = (Math.sin(angulo) * viaje) / 2;
  e.style.cssText = `width:${largo}px;height:${1 + cerca * 1.6}px;--tono:${random(TONOS)}`;
  gsap.timeline({ onComplete: () => libres.unshift(e) })
    .fromTo(e, { x: x - dx - largo, y: y - dy, rotation: (angulo * 180) / Math.PI }, { x: x + dx - largo, y: y + dy, duration: dura, ease: 'sine.in' })
    .fromTo(e, { scaleX: 0.05, opacity: 0 }, { scaleX: 1, opacity: 0.5 + cerca * 0.5, duration: dura * 0.45, ease: 'sine.out' }, 0)
    .to(e, { scaleX: 0.25, opacity: 0, duration: dura * 0.5, ease: 'sine.inOut' }, dura * 0.5);
}

function seguir() {
  if (Math.random() < 0.35) lado = -lado;
  const caida = random(0.3, 1.05), angulo = lado > 0 ? caida : Math.PI - caida; // siempre hacia abajo
  const grupo = Math.random() < 0.2 ? Math.round(random(3, 5)) : 1; // de vez en cuando, una lluvia que comparte rumbo
  for (let i = 0; i < grupo; i++) gsap.delayedCall(i && random(0.1, 1.3), () => espera && lanzar(Math.random() ** 1.7, angulo + random(-0.06, 0.06)));
  espera = gsap.delayedCall(Math.min(4.5, 0.5 - Math.log(1 - Math.random()) * 1.3) + (grupo - 1) * 0.5, seguir); // a veces casi seguidas, a veces con calma
}

/** Las que ya van cayendo terminan su camino: pausar o seguir no corta ninguna a la mitad. */
export function fugaces(si) {
  if (si && !espera) espera = gsap.delayedCall(0.6, seguir);
  else if (!si) { espera?.kill(); espera = null; }
}
