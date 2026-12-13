"""Lienzo: dibuja un panel SVG animado con los colores y la letra de LukIA.

Tres decisiones que no se ven en el código:
- El texto va en contornos: un SVG dentro de <img> no puede pedir fuentes y así se ve igual en todos lados.
- Todo se mueve con CSS (no SMIL), porque solo CSS respeta prefers-reduced-motion.
- Cada movimiento es un bucle cerrado: termina donde empieza, o termina invisible. `viaje` lo comprueba.
"""
import base64
import io
import random
import re
from html import escape
from pathlib import Path

import uharfbuzz as hb
from fontTools.pens.basePen import BasePen
from fontTools.ttLib import TTFont

AQUI = Path(__file__).resolve().parent
RAIZ = AQUI.parents[1]

SUAVE = 'cubic-bezier(.45,.05,.2,1)'  # arranca y frena sin golpe
VAIVEN = 'cubic-bezier(.37,0,.63,1)'  # seno: para ir y volver sin que se note el giro


def n(v):
    """Número corto: 12.50 pasa a 12.5 y -0 a 0."""
    t = f'{v:.2f}'.rstrip('0').rstrip('.')
    return '0' if t in ('-0', '') else t


# ---------- colores, íconos y logos: cada uno sale de su única fuente ----------

def _colores():
    js = (RAIZ / 'app/src/colores.js').read_text()
    temas = {}
    for tema in ('oscuro', 'claro'):
        bloque = re.search(tema + r": \{(.*?)\n  \}", js, re.S).group(1)
        temas[tema] = dict(re.findall(r"'?([\w-]+)'?: '([^']+)'", bloque))
        temas[tema]['torta'] = re.findall(r'#\w{6}', re.search(tema + r': \[(.*?)\]', js).group(1))
    temas['oscuro'].update(nube1='#2A1A63', nube2='#1C1650', estrella='#C4B5FD', lila='#A78BFA', punto='#EDE9FE', cuerpo='#05060F')
    temas['claro'].update(nube1='#DDD0FF', nube2='#E3DCFF', estrella='#8B5CF6', lila='#7C3AED', punto='#6D28D9', cuerpo='#1D1B3A')
    return temas


TEMAS = _colores()
ICONOS = dict(re.findall(r'<symbol id="i-([\w-]+)"[^>]*>(.*?)</symbol>', (RAIZ / 'pagina/index.html').read_text(), re.S))
ICONOS.update(
    correo='<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
    salud='<path d="M12 6v12M6 12h12"/><rect x="3" y="3" width="18" height="18" rx="4"/>',
    libro='<path d="M12 7v14M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>',
    celular='<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18h2"/>',
    nube='<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>',
    codigo='<path d="m16 18 6-6-6-6M8 6l-6 6 6 6"/>',
    globo='<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20M2 12h20"/>',
    escudo='<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>',
    flechas='<path d="m9 7-5 5 5 5M15 7l5 5-5 5"/>',
    filtro='<path d="M3 5h18M7 12h10M10 19h4"/>',
    cohete='<path d="M12 15 9 12c1-5 4-9 11-10 0 6-4 10-8 13ZM9 12H5l2-4h4M12 15v4l4-2v-4M5 16c-1.500 1.300-2 5-2 5s3.700-.5 5-2"/>',
)
LOGOS = __import__('json').loads((AQUI / 'logos.json').read_text())
ESTRELLA = 'M0-12 2.5-2.5 12 0 2.500 2.500 0 12-2.500 2.500-12 0-2.500-2.500z'


# ---------- letra ----------

class _Relativo(BasePen):
    """Contornos en coordenadas relativas enteras: la misma letra repite el mismo texto y el gzip la hace casi gratis."""

    def __init__(self, glifos):
        super().__init__(glifos)
        self.d, self.p = [], (0, 0)

    def _ir(self, letra, *puntos):
        x, y = self.p
        self.d.append(letra + ' '.join(f'{round(a - x)} {round(b - y)}' for a, b in puntos).replace(' -', '-'))
        self.p = tuple(map(round, puntos[-1]))

    def _moveTo(self, p):
        self._ir('m', p)
        self.inicio = self.p

    def _lineTo(self, p):
        self._ir('l', p)

    def _curveToOne(self, *p):
        self._ir('c', *p)

    def _qCurveToOne(self, *p):
        self._ir('q', *p)

    def _closePath(self):
        self.d.append('z')
        self.p = self.inicio


