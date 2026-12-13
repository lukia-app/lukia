// Pantallas de la app recreadas en HTML, con datos inventados. No son capturas.
import { ENTRO, soles, TOPE } from './cuentas.js';

const icono = (n) => `<svg class="i"><use href="#i-${n}"/></svg>`;
// Íconos propios de cada medio de pago (app/src/componentes/LogoMedio.tsx), no los logos oficiales
const YAPE = '<svg class="medio" viewBox="0 0 40 40"><rect width="40" height="40" rx="11" fill="#6B2180"/><path d="M12 11 19.5 20.5 27 11M19.5 20.5V30" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="28" cy="28" r="3.2" fill="#2DD4BF"/></svg>';
const EFECTIVO = '<svg class="medio" viewBox="0 0 40 40"><rect width="40" height="40" rx="11" fill="#15803D"/><rect x="7" y="12" width="26" height="16" rx="3" fill="#BBF7D0"/><circle cx="20" cy="20" r="4.5" fill="#15803D"/></svg>';
const tab = `<div class="tab"><svg class="i si"><use href="#i-casa"/></svg>${icono('lista')}<b>${icono('mas')}</b>${icono('torta')}${icono('ajustes')}</div>`;
const movimiento = (ico, medio, quien, detalle, monto, clase = '') =>
  `<div class="fila ${clase}"><span class="loseta">${icono(ico)}${medio}</span><div><div style="font-size:.88em">${quien}</div><div class="chico">${detalle}</div></div><span class="monto negativo" style="font-size:.88em">− ${soles(monto)}</span></div>`;


export const recibo = `<span class="ok">${icono('check')}</span><strong>Pago enviado</strong><span class="monto">S/ 23.00</span><small>Para Rosa Quispe M.</small><small>12 dic 2026, 10:35 a. m.</small><i class="haz"></i>`;

const categorias = (cual) => ['Comida y menú', 'Pasajes', 'Universidad', 'Celular e internet', 'Salidas', 'Compras', 'Salud', 'Yape a personas', 'Otros']
  .map((c) => `<span class="${c === cual ? 'si' : ''}">${c}</span>`).join('');
const lukiaFoto = `<span class="loseta foto">${icono('chispas')}</span>`;

const casa = `<div><span class="chico">sábado, 12 de diciembre</span><h4>¿Me alcanza?</h4></div>
  <div class="hero"><span class="pill">Te alcanza</span><strong>Vas bien: a este ritmo tu plata te dura hasta el 31 de diciembre.</strong></div>
  <div class="dos"><div class="caja"><span class="chico">Entró este mes</span><div class="monto positivo">S/ 640.00</div></div><div class="caja"><span class="chico">Salió este mes</span><div class="monto negativo">S/ 231.50</div></div></div>
  <div class="fila entre"><strong>Lo último</strong><span class="chico">Ver todo</span></div>
  ${movimiento('comida', YAPE, 'Rosa Quispe M.', 'Comida y menú, hoy', 23, 'nueva')}
  ${movimiento('bus', EFECTIVO, 'Pasaje', 'Pasajes, hoy', 2.5)}${movimiento('comida', EFECTIVO, 'Menú', 'Comida y menú, ayer', 8)}`;
export const inicio = casa + tab;

const VUELTA = 2 * Math.PI * 40;
/** Los arcos de una torta de gastos: [nombre, monto, color]. */
function arcos(gastos) {
  const total = gastos.reduce((s, g) => s + g[1], 0);
  let giro = 0;
  return gastos.map(([, n, c]) => {
    const largo = (n / total) * VUELTA;
    const arco = `<circle cx="50" cy="50" r="40" stroke="${c}" stroke-dasharray="${largo - 1.5} ${VUELTA}" stroke-dashoffset="${-giro}"/>`;
    giro += largo;
    return arco;
  }).join('');
}
const leyenda = (gastos, escribir) => `<ul>${gastos.map(([n, m, c]) => `<li style="--c:${c}">${n}<span>${escribir(m)}</span></li>`).join('')}</ul>`;

