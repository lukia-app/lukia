// La capa 3D de toda la página: las estrellas y un único celular que viaja de sección en sección.
// El cuerpo del celular es WebGL; la pantalla es HTML puesto encima con la misma cámara, para que se lea nítida.
import * as T from 'three';
import { CSS3DObject, CSS3DRenderer } from 'three/addons/renderers/CSS3DRenderer.js';
import { acotar } from './cuentas.js';

const ANCHO = 314, ALTO = 656, FONDO = 34; // px del celular a escala 1 (igual que .cel en estilos.css)
const LOGO_ATRAS = 66, LOGO_Y = -20;       // tamaño y altura del logo grabado en la parte de atrás
const RAD = Math.PI / 180;

export const suave = (x) => { const t = acotar(x); return t * t * (3 - 2 * t); };
export const tramo = (p, a, b) => acotar((p - a) / (b - a));
const mezcla = (a, b, t) => a + (b - a) * t;
const azar = (a = 1, b = 0) => b + Math.random() * (a - b);

/* ---------- Figuras que arman las estrellas, en coordenadas del dibujo original ---------- */

const LOGO = { nodos: [[34, 72], [45.5, 60.5], [70.7, 72]], estrella: [34, 27], trazos: ['M34 27V72H70.7L45.5 60.5 34 27', 'M45.5 60.5 34 72'] };
const FIGURAS = {
  logo: { centro: [49, 46], radio: 36, ...LOGO },
  soles: { centro: [62, 50], radio: 46, nodos: [[62, 26], [26, 32], [45, 46], [64, 62], [24, 68], [74, 88]], estrella: [98, 12], trazos: ['M62 26C56 12 27 12 26 32C25 48 64 44 64 62C64 84 32 84 24 68', 'M98 12 74 88'] },
  alza: { centro: [50, 46], radio: 46, nodos: [[6, 78], [26, 58], [44, 66], [68, 34]], estrella: [94, 12], trazos: ['M6 78 26 58 44 66 68 34 94 12', 'M6 90H94'] },
};
const PUNTAS = [[0, -12], [2.5, -2.5], [12, 0], [2.5, 2.5], [0, 12], [-2.5, 2.5], [-12, 0], [-2.5, -2.5]];

function prepararFigura({ centro, radio, nodos, estrella, trazos }, cuantas) {
  const norma = ([x, y]) => [(x - centro[0]) / radio, -(y - centro[1]) / radio];
  const caminos = trazos.map((d) => { const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); return [p, p.getTotalLength()]; });
  const largo = caminos.reduce((s, c) => s + c[1], 0);
  const puntos = new Float32Array(cuantas * 3), talla = new Float32Array(cuantas);
  for (let i = 0; i < cuantas; i++) {
    let x, y, z = azar(0.03, -0.03), t = azar(8.5, 3.2);
    if (i < nodos.length) { [x, y] = norma(nodos[i]); z = 0.02; t = 62; } // los astros grandes
    else if (i === nodos.length) { [x, y] = norma(estrella); z = 0.02; t = 130; }
    else if (i < cuantas * 0.3) { // relleno de la estrella de cuatro puntas
      const a = Math.floor(azar(8)), q = PUNTAS[a], s = PUNTAS[(a + 1) % 8], k = azar(), r = Math.sqrt(azar());
      [x, y] = norma([estrella[0] + mezcla(q[0], s[0], k) * r, estrella[1] + mezcla(q[1], s[1], k) * r]);
    } else if (i < cuantas * 0.42) { // corona de cada nodo
      const n = nodos[i % nodos.length], a = azar(2 * Math.PI), r = azar(4.6, 3);
      [x, y] = norma([n[0] + Math.cos(a) * r, n[1] + Math.sin(a) * r]);
    } else {
      let l = azar(largo), c = 0;
      while (l > caminos[c][1]) l -= caminos[c++][1];
      const p = caminos[c][0].getPointAtLength(l);
      [x, y] = norma([p.x, p.y]);
      x += azar(0.012, -0.012); y += azar(0.012, -0.012);
    }
    puntos.set([x, y, z], i * 3);
    talla[i] = t;
  }
  const lineas = caminos.flatMap(([p, l]) => Array.from({ length: 48 }, (_, i) => [i, i + 1].flatMap((j) => { const q = p.getPointAtLength((l * j) / 48); return [...norma([q.x, q.y]), 0]; })).flat());
  return { puntos, talla, lineas: new Float32Array(lineas) };
}