class Fuente:
    def __init__(self, ruta):
        self.tt = TTFont(ruta)
        self.glifos, self.orden, self.cmap = self.tt.getGlyphSet(), self.tt.getGlyphOrder(), self.tt.getBestCmap()
        self.tt.flavor = None
        crudo = io.BytesIO()
        self.tt.save(crudo)
        self.hb = hb.Font(hb.Face(crudo.getvalue()))
        self.em = self.tt['head'].unitsPerEm
        self.trazos = {}

    def componer(self, texto, aire=0.0):
        """Devuelve (trazo, ancho) en unidades de la fuente. `aire` es el espacio extra por letra, en em."""
        faltan = [c for c in texto if ord(c) not in self.cmap]
        assert not faltan, f'la fuente no tiene {faltan} (en "{texto}")'
        b = hb.Buffer()
        b.add_str(texto)
        b.guess_segment_properties()
        hb.shape(self.hb, b, {'kern': True, 'liga': True})
        x, d = 0, []
        for info, pos in zip(b.glyph_infos, b.glyph_positions):
            nombre = self.orden[info.codepoint]
            if nombre not in self.trazos:
                pluma = _Relativo(self.glifos)
                self.glifos[nombre].draw(pluma)
                self.trazos[nombre] = ''.join(pluma.d)
            if self.trazos[nombre]:
                d.append(f'M{round(x + pos.x_offset)} 0{self.trazos[nombre]}')
            x += pos.x_advance + aire * self.em
        return ''.join(d), x - aire * self.em


_JAKARTA = RAIZ / 'pagina/public/fuentes'
FUENTES = {
    500: Fuente(_JAKARTA / 'PlusJakartaSans_500Medium.woff2'),
    700: Fuente(_JAKARTA / 'PlusJakartaSans_700Bold.woff2'),
    800: Fuente(_JAKARTA / 'PlusJakartaSans_800ExtraBold.woff2'),
    'mono': Fuente(AQUI / 'fuentes/JetBrainsMono-recortada.woff2'),
}


def _aire(tam, peso):
    return 0 if peso == 'mono' else (-.036 if tam >= 26 else -.03 if tam >= 18 else -.01) if peso == 800 else -.005


def ancho(texto, tam, peso=500):
    f = FUENTES[peso]
    return f.componer(texto, _aire(tam, peso))[1] * tam / f.em


def texto(t, x, y, tam, color, peso=500, ancla='i', extra=''):
    """Una línea de texto. ancla: i(zquierda), c(entro) o d(erecha)."""
    f = FUENTES[peso]
    d, w = f.componer(t, _aire(tam, peso))
    k = tam / f.em
    x -= {'i': 0, 'c': w * k / 2, 'd': w * k}[ancla]
    return f'<path transform="matrix({k:.4f} 0 0 -{k:.4f} {n(x)} {n(y)})" fill="{color}" {extra} d="{d}"/>'


def parrafo(lineas, x, y, tam, alto, color, peso=500, ancla='i'):
    return ''.join(texto(t, x, y + i * alto, tam, color, peso, ancla) for i, t in enumerate(lineas))


# ---------- piezas sueltas ----------

def g(dentro, x=0, y=0, clase='', escala=1, extra=''):
    if clase and (x or y or escala != 1):  # el transform de CSS pisa al del atributo: van en grupos separados
        return g(g(dentro, clase=clase, extra=extra), x, y, escala=escala)
    donde = f' transform="translate({n(x)} {n(y)})' + (f' scale({escala:.3f})' if escala != 1 else '') + '"' if x or y or escala != 1 else ''
    return f'<g{donde}{f" class={chr(34)}{clase}{chr(34)}" if clase else ""}{" " + extra if extra else ""}>{dentro}</g>'


def caja(x, y, w, h, r, color, borde=None, extra=''):
    trazo = f' stroke="{borde}"' if borde else ''
    return f'<rect x="{n(x)}" y="{n(y)}" width="{n(w)}" height="{n(h)}" rx="{n(r)}" fill="{color}"{trazo} {extra}/>'


def circulo(x, y, r, color, extra=''):
    return f'<circle cx="{n(x)}" cy="{n(y)}" r="{n(r)}" fill="{color}" {extra}/>'


def linea(d, color, grosor=1.5, extra=''):
    return f'<path d="{d}" fill="none" stroke="{color}" stroke-width="{n(grosor)}" stroke-linecap="round" stroke-linejoin="round" {extra}/>'