// Suman los S/ 231.50 de la pantalla de inicio
const MES = [['Comida y menú', 96, '#A78BFA'], ['Pasajes', 52.5, '#38BDF8'], ['Salidas', 45, '#F472B6'], ['Celular e internet', 30, '#FBBF24'], ['Otros', 8, '#64748B']];
const POR_DIA = [28, 12, 46, 20, 9, 34, 15, 58, 22, 40, 18, 70];
const reportes = `<div><span class="chico">diciembre de 2026</span><h4>Reportes</h4></div>
  <div class="caja pila"><strong class="mini">¿En qué se fue la plata?</strong><div class="dona"><svg viewBox="0 0 100 100">${arcos(MES)}</svg><div><span class="chico">Salió</span><span class="monto">S/ 231.50</span></div></div>${leyenda(MES, soles)}</div>
  <div class="caja pila"><strong class="mini">Día por día</strong><div class="dias">${POR_DIA.map((h) => `<i style="height:${h}%"></i>`).join('')}</div></div>`;

export const PANTALLAS = {
  // Dos pestañas de la app: el bucle de la portada va de una a la otra y vuelve
  inicio: `<div class="capa" data-b="casa">${casa}</div><div class="capa" data-b="reportes">${reportes}</div>${tab}<i class="toque"></i>`,

  comparte: `
    <div class="capa pago" data-c="pago"><div class="recibo copia">${recibo}</div><div class="btn pagos">${icono('share')}Compartir</div></div>
    <div class="hoja" data-c="hoja"><strong>Compartir con</strong><div>
      <figure><span class="luk"><svg><use href="#logo"/></svg></span><figcaption>Anotar en LukIA</figcaption></figure>
      <figure><span>${icono('imagen')}</span><figcaption>Galería</figcaption></figure>
      <figure><span>${icono('mas')}</span><figcaption>Más</figcaption></figure></div></div>
    <div class="capa centro" data-c="leyendo"><svg class="logo-vivo"><use href="#logo"/></svg><span class="chico">Leyendo tu constancia…</span></div>
    <div class="capa" data-c="constancia"><div class="fila">${icono('cerrar')}<h4 class="sub">Tu constancia</h4></div>
      <div class="caja pila"><div class="pastillas"><span class="si">Gasto</span><span>Ingreso</span></div>
        <span class="monto negativo grande">− S/ 23.00</span><span class="chico">Rosa Quispe M.<br>Yape, sábado 12 de diciembre, 10:35 a. m.</span>
        <strong class="mini">¿En qué fue?</strong><div class="pastillas">${categorias('Comida y menú')}</div></div>
      <div class="fila chico">${icono('lock')}<span>La leí en tu celular. La imagen y los nombres no se suben a internet.</span></div>
      <div class="abajo"><div class="btn">Guardar</div><div class="btn hueco">Corregir monto</div></div></div>
    <div class="capa centro" data-c="anotado"><span class="visto">${icono('check')}</span><h4>Anotado</h4><span class="chico">Lo verás en tu inicio de LukIA</span></div>
    <div class="capa" data-c="casa">${inicio}</div>
    <i class="toque"></i>`,

  alcanza: `<div class="capa"><div><span class="chico" data-v="fecha"></span><h4>¿Me alcanza?</h4></div>
    <div class="hero"><span class="pill" data-v="pill"></span><strong data-v="mensaje" style="min-height:3.9em"></strong><span class="chico" data-v="diario"></span></div>
    <div class="caja fila">${lukiaFoto}<div><strong class="mini">Pregúntale a Lukia</strong><div class="chico">Gráficos y planes de ahorro.</div></div></div>
    <div class="dos"><div class="caja"><span class="chico">Entró este mes</span><div class="monto positivo">${soles(ENTRO)}</div></div><div class="caja"><span class="chico">Salió este mes</span><div class="monto negativo" data-v="salio"></div></div></div>
    <div class="caja"><strong class="mini" data-v="queda"></strong><div class="vara"><i></i></div><span class="chico">Tu tope del mes es ${soles(TOPE)}</span></div>${tab}</div>`,

  lukia: `<div class="capa chat"><div class="fila cabeza">${lukiaFoto}<div><strong>Lukia</strong><div class="chico" id="chat-estado">Tu amiga para la plata</div></div></div>
    <div class="hilo" id="hilo"></div><div class="fila escribe"><span class="chico">Escríbele a Lukia</span><b>${icono('mic')}</b></div></div>`,

  // Los huecos para los videos. Reemplaza public/videos/<nombre>.mp4 (vertical, 786 × 1682) y aparece solo. Los de ahora los hace videos/crear.mjs.
  guias: `<div class="capa centro hueco"><b class="paso-num"></b><h4 data-hueco></h4><span class="chico">Cargando el video…</span></div>
    <video muted playsinline preload="auto" tabindex="-1"></video>`,

  descargar: `<div class="capa centro"><div class="qr"><img src="/img/qr.svg" alt=""></div><h4>Apunta tu cámara</h4><span class="chico">Escanéalo con el celular donde quieres LukIA</span></div>`,
};