/* ---------- El cuerpo del celular ---------- */

// Lo que el celular refleja: un cuarto oscuro con paneles de luz largos, como en una foto de producto.
// Al girar, cada panel cruza el vidrio y el metal como una franja.
function estudio() {
  const s = new T.Scene();
  s.background = new T.Color('#2B1A4C');
  const panel = (color, fuerza, w, h, x, y, z, giro = 0) => {
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(fuerza), side: T.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); m.rotateZ(giro); s.add(m);
  };
  panel('#F4F2FF', 5, 9, 2.2, 0, 8, 3);      // techo
  panel('#DDD6FE', 7, 1, 11, -6, 1, 5);      // franja fina, izquierda
  panel('#A78BFA', 4, 2.6, 11, 7, 0, 3);     // franja ancha, derecha
  panel('#C4B5FD', 1.5, 1.6, 16, 1.5, 0, 8, 0.5); // franja inclinada de frente: la que cruza la espalda
  panel('#A78BFA', 0.55, 5, 14, -3.5, 2, 8, 0.5);
  panel('#7C3AED', 5, 3, 10, -7, 0, -4);     // contraluz
  panel('#C4B5FD', 6, 0.7, 11, 4, 1, -7);
  panel('#4C1D95', 3, 14, 5, 0, -8, 0);      // piso
  return s;
}

function redondeado(w, h, r) {
  const s = new T.Shape(), x = w / 2, y = h / 2;
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0);
  s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2);
  s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI);
  s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5);
  return s;
}

function cuerpoCelular() {
  const g = new T.Group();
  const metal = new T.MeshPhysicalMaterial({ color: '#8A63CC', metalness: 1, roughness: 0.26, clearcoat: 0.5 });
  const vidrio = new T.MeshPhysicalMaterial({ color: '#7F4FA8', metalness: 0.6, roughness: 0.27, clearcoat: 1, clearcoatRoughness: 0.12 });
  const negro = new T.MeshPhysicalMaterial({ color: '#05060F', metalness: 0.4, roughness: 0.08, clearcoat: 1 });
  const lente = new T.MeshPhysicalMaterial({ color: '#120B33', metalness: 0.6, roughness: 0.05, clearcoat: 1, iridescence: 1, iridescenceIOR: 1.8 });
  const poner = (geo, mat, x = 0, y = 0, z = 0, en = g) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); en.add(m); return m; };

  const bisel = 5;
  const marco = new T.ExtrudeGeometry(redondeado(ANCHO - 2, ALTO - 2, 45), { depth: FONDO - bisel * 2, bevelThickness: bisel, bevelSize: 4, bevelSegments: 5, curveSegments: 20 });
  poner(marco, metal, 0, 0, -FONDO / 2 + bisel);
  for (const [x, y, h] of [[1, 120, 62], [-1, 150, 34], [-1, 92, 46], [-1, 36, 46]]) poner(new T.BoxGeometry(5, h, 9), metal, x * (ANCHO / 2 + 4), y);

  const atras = new T.Group();
  atras.rotation.y = Math.PI;
  atras.position.z = -FONDO / 2 - 0.4;
  g.add(atras);
  poner(new T.ShapeGeometry(redondeado(ANCHO - 8, ALTO - 8, 42), 20), vidrio, 0, 0, 0, atras);
  poner(new T.ExtrudeGeometry(redondeado(92, 168, 32), { depth: 5, bevelThickness: 2, bevelSize: 2, curveSegments: 16 }), vidrio, -88, 224, 0, atras);
  for (const y of [262, 188]) {
    poner(new T.CylinderGeometry(29, 30, 8, 40).rotateX(Math.PI / 2), metal, -88, y, 10, atras);
    poner(new T.CylinderGeometry(24, 24, 8.6, 40).rotateX(Math.PI / 2), negro, -88, y, 10.4, atras);
    poner(new T.TorusGeometry(15, 1.1, 8, 40), metal, -88, y, 14.8, atras);
    poner(new T.SphereGeometry(13.5, 32, 16), lente, -88, y, 14, atras).scale.z = 0.35; // curvo: recoge las luces del estudio
  }
  poner(new T.CircleGeometry(7, 24), new T.MeshBasicMaterial({ color: '#EDE9FE' }), -22, 262, 0.6, atras); // flash
  poner(new T.RingGeometry(7, 9, 24), metal, -22, 262, 0.7, atras);
  // el logo de LukIA, encendido, en las mismas coordenadas que la constelación
  const { centro, radio } = FIGURAS.logo, k = LOGO_ATRAS / radio;
  const aqui = ([x, y]) => new T.Vector2((x - centro[0]) * k, -(y - centro[1]) * k + LOGO_Y);
  const lila = new T.MeshBasicMaterial({ color: '#A78BFA', transparent: true }), claro = new T.MeshBasicMaterial({ color: '#EDE9FE', transparent: true });
  const [a, b, c] = LOGO.nodos, e = LOGO.estrella;
  for (const [p, q] of [[e, a], [a, c], [c, b], [b, e], [b, a]]) {
    const u = aqui(p), v = aqui(q), m = poner(new T.PlaneGeometry(u.distanceTo(v), 4), lila, (u.x + v.x) / 2, (u.y + v.y) / 2, 0.6, atras);
    m.rotation.z = v.clone().sub(u).angle();
  }
  for (const n of LOGO.nodos) { const p = aqui(n); poner(new T.CircleGeometry(10, 28), lila, p.x, p.y, 0.8, atras); poner(new T.CircleGeometry(6.5, 28), claro, p.x, p.y, 1, atras); }
  const pe = aqui(e);
  poner(new T.ShapeGeometry(new T.Shape(PUNTAS.map(([x, y]) => new T.Vector2(x * k, -y * k)))), lila, pe.x, pe.y, 1.1, atras);
  g.grabado = (o) => { lila.opacity = claro.opacity = o; };
  return g;
}