def icono(nombre, x, y, tam, color, grosor=2):
    """Ícono de trazo (Lucide), centrado en x, y."""
    k = tam / 24
    return (f'<g transform="translate({n(x - tam / 2)} {n(y - tam / 2)}) scale({k:.3f})" fill="none" stroke="{color}" '
            f'stroke-width="{n(grosor)}" stroke-linecap="round" stroke-linejoin="round">{ICONOS[nombre]}</g>')


def marca(nombre, x, y, tam, color):
    """Logo de Simple Icons (CC0), centrado en x, y."""
    return f'<path transform="translate({n(x - tam / 2)} {n(y - tam / 2)}) scale({tam / 24:.3f})" fill="{color}" d="{LOGOS[nombre]}"/>'


def estrella(x, y, r, color, extra=''):
    return f'<path transform="translate({n(x)} {n(y)}) scale({r / 12:.3f})" fill="{color}" {extra} d="{ESTRELLA}"/>'


# Vértices del logo, en su propio lienzo de 64 x 72
LOGO_LINEA = 'M34 27V72H70.7L45.5 60.5 34 27M45.5 60.5 34 72'
LOGO_PUNTOS = [(34, 72), (45.5, 60.5), (70.7, 72)]


def logo(x, y, alto, T, extra=''):
    """El logo de LukIA, con su esquina superior izquierda en x, y."""
    k = alto / 66
    return (f'<g transform="translate({n(x)} {n(y)}) scale({k:.3f}) translate(-20 -13)" {extra}>'
            + linea(LOGO_LINEA, T['lila'], 2.6)
            + ''.join(circulo(a, b, 4.5, T['punto'], f'stroke="{T["lila"]}" stroke-width="1.5"') for a, b in LOGO_PUNTOS)
            + f'<path transform="translate(34 27)" fill="{T["lila"]}" d="{ESTRELLA}"/></g>')


# Dibujos propios de cada medio de pago (app/src/componentes/LogoMedio.tsx): no son los logos oficiales
MEDIOS = {
    'yape': '<rect width="40" height="40" rx="11" fill="#6B2180"/><path d="M12 11 19.5 20.5 27 11M19.5 20.5V30" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="28" cy="28" r="3.2" fill="#2DD4BF"/>',
    'plin': '<rect width="40" height="40" rx="11" fill="#007A94"/><path d="M14 30V11H20A5.75 5.75 0 0 1 20 22.500H14" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M29.500 11 32 8.500M31 16.500H34.500" stroke="#A5F3FC" stroke-width="2.8" stroke-linecap="round"/>',
    'efectivo': '<rect width="40" height="40" rx="11" fill="#15803D"/><rect x="7" y="12" width="26" height="16" rx="3" fill="#BBF7D0"/><circle cx="20" cy="20" r="4.500" fill="#15803D"/>',
    'correo': '<rect width="40" height="40" rx="11" fill="#334155"/><path d="M9 13h22v15H9zM9 13l11 9 11-9" fill="none" stroke="#fff" stroke-width="2.8" stroke-linejoin="round"/>',
}


def medio(nombre, x, y, tam):
    return f'<g transform="translate({n(x)} {n(y)}) scale({tam / 40:.3f})">{MEDIOS[nombre]}</g>'


def imagen(ruta, x, y, w, h, extra=''):
    tipo = {'.jpg': 'jpeg', '.webp': 'webp'}[ruta.suffix]
    datos = base64.b64encode(ruta.read_bytes()).decode()
    return f'<image x="{n(x)}" y="{n(y)}" width="{n(w)}" height="{n(h)}" {extra} href="data:image/{tipo};base64,{datos}"/>'


# ---------- el lienzo ----------

PAUSA = '-play-state:paused'