/* ---------- Conversaciones con Lukia ---------- */

const GASTOS = [['Comida y menú', 160, '#A78BFA'], ['Pasajes', 96, '#38BDF8'], ['Salidas', 80, '#F472B6'], ['Celular e internet', 40, '#FBBF24'], ['Otros', 24, '#64748B']];
const graficoGasto = `<div class="grafico"><b>¿En qué se fue la plata?</b><div class="reparto"><svg viewBox="0 0 100 100" aria-hidden="true">${arcos(GASTOS)}</svg>${leyenda(GASTOS, (m) => `S/ ${m}`)}</div></div>`;
// de S/ 500 el día 1 a S/ 85 el 31, gastando parejo; hoy es 13
const graficoLlego = `<div class="grafico"><b>Así llegas a fin de mes</b><svg class="linea" viewBox="0 0 300 130" role="img" aria-label="Tu plata baja de S/ 500 el día 1 a S/ 334 hoy y a S/ 85 el 31">
  <path d="M0 110H300" stroke="#2A2D4D"/><path class="hoy" pathLength="1" d="M0 10 120 43.2" fill="none" stroke="#A78BFA" stroke-width="3" stroke-linecap="round"/>
  <g class="luego"><path d="M120 43.2 300 93" fill="none" stroke="#A78BFA" stroke-width="3" stroke-dasharray="1 8" stroke-linecap="round"/><circle cx="120" cy="43.2" r="5" fill="#EDE9FE"/><circle cx="300" cy="93" r="5" fill="#34D399"/>
  <text x="120" y="30" text-anchor="middle">hoy, S/ 334</text><text x="300" y="80" text-anchor="end">S/ 85</text></g><text x="0" y="126">1 dic</text><text x="300" y="126" text-anchor="end">31 dic</text></svg></div>`;
const PLAN = [[7, 378], [14, 756], [21, 1134], [28, 1500]]; // 28 semanas a S/ 54
const graficoPlan = `<div class="grafico"><div class="meta"><b>Meta: laptop</b><span class="monto">S/ 1500.00</span></div><div class="meta"><span>Aparta</span><span><strong>S/ 54.00</strong> por semana</span></div>
  <div class="columnas">${PLAN.map(([s, m], i) => `<div>S/ ${m}<i style="--h:${(m / 1500) * 70}%;--d:${0.2 + i * 0.12}s"></i>sem. ${s}</div>`).join('')}</div><span>Bájale a: Salidas</span></div>`;

export const CHARLAS = {
  gasto: [['yo', '¿En qué gasto más?'], ['espera', 'Revisando tus gastos…'], ['espera', 'Armando el gráfico…'], ['ella', `Lo que más se lleva tu plata es Comida y menú: 40% de lo que gastaste este mes.${graficoGasto}`]],
  llego: [['yo', '¿Llego a fin de mes?'], ['espera', 'Revisando tus gastos…'], ['ella', `Sí llegas. Si sigues gastando como hasta hoy, a fin de mes te quedarían S/ 85.00.${graficoLlego}`]],
  plan: [['yo', 'Ármame un plan de ahorro'], ['espera', 'Pensando…'], ['ella', '¡Vamos! ¿Para qué quieres juntar y cuánto necesitas?'], ['yo', 'Una laptop de 1500 soles, para fines de junio'], ['espera', 'Haciendo las cuentas de tu plan…'], ['ella', `Se puede. Quedan 28 semanas, así que te toca apartar un poquito en cada una.${graficoPlan}`]],
};