/* ---------- Estrellas ---------- */

const VERTICE = `attribute float talla; attribute float brillo; varying float vB; varying float vT; uniform float uPx;
void main(){ vB = brillo; vec4 m = modelViewMatrix * vec4(position,1.); gl_Position = projectionMatrix * m; vT = talla; gl_PointSize = talla * uPx / -m.z; }`;
const FRAGMENTO = `varying float vB; varying float vT;
void main(){ vec2 p = abs(gl_PointCoord*2.-1.); float d = length(p);
  float nucleo = smoothstep(.42,0.,d), halo = pow(max(0.,1.-d),3.)*.55;
  float cruz = vT > 14. ? max(0., 1.-d) * .05 / (p.x*p.y*3.+.035) : 0.;
  float a = clamp(nucleo + halo + cruz, 0., 1.) * vB;
  gl_FragColor = vec4(mix(vec3(.55,.36,.96), vec3(.95,.92,1.), nucleo), a); }`;

export function crearEscenario({ celular, recibo, poses, alCambiar }) {
  const chico = matchMedia('(max-width: 1023px)');
  const escena = new T.Scene(), camara = new T.PerspectiveCamera(32, 1, 50, 9000);
  let gl = null;
  try {
    gl = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    gl.domElement.className = 'lienzo';
    document.body.prepend(gl.domElement);
    gl.toneMapping = T.ACESFilmicToneMapping;
    const pm = new T.PMREMGenerator(gl);
    escena.environment = pm.fromScene(estudio(), 0.02).texture;
    escena.environmentIntensity = 0.8;
    pm.dispose();
  } catch { /* sin WebGL quedan la página y el celular en CSS */ }
  const css = new CSS3DRenderer();
  css.domElement.className = 'capa3d';
  css.domElement.setAttribute('aria-hidden', 'true');
  (gl ? gl.domElement : document.body.firstChild).after(css.domElement);

  const tel = new T.Group();
  tel.rotation.order = 'YXZ';
  const reflejo = celular.querySelector('.reflejo i');
  const pantalla = new CSS3DObject(celular), hoja = new CSS3DObject(recibo), flota = new T.Group(); // flota: vaivén de la constancia, aparte de lo que mueve el scroll
  flota.add(hoja);
  pantalla.position.z = FONDO / 2 + 0.5;
  hoja.position.z = FONDO / 2 + 2;
  const cuerpo = cuerpoCelular();
  tel.add(cuerpo, pantalla, flota);
  escena.add(tel);
  const luz = (color, f, x, y, z) => { const l = new T.DirectionalLight(color, f); l.position.set(x, y, z); escena.add(l); };
  luz('#C4B5FD', 0.7, -6, 5, 6); luz('#8B45E8', 0.6, 7, 1, -2);

  // resplandor detrás del celular
  const c = Object.assign(document.createElement('canvas'), { width: 128, height: 128 }), x2 = c.getContext('2d');
  const gr = x2.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(124,58,237,.6)'); gr.addColorStop(0.5, 'rgba(91,33,182,.18)'); gr.addColorStop(1, 'rgba(76,29,149,0)');
  x2.fillStyle = gr; x2.fillRect(0, 0, 128, 128);
  const aura = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), depthWrite: false, transparent: true, toneMapped: false }));
  escena.add(aura);

  const N = chico.matches ? 700 : 1500, NF = chico.matches ? 440 : 900;
  const figuras = Object.fromEntries(Object.entries(FIGURAS).map(([n, f]) => [n, prepararFigura(f, NF)]));
  const casa = new Float32Array(N * 3), pos = new Float32Array(N * 3), tallas = new Float32Array(N), brillos = new Float32Array(N), talla0 = new Float32Array(N), fase = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    casa.set([azar(1, -1), azar(1, -1), azar(150, -1500)], i * 3);
    talla0[i] = Math.random() < 0.05 ? azar(26, 15) : azar(6, 2);
    fase[i] = Math.random();
  }
  const gE = new T.BufferGeometry();
  gE.setAttribute('position', new T.BufferAttribute(pos, 3));
  gE.setAttribute('talla', new T.BufferAttribute(tallas, 1));
  gE.setAttribute('brillo', new T.BufferAttribute(brillos, 1));
  const mE = new T.ShaderMaterial({ vertexShader: VERTICE, fragmentShader: FRAGMENTO, uniforms: { uPx: { value: 1 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending });
  const estrellas = new T.Points(gE, mE);
  estrellas.frustumCulled = false;
  const lineal = (n) => {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3));
    const l = new T.LineSegments(geo, new T.LineBasicMaterial({ color: '#A78BFA', transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    l.frustumCulled = false;
    escena.add(l);
    return l;
  };
  const trazo = lineal(48 * 2 * 2), lazos = lineal(160);
  escena.add(estrellas);

  /* ---------- Medidas ---------- */
  const todas = [...document.querySelectorAll('[data-telefono]')].map((el) => ({ el, n: el.dataset.telefono }));
  let anclas = todas; // en celulares y en escritorio no se ven las mismas
  const formas = [...document.querySelectorAll('[data-forma]')].map((el) => ({ el, n: el.dataset.forma }));

  // La barra del navegador del celular aparece y desaparece al bajar: se mide el alto mayor para no rehacer el lienzo cada vez.
  const sonda = document.createElement('div');
  sonda.style.cssText = 'position:fixed;top:0;height:100lvh;visibility:hidden;pointer-events:none';
  document.body.append(sonda);

  let W = 0, H = 0, D = 0;
  function medir() {
    const ancho = document.documentElement.clientWidth, alto = sonda.offsetHeight;
    if (ancho === W && alto === H) return;
    W = ancho; H = alto;
    anclas = todas.filter((a) => a.el.offsetHeight);
    camara.aspect = W / H;
    D = camara.position.z = H / 2 / Math.tan((camara.fov / 2) * RAD); // así, en z = 0, una unidad es un píxel
    camara.updateProjectionMatrix();
    css.setSize(W, H);
    if (!gl) return;
    const dpr = Math.min(devicePixelRatio, chico.matches ? 1.5 : 1.75);
    gl.setPixelRatio(dpr);
    gl.setSize(W, H);
    mE.uniforms.uPx.value = D * dpr;
  }
  const lugar = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2 - W / 2, y: H / 2 - (r.top + r.height / 2), k: r.height / ALTO, s: Math.min(r.width, r.height) / 2 }; };

  /* ---------- Puntero: inclina todo un poco; arrastrar el celular lo gira ---------- */
  const raton = { x: 0, y: 0, px: 9e9, py: 9e9, sx: 0, sy: 0 };
  const mano = { giro: 0, va: 0, cogido: false, desde: 0 };
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') { raton.x = e.clientX / W - 0.5; raton.y = e.clientY / H - 0.5; raton.px = e.clientX - W / 2; raton.py = H / 2 - e.clientY; }
    if (mano.cogido) mano.va = (e.clientX - mano.desde) * 0.6;
  }, { passive: true });
  addEventListener('deviceorientation', (e) => { // inclinar el celular hace lo mismo que mover el puntero
    if (e.gamma === null) return;
    raton.x = acotar(e.gamma / 50, -0.5, 0.5); raton.y = acotar((e.beta - 45) / 70, -0.5, 0.5);
  });
  document.documentElement.addEventListener('pointerleave', () => { raton.px = 9e9; });
  const soltar = () => { mano.cogido = false; mano.va = 0; };
  addEventListener('pointerup', soltar); addEventListener('pointercancel', soltar);
  for (const { el } of todas) el.addEventListener('pointerdown', (e) => { mano.cogido = true; mano.desde = e.clientX; });

  /* ---------- Un cuadro ---------- */
  const fig = new T.Object3D(), meta = new T.Object3D(), v = new T.Vector3(), q = new T.Quaternion(), media = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), Math.PI);
  let actual = '', figura = '', reloj = 0, antes = 0, llegada = 0;

  function ponerCelular(quieto, p) {
    const L = anclas.map((a) => lugar(a.el));
    let i = 0;
    while (i < L.length - 1 && L[i + 1].y >= -1) i++; // la última ancla que ya pasó por el centro
    let t = 0;
    if (i < L.length - 1) {
      const d = L[i].y - L[i + 1].y;
      t = d > H * 2.7 ? (L[i].y > -L[i + 1].y ? 1 : 0) : suave(tramo(L[i].y / d, 0.14, 0.86));
      if (quieto) t = Math.round(t);
    }
    const j = Math.min(i + 1, L.length - 1), A = L[i], B = L[j], a = poses[anclas[i].n], b = poses[anclas[j].n];
    const k = mezcla(A.k, B.k, t) * Math.max(0.001, 1 - (chico.matches ? 1.35 : 0.4) * Math.sin(t * Math.PI) ** (chico.matches ? 0.8 : 2)); // se aleja al viajar; en angosto desaparece a medio camino para no cruzarse con el texto
    tel.position.set(mezcla(A.x, B.x, t), mezcla(A.y, B.y, t), 0);
    tel.scale.setScalar(k);
    const lado = B.x < A.x ? -360 : 360;
    const vivo = quieto ? 0 : 1;
    tel.rotation.set(
      (mezcla(a.rx, b.rx, t) + raton.sy * 7 * vivo + Math.sin(reloj * 0.9) * 1.2 * vivo + poses.gesto.rx) * RAD,
      (mezcla(a.ry, b.ry, t) + lado * t + raton.sx * 14 * vivo + Math.sin(reloj * 0.7) * 3.5 * vivo + poses.gesto.ry + mano.giro) * RAD,
      (mezcla(a.rz, b.rz, t) + Math.sin(t * Math.PI) * 8 * Math.sign(lado) + Math.sin(reloj * 0.9 + 1) * 0.8 * vivo) * RAD);
    tel.position.y += Math.sin(reloj * 1.1) * 5 * vivo;
    flota.position.y = Math.sin(reloj * 1.6) * 6 * vivo * tramo(hoja.position.z, 22, 80); // solo cuando ya salió de la pantalla
    if (i === 0 && t < 1) { // portada: sube mostrando la espalda y se voltea
      const sube = quieto ? 1 : suave(tramo(p, 0.02, 0.46)), vuelta = quieto ? 1 : suave(tramo(p, 0.5, 0.94));
      tel.position.y -= (1 - sube) * (H * 0.5 + ALTO * k * 0.3) * (1 - t);
      tel.rotation.y -= (1 - vuelta) * 180 * RAD * (1 - t);
    }
    const gira = Math.atan2(Math.sin(tel.rotation.y), Math.cos(tel.rotation.y)) / RAD;
    reflejo.style.transform = `translateX(${(gira * 3.2 - 12).toFixed(1)}%)`; // el brillo del vidrio corre al girar
    cuerpo.grabado(i === 0 && t === 0 && !quieto ? tramo(p, 0.36, 0.5) : 1); // se graba cuando llegan las estrellas
    tel.visible = k > 0.03 && Math.abs(tel.position.y) < H / 2 + ALTO * k * 0.62;
    aura.visible = tel.visible;
    aura.position.set(tel.position.x, tel.position.y, -260);
    aura.scale.setScalar(ALTO * k * (2.1 + Math.sin(reloj * 0.8) * 0.09 * vivo));
    tel.updateMatrixWorld(true);
    const n = anclas[t < 0.5 ? i : j].n;
    if (n !== actual) alCambiar(actual = n);
  }

  function ponerFigura(quieto, p) {
    let mejor = null, fuerza = 0;
    for (const f of formas) {
      const l = lugar(f.el), portada = f === formas[0];
      const g = portada && p > 0 && p < 1 ? 1 : 1 - tramo(Math.abs(l.y) / H, 0.26, 0.62);
      if (g > fuerza && l.s > 0) { fuerza = g; mejor = { ...l, n: f.n, portada }; }
    }
    if (!mejor) return 0;
    if (mejor.n !== figura) {
      figura = mejor.n;
      trazo.geometry.attributes.position.copyArray(figuras[figura].lineas).needsUpdate = true;
    }
    fig.position.set(mejor.x, mejor.y, 0);
    fig.scale.setScalar(mejor.s * 0.94);
    fig.rotation.set(quieto ? 0 : raton.sy * 0.35 + Math.sin(reloj * 0.5) * 0.05, quieto ? 0 : raton.sx * 0.7 + Math.sin(reloj * 0.4) * 0.16, 0);
    if (mejor.portada && !quieto) { // la constelación se encoge hasta ser el logo grabado atrás del celular
      const entra = suave(tramo(p, 0.06, 0.46));
      meta.position.copy(tel.localToWorld(v.set(0, LOGO_Y, -FONDO / 2 - 4)));
      q.copy(tel.quaternion).multiply(media);
      fig.position.lerp(meta.position, entra);
      fig.quaternion.slerp(q, entra);
      fig.scale.setScalar(mezcla(mejor.s * 0.94, LOGO_ATRAS * tel.scale.x, entra));
      fuerza *= 1 - tramo(p, 0.5, 0.72);
    }
    fig.updateMatrixWorld(true);
    return fuerza;
  }

  function pintar(ahora, { quieto, avance }) {
    const dt = Math.min(0.05, ahora - antes);
    antes = ahora;
    if (!quieto) reloj += dt;
    llegada = quieto ? 1 : Math.min(1, llegada + (dt / 3.4) * (scrollY > 60 ? 5 : 1)); // quien ya bajó no espera la entrada
    const sigue = 1 - Math.exp(-dt * 5);
    raton.sx += (raton.x - raton.sx) * sigue; raton.sy += (raton.y - raton.sy) * sigue;
    mano.giro += (mano.va - mano.giro) * (mano.cogido ? 1 - Math.exp(-dt * 18) : sigue);
    ponerCelular(quieto, avance);
    const fuerza = ponerFigura(quieto, avance) * suave(tramo(llegada, 0.24, 0.92));
    if (gl) { moverEstrellas(fuerza, quieto); gl.render(escena, camara); }
    css.render(escena, camara);
  }

  function moverEstrellas(fuerza, quieto) {
    const f = figuras[figura], e = fig.matrixWorld.elements, sube = scrollY / H, cerca = [];
    const luzEn = quieto ? 9 : ((((reloj - 3.1) / 4.6) % 1 + 1) % 1) * 5 - 1.8; // una luz que cruza la constelación cada 4.6 s
    const chicaFig = Math.min(1, fig.scale.x / 150); // al encogerse, las estrellas también
    for (let i = 0; i < N; i++) {
      const z = casa[i * 3 + 2], prof = (D - z) / D;
      const fondo = 0.16 / prof; // las lejanas se mueven menos con el scroll
      let y = casa[i * 3 + 1] + sube * fondo * 2;
      y = ((((y + 1.15) % 2.3) + 2.3) % 2.3) - 1.15;
      let x = (casa[i * 3] + Math.sin(reloj * 0.12 + fase[i] * 6.3) * 0.012) * (W / 2) * prof * 1.1;
      y *= (H / 2) * prof;
      let zz = z, t = talla0[i], b = 0.4 + 0.45 * Math.abs(Math.sin(reloj * (0.35 + fase[i]) + fase[i] * 6.3));
      if (llegada < 1) { // entrada: cada estrella viene girando desde fuera y se enciende al llegar
        const va = 1 - (1 - tramo(llegada, fase[i] * 0.42, fase[i] * 0.42 + 0.42)) ** 3, falta = 1 - va;
        const co = Math.cos(falta * 1.3), se = Math.sin(falta * 1.3), lejos = 1 + falta * 1.7, x0 = x;
        x = (x0 * co - y * se) * lejos; y = (x0 * se + y * co) * lejos;
        t *= 1 + falta * 1.6; b *= va;
      }
      if (i < NF && f && fuerza > 0) {
        const m = suave(fuerza * 1.55 - fase[i] * 0.55);
        if (m > 0) {
          const a = f.puntos[i * 3], o = f.puntos[i * 3 + 1], u = f.puntos[i * 3 + 2], arco = Math.sin(m * Math.PI) * 70 * (fase[i] - 0.5);
          x = mezcla(x, e[0] * a + e[4] * o + e[8] * u + e[12], m) + arco;
          y = mezcla(y, e[1] * a + e[5] * o + e[9] * u + e[13], m) - arco;
          zz = mezcla(zz, e[2] * a + e[6] * o + e[10] * u + e[14], m);
          t = mezcla(t, f.talla[i] * (0.35 + 0.65 * chicaFig), m);
          b = mezcla(b, 0.7 + 0.3 * Math.sin(reloj * 1.6 + fase[i] * 6.3), m);
          const va = a * 0.8 + o * 0.6, brilla = (Math.exp(-((va - luzEn) ** 2) * 16) + Math.exp(-((va - poses.gesto.luz) ** 2) * 10)) * m;
          t *= 1 + brilla * 0.7; b += brilla * 0.6;
        }
      }
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = zz; tallas[i] = t; brillos[i] = b;
      if (i >= NF && !quieto && raton.px < 9e8 && cerca.length < 18) { // cerca del puntero se unen entre ellas
        const sx = x / prof, sy = y / prof;
        if (Math.hypot(sx - raton.px, sy - raton.py) < 170) cerca.push(i);
      }
    }
    for (const n of ['position', 'talla', 'brillo']) gE.attributes[n].needsUpdate = true;

    trazo.matrixAutoUpdate = false;
    trazo.matrix.copy(fig.matrixWorld);
    trazo.geometry.setDrawRange(0, Math.floor(tramo(fuerza, 0.55, 1) * 96) * 2);
    trazo.material.opacity = 0.6;

    const al = lazos.geometry.attributes.position.array;
    let n = 0;
    for (let i = 0; i < cerca.length; i++) for (let j = i + 1; j < cerca.length && n < 80; j++) {
      const a = cerca[i] * 3, o = cerca[j] * 3;
      if (Math.abs(pos[a + 2] - pos[o + 2]) > 500 || Math.hypot(pos[a] - pos[o], pos[a + 1] - pos[o + 1]) > 190) continue;
      al.set([pos[a], pos[a + 1], pos[a + 2], pos[o], pos[o + 1], pos[o + 2]], n++ * 6);
    }
    lazos.geometry.setDrawRange(0, n * 2);
    lazos.geometry.attributes.position.needsUpdate = true;
    lazos.material.opacity = 0.35;
  }

  medir();
  return { pintar, medir, recibo: hoja };
}