class Lienzo:
    def __init__(self, w, h, tema, titulo, radio=26, cielo=True, semilla=7, inicio=0):
        self.w, self.h, self.T, self.titulo, self.radio = w, h, TEMAS[tema], titulo, radio
        self.oscuro = tema == 'oscuro'
        self.quieto = ':none'  # con movimiento reducido se ve el dibujo base; PAUSA congela el cuadro con que carga
        self.inicio = inicio  # segundo del ciclo en que carga: evita que un panel abra casi vacío
        self.azar = random.Random(semilla)
        self.defs, self.cuerpo, self._kf, self._cls = [], [], {}, {}
        if cielo:
            self._cielo()
        self.tras_cielo = len(self.cuerpo)  # lo que viene después es el dibujo: `rejilla` lo reusa sin el fondo
        self.reglas_quieto = None  # para mezclar paneles con distinto `quieto`

    def pon(self, *piezas):
        self.cuerpo.extend(piezas)

    def id(self):
        self._id = getattr(self, '_id', 0) + 1
        return f'i{self._id}'

    def degradado(self, *paradas, radial=False, hacia='x2="1" y2="1"'):
        """Paradas (posición, color, opacidad). Devuelve url(#...)."""
        i, tipo = self.id(), 'radialGradient' if radial else 'linearGradient'
        self.defs.append(f'<{tipo} id="{i}" {"" if radial else hacia}>' + ''.join(
            f'<stop offset="{n(p)}" stop-color="{c}" stop-opacity="{n(o)}"/>' for p, c, o in paradas) + f'</{tipo}>')
        return f'url(#{i})'

    def recorte(self, forma):
        i = self.id()
        self.defs.append(f'<clipPath id="{i}">{forma}</clipPath>')
        return f'clip-path="url(#{i})"'

    # --- movimiento ---

    def clase(self, cuadros, dur, ritmo=SUAVE, retraso=0, extra=''):
        """Clase CSS que repite `cuadros` (el interior de un @keyframes) cada `dur` segundos."""
        nombre = self._kf.setdefault(cuadros, f'k{len(self._kf)}')
        regla = f'animation:{nombre} {n(dur)}s {ritmo} {n(retraso)}s infinite {extra}'.strip()
        return self._cls.setdefault(regla, f'a{len(self._cls)}')

    def flota(self, dy=5, dur=6, giro=0, retraso=0, dx=0):
        """Presencia: va y vuelve con un seno, sin tirón en las puntas."""
        a = f'translate({n(-dx)}px,{n(-dy)}px) rotate({n(-giro)}deg)'
        b = f'translate({n(dx)}px,{n(dy)}px) rotate({n(giro)}deg)'
        return self.clase(f'from{{transform:{a}}}to{{transform:{b}}}', dur / 2, VAIVEN, retraso, 'alternate')

    def late(self, desde, hasta, dur, retraso=0, propiedad='opacity'):
        f = (lambda v: f'scale({n(v)})') if propiedad == 'transform' else n
        return self.clase(f'from{{{propiedad}:{f(desde)}}}to{{{propiedad}:{f(hasta)}}}', dur / 2, VAIVEN, retraso, 'alternate')

    def viaje(self, pasos, ciclo, retraso=0, ritmo=SUAVE):
        """Pasos (segundo, {x, y, e(scala), r(otación), o(pacidad)}[, ritmo]): cada uno hereda lo que no dice.

        El bucle se cierra solo si el final es igual al principio o si ambos son invisibles.
        """
        estado, t0, cuadros = dict(x=0, y=0, e=1, r=0, o=1), pasos[0][0], []
        usa = {k for p in pasos for k in p[1]}
        for p in pasos:
            estado = {**estado, **p[1]}
            cuadros.append((p[0] - t0, dict(estado), p[2] if len(p) > 2 else None))
        primero, ultimo = cuadros[0][1], cuadros[-1][1]
        assert primero == ultimo or primero['o'] == ultimo['o'] == 0, f'el bucle salta: {primero} y {ultimo}'
        assert cuadros[-1][0] <= ciclo + 1e-6, f'el viaje dura {cuadros[-1][0]} s y el ciclo {ciclo} s'
        if cuadros[-1][0] < ciclo - 1e-6:
            cuadros.append((ciclo, ultimo, None))

        def css(e):
            partes = []
            if usa & set('xyer'):
                partes.append(f'transform:translate({n(e["x"])}px,{n(e["y"])}px)'
                              + (f' rotate({n(e["r"])}deg)' if 'r' in usa else '') + (f' scale({n(e["e"])})' if 'e' in usa else ''))
            if 'o' in usa:
                partes.append(f'opacity:{n(e["o"])}')
            return ';'.join(partes)

        juntos = {}
        for t, e, r in cuadros:
            regla = css(e) + (f';animation-timing-function:{r}' if r else '')
            juntos.setdefault(regla, []).append(f'{n(100 * t / ciclo)}%')
        desfase = (t0 + retraso - self.inicio) % ciclo - ciclo  # negativo: al cargar ya está en marcha
        return self.clase(''.join(f'{",".join(p)}{{{r}}}' for r, p in juntos.items()), ciclo, ritmo, desfase)

    def ventana(self, entra, sale, ciclo, sube=10, dura=.6, lado=0, escala=None):
        """Aparece en el segundo `entra` y ya se fue en `sale`. Entra desde abajo y se va hacia arriba."""
        largo = (sale - entra) if sale > entra else sale - entra + ciclo
        e = {} if escala is None else {'e': escala}
        e1 = {} if escala is None else {'e': 1}
        return self.viaje([(entra, {'x': lado, 'y': sube, 'o': 0, **e}), (entra + dura, {'x': 0, 'y': 0, 'o': 1, **e1}),
                           (entra + largo - dura, {'x': 0, 'y': 0, 'o': 1, **e1}),
                           (entra + largo, {'x': -lado, 'y': -sube, 'o': 0, **e})], ciclo)

    def pulso(self, d, color, dur, retraso=0, largo=7, grosor=2.5):
        """Luz que recorre la línea `d`. El guion sale por el final mientras entra por el principio."""
        if d.endswith('z'):  # contorno cerrado: el final ya es el principio
            c = self.clase('to{stroke-dashoffset:-100}', dur, 'linear', -(retraso % dur))
            return linea(d, color, grosor, f'pathLength="100" stroke-dasharray="{largo} {100 - largo}" class="{c}"')
        # un solo guion que empieza y termina fuera de la línea: en la costura no hay nada que ver
        c = self.clase(f'from{{stroke-dashoffset:{largo + 4}}}to{{stroke-dashoffset:-104}}', dur, 'linear', -(retraso % dur))
        return linea(d, color, grosor, f'pathLength="100" stroke-dasharray="{largo} 300" stroke-dashoffset="-30" class="{c}"')

    # --- fondo ---

    def halo(self, x, y, r, color=None, fuerza=.5, clase=''):
        relleno = self.degradado((0, color or self.T['principal'], fuerza), (1, color or self.T['principal'], 0), radial=True)
        return circulo(x, y, r, relleno, f'class="{clase}"' if clase else '')

    def _cielo(self):
        w, h, T, a = self.w, self.h, self.T, self.azar
        corte = self.recorte(f'<rect width="{w}" height="{h}" rx="{self.radio}"/>')
        R = max(w, h) * .62
        n1 = self.degradado((0, T['nube1'], 1), (1, T['nube1'], 0), radial=True)
        n2 = self.degradado((0, T['nube2'], 1), (1, T['nube2'], 0), radial=True)
        grupos = [[], [], [], []]
        for i in range(int(w * h / 4200)):
            x, y = a.uniform(6, w - 6), a.uniform(6, h - 6)
            if i % 4:
                grupos[i % 4].append(circulo(x, y, a.uniform(.5, 1.1), T['estrella']))
            else:
                grupos[a.randrange(4)].append(estrella(x, y, a.uniform(2, 4.2), T['estrella']))
        brillo = .75 if self.oscuro else .5
        self.pon(f'<g {corte}>', caja(0, 0, w, h, 0, T['fondo']),
                 circulo(w * .88, h * .12, R, n1, f'class="{self.late(1, .6, 9)}"'),
                 circulo(w * .02, h, R * .9, n2, f'class="{self.late(.65, 1, 11)}"'))
        for i, estrellas in enumerate(grupos):
            self.pon(f'<g class="{self.late(brillo * .35, brillo, 4 + i * 1.3, -i * 1.7)}" opacity="{n(brillo * .7)}">{"".join(estrellas)}</g>')
        self.pon('</g>')

    def svg(self):
        T, w, h = self.T, self.w, self.h
        marco = caja(.5, .5, w - 1, h - 1, self.radio, 'none', T['borde']) if self.cuerpo and self.cuerpo[0].startswith('<g clip') else ''
        estilo = ''.join(f'@keyframes {v}{{{k}}}' for k, v in self._kf.items()) + ''.join(f'.{v}{{{k}}}' for k, v in self._cls.items())
        return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" role="img">'
                f'<title>{escape(self.titulo)}</title>'
                f'<style>{estilo}@media(prefers-reduced-motion:reduce){{{self.reglas_quieto or f"*{{animation{self.quieto}!important}}"}}}</style>'
                f'<defs>{"".join(self.defs)}</defs>{"".join(self.cuerpo)}{marco}</svg>')
