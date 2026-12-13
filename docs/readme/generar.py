# /// script
# requires-python = ">=3.12"
# dependencies = ["fonttools", "brotli", "uharfbuzz", "scipy", "numpy"]
# ///
"""Genera los paneles animados del README.

    uv run docs/readme/generar.py            # todos
    uv run docs/readme/generar.py portada    # solo los que empiezan así
    node docs/readme/revisar.mjs             # comprueba que ningún bucle salte

Cada función dibuja un panel para un tema y un ancho. `ancho` va a 838 px, lo que mide la columna del
README en una computadora; `angosto` es la versión de celular.

Licencias: Plus Jakarta Sans y JetBrains Mono, OFL (fuentes/OFL.txt); logos de Simple Icons, CC0; íconos de Lucide, ISC.
Las marcas son de sus dueños.
"""
import math
import random
import re
import sys
import xml.dom.minidom
from functools import cache

import numpy as np
from fontTools.pens.recordingPen import DecomposingRecordingPen
from scipy.optimize import linear_sum_assignment

from lienzo import (AQUI, ESTRELLA, FUENTES, ICONOS, LOGO_PUNTOS, MEDIOS, PAUSA, RAIZ, TEMAS, VAIVEN, Lienzo, ancho, caja, circulo, estrella, g, icono,
                    imagen, linea, logo, marca, medio, n, parrafo, texto)

SVG = AQUI / 'svg'
PANELES = {}


def panel(nombre, anchos=('ancho', 'angosto'), temas=('oscuro', 'claro')):
    def guardar(f):
        PANELES[nombre] = (f, anchos, temas)
        return f
    return guardar


# ---------- piezas que se repiten ----------

def telefono(T, x, y, w, h, dentro, r=34):
    """Celular con marco fino. `dentro` se dibuja desde la esquina de la pantalla."""
    return (caja(x - 7, y - 7, w + 14, h + 14, r + 7, T['cuerpo'], T['borde'])
            + caja(x, y, w, h, r, T['fondo']) + g(dentro, x, y) + caja(x + w / 2 - 22, y + 9, 44, 12, 6, T['cuerpo']))


def pastilla(T, t, x, y, tam=12.5, color=None, fondo=None, peso=700, alto=26, ico=None, borde=True, ancla='i'):
    """Etiqueta redondeada. Devuelve (dibujo, ancho)."""
    w = ancho(t, tam, peso) + 24 + (tam + 6 if ico else 0)
    x -= {'i': 0, 'c': w / 2, 'd': w}[ancla]
    color = color or T['suave']
    d = caja(x, y, w, alto, alto / 2, fondo or T['alta'], T['borde'] if borde else None)
    if ico:
        d += icono(ico, x + 12 + tam / 2, y + alto / 2, tam + 2, color, 2.2)
    return d + texto(t, x + 12 + (tam + 6 if ico else 0), y + alto / 2 + tam * .36, tam, color, peso), w


# ---------- 1. portada ----------

def _poligonos(glifo, fuente):
    """Contornos del glifo como listas de puntos (las curvas se parten en ocho)."""
    pluma = DecomposingRecordingPen(fuente.glifos)
    fuente.glifos[glifo].draw(pluma)
    formas, p = [], None
    for orden, a in pluma.value:
        if orden == 'moveTo':
            formas.append([a[0]])
        elif orden == 'lineTo':
            formas[-1].append(a[0])
        elif orden == 'qCurveTo':
            puntos = list(a)
            for i in range(len(puntos) - 1):
                c = puntos[i]
                f = puntos[i + 1] if i == len(puntos) - 2 else tuple((u + v) / 2 for u, v in zip(puntos[i], puntos[i + 1]))
                for k in range(1, 9):
                    t = k / 8
                    formas[-1].append(tuple((1 - t) ** 2 * u + 2 * t * (1 - t) * v + t * t * w for u, v, w in zip(p, c, f)))
                p = f
        p = formas[-1][-1]
    return formas


def _adentro(x, y, formas):
    dentro = False
    for f in formas:
        for (x1, y1), (x2, y2) in zip(f, f[1:] + f[:1]):
            if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
                dentro = not dentro
    return dentro


def _rellenar(formas, cuantos, azar):
    """`cuantos` puntos parejos, en panal, dentro de las formas."""
    xs, ys = [p[0] for f in formas for p in f], [p[1] for f in formas for p in f]
    paso = math.sqrt((max(xs) - min(xs)) * (max(ys) - min(ys)) / cuantos)
    while True:
        puntos, fila, y = [], 0, min(ys)
        while y <= max(ys):
            x = min(xs) + (paso / 2 if fila % 2 else 0)
            while x <= max(xs):
                if _adentro(x, y, formas):
                    puntos.append((x, y))
                x += paso
            y += paso * .866
            fila += 1
        if len(puntos) >= cuantos:
            return azar.sample(puntos, cuantos)
        paso *= .985


def _recorrer(tramos, cuantos):
    """`cuantos` puntos a la misma distancia a lo largo de varias líneas."""
    segmentos = [(a, b) for t in tramos for a, b in zip(t, t[1:])]
    largos = [math.dist(a, b) for a, b in segmentos]
    puntos, i, pasado = [], 0, 0
    for k in range(cuantos):
        d = (k + .5) * sum(largos) / cuantos
        while d > pasado + largos[i]:
            pasado += largos[i]
            i += 1
        t = (d - pasado) / largos[i]
        (x1, y1), (x2, y2) = segmentos[i]
        puntos.append((x1 + (x2 - x1) * t, y1 + (y2 - y1) * t))
    return puntos


def _marco(w, h, r):
    """Rectángulo redondeado centrado en 0, 0, como línea."""
    p = []
    for cx, cy, desde in ((w / 2 - r, -h / 2 + r, -90), (w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180)):
        p += [(cx + r * math.cos(math.radians(desde + a)), cy + r * math.sin(math.radians(desde + a))) for a in range(0, 91, 10)]
    return p + p[:1]


TEL_W, TEL_H = 178, 336
LOGO_K = 3.9  # escala del logo en la portada


def _logo_xy(x, y):
    return (x - 46) * LOGO_K, (y - 45.5) * LOGO_K


@cache
def _constelacion():
    """Tres dibujos hechos con las mismas estrellas: «S/», un celular y el logo. Devuelve [(a, b, c)] por estrella."""
    azar, N = random.Random(4), 330
    f = FUENTES[800]
    k = .29
    signo = []
    ese, barra = f.cmap[ord('S')], f.cmap[ord('/')]
    for glifo, corre in ((ese, -560), (barra, 40)):
        signo += [[((x + corre) * k, (350 - y) * k) for x, y in c] for c in _poligonos(glifo, f)]
    A = _rellenar(signo, N, azar)
    B = _recorrer([_marco(TEL_W, TEL_H, 30)], 150)
    for y in (-78, -58, -38):
        B += _recorrer([[(-70, y), (70, y)]], 18)
    for i in range(4):
        y = 14 + i * 36
        B += [(a - 62, b + y) for a, b in _recorrer([_marco(22, 22, 7)], 10)]
        B += _recorrer([[(-40, y - 4), (24, y - 4)]], 10) + _recorrer([[(48, y), (72, y)]], 6)
    B += [(azar.uniform(-70, 70), azar.uniform(-140, -100)) for _ in range(N - len(B))]
    e = [(0, -12), (2.5, -2.5), (12, 0), (2.5, 2.5), (0, 12), (-2.5, 2.5), (-12, 0), (-2.5, -2.5)]
    punta = [_logo_xy(34 + x, 27 + y) for x, y in e]
    C = _rellenar([punta], 70, azar)
    for x, y in LOGO_PUNTOS:
        aro = [_logo_xy(x + 4.5 * math.cos(t / 16 * math.tau), y + 4.5 * math.sin(t / 16 * math.tau)) for t in range(16)]
        C += _rellenar([aro], 24, azar)
    lineas = [[_logo_xy(*p) for p in t] for t in ([(34, 40), (34, 67)], [(39, 72), (66, 72)], [(66.500, 70), (50, 62.500)], [(43.500, 56), (36.500, 36)], [(42, 64), (37.500, 69)])]
    C += _recorrer(lineas, N - len(C))
    A, B, C = map(np.array, (A, B, C))
    costo = lambda p, q: ((p[:, None] - q[None]) ** 2).sum(-1)  # noqa: E731
    B = B[linear_sum_assignment(costo(A, B))[1]]
    C = C[linear_sum_assignment(costo(B, C) + costo(A, C))[1]]  # también cuenta el regreso, que cierra el bucle
    return list(zip(A.tolist(), B.tolist(), C.tolist()))


def _estrellas_vivas(L, cx, cy, escala=1):
    """Las estrellas de la portada y lo que se enciende cuando terminan de acomodarse."""
    T, ciclo = L.T, 18
    # x e y van con ritmos distintos: por eso cada estrella dibuja una curva y no una recta
    tiempos = '0%%,21%%{%s}33.3%%,54.3%%{%s}66.6%%,87.6%%{%s}to{%s}'
    en_x = tiempos % tuple(f'translate:var(--{v}) 0' for v in 'acea')
    en_y = tiempos % tuple(f'transform:translateY(var(--{v}))' for v in 'bdfb')
    nx, ny = L._kf.setdefault(en_x, 'sx'), L._kf.setdefault(en_y, 'sy')
    regla = f'animation:{nx} {ciclo}s cubic-bezier(.6,0,.2,1) infinite,{ny} {ciclo}s cubic-bezier(.35,0,.35,1) infinite;animation-delay:inherit'
    c = L._cls.setdefault(regla, 'st')
    grupos = [[], [], [], []]
    colores = [T['lila'], T['brillo'], T['lila'], T['estrella']] if L.oscuro else [T['principal'], T['lila'], '#A78BFA', T['principal']]
    for i, (a, b, d) in enumerate(_constelacion()):
        retraso = -ciclo + (a[0] + 130) / 260 * .9 + (i * 37 % 100) / 100 * .5  # la ola va de izquierda a derecha
        v = ';'.join(f'--{k}:{n(round(z * escala, 1))}px' for k, z in zip('abcdef', (*a, *b, *d)))
        pos = f'transform="translate({n(d[0] * escala)} {n(d[1] * escala)})"'
        estilo = f'style="{v};animation-delay:{n(retraso)}s"'
        r = (1.75 + (i * 7 % 10) / 9) * (.8 + .2 * escala)
        if i % 9 == 0:
            grupos[i % 4].append(f'<g class="{c}" {pos} {estilo}><path d="{ESTRELLA}" transform="scale({r * 2.1 / 12:.3f})"/></g>')
        else:
            grupos[i % 4].append(f'<circle r="{n(r)}" class="{c}" {pos} {estilo}/>')
    partes = [f'<g fill="{colores[i]}" class="{L.late(.62, 1, 3 + i * .7, -i)}">{"".join(e)}</g>' for i, e in enumerate(grupos)]

    # logo encendido mientras las estrellas lo dibujan (12,9 s a 15,7 s)
    k = LOGO_K * escala
    trazo = linea('M34 27V72H70.7L45.5 60.5 34 27M45.5 60.5 34 72', T['lila'], 1.6, 'opacity=".55"')
    nudos = ''.join(circulo(x, y, 4.5, T['punto'], f'stroke="{T["lila"]}" stroke-width="1"') for x, y in LOGO_PUNTOS)
    lucero = f'<path transform="translate(34 27)" fill="{T["lila"]}" d="{ESTRELLA}"/>'
    cara = f'<g transform="scale({k:.3f}) translate(-46 -45.5)">{trazo}{nudos}{lucero}</g>'
    partes.insert(0, g(cara, clase=L.viaje([(13.2, {'o': 0}), (14.2, {'o': 1}), (15.5, {'o': 1}), (16.3, {'o': 0})], ciclo), extra='opacity=".9"'))

    # pantalla del celular encendida mientras dibujan el celular (7 s a 10 s)
    w, h = TEL_W, TEL_H
    p = caja(0, 0, w, h, 30, T['fondo'], T['borde'])
    p += texto('¿Me alcanza?', 18, 42, 15, T['texto'], 800)
    p += caja(12, 56, w - 24, 88, 16, T['hero'])
    p += texto('Te quedan', 24, 78, 10.5, T['suave'], 500) + texto('S/ 276.00', 24, 104, 23, T['texto'], 800)
    p += texto('Te alcanza 12 días', 24, 128, 11, T['entra'], 700)
    for i, (m, quien, det, monto) in enumerate((('yape', 'Rosa Q.', 'Comida', '23.00'), ('efectivo', 'Pasaje', 'Pasajes', '2.50'), ('plin', 'Fotocopias', 'Universidad', '3.50'), ('efectivo', 'Menú', 'Comida', '8.00'))):
        y = 160 + i * 38
        p += medio(m, 14, y, 26) + texto(quien, 48, y + 11, 11, T['texto'], 700) + texto(det, 48, y + 24, 9, T['suave']) + texto(f'− {monto}', w - 14, y + 17, 11, T['sale'], 700, 'd')
    pantalla = g(p, -w / 2 * escala, -h / 2 * escala, escala=escala)
    partes.append(g(pantalla, clase=L.viaje([(6.9, {'o': 0, 'e': .985}), (7.9, {'o': 1, 'e': 1}), (9.7, {'o': 1, 'e': 1}), (10.5, {'o': 0, 'e': .985})], ciclo), extra='opacity="0"'))
    return g(g(''.join(partes), clase=L.flota(6, 7, 1.2)), cx, cy)


def _portada(L, angosto):
    T = L.T

    def entrada(i):
        # Única animación que corre una sola vez: al abrir la página
        return L._cls.setdefault(f'animation:{L._kf.setdefault("from{opacity:0;transform:translateY(16px)}", "en")} .9s cubic-bezier(.2,.7,.2,1) {n(.08 * i)}s backwards', f'e{i}')

    cx, cy, k = (200, 516, .88) if angosto else (634, 236, 1)
    x0 = 28 if angosto else 48
    L.pon(L.halo(cx, cy, 210 * k + 20, fuerza=.34 if L.oscuro else .16, clase=L.late(.6, 1, 8)))
    # órbitas: giran completas, así que la vuelta no tiene principio ni final
    for r, dur, sentido, tam in ((196, 46, 1, 6), (226, 64, -1, 4.500)):
        if angosto and r > 200:
            continue
        giro = L.clase(f'to{{transform:rotate({360 * sentido}deg)}}', dur, 'linear')
        L.pon(g(g(f'<circle r="{n(r * k)}" fill="none" stroke="{T["lila"]}" stroke-opacity=".28" stroke-dasharray="1 9" stroke-linecap="round"/>'
                  + estrella(r * k, 0, tam, T['brillo']) + circulo(-r * k, 0, 2.2, T['lila']), clase=giro), cx, cy))
    L.pon(_estrellas_vivas(L, cx, cy, k))

    # estrella fugaz
    cola = L.degradado((0, T['brillo'], 0), (1, T['brillo'], .9), hacia='x2="1" y2="0"')
    fugaz = g(caja(-90, -.8, 90, 1.6, .8, cola) + circulo(0, 0, 1.800, T['brillo']), extra='transform="rotate(24)"')
    fx, fy = (40, 330) if angosto else (430, 40)
    L.pon(g(g(fugaz, clase=L.viaje([(4, {'x': 0, 'y': 0, 'o': 0}, 'cubic-bezier(.3,0,.8,.6)'), (4.35, {'x': 70, 'y': 31, 'o': .9}, 'linear'), (5.1, {'x': 260, 'y': 116, 'o': 0})], 9), extra='opacity="0"'), fx, fy))

    L.pon(g(logo(x0, 34, 40, T) + texto('LukIA', x0 + 44, 65, 27, T['texto'], 800), clase=entrada(0)))
    tam, alto, y = (39, 45, 138) if angosto else (48, 54, 150)
    titular = ['Lleva la cuenta', 'de tu plata casi', 'sin anotar nada']
    for i, t in enumerate(titular):
        if i < 2:
            L.pon(g(texto(t, x0, y + i * alto, tam, T['texto'], 800), clase=entrada(1 + i)))
        else:
            # brillo que cruza la última línea: el degradado se repite cada 600 px y avanza justo 600
            f = FUENTES[800]
            d, _ = f.componer(t, -.036)
            m = tam / f.em
            corte = L.recorte(f'<path transform="matrix({m:.4f} 0 0 -{m:.4f} {x0} {y + i * alto})" d="{d}"/>')
            a, b = ('#A78BFA', '#F4F2FF') if L.oscuro else ('#6D28D9', '#4F46E5')
            luz = L.id()
            L.defs.append(f'<linearGradient id="{luz}" gradientUnits="userSpaceOnUse" x1="0" x2="600" spreadMethod="repeat"><stop stop-color="{a}"/><stop offset=".36" stop-color="{a}"/><stop offset=".5" stop-color="{b}"/><stop offset=".64" stop-color="{a}"/><stop offset="1" stop-color="{a}"/></linearGradient>')
            L.pon(g(f'<g {corte}>' + caja(-600, y + i * alto - 60, 1300, 90, 0, f'url(#{luz})', extra=f'class="{L.clase("to{transform:translateX(600px)}", 7, "linear")}"') + '</g>', clase=entrada(3)))
    sub = (['Pagas con Yape, compartes la constancia y', 'LukIA la anota. Después te dice si la plata', 'te alcanza hasta fin de mes.'])
    y += alto * 2 + (40 if angosto else 44)
    L.pon(g(parrafo(sub, x0, y, 16 if angosto else 17, 25, T['suave']), clase=entrada(4)))
    if not angosto:
        x, y, fila = x0, y + 78, ''
        for ico, t in (('celular', 'Android 7 o más nuevo'), ('lock', 'Lee la constancia en tu celular')):
            d, w = pastilla(T, t, x, y, 12.5, T['brillo'], ico=ico, alto=30)
            fila += d
            x += w + 8
        L.pon(g(fila, clase=entrada(5)))


@panel('portada')
def portada(tema, forma):
    angosto = forma == 'angosto'
    L = Lienzo(*((400, 724) if angosto else (838, 470)), tema, 'LukIA: lleva la cuenta de tu plata casi sin anotar nada')
    _portada(L, angosto)
    return L


# ---------- 2. botones y menú ----------

def boton(t, w, ico, color, fondo, sub=None, dur=5):
    L = Lienzo(w, 60, 'oscuro', t, cielo=False)
    L.pon(caja(1, 1, w - 2, 58, 29, L.degradado(*fondo, hacia='x2="1" y2=".6"'), '#A78BFA', 'stroke-opacity=".55"'))
    corte = L.recorte(f'<rect x="1" y="1" width="{w - 2}" height="58" rx="29"/>')
    brillo = L.degradado((0, '#fff', 0), (.5, '#fff', .34), (1, '#fff', 0), hacia='x2="1" y2="0"')
    L.pon(f'<g {corte}>' + g(f'<path d="M0 0H70L46 60H-24z" fill="{brillo}"/>', -80, 0,
                              L.viaje([(0, {'x': 0, 'o': 0}), (.4, {'o': 1}, 'cubic-bezier(.4,0,.4,1)'), (2.9, {'x': w + 180}), (3.3, {'o': 0})], dur)) + '</g>')
    L.pon(g(icono(ico, 32, 30, 23, color, 2.2), clase=L.flota(2.2, 2.4)))
    L.pon(texto(t, 54, 27 if sub else 36, 16.5, '#fff', 700))
    if sub:
        L.pon(texto(sub, 54, 44, 11, '#E4DAFF', 500))
    return L


@panel('boton-descargar', ('ancho',), ('oscuro',))
def boton_descargar(tema, forma):
    return boton('Descargar para Android', 262, 'bajar', '#fff', ((0, '#5B21B6', 1), (.55, '#7C3AED', 1), (1, '#8B5CF6', 1)), 'Versión directa, pesa unos 36 MB')


@panel('boton-pagina', ('ancho',), ('oscuro',))
def boton_pagina(tema, forma):
    return boton('Ver la página', 182, 'globo', '#C4B5FD', ((0, '#15172E', 1), (1, '#241B52', 1)), 'Con guía en video', 6)


MENU = {'anota': ('Cómo anota', 'share'), 'hace': ('Lo que hace', 'chispas'), 'instalar': ('Instalarla', 'celular'), 'privacidad': ('Privacidad', 'lock'),
        'arquitectura': ('Por dentro', 'codigo'), 'camino': ('Camino a Play', 'cohete')}


def _opcion(i, t, ico):
    def f(tema, forma):
        w = math.ceil(ancho(t, 14, 700)) + 54
        L = Lienzo(w, 42, 'oscuro', t, cielo=False)
        # sin fondo propio: estos tonos se leen igual sobre GitHub claro y oscuro
        L.pon(caja(1.5, 1.5, w - 3, 39, 19.5, '#8B5CF6', '#8B5CF6', 'fill-opacity=".12" stroke-opacity=".4"'))
        vuelta = f'M21 1.5H{w - 21}A19.5 19.5 0 0 1 {w - 21} 40.5H21A19.5 19.5 0 0 1 21 1.500z'
        L.pon(L.pulso(vuelta, '#A78BFA', 6, i, largo=14, grosor=2))
        L.pon(g(icono(ico, 24, 21, 16, '#8B5CF6', 2.2), clase=L.flota(1.4, 2.6 + i * .2, 4)), texto(t, 40, 26, 14, '#8B5CF6', 700))
        return L
    return f


for _i, (_n, (_t, _ico)) in enumerate(MENU.items()):
    panel(f'menu-{_n}', ('ancho',), ('oscuro',))(_opcion(_i, _t, _ico))


# ---------- 3. comparte y listo ----------

PAGOS = [  # medio, de dónde viene, lo que se ve, y cómo queda anotado: quién, categoría, monto, ícono
    ('yape', 'Constancia de Yape', 'S/ 23.00', 'Rosa Q.', 'Comida y menú', '23.00', 'comida'),
    ('efectivo', 'Lo escribes o lo dices', '“Menú 8 lucas efectivo”', 'Menú', 'Comida y menú', '8.00', 'comida'),
    ('plin', 'Constancia de Plin', 'S/ 3.50', 'Fotocopias', 'Universidad', '3.50', 'libro'),
    ('correo', 'Correo de tu banco', 'S/ 18.90', 'Farmacia', 'Salud', '18.90', 'salud'),
    ('efectivo', 'Lo escribes o lo dices', '“Pasaje 2.50 efectivo”', 'Pasaje', 'Pasajes', '2.50', 'bus'),
]


def fila(T, p, w):
    m, _, _, quien, categoria, monto, ico = p
    return (caja(0, 0, w, 50, 15, T['tarjeta'], T['borde']) + medio(m, 9, 9, 32) + texto(quien, 50, 22, 12.5, T['texto'], 700)
            + texto(categoria, 50, 38, 10.5, T['suave']) + texto(f'− S/ {monto}' if w > 250 else f'− {monto}', w - 12, 30, 12.5, T['sale'], 700, 'd'))


@panel('anota')
def anota(tema, forma):
    chico = forma == 'angosto'
    L = Lienzo(*((400, 688) if chico else (838, 420)), tema, 'Compartes la constancia, LukIA lee el monto en tu celular y queda anotado', inicio=1)
    L.quieto = PAUSA
    T, ciclo, paso = L.T, 15, 3
    if chico:
        cola, sol, lista, lw = [(200, 8, .7, 0), (200, 66, .8, .45), (200, 164, 1, 1)], (200, 318), (48, 462), 304
        ida, vuelta = 'M200 214V268', 'M200 368V420'
    else:
        cola, sol, lista, lw = [(156, 62, .7, .3), (162, 142, .84, .62), (170, 242, 1, 1)], (440, 196), (592, 104), 206
        ida, vuelta = 'M296 242C340 242 340 196 388 196', 'M492 196C530 196 530 132 574 132'
    sx, sy = sol
    L.pon(L.halo(sx, sy, 150, fuerza=.4 if L.oscuro else .2, clase=L.late(.6, 1, 6)))
    for d in (ida, vuelta):
        L.pon(linea(d, T['lila'], 1.6, 'stroke-dasharray="1 7" stroke-opacity=".6"'))
    L.pon(L.pulso(ida, T['brillo'], 3, .9, largo=16), L.pulso(vuelta, T['brillo'], 3, 2.2, largo=16))

    # lista de movimientos: cada fila nueva empuja a las demás hacia abajo
    if chico:
        L.pon(caja(lista[0] - 16, lista[1] - 38, lw + 32, 236, 24, T['fondo'], T['borde'], 'fill-opacity=".72"'), texto('Lo último', lista[0], lista[1] - 12, 14, T['texto'], 800))
    else:
        L.pon(g(telefono(T, 0, 0, 230, 322, texto('Lo último', 14, 46, 16, T['texto'], 800) + texto('hoy', 214, 46, 12, T['suave'], 500, 'd'), 32), 580, 49))
    ventana = L.recorte(f'<rect x="{lista[0] - 8}" y="{lista[1]}" width="{lw + 16}" height="{178 if chico else 240}" rx="14"/>')
    caben = 3 if chico else 4
    filas = []
    for i, p in enumerate(PAGOS):
        t = 3 * i + 10.5
        pasos = [(t, {'x': 0, 'y': -56, 'e': .96, 'o': 0}), (t + .8, {'y': 4, 'e': 1, 'o': 1})]
        for k in range(1, caben):
            if k * paso + .8 > ciclo - .9:
                break
            pasos += [(t + k * paso, {}), (t + k * paso + .8, {'y': 4 + k * 58})]
        ultimo = len(pasos) // 2
        fin = t + min(ultimo * paso, ciclo - .8)
        pasos += [(fin, {}), (fin + .8, {'y': 4 + ultimo * 58, 'o': 0})]
        filas.append(g(fila(T, p, lw), clase=L.viaje(pasos, ciclo)))
    L.pon(f'<g {ventana}>{g("".join(filas), *lista)}</g>')

    # constancias en cola: al frente, la próxima en leerse
    w, h = 244, 92
    for i, p in reversed(list(enumerate(PAGOS))):
        m, origen, visto = p[:3]
        c = caja(-w / 2, -h / 2, w, h, 20, T['tarjeta'], T['borde']) + medio(m, -w / 2 + 14, -h / 2 + 14, 30)
        c += texto(origen, -w / 2 + 54, -h / 2 + 34, 12.5, T['suave'], 500)
        frase = visto.startswith('“')
        c += texto(visto, -w / 2 + 16, h / 2 - 17, 16.5 if frase else 23, T['texto'], 700 if frase else 800)
        if not frase:
            c += texto(p[3], w / 2 - 14, h / 2 - 18, 11, T['suave'], 500, 'd')
        (x0, y0, e0, o0), (x1, y1, e1, o1), (x2, y2, e2, o2) = cola
        t = 3 * i  # la de adelante sale antes de que avance la fila: no se tapan
        viaje = L.viaje([(t, {'x': x0, 'y': y0 - 26, 'e': e0 - .08, 'o': 0}), (t + .8, {'y': y0, 'e': e0, 'o': o0}), (t + paso, {}),
                         (t + paso + .8, {'x': x1, 'y': y1, 'e': e1, 'o': o1}), (t + 2 * paso, {}), (t + 2 * paso + .8, {'x': x2, 'y': y2, 'e': e2, 'o': o2}),
                         (t + 3 * paso - .7, {}, 'cubic-bezier(.6,0,.6,1)'), (t + 3 * paso + .3, {'x': sx, 'y': sy, 'e': .12, 'o': 0})], ciclo)
        L.pon(g(c, clase=viaje))

    # lo que LukIA saca de cada una
    for i, p in enumerate(PAGOS):
        t = 3 * i + 9.7
        d, pw = pastilla(T, f'S/ {p[5]}', 0, -15, 13.5, '#fff', T['principal'], 800, 30, p[6], False, 'c')
        fx, fy = (200, lista[1] - 6) if chico else (lista[0] + 30, lista[1] + 28)
        L.pon(g(d, clase=L.viaje([(t, {'x': sx, 'y': sy, 'e': .3, 'o': 0}), (t + .55, {'x': sx + (fx - sx) * .56, 'y': sy + (fy - sy) * .5, 'e': 1, 'o': 1}, 'cubic-bezier(.5,0,.6,1)'),
                                  (t + 1.25, {'x': fx, 'y': fy, 'e': .7, 'o': 0})], ciclo)))

    # estrella: respira cada vez que lee una
    for i in range(2):
        L.pon(g(circulo(0, 0, 46, 'none', f'stroke="{T["lila"]}" stroke-width="1.5" class="{L.viaje([(.7 + i * .5, {"e": .7, "o": 0}), (1 + i * .5, {"e": .9, "o": .7}, "cubic-bezier(.2,.6,.4,1)"), (2.7 + i * .5, {"e": 1.75, "o": 0})], paso)}" opacity="0"'), sx, sy))
    L.pon(g(circulo(0, 0, 45, T['hero'], f'stroke="{T["lila"]}" stroke-opacity=".6"')
            + g(estrella(0, 0, 27, T['brillo']), clase=L.viaje([(.5, {'e': 1, 'r': 0}), (1, {'e': 1.22, 'r': 12}), (2.2, {'e': 1, 'r': 0})], paso, ritmo=VAIVEN)), sx, sy))

    rotulos = [('1', 'Comparte la constancia', 'de Yape, Plin o tu banco'), ('2', 'LukIA lee el monto', 'dentro de tu celular')]
    if chico:
        L.pon(parrafo(['Lee el monto', 'en tu celular'], 292, 314, 13, 18, T['suave']))
    else:
        for (num, t, sub), x in zip(rotulos, (170, 440)):
            wt = ancho(t, 15, 800)
            L.pon(circulo(x - wt / 2 - 6, 350, 11, T['principal']), texto(num, x - wt / 2 - 6, 354.2, 12, '#fff', 800, 'c'),
                  texto(t, x + 12, 355, 15, T['texto'], 800, 'c'), texto(sub, x, 376, 12.5, T['suave'], 500, 'c'))
    return L


# ---------- 2b. antes y con LukIA ----------

SUELTOS = [('S/ 23.00', '¿A quién fue?', -8), ('S/ 8.00', 'Efectivo, sin anotar', 5), ('S/ 3.50', '¿Y esto?', 9), ('S/ 18.90', 'En un correo perdido', -5), ('S/ 2.50', 'Ya ni me acuerdo', 4)]


@panel('antes')
def antes(tema, forma):
    """Los mismos pagos, sueltos y ordenados. Una cortina va y vuelve entre los dos."""
    chico = forma == 'angosto'
    W, H = (400, 500) if chico else (838, 336)
    L = Lienzo(W, H, tema, 'Antes: pagos sueltos que nadie apunta. Con LukIA: cada pago con su categoría y hasta qué día te alcanza', semilla=61)
    T = L.T
    tx, ty = (26, 84) if chico else (40, 118)
    tam, alto = (26, 31) if chico else (33, 39)

    def titular(etiqueta, color, fondo, lineas, sub):
        d, _ = pastilla(T, etiqueta, tx, ty - (62 if chico else 78), 13, color, fondo, 800, 30, borde=False)
        return d + parrafo(lineas, tx, ty, tam, alto, T['texto'], 800) + texto(sub, tx, ty + alto + (26 if chico else 34), 13.5 if chico else 15, T['suave'])

    # antes: todo flota, gris y torcido
    sitios = [(112, 208), (284, 238), (104, 300), (276, 342), (150, 410)] if chico else [(512, 78), (706, 96), (478, 176), (690, 196), (568, 272)]
    cw = 168 if chico else 186
    previo = titular('Antes', T['texto'], T['alta'], ['¿En qué se me', 'fue la plata?'], 'Pagos chiquitos que nadie apunta')
    for k, ((monto, duda, giro), (x, y)) in enumerate(zip(SUELTOS, sitios)):
        c = caja(-cw / 2, -29, cw, 58, 16, T['tarjeta'], T['borde'], 'stroke-dasharray="4 5"') + texto(monto, -cw / 2 + 16, -3, 17, T['suave'], 800) + texto(duda, -cw / 2 + 16, 16, 12, T['suave'])
        c += circulo(cw / 2 - 24, -1, 12, T['alta']) + texto('?', cw / 2 - 24, 4, 14, T['aviso'], 800, 'c')
        previo += f'<g transform="translate({x} {y}) rotate({giro})">{g(c, clase=L.flota(5, 5 + k * .8, 2, -k * 1.7, 4))}</g>'

    # con LukIA: las mismas cinco, en fila
    lx, ly, lw = (28, 182, 344) if chico else (438, 24, 372)
    luego = titular('Con LukIA', '#fff', T['principal'], ['Cada sol,', 'en su sitio'], 'Y sabes si te alcanza a fin de mes')
    for k, p in enumerate(PAGOS):
        luego += g(fila(T, p, lw), lx, ly + k * 58)
    ax, ay, aw = (207, 22, 173) if chico else (40, 236, 300)
    luego += caja(ax, ay, aw, 64, 18, T['tarjeta'], T['entra'], 'stroke-opacity=".6"')
    luego += g(L.halo(0, 0, 22, T['entra'], .5) + icono('check', 0, 0, 20, T['entra'], 2.8), ax + 30, ay + 32, L.late(.88, 1.1, 3, propiedad='transform'))
    luego += texto('Te alcanza' if chico else 'Te alcanza hasta el 26 dic', ax + 56, ay + 28, 14.5, T['texto'], 800) + texto('hasta el 26 dic' if chico else 'a S/ 23 por día', ax + 56, ay + 47, 12.5, T['suave'])

    # la cortina descansa en cada lado el tiempo de leer; quieta, queda al medio
    medio_, izq, der = (W * .5, 14, W - 14) if chico else (W * .47, 20, W - 20)
    my, mr = (162, 13) if chico else (216, 16)  # el tirador pasa entre los textos, no encima
    pasos = [(0, {'x': izq - medio_}), (4.2, {}), (6.8, {'x': der - medio_}), (10.4, {}), (13, {'x': izq - medio_})]
    corre = L.viaje(pasos, 13, ritmo=VAIVEN)
    marco = L.recorte(f'<rect width="{W}" height="{H}" rx="26"/>')
    for x0, dentro in ((-W, previo), (0, luego)):
        corte = L.recorte(f'<rect x="{n(medio_ + x0)}" y="0" width="{W}" height="{H}" class="{corre}"/>')
        L.pon(f'<g {marco}><g {corte}>{dentro}</g></g>')
    luz = L.degradado((0, T['brillo'], 0), (.5, T['brillo'], 1), (1, T['brillo'], 0), hacia=f'gradientUnits="userSpaceOnUse" x2="0" y2="{H}"')
    mango = caja(-1, 0, 2, H, 0, luz) + circulo(0, my, mr, T['principal'], f'stroke="{T["brillo"]}" stroke-width="1.5"') + icono('flechas', 0, my, mr + 1, '#fff', 2.4)
    L.pon(f'<g {marco}>{g(g(mango, clase=corre), medio_, 0)}</g>')
    return L


# ---------- 2c. instalarla ----------

@panel('instalar')
def instalar(tema, forma):
    """Cuatro celulares que se completan en orden y se rebobinan juntos."""
    chico = forma == 'angosto'
    W, H = (400, 626) if chico else (838, 326)
    L = Lienzo(W, H, tema, 'Cuatro pasos: descarga con Chrome, da permiso, toca Analizar app y toca Instalar', semilla=71, inicio=1.5)
    T, ciclo, paso, fin = L.T, 15, 3, 14
    ok, w, h = T['entra'], 150, 214
    sitios = [(110 + k % 2 * 180, 26 + k // 2 * 304) for k in range(4)] if chico else [(119 + k * 200, 28) for k in range(4)]

    def hecho(t, dentro, **k):
        """Aparece en `t` y se queda hasta que todo se rebobina."""
        return g(dentro, clase=L.ventana(t, fin + .8, ciclo, k.pop('sube', 8), .6, **k))

    def falta(t, dentro):
        """Lo contrario: está desde el principio y se va en `t`."""
        return g(dentro, clase=L.ventana(fin + .2, t + .5, ciclo, 8, .6), extra='opacity="0"')

    if not chico:
        via = f'M{sitios[0][0]} 134H{sitios[3][0]}'
        L.pon(linea(via, T['lila'], 2, 'stroke-opacity=".35" stroke-dasharray="1 8"'), L.pulso(via, T['brillo'], 4, 0, 10, 2.5))
    rotulos = [('Descarga', 'con Chrome'), ('Da permiso', 'solo la primera vez'), ('Analiza', 'Google la revisa'), ('Instala', 'y entra con Google')]
    for k, ((cx, y), (t1, t2)) in enumerate(zip(sitios, rotulos)):
        t, x, m = k * paso + .5, cx - w / 2, w / 2
        L.pon(g(L.halo(0, 0, 128, T['principal'], .75 if L.oscuro else .35), cx, y + h / 2, L.ventana(t - .4, t + paso + .4, ciclo, 0, .9), extra='opacity="0"'))
        if k == 0:
            d = caja(12, 32, w - 24, 26, 13, T['alta']) + icono('lock', 27, 45, 11, ok, 2.4) + texto('github.com', 38, 49, 11.5, T['texto'], 700)
            d += caja(12, 72, w - 24, 92, 16, T['tarjeta'], T['borde']) + logo(m - 12, 84, 25, T) + texto('lukia.apk', m, 130, 13, T['texto'], 800, 'c')
            corte = L.recorte(f'<rect x="26" y="144" width="{w - 52}" height="7" rx="3.5"/>')
            avance = L.viaje([(0, {'x': 52 - w}), (t, {}), (t + 1.9, {'x': 0}), (fin, {}), (fin + .9, {'x': 52 - w})], ciclo, ritmo=VAIVEN)
            d += f'<g {corte}>' + caja(26, 144, w - 52, 7, 3.5, T['alta']) + f'<rect x="26" y="144" width="{w - 52}" height="7" rx="3.5" fill="{T["lila"]}" class="{avance}"/></g>'
            d += falta(t + 1.8, texto('Descargando…', m, 188, 11.5, T['suave'], 500, 'c')) + hecho(t + 2, texto('Descargada', m, 188, 11.5, ok, 700, 'c'))
        elif k == 1:
            d = parrafo(['Instalar apps', 'desconocidas'], m, 58, 13.5, 18, T['texto'], 800, 'c')
            d += caja(12, 98, w - 24, 48, 16, T['tarjeta'], T['borde']) + texto('Chrome', 26, 127, 12.5, T['texto'], 700)
            prende = L.viaje([(0, {'o': 0}), (t + .9, {}), (t + 1.5, {'o': 1}), (fin, {}), (fin + .8, {'o': 0})], ciclo)
            mueve = L.viaje([(0, {'x': -18}), (t + .9, {}), (t + 1.5, {'x': 0}), (fin, {}), (fin + .8, {'x': -18})], ciclo)
            d += caja(w - 66, 111, 40, 22, 11, T['alta'], T['borde']) + caja(w - 66, 111, 40, 22, 11, ok, extra=f'class="{prende}"') + circulo(w - 37, 122, 8, '#fff', f'class="{mueve}"')
            toque = L.viaje([(t + .6, {'e': .5, 'o': 0}), (t + .95, {'e': .9, 'o': .5}), (t + 1.8, {'e': 1.9, 'o': 0})], ciclo)
            d += g(circulo(0, 0, 15, T['brillo'], f'class="{toque}" opacity="0"'), w - 46, 122)
            d += falta(t + 1, texto('Sin permiso', m, 188, 11.5, T['suave'], 500, 'c')) + hecho(t + 1.4, texto('Permitido', m, 188, 11.5, ok, 700, 'c'))
        elif k == 2:
            d = texto('Play Protect', m, 52, 13.5, T['texto'], 800, 'c') + circulo(m, 108, 32, T['tarjeta'], f'stroke="{T["borde"]}" stroke-width="3"')
            vuelta = f'M{m} 76a32 32 0 0 1 0 64a32 32 0 0 1 0-64'
            anillo = L.clase(
                f'0%,{n(100 * (t + .3) / ciclo)}%{{stroke-dashoffset:101}}{n(100 * (t + 2) / ciclo)}%,{n(100 * fin / ciclo)}%{{stroke-dashoffset:0}}{n(100 * (fin + .9) / ciclo)}%,to{{stroke-dashoffset:101}}', ciclo, VAIVEN, -L.inicio)
            d += linea(vuelta, ok, 3.5, f'pathLength="100" stroke-dasharray="101" class="{anillo}"') + icono('escudo', m, 108, 32, T['brillo'], 1.8)
            d += hecho(t + 1.9, g(icono('check', 0, 0, 15, ok, 3.4), m, 108), sube=4)
            d += falta(t, caja(27, 160, w - 54, 30, 15, T['principal']) + texto('Analizar app', m, 179.5, 12, '#fff', 700, 'c'))
            d += g(texto('Analizando…', m, 179, 11.5, T['suave'], 500, 'c'), clase=L.ventana(t + .4, t + 2.1, ciclo, 8, .5), extra='opacity="0"')
            d += hecho(t + 2, parrafo(['Esta app', 'parece segura'], m, 170, 12, 16, ok, 700, 'c'))
        else:
            d = g(logo(m - 19, 46, 40, T), clase=L.flota(2.5, 4)) + texto('LukIA', m, 114, 16, T['texto'], 800, 'c')
            boton_ = lambda t_, col, c2: caja(22, 136, w - 44, 34, 17, col) + texto(t_, m, 158, 13, c2, 700, 'c')
            d += boton_('Instalar', T['principal'], '#fff') + hecho(t + 1.5, boton_('Abrir', ok, '#0B0A1A' if L.oscuro else '#fff'), sube=0)
            toque = L.viaje([(t + .7, {'e': .5, 'o': 0}), (t + 1.05, {'e': 1, 'o': .5}), (t + 1.9, {'e': 2.2, 'o': 0})], ciclo)
            d += g(circulo(0, 0, 15, T['brillo'], f'class="{toque}" opacity="0"'), m, 153)
            d += hecho(t + 1.6, texto('Lista para usar', m, 192, 11.5, ok, 700, 'c'))
        L.pon(telefono(T, x, y, w, h, d, 24))
        ny = y + h + 34
        wt = ancho(t1, 15.5, 800)
        L.pon(circulo(cx - wt / 2 - 6, ny, 11, T['principal']), texto(str(k + 1), cx - wt / 2 - 6, ny + 4.2, 12, '#fff', 800, 'c'),
              texto(t1, cx + 12, ny + 5, 15.5, T['texto'], 800, 'c'), texto(t2, cx, ny + 25, 12.5, T['suave'], 500, 'c'))
    return L


# ---------- 4. tarjetas de lo que hace ----------

CW, CH = 412, 306


def tarjeta(tema, titulo, sub, semilla, inicio=0):
    L = Lienzo(CW, CH, tema, f'{titulo}: {sub}', 24, semilla=semilla, inicio=inicio)
    L.pon(texto(titulo, 26, 46, 21, L.T['texto'], 800), texto(sub, 26, 69, 13, L.T['suave'], 500))
    return L


@panel('hace-alcanza', ('ancho',))
def hace_alcanza(tema, forma):
    L = tarjeta(tema, '¿Me alcanza?', 'Te dice hasta qué día te dura la plata', 11)
    L.quieto = PAUSA
    T = L.T
    (x0, y0), (x1, y1) = (30, 134), (288, 246)
    area = L.degradado((0, T['principal'], .5), (1, T['principal'], .02), hacia='x2="0" y2="1"')
    L.pon(f'<path d="M{x0} {y0}L{x1} {y1}H{x0}z" fill="{area}" class="{L.late(.65, 1, 7)}"/>', linea(f'M{x0} {y1}H{CW - 30}', T['borde'], 1.5))
    for k in range(13):
        L.pon(circulo(x0 + (x1 - x0) * k / 12, y1, 1.8, T['suave'], 'opacity=".6"'))
    L.pon(linea(f'M{x0} {y0}L{x1} {y1}', T['lila'], 3), L.pulso(f'M{x0} {y0}L{x1} {y1}', T['texto'], 3.5, 0, 9, 3))
    L.pon(texto('14 dic', x0, y1 + 22, 11.5, T['suave'], 500), texto('26 dic', x1, y1 + 22, 11.5, T['entra'], 700, 'c'), texto('fin de mes', CW - 30, y1 + 22, 11.5, T['suave'], 500, 'd'))
    L.pon(circulo(x1, y1, 6, T['entra']), circulo(x1, y1, 6, 'none', f'stroke="{T["entra"]}" stroke-width="1.5" style="transform-origin:{x1}px {y1}px" class="{L.viaje([(0, {"e": 1, "o": .8}, "cubic-bezier(.2,.6,.4,1)"), (2.3, {"e": 3, "o": 0}), (2.35, {"e": 1, "o": 0}), (2.8, {"o": .8})], 3.2)}"'))
    viaje = L.clase(f'from{{transform:translate({x0}px,{y0}px)}}to{{transform:translate({x1}px,{y1}px)}}', 5, VAIVEN, 0, 'alternate')
    L.pon(g(L.halo(0, 0, 26, T['brillo'], .5) + estrella(0, 0, 13, T['brillo'], f'stroke="{T["fondo"]}" stroke-width="1.500"'), clase=viaje))
    L.pon(g(texto('12 días', CW - 28, 124, 34, T['texto'], 800, 'd') + texto('S/ 276 ÷ S/ 23 por día', CW - 28, 147, 12.5, T['suave'], 500, 'd'), clase=L.flota(2.5, 6)))
    return L


@panel('hace-tope', ('ancho',))
def hace_tope(tema, forma):
    L = tarjeta(tema, 'Un tope para el mes', 'Te avisa al 80 %, cuando todavía puedes frenar', 12)
    L.quieto = PAUSA
    T, ciclo = L.T, 12
    x, y, w, h = 26, 216, CW - 52, 22
    hitos = [(0, .18), (1.4, .18), (2.6, .42), (3.4, .42), (4.6, .63), (5.4, .63), (6.6, .8), (10, .8), (11.6, .18)]
    corte = L.recorte(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="11"/>')
    lleno = L.degradado((0, T['principal'], 1), (.6, T['lila'], 1), (.8, T['aviso'], 1), hacia='x2="1" y2="0"')
    L.pon(caja(x, y, w, h, 11, T['alta'], T['borde']))
    corre = L.viaje([(t, {'x': w * (v - 1)}) for t, v in hitos], ciclo, ritmo=VAIVEN)
    quieto = L.viaje([(t, {'x': w * v}) for t, v in hitos], ciclo, ritmo=VAIVEN)
    # el color está quieto y lo que avanza es la ventana: el ámbar aparece recién cerca del 80 %
    avance = L.recorte(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="11" class="{corre}"/>')
    L.pon(f'<g {corte}><g {avance}>{caja(x, y, w, h, 11, lleno)}</g></g>')
    L.pon(linea(f'M{x + w * .8} {y - 7}V{y + h + 7}', T['aviso'], 2, 'stroke-dasharray="2 5"'))
    for v, t in ((0, 'S/ 0'), (.8, '80 %'), (1, 'S/ 400')):
        L.pon(texto(t, x + w * v, y + h + 27, 11.5, T['aviso'] if v == .8 else T['suave'], 700 if v == .8 else 500, {0: 'i', .8: 'c', 1: 'd'}[v]))
    # burbuja que viaja con la barra y un cuentavueltas que rueda sin saltar
    valores = [('S/ 72', .18), ('S/ 168', .42), ('S/ 252', .63), ('S/ 320', .8)]
    rueda = {v: -i * 26 for i, (_, v) in enumerate(valores)}
    cinta = ''.join(texto(t, 0, i * 26, 14, '#fff', 800, 'c') for i, (t, _) in enumerate(valores))
    hueco = L.recorte(f'<rect x="-37" y="-15" width="74" height="26" rx="13"/>')
    rodando = g(cinta, clase=L.viaje([(t, {'y': rueda[v]}) for t, v in hitos], ciclo, ritmo=VAIVEN))
    burbuja = f'<path d="M-6 12 0 19 6 12z" fill="{T["principal"]}"/>' + caja(-37, -17, 74, 30, 15, T['principal']) + f'<g {hueco}>{g(rodando, 0, 3)}</g>'
    L.pon(g(g(burbuja, clase=quieto), x, y - 24))
    # el aviso baja como una notificación
    aw = CW - 52
    aviso = caja(x, 96, aw, 54, 17, T['tarjeta'], T['aviso'], 'stroke-opacity=".55"') + circulo(x + 28, 123, 15, T['aviso'], 'fill-opacity=".18"')
    aviso += g(linea('M-5.500 3.500C-4 2-4.500-1-4.500-2A4.500 4.500 0 0 1 4.500-2C4.500-1 4 2 5.500 3.500zM-1.500 6.500H1.500', T['aviso'], 1.8), x + 28, 123)
    aviso += texto('Ya usaste el 80 % de tu tope', x + 54, 119, 13.5, T['texto'], 700) + texto('Te quedan S/ 80.00 para este mes', x + 54, 137, 11.5, T['suave'], 500)
    L.pon(g(aviso, clase=L.ventana(6.4, 10.6, ciclo, -16, .8, escala=.96)))
    L.pon(g(texto('Vas bien', x, 112, 13, T['entra'], 700) + texto('Tu mes, en una barra', x, 132, 12, T['suave'], 500), clase=L.ventana(11, 6.6, ciclo, 10, .8)))
    return L


CHARLA = [('¿En qué gasto más?', ['En Comida y menú: el 41 %', 'de lo que salió este mes.']),
          ('¿Llego a fin de mes?', ['Sí. A este ritmo te', 'quedarían S/ 85.00.']),
          ('Ármame un plan de ahorro', ['Para tu laptop de S/ 1500, aparta', 'S/ 54 por semana: 28 semanas.'])]


@panel('hace-lukia', ('ancho',))
def hace_lukia(tema, forma):
    L = tarjeta(tema, 'Pregúntale a Lukia', 'Responde con tus números, por escrito o en voz alta', 13, 1.2)
    T, ciclo, paso = L.T, 16.5, 5.5
    for i, (q, r) in enumerate(CHARLA):
        t = i * paso
        wq = ancho(q, 14, 700) + 32
        L.pon(g(f'<path d="M{CW - 28 - wq} 110a18 18 0 0 1 18-18H{CW - 46}a18 18 0 0 1 18 18v12a6 6 0 0 1-6 6H{CW - 10 - wq}a18 18 0 0 1-18-18z" fill="{T["principal"]}"/>'
                + texto(q, CW - 28 - wq / 2, 115, 14, '#fff', 700, 'c'), clase=L.ventana(t + .1, t + paso + .1, ciclo, 12, .7)))
        # piensa: tres estrellas que laten
        L.pon(g(caja(70, 150, 76, 36, 18, T['tarjeta'], T['borde']) + ''.join(
            g(estrella(0, 0, 6.500, T['lila'], f'class="{L.late(.35, 1, 1.1, -j * .18)}"'), 90 + j * 18, 168) for j in range(3)), clase=L.ventana(t + .8, t + 2.1, ciclo, 8, .4)))
        wr = max(ancho(x, 14, 500) for x in r) + 32
        L.pon(g(f'<path d="M70 168a18 18 0 0 1 18-18H{70 + wr - 18}a18 18 0 0 1 18 18v28a18 18 0 0 1-18 18H76a6 6 0 0 1-6-6z" fill="{T["tarjeta"]}" stroke="{T["borde"]}"/>'
                + parrafo(r, 86, 177, 14, 21, T['texto'], 500), clase=L.ventana(t + 1.8, t + paso + .3, ciclo, 14, .7)))
    L.pon(g(circulo(0, 0, 19, T['hero'], f'stroke="{T["lila"]}" stroke-opacity=".6"') + g(estrella(0, 0, 11, T['brillo']), clase=L.late(.82, 1.12, 2.75, propiedad='transform')), 44, 190))
    # barra de escribir
    L.pon(caja(26, 238, CW - 52, 42, 21, T['tarjeta'], T['borde']), texto('Escribe o habla…', 46, 264, 13, T['suave'], 500))
    for j in range(7):
        L.pon(g(f'<rect x="-1.500" y="-9" width="3" height="18" rx="1.500" fill="{T["lila"]}" style="transform:scaleY(.5)" class="{L.clase("from{transform:scaleY(.25)}to{transform:scaleY(1)}", .55 + j % 3 * .17, VAIVEN, -j * .21, "alternate")}"/>', CW - 122 + j * 7, 259))
    L.pon(circulo(CW - 48, 259, 15, T['principal']), icono('mic', CW - 48, 259, 15, '#fff', 2.2))
    return L


GASTOS = [('Comida y menú', 96, 'S/ 96.00', '41 %'), ('Pasajes', 52.5, 'S/ 52.50', '23 %'), ('Salidas', 45, 'S/ 45.00', '19 %'), ('Celular e internet', 30, 'S/ 30.00', '13 %'), ('Otros', 8, 'S/ 8.00', '3 %')]


@panel('hace-reportes', ('ancho',))
def hace_reportes(tema, forma):
    L = tarjeta(tema, '¿En qué se fue la plata?', 'Por categoría y día por día', 14)
    T, ciclo, paso, R = L.T, 15, 3, 66
    cx, cy, total, giro = 116, 186, sum(x[1] for x in GASTOS), 0
    colores = T['torta'][:4] + [T['torta'][6]]
    L.pon(L.halo(cx, cy, 110, fuerza=.3 if L.oscuro else .14, clase=L.late(.5, 1, 6)))
    for i, (nombre, v, soles, pct) in enumerate(GASTOS):
        largo = v / total * 360
        a, b = math.radians(giro - 90 + 3.5), math.radians(giro + largo - 90 - 3.5)
        d = f'M{n(R * math.cos(a))} {n(R * math.sin(a))}A{R} {R} 0 {int(largo > 180)} 1 {n(R * math.cos(b))} {n(R * math.sin(b))}'
        giro += largo
        t = i * paso
        L.pon(g(linea(d, colores[i], 17, 'stroke-opacity=".32"') + g(linea(d, colores[i], 17), clase=L.ventana(t, t + paso + .6, ciclo, 0, .6, escala=.97)), cx, cy))
        L.pon(g(texto(soles, cx, cy + 3, 19, T['texto'], 800, 'c') + texto(pct, cx, cy + 22, 13, T['suave'], 700, 'c'), clase=L.ventana(t + .15, t + paso + .45, ciclo, 9, .5), extra='' if i == 0 else 'opacity="0"'))
        y = 124 + i * 31
        L.pon(g(caja(218, y - 18, CW - 218 - 22, 28, 14, colores[i], extra='fill-opacity=".2"'), clase=L.ventana(t, t + paso + .6, ciclo, 0, .6), extra='' if i == 0 else 'opacity="0"'))
        L.pon(circulo(232, y - 4, 4.5, colores[i]), texto(nombre, 244, y, 12.5, T['texto'], 500), texto(pct, CW - 32, y, 12.5, T['suave'], 700, 'd'))
    return L


DICHOS = [('Menú 8 lucas efectivo', 'S/ 8.00', 'Comida y menú', 'comida'), ('Pasaje 2.50 efectivo', 'S/ 2.50', 'Pasajes', 'bus')]


@panel('hace-frase', ('ancho',))
def hace_frase(tema, forma):
    L = tarjeta(tema, 'Efectivo con una frase', 'Lo escribes o lo dices, como hablas', 15, 2)
    L.quieto = PAUSA
    T, ciclo, paso = L.T, 13, 6.5
    for i in range(2):
        L.pon(g(circulo(0, 0, 25, 'none', f'stroke="{T["lila"]}" stroke-width="1.500" class="{L.viaje([(i * 1.3, {"e": 1, "o": 0}), (i * 1.3 + .3, {"e": 1.08, "o": .7}, "cubic-bezier(.2,.6,.4,1)"), (i * 1.3 + 2.3, {"e": 1.7, "o": 0})], 2.6)}" opacity="0"'), 60, 130))
    L.pon(circulo(60, 130, 25, T['principal']), icono('mic', 60, 130, 23, '#fff', 2))
    azar = random.Random(3)
    for j in range(38):
        alto = 10 + 34 * abs(math.sin(j * .55) * math.cos(j * .21)) + azar.random() * 8
        c = L.clase('from{transform:scaleY(.22)}to{transform:scaleY(1)}', .7 + azar.randrange(5) * .13, VAIVEN, -azar.random() * 2, 'alternate')
        L.pon(g(f'<rect x="-1.600" y="{n(-alto / 2)}" width="3.200" height="{n(alto)}" rx="1.600" fill="{T["lila"]}" opacity="{n(.45 + .55 * alto / 52)}" class="{c}"/>', 106 + j * 7.4, 130))
    for i, (frase, soles, cat, ico) in enumerate(DICHOS):
        t, w = i * paso, ancho('“' + frase + '”', 21, 800)
        # la frase se descubre con una ventana que se abre, y el cursor va pegado al borde
        corte = L.recorte(f'<rect x="{26 - w - 8}" y="170" width="{n(w + 8)}" height="40" class="{L.viaje([(t + .4, {"x": 0}, VAIVEN), (t + 2.2, {"x": w + 10}), (t + paso + .4, {}, "linear"), (t + paso + .5, {"x": w + 10}), (t + paso + .9, {"x": 0})], ciclo)}"/>')
        visible = L.ventana(t, t + paso + .2, ciclo, 0, .5)
        L.pon(g(f'<g {corte}>' + texto('“' + frase + '”', 26, 198, 21, T['texto'], 800) + '</g>', clase=visible, extra='' if i == 0 else 'opacity="0"'))
        L.pon(g(caja(29, 180, 2.5, 24, 1.2, T['brillo']), clase=L.viaje([(t, {'x': 0, 'o': 0}), (t + .4, {'o': 1}, VAIVEN), (t + 2.2, {'x': w + 10}), (t + 2.6, {}), (t + 3.1, {'o': 0})], ciclo), extra='opacity="0"'))
        x = 26
        for j, (tt, ic, col) in enumerate(((soles, None, T['entra']), (cat, ico, T['texto']), ('Efectivo', None, T['texto']))):
            d, pw = pastilla(T, tt, 0, 0, 13, col, alto=34, ico=ic)
            if tt == 'Efectivo':
                d, pw = caja(0, 0, 104, 34, 17, T['alta'], T['borde']) + medio('efectivo', 7, 6, 22) + texto(tt, 37, 22, 13, T['texto'], 700), 104
            s = t + 2.3 + j * .22
            L.pon(g(g(d, clase=L.ventana(s, t + paso + j * .1, ciclo, 16, .65, escala=.9), extra='' if i == 0 else 'opacity="0"'), x, 234))
            x += pw + 8
    return L


@panel('hace-sin-senal', ('ancho',))
def hace_sin_senal(tema, forma):
    L = tarjeta(tema, 'Sin señal también funciona', 'Anotas igual y se sincroniza después', 16)
    T, ciclo = L.T, 12
    px, py, nx, ny = 74, 112, 318, 178
    ruta = f'M{px + 108} {ny}C{px + 150} {ny} {nx - 100} {ny} {nx - 56} {ny}'
    L.pon(linea(ruta, T['borde'], 2, 'stroke-dasharray="2 8"'))
    L.pon(g(L.pulso(ruta, T['entra'], 1.5, 0, 14, 3), clase=L.ventana(6, 11.2, ciclo, 0, .7), extra='opacity="0"'))
    L.pon(g(L.halo(0, 0, 74, T['entra'], .35), nx, ny, L.ventana(6.4, 11.6, ciclo, 0, .9)))
    nube = 'M-22 24A21 21 0 0 1-24-18 27 27 0 0 1 27-13 19 19 0 0 1 27 24z'
    L.pon(g(g(f'<path d="{nube}" fill="{T["tarjeta"]}" stroke="{T["lila"]}" stroke-width="2"/>' + g(linea('M-9 4-2 11 11-5', T['entra'], 3.5), clase=L.ventana(8.2, 11.6, ciclo, 6, .6, escala=.6), extra='opacity="0"'), clase=L.flota(4, 5)), nx, ny, escala=1.25))
    pantalla = caja(0, 0, 108, 166, 20, T['fondo'], T['borde']) + caja(0, 0, 108, 166, 20, 'none', T['lila'], 'stroke-opacity=".7" stroke-width="2"')
    L.pon(g(pantalla, px, py), caja(px + 40, py + 8, 28, 6, 3, T['borde']))
    for i, p in enumerate((PAGOS[0], PAGOS[4], PAGOS[2])):
        f = caja(0, 0, 88, 34, 11, T['tarjeta'], T['borde']) + medio(p[0], 6, 6, 22) + texto(f'S/ {p[5]}', 34, 22, 12, T['texto'], 700)
        y, s = py + 26 + i * 42, .4 + i * 1.3
        sale = 6.6 + i * .55
        L.pon(g(g(f, clase=L.viaje([(s, {'x': 0, 'y': 14, 'e': .94, 'o': 0}), (s + .7, {'y': 0, 'e': 1, 'o': 1}), (sale, {}, 'cubic-bezier(.6,0,.5,1)'),
                                    (sale + 1.4, {'x': nx - px - 60, 'y': ny - y - 12, 'e': .25, 'o': 0})], ciclo)), px + 10, y))
    L.pon(g(icono('check', px + 54, py + 78, 26, T['entra'], 2.6) + texto('Todo al día', px + 54, py + 108, 12, T['texto'], 700, 'c'), clase=L.ventana(8.7, 12.3, ciclo, 8, .6), extra='opacity="0"'))
    for t, col, a, b in (('Sin señal', T['aviso'], 11.4, 6), ('Con señal', T['entra'], 5.6, 11.8)):
        d, _ = pastilla(T, t, nx, 88, 12.5, col, ancla='c', alto=28)
        L.pon(g(d, clase=L.ventana(a, b, ciclo, 8, .6), extra='opacity="0"' if a < 10 else ''))
    L.pon(texto('En otro celular', nx, 256, 12, T['suave'], 500, 'c'), texto('recuperas todo', nx, 272, 12, T['suave'], 500, 'c'))
    return L


# ---------- 5. por dentro ----------

NODO_W, NODO_H = 158, 62


def nodo(L, x, y, logo_, color, t, sub, turno, ciclo, w=NODO_W, h=NODO_H):
    """Pieza de la arquitectura. Se enciende cuando le toca su turno en el recorrido."""
    T = L.T
    d = caja(x, y, w, h, 17, T['tarjeta'], T['borde'])
    d += g(caja(x, y, w, h, 17, T['lila'], T['lila'], 'fill-opacity=".12" stroke-width="1.6"'), clase=L.ventana(turno, turno + 2.4, ciclo, 0, .8), extra='opacity="0"')
    apilado = w < 130
    cx, cy = (x + w / 2, y + 24) if apilado else (x + 27, y + h / 2)
    if logo_ == 'estrella':
        d += g(estrella(0, 0, 12, color), cx, cy, L.late(.82, 1.12, 3, propiedad='transform'))
    elif logo_ == 'zai':
        d += texto('Z.ai', cx, cy + 6, 17, color, 800, 'c')
    else:
        d += marca(logo_, cx, cy, 22, color)
    if apilado:
        return d + texto(t, x + w / 2, y + 52, 11.5, T['texto'], 700, 'c') + texto(sub, x + w / 2, y + 67, 10, T['suave'], 500, 'c')
    return d + texto(t, x + 48, y + 28, 13, T['texto'], 700) + texto(sub, x + 48, y + 44, 10.5, T['suave'])


@panel('arquitectura')
def arquitectura(tema, forma):
    chico = forma == 'angosto'
    L = Lienzo(*((400, 972) if chico else (838, 542)), tema, 'Cómo está hecha LukIA: el celular captura y calcula, el servidor en Rust guarda y la IA ayuda', semilla=21)
    T, ciclo, W = L.T, 12, 368
    neutro = T['texto']
    c = lambda oscuro, claro: oscuro if L.oscuro else claro  # noqa: E731
    (ax, ay), (bx, by), (ix, iy), (dx, dy) = ((16, 18), (16, 388), (16, 566), (16, 762)) if chico else ((28, 28), (442, 28), (442, 206), (28, 408))
    dw, dh = (W, 192) if chico else (782, 106)

    def region(x, y, w, h, t, sub, ico):
        return (caja(x, y, w, h, 24, T['fondo'], T['borde'], 'fill-opacity=".6"') + icono(ico, x + 27, y + 24, 16, T['lila'])
                + texto(t, x + 42, y + 29, 13.5, T['texto'], 800) + texto(sub, x + w - 18, y + 29, 11, T['suave'], 500, 'd'))

    L.pon(region(ax, ay, W, 344, 'En tu celular', 'funciona sin señal', 'celular'), region(bx, by, W, 152, 'En el servidor', 'para no perder nada', 'nube'),
          region(ix, iy, W, 166, 'La IA, si hace falta', 'por turnos, de izquierda a derecha', 'chispas'), region(dx, dy, dw, dh, 'Cada cambio', 'pasa las pruebas antes de publicarse', 'codigo'))
    x1, x2 = ax + 16, ax + W - 16 - NODO_W
    f1, f2, f3 = ay + 46, ay + 144, ay + 242
    my = NODO_H / 2
    caminos = [(f'M{x1 + NODO_W} {f1 + my}H{x2}', .3), (f'M{x1 + NODO_W} {f2 + my}C{x1 + NODO_W + 18} {f2 + my} {x2 - 18} {f1 + my + 12} {x2} {f1 + my + 12}', .9), (f'M{x2 + 79} {f1 + NODO_H}V{f2}', 1.8),
               (f'M{x2 + 79} {f2 + NODO_H}V{f3}', 2.6), (f'M{x2} {f3 + my}H{x1 + NODO_W}', 3.4)]
    b1, b2, bf = bx + 16, bx + W - 16 - NODO_W, by + 46
    if chico:
        caminos += [(f'M{x2 + 79} {f2 + NODO_H}C{x2 + 79} {f2 + 92} 200 {f2 + 92} 200 {f2 + 110}V{by + 24}C200 {by + 40} {b1 + 79} {by + 30} {b1 + 79} {bf}', 4.4), (f'M{bx + W / 2} {by + 152}V{iy}', 6.2)]
    else:
        caminos += [(f'M{x2 + NODO_W} {f2 + my}C{x2 + NODO_W + 36} {f2 + my} {b1 - 36} {bf + my} {b1} {bf + my}', 4.4), (f'M{bx + W / 2} {by + 152}V{iy}', 6.2)]
    caminos += [(f'M{b1 + NODO_W} {bf + my}H{b2}', 5.4)]
    ai = [ix + 16 + k * 115 for k in range(3)]
    caminos += [(f'M{ai[k] + 106} {iy + 86}H{ai[k + 1]}', 7 + k * .8) for k in range(2)]
    for d, turno in caminos:
        L.pon(linea(d, T['lila'], 1.6, 'stroke-opacity=".38"'), L.pulso(d, T['brillo'], 3, turno, 22, 2.6))

    L.pon(nodo(L, x1, f1, 'kotlin', c('#B79BFF', '#7F52FF'), 'Captura', 'Kotlin y ML Kit', 0, ciclo), nodo(L, x2, f1, 'typescript', c('#5AA2F0', '#3178C6'), 'Reglas', 'unas 150 marcas', 1.2, ciclo),
          nodo(L, x1, f2, 'gmail', '#EA4335', 'Correos', 'si le das permiso', .4, ciclo), nodo(L, x2, f2, 'sqlite', c('#6FC3EE', '#0F80CC'), 'SQLite', 'tus movimientos', 2.4, ciclo),
          nodo(L, x2, f3, 'estrella', T['brillo'], '¿Me alcanza?', 'la cuenta, sin IA', 3.6, ciclo), nodo(L, x1, f3, 'react', c('#61DAFB', '#087EA4'), 'Pantallas', 'Expo, React Native', 4.8, ciclo),
          nodo(L, b1, bf, 'rust', c('#F0A37A', '#A8421C'), 'API', 'Rust y Axum', 6, ciclo), nodo(L, b2, bf, 'postgresql', c('#86B6E8', '#336791'), 'PostgreSQL', 'en Supabase', 7.2, ciclo))
    L.pon(marca('docker', b1 + 8, bf + 82, 15, c('#5AA9F5', '#1D63ED')), marca('render', b1 + 32, bf + 82, 12, neutro), texto('Corre en Render, dentro de un contenedor', b1 + 46, bf + 86, 11, T['suave']))
    for k, (lg, col, t, sub) in enumerate((('zai', neutro, 'GLM-4.7-Flash', 'primera opción'), ('cloudflare', '#F6821F', 'Workers AI', 'si la otra falla'), ('deepseek', c('#8CA0FF', '#4D6BFE'), 'DeepSeek', 'solo con código'))):
        L.pon(nodo(L, ai[k], iy + 46, lg, col, t, sub, 8.2 + k * .9, ciclo, 106, 78))
    L.pon(texto('La IA conversa. Las cuentas las hace tu celular.', ix + W / 2, iy + 146, 11.5, T['suave'], 500, 'c'))

    pasos = [('github', neutro, 'Pull request', 'hacia dev'), ('githubactions', c('#79B8FF', '#2088FF'), 'Pruebas', 'app y servidor'), ('android', c('#3DDC84', '#0B8043'), 'APK firmado', 'en Releases'), ('vite', c('#B794FF', '#646CFF'), 'Página', 'GitHub Pages')]
    for k, (lg, col, t, sub) in enumerate(pasos):
        x, y = (dx + 16 + k % 2 * 178, dy + 42 + k // 2 * 72) if chico else (dx + 16 + k * 198, dy + 36)
        if k < 3:
            d = [f'M{x + 158} {y + 28}H{x + 178}', f'M{x + 79} {y + 56}C{x + 79} {y + 66} {x - 99} {y + 62} {x - 99} {y + 72}', f'M{x + 158} {y + 28}H{x + 178}'][k] if chico else f'M{x + 156} {y + 28}H{x + 198}'
            L.pon(linea(d, T['lila'], 1.6, 'stroke-opacity=".38"'), L.pulso(d, T['brillo'], 3, k * .8, 34, 2.6))
        L.pon(nodo(L, x, y, lg, col, t, sub, k * 3, ciclo, 156, 56))
    return L


TECNO = [('expo', 'Expo'), ('react', 'React Native'), ('typescript', 'TypeScript'), ('kotlin', 'Kotlin'), ('sqlite', 'SQLite'), ('rust', 'Rust'), ('tokio', 'Tokio'), ('postgresql', 'PostgreSQL'), ('supabase', 'Supabase'),
         ('docker', 'Docker'), ('render', 'Render'), ('cloudflare', 'Cloudflare'), ('deepseek', 'DeepSeek'), ('githubactions', 'GitHub Actions'), ('vite', 'Vite'), ('tailwindcss', 'Tailwind'), ('gsap', 'GSAP'), ('threedotjs', 'Three.js')]


@panel('cinta', ('ancho', 'angosto'), ('oscuro',))
def cinta(tema, forma):
    w = 400 if forma == 'angosto' else 838
    L = Lienzo(w, 52, 'oscuro', 'Tecnologías: ' + ', '.join(t for _, t in TECNO), cielo=False)
    x, d = 0, ''
    for lg, t in TECNO:
        d += marca(lg, x + 11, 26, 20, '#8B5CF6') + texto(t, x + 30, 31.5, 15, '#8B5CF6', 700)
        x += 30 + ancho(t, 15, 700) + 34
    # dos copias iguales: cuando la primera termina de salir, la segunda está justo en su lugar
    i, m = L.id(), L.degradado((0, '#fff', 0), (.12, '#fff', 1), (.88, '#fff', 1), (1, '#fff', 0), hacia='x2="1" y2="0"')
    L.defs.append(f'<mask id="{i}"><rect width="{w}" height="52" fill="{m}"/></mask><g id="t">{d}</g>')
    L.pon(f'<g mask="url(#{i})">' + g(f'<use href="#t"/><use href="#t" x="{n(x)}"/>', clase=L.clase(f'to{{transform:translateX({n(-x)}px)}}', 42, 'linear')) + '</g>')
    return L


# ---------- 6. quién pone la categoría ----------

ESTACIONES = [('filtro', 'Reglas', 'en tu celular', 'Menú 8 lucas', 'Comida y menú'), ('nube', 'Memoria', 'compartida', 'Librería El Sol', 'Universidad'),
              ('chispas', 'IA', 'si nadie lo sabe', 'Inversiones J&L', 'Compras'), ('persona', 'Tú', 'por revisar', 'Transferencia', 'Tú eliges')]


@panel('categoria')
def categoria(tema, forma):
    chico = forma == 'angosto'
    L = Lienzo(*((400, 560) if chico else (838, 268)), tema, 'Quién pone la categoría: primero las reglas, después la memoria compartida, después la IA y al final tú', semilla=31)
    T, paso = L.T, 4
    ciclo = 16
    sitios = [(70, 92 + k * 118) for k in range(4)] if chico else [(150 + k * 192, 112) for k in range(4)]
    ini = (70, -10) if chico else (-20, 112)
    via = f'M70 0V{sitios[3][1]}' if chico else f'M0 112H{sitios[3][0]}'
    L.pon(linea(via, T['lila'], 2, 'stroke-opacity=".35" stroke-dasharray="1 8"'), L.pulso(via, T['brillo'], 4, 0, 8, 2.5))
    for k, ((x, y), (ico, t, sub, _, _)) in enumerate(zip(sitios, ESTACIONES)):
        turno = k * paso + .9 + k * .35
        L.pon(g(circulo(0, 0, 34, 'none', f'stroke="{T["entra"]}" stroke-width="2"'), x, y, L.viaje([(turno, {'e': .9, 'o': 0}), (turno + .5, {'e': 1, 'o': .9}, 'cubic-bezier(.2,.6,.4,1)'), (turno + 1.8, {'e': 1.55, 'o': 0})], ciclo), extra='opacity="0"'))
        L.pon(circulo(x, y, 30, T['tarjeta'], f'stroke="{T["lila"]}" stroke-opacity=".7" stroke-width="1.6"'), icono(ico, x, y, 25, T['brillo'], 1.9))
        L.pon(circulo(x + 23, y - 22, 10, T['principal']), texto(str(k + 1), x + 23, y - 18, 11, '#fff', 800, 'c'))
        if chico:
            L.pon(texto(t, 120, y - 2, 17, T['texto'], 800), texto(sub, 120, y + 18, 12.5, T['suave']))
        else:
            L.pon(texto(t, x, y + 60, 17, T['texto'], 800, 'c'), texto(sub, x, y + 79, 12.5, T['suave'], 500, 'c'))
    for k, ((x, y), (_, _, _, dato, resultado)) in enumerate(zip(sitios, ESTACIONES)):
        t = k * paso
        llega = t + 1.1 + k * .35
        d, _ = pastilla(T, dato, 0, -15, 12.5, '#fff', T['principal'], 700, 30, None, False, 'c')
        ex, ey = ini
        # frena un poco en cada estación que no lo conoce y sigue
        pasos = [(t, {'x': ex + (0 if not chico else 130), 'y': ey - (54 if not chico else 0), 'o': 0}, 'linear'), (t + .3, {'o': 1})]
        for j in range(k + 1):
            px, py = sitios[j]
            pasos.append((t + .3 + (llega - t - .3) * (j + 1) / (k + 1), {'x': px + (130 if chico else 0), 'y': py - (0 if chico else 54)}))
        px, py = sitios[k]
        if chico:
            pasos = [(a, {**b, **({'x': 300} if 'x' in b else {})}, *c_) for a, b, *c_ in pasos]
        pasos += [(llega + .5, {}), (llega + 1, {'o': 0})]
        L.pon(g(d, clase=L.viaje(pasos, ciclo), extra='opacity="0"'))
        d, _ = pastilla(T, resultado, 0, -15, 12.5, T['entra'] if k < 3 else T['aviso'], T['tarjeta'], 700, 30, 'check' if k < 3 else 'persona', True, 'c')
        L.pon(g(d, 300 if chico else px, py if chico else py + 112, L.ventana(llega + .6, llega + 3.4, ciclo, 8 if chico else -12, .5), extra='opacity="0"'))
    return L


# ---------- 7. privacidad ----------

@panel('privacidad')
def privacidad(tema, forma):
    chico = forma == 'angosto'
    L = Lienzo(*((400, 640) if chico else (838, 346)), tema, 'Qué sale de tu celular y qué no', semilla=41)
    T = L.T
    if chico:
        a, b, cx, cy = (20, 20, 360, 276), (20, 366, 360, 254), 200, 331
    else:
        a, b, cx, cy = (28, 28, 364, 290), (460, 28, 350, 290), 426, 173
    verde = T['entra']
    L.pon(L.halo(a[0] + a[2] / 2, a[1] + a[3] / 2, 190, verde, .16, L.late(.5, 1, 7)))
    L.pon(caja(*a, 26, T['fondo'], verde, 'fill-opacity=".55" stroke-opacity=".5"'), caja(*b, 26, T['fondo'], T['borde'], 'fill-opacity=".55"'))
    L.pon(icono('lock', a[0] + 32, a[1] + 34, 19, verde, 2.2), texto('Se queda en tu celular', a[0] + 50, a[1] + 40, 17, T['texto'], 800))
    L.pon(icono('nube', b[0] + 32, b[1] + 34, 19, T['brillo'], 2.2), texto('Sale, y para qué', b[0] + 50, b[1] + 40, 17, T['texto'], 800))
    # lo que se queda flota adentro, sin cruzar nunca el borde
    quedan = [('imagen', 'La imagen de la constancia', 24, 72), ('persona', 'Los nombres de personas', 132, 122), ('lock', 'Los códigos de verificación', 36, 172), ('correo', 'El texto de los correos del banco', 84, 222)]
    for k, (ico, t, x, y) in enumerate(quedan):
        d, _ = pastilla(T, t, 0, 0, 13, T['texto'], T['tarjeta'], 700, 34, ico)
        L.pon(g(d, a[0] + x, a[1] + y, L.flota(3, 5 + k * .9, .5, -k * 1.9, 7)))
    # lo que sale cruza la puerta en fila
    datos = [('Monto', 'S/ 23.00'), ('Comercio', 'Bodega'), ('Categoría', 'Comida'), ('Fecha', '12 dic')]
    ciclo, paso = 10, 2.5
    for k, (t, v) in enumerate(datos):
        wt = ancho(t, 12, 500) + ancho(v, 12.5, 700) + 32
        d = caja(-wt / 2, -14, wt, 28, 14, T['principal']) + texto(t, -wt / 2 + 12, 4.5, 12, '#E4DAFF', 500) + texto(v, wt / 2 - 12, 4.5, 12.5, '#fff', 700, 'd')
        s = k * paso
        if chico:
            v_ = [(s, {'x': 200, 'y': cy - 40, 'e': .7, 'o': 0}, 'linear'), (s + .6, {'y': cy - 14, 'e': .9, 'o': 1}, 'linear'), (s + 1.5, {'x': 290, 'y': b[1] + 34, 'e': .95}, 'linear'), (s + 3, {'y': b[1] + 84, 'e': 1}, 'cubic-bezier(.2,.5,.4,1)'), (s + 4, {'y': b[1] + 104, 'e': .8, 'o': 0})]
        else:
            v_ = [(s, {'x': a[0] + a[2] - 6, 'y': cy - 49, 'e': .6, 'o': 0}, 'linear'), (s + .8, {'x': cx + 8, 'e': .85, 'o': 1}, 'linear'), (s + 4.6, {'x': b[0] + 226, 'e': 1}, 'cubic-bezier(.2,.5,.4,1)'), (s + 5.6, {'x': b[0] + 262, 'e': .8, 'o': 0})]
        L.pon(g(d, clase=L.viaje(v_, ciclo), extra='opacity="0"'))
    filas = [('nube', 'Monto, comercio, categoría y fecha', 'al servidor, para no perderlos'), ('mensaje', 'Lo que escribes o subes al chat', 'a la IA, para responderte'), ('correo', 'Tu correo de Google', 'para entrar a tu cuenta')]
    for k, (ico, t, sub) in enumerate(filas):
        y = b[1] + (134 if chico else 152) + k * (42 if chico else 46)
        L.pon(circulo(b[0] + 34, y, 15, T['alta']), icono(ico, b[0] + 34, y, 15, T['brillo'], 2), texto(t, b[0] + 60, y - 2, 12.5, T['texto'], 700), texto(sub, b[0] + 60, y + 14, 11.5, T['suave']))
    L.pon(circulo(cx, cy, 27, T['hero'], f'stroke="{verde}" stroke-width="1.6"'), g(icono('lock', 0, 0, 24, verde, 2.2), cx, cy, L.late(.9, 1.1, 2.5, propiedad='transform')))
    for k in range(2):
        L.pon(g(circulo(0, 0, 28, 'none', f'stroke="{verde}" stroke-width="1.4"'), cx, cy, L.viaje([(k * 1.25, {'e': .95, 'o': 0}), (k * 1.25 + .3, {'e': 1.02, 'o': .7}, 'cubic-bezier(.2,.6,.4,1)'), (k * 1.25 + 2.2, {'e': 1.7, 'o': 0})], 2.5), extra='opacity="0"'))
    return L


# ---------- 8. terminal ----------

@panel('terminal')
def terminal(tema, forma):
    chico = forma == 'angosto'
    W, H = (400, 420) if chico else (838, 356)
    L = Lienzo(W, H, tema, 'Pruebas de LukIA: 284 de la app y 59 del servidor, todas aprobadas', semilla=51, inicio=11)
    L.quieto = PAUSA
    T, ciclo = L.T, 16
    tam, x0 = (12, 30) if chico else (14, 50)
    L.pon(caja(14, 14, W - 28, H - 28, 18, T['fondo'], T['borde'], 'fill-opacity=".82"'), linea(f'M14 52H{W - 14}', T['borde'], 1))
    for k, col in enumerate(('#FB7185', '#FBBF24', '#34D399')):
        L.pon(circulo(36 + k * 19, 33, 5.5, col))
    L.pon(texto('lukia, rama dev', W / 2, 37.5, 12, T['suave'], 'mono', 'c'))

    def orden(y, t, desde, hasta, fijo=False):
        """Se escribe con una ventana que se abre de forma pareja; el cursor va pegado.

        Con `fijo`, el símbolo no se va y el cursor espera ahí: la terminal nunca queda vacía.
        """
        w = ancho(t, tam, 'mono')
        px = x0 + tam * 1.3
        corte = L.recorte(f'<rect x="{n(px - w - 12)}" y="{y - tam - 4}" width="{n(w + 10)}" height="{tam + 12}" class="{L.viaje([(desde, {"x": 0}, VAIVEN), (desde + 1.5, {"x": w + 10}), (hasta - .1, {}, "linear"), (hasta + .1, {"x": 0})], ciclo)}"/>')
        todo = L.ventana(desde - .5, hasta, ciclo, 8, .5)
        simbolo = texto('❯', x0, y, tam, T['lila'], 'mono')
        if fijo:
            L.pon(simbolo)
            simbolo = ''
        L.pon(g(simbolo + f'<g {corte}>' + texto(t, px, y, tam, T['texto'], 'mono') + '</g>', clase=todo))
        cursor = [(desde, {'x': 0, 'o': .85}, VAIVEN), (desde + 1.5, {'x': w + 3}), (desde + 1.9, {}), (desde + 2.4, {'o': 0})]
        if fijo:
            cursor = [(0, {'x': 0, 'o': .85}), *cursor, (hasta, {'x': 0}), (hasta + .5, {'o': .85})]
        else:
            cursor = [(desde - .5, {'x': 0, 'o': 0}), (desde - .1, {'o': .85}), *cursor]
        L.pon(g(caja(px, y - tam + 1, tam * .55, tam + 3, 1.5, T['brillo']), clase=L.viaje(cursor, ciclo), extra='opacity="0"'))

    def salida(y, partes, desde, hasta):
        x, d = x0, ''
        for t, col in partes:
            d += texto(t, x, y, tam, col, 'mono')
            x += ancho(t, tam, 'mono')
        L.pon(g(d, clase=L.ventana(desde, hasta, ciclo, 9, .55)))

    def siembra(y, cuantas, desde, dura, hasta, col):
        """Una estrella por prueba. Se encienden en diagonal, sin parpadeos."""
        por = 48 if chico else 96
        dx = (W - 2 * x0) / por
        filas = math.ceil(cuantas / por)
        puntos = ''.join(estrella(x0 + dx * (k % por + .5), y + k // por * 11, 3.3, '#000').replace(' fill="#000"', '') for k in range(cuantas))
        L.pon(f'<g fill="{T["lila"]}" opacity=".3">{puntos}</g>')  # apagadas pero siempre ahí: la terminal nunca queda vacía
        ancho_ = W - 2 * x0 + 30
        corte = L.recorte(f'<path d="M{x0 - ancho_ - 30} {y - 8}H{x0 - 6}L{x0 - 26} {y + filas * 11}H{x0 - ancho_ - 30}z" class="{L.viaje([(desde, {"x": 0}, VAIVEN), (desde + dura, {"x": ancho_ + 20}), (hasta, {}, VAIVEN), (hasta + 1.2, {"x": 0})], ciclo)}"/>')
        L.pon(f'<g {corte}><g fill="{col}">{puntos}</g></g>')
        return filas * 11

    ok, dim, hasta = T['entra'], T['suave'], 14.2
    a = 84
    orden(a, 'cd app && npm test', .4, hasta, fijo=True)
    alto = siembra(a + 24, 284, 1.9, 2.6, hasta, ok)
    y = a + 24 + alto + 16
    salida(y, [('Test Suites: ', dim), ('30 passed', ok), (', 30 total', dim)], 4.6, hasta + .1)
    salida(y + tam * 1.6, [('Tests:       ', dim), ('284 passed', ok), (', 284 total', dim)], 4.8, hasta + .2)
    b = y + tam * 1.6 + 46
    orden(b, 'cd server && cargo test', 6.4, hasta + .3)
    alto = siembra(b + 24, 59, 8, 1.6, hasta + .3, ok)
    y = b + 24 + alto + 16
    salida(y, [('test result: ', dim), ('ok', ok), ('. 59 passed; 0 failed' + ('' if chico else '; 5 ignored'), dim)], 9.4, hasta + .4)
    salida(y + tam * 2.2, [('✓ ', ok), ('Lista para el pull request' if not chico else 'Lista para el pull request', T['texto'])], 10, hasta + .5)
    return L


# ---------- 9. láminas ----------

LAMINAS = ('01', '10', '12', '13', '14', '15')


@panel('laminas', ('ancho', 'angosto'), ('oscuro',))
def laminas(tema, forma):
    chico = forma == 'angosto'
    W, H, w = (400, 270, 300) if chico else (838, 392, 520)
    L = Lienzo(W, H, tema, 'Láminas de la presentación de LukIA', semilla=61)
    L.quieto = PAUSA
    T, paso, h, k = L.T, 4, w * 9 / 16, .62
    ciclo, cy, sep = paso * len(LAMINAS), H / 2 - 10, w * (1 + k) / 2 + 14
    L.pon(L.halo(W / 2, cy, w * .62, fuerza=.45, clase=L.late(.55, 1, 8)))
    corte = L.recorte(f'<rect x="{n(-w / 2)}" y="{n(-h / 2)}" width="{w}" height="{n(h)}" rx="16"/>')
    afuera = L.recorte(f'<rect width="{W}" height="{H}" rx="26"/>')
    d = ''
    for i, nombre in enumerate(LAMINAS):
        foto = f'<g {corte}>' + imagen(AQUI / f'laminas/l-{nombre}.webp', -w / 2, -h / 2, w, h) + '</g>' + caja(-w / 2, -h / 2, w, h, 16, 'none', T['lila'], 'stroke-opacity=".45" stroke-width="1.500"')
        t, lejos = i * paso, sep + w * k + 14
        puntos = [(lejos, k, 0), (sep, k, .5), (0, 1, 1), (-sep, k, .5), (-lejos, k, 0)]
        pasos = []
        for j, (x, e, o) in enumerate(puntos):
            s = t + j * paso
            pasos.append((s, {'x': x, 'e': e, 'o': o}))
            if j < len(puntos) - 1:
                pasos.append((s + paso - 1.3, {}))
        d += g(foto, W / 2, cy, L.viaje(pasos, ciclo, retraso=-paso * 2 + 1.3, ritmo='cubic-bezier(.5,0,.2,1)'))
        # marcador de cuál se está viendo
        x = W / 2 + (i - 2.5) * 20
        d += circulo(x, H - 22, 3, T['suave'], 'opacity=".5"') + g(estrella(0, 0, 8, T['brillo']), x, H - 22, L.ventana(t, t + paso + .6, ciclo, 0, .6, escala=.4), extra='' if i == 0 else 'opacity="0"')
    L.pon(f'<g {afuera}>{d}</g>')
    return L


# ---------- 10. cifras ----------

@panel('cifras-articulo', ('ancho',))
def cifras_articulo(tema, forma):
    L = tarjeta(tema, 'Lo que encontró el artículo', 'Quienes probaron ese software dijeron que era…', 71)
    T, ciclo = L.T, 12
    for i, (t, v) in enumerate((('Fácil de usar', 81), ('Intuitivo', 80.9), ('Útil', 71.4), ('Organizado', 42.9), ('Atractivo', 33.4))):
        y, x, w = 104 + i * 36, 150, 178
        bajo = v < 50
        col = T['aviso'] if bajo else T['lila']
        fin = w * v / 100
        L.pon(texto(t, 26, y + 4.5, 13, T['texto'], 500), caja(x, y - 6, w, 12, 6, T['alta']))
        # la barra está siempre completa, para no mostrar nunca un largo falso; lo que se mueve es un brillo
        corte = L.recorte(f'<rect x="{x}" y="{y - 6}" width="{n(fin)}" height="12" rx="6"/>')
        brillo = L.degradado((0, '#fff', 0), (.5, '#fff', .6), (1, '#fff', 0), hacia='x2="1" y2="0"')
        paso = L.viaje([(i * .25, {'x': -70, 'o': 0}), (.4 + i * .25, {'o': 1}, VAIVEN), (2.8 + i * .25, {'x': fin}), (3.2 + i * .25, {'o': 0})], 5)
        L.pon(f'<g {corte}>' + caja(x, y - 6, fin, 12, 0, col) + g(caja(0, -6, 70, 12, 0, brillo), x, y, paso) + '</g>')
        L.pon(texto(f'{v:.1f} %'.replace('.0 ', ' '), CW - 26, y + 5, 14, col if bajo else T['texto'], 800, 'd'))
    L.pon(texto('Ahí empieza LukIA: en el diseño y en ordenar por ti.', 26, 284, 12, T['suave'], 500))
    return L


@panel('cifras-riesgo', ('ancho',))
def cifras_riesgo(tema, forma):
    L = tarjeta(tema, '39 de cada 100', 'sintieron que la plata ponía en riesgo su carrera', 72)
    T = L.T
    apagadas, vivas = '', ['' for _ in range(10)]
    for k in range(100):
        col, fil = k % 20, k // 20
        x, y = 38 + col * 17.7, 108 + fil * 26
        # se llena por columnas: 39 estrellas son las primeras 39
        if col * 5 + fil < 39:
            vivas[(col + fil) % 10] += estrella(x, y, 9, T['aviso'])
        else:
            apagadas += estrella(x, y, 7, T['borde'])
    L.pon(g(apagadas, clase=L.late(.6, 1, 8)))
    for k, v in enumerate(vivas):
        L.pon(f'<g class="{L.late(.55, 1, 4, -k * .4)}">{v}</g>')
    L.pon(parrafo(['Encuesta a 379 estudiantes de universidades privadas', 'de Lima (Habla Latam y UTEC, en Gestión, julio de 2026)'], 26, 258, 12, 18, T['suave']))
    return L


# ---------- 11. camino a Google Play ----------

HITOS = [('App creada', 'en Play Console', 'noviembre'), ('Google aprueba', 'la versión 1.0.0', '28 de noviembre'), ('Descarga directa', 'versión 2.0.0', '11 de diciembre'), ('Versión 2.2.1', 'la actual', '13 de diciembre'),
         ('Prueba de Google', '12 personas, 14 días', 'lo que sigue'), ('Pedir el pase', 'a producción', 'al terminar'), ('Google revisa', 'la app', 'hasta 7 días'), ('En Google Play', 'con un toque', 'la meta')]
AHORA = 4


@panel('camino')
def camino(tema, forma):
    chico = forma == 'angosto'
    L = Lienzo(*((400, 700) if chico else (838, 330)), tema, 'Camino a Google Play: cuatro pasos hechos, la prueba cerrada en curso y tres pendientes', semilla=81)
    T = L.T
    if chico:
        pts = [(64 + (14 if k % 2 else -6), 56 + k * 84) for k in range(8)]
        curva = lambda a, b: f'C{a[0]} {a[1] + 42} {b[0]} {b[1] - 42} {b[0]} {b[1]}'  # noqa: E731
    else:
        pts = [(66 + k * 101, 178 if k % 2 else 152) for k in range(8)]
        curva = lambda a, b: f'C{a[0] + 50} {a[1]} {b[0] - 50} {b[1]} {b[0]} {b[1]}'  # noqa: E731
    via = lambda ps: f'M{ps[0][0]} {ps[0][1]}' + ''.join(curva(a, b) for a, b in zip(ps, ps[1:]))  # noqa: E731
    hecho, falta = via(pts[:AHORA + 1]), via(pts[AHORA:])
    L.pon(linea(falta, T['suave'], 2, 'stroke-dasharray="1 8" stroke-opacity=".8"'), linea(hecho, T['principal'], 4), L.pulso(hecho, T['brillo'], 4, 0, 10, 4))
    ax, ay = pts[AHORA]
    L.pon(L.halo(ax, ay, 84, T['aviso'], .4 if L.oscuro else .2, L.late(.45, 1, 3)))
    for k, ((x, y), (t, sub, cuando)) in enumerate(zip(pts, HITOS)):
        if k < AHORA:
            L.pon(circulo(x, y, 15, T['principal'], f'stroke="{T["fondo"]}" stroke-width="3"'), icono('check', x, y, 15, '#fff', 3))
        elif k == AHORA:
            giro = L.clase('to{transform:rotate(360deg)}', 21, 'linear')
            dias = ''.join(circulo(27 * math.cos(j / 14 * math.tau), 27 * math.sin(j / 14 * math.tau), 2.6, T['aviso']) for j in range(14))
            L.pon(circulo(x, y, 18, T['hero'], f'stroke="{T["aviso"]}" stroke-width="2"'), g(dias, x, y, giro), g(estrella(0, 0, 11, T['aviso']), x, y, L.late(.8, 1.15, 2, propiedad='transform')))
        elif k < 7:
            L.pon(circulo(x, y, 12, T['tarjeta'], f'stroke="{T["suave"]}" stroke-width="1.500"'), g(circulo(0, 0, 3.5, T['suave']), x, y, L.late(.4, 1, 3, -k)))
        else:
            L.pon(L.halo(x, y, 60, T['entra'], .3, L.late(.4, 1, 4)), circulo(x, y, 24, T['tarjeta'], f'stroke="{T["entra"]}" stroke-width="1.800"'), g(marca('googleplay', 1.500, 0, 22, T['entra']), x, y, L.flota(1.8, 3)))
        col = T['aviso'] if k == AHORA else T['texto']
        c3 = T['aviso'] if k == AHORA else T['brillo'] if k < AHORA else T['suave']
        if chico:
            L.pon(texto(t, 124, y - 8, 15.5, col, 800), texto(sub, 124, y + 10, 12.5, T['suave']), texto(cuando, 124, y + 27, 11.5, c3, 700))
        else:
            arriba = k % 2 == 0
            ys = (y - 84, y - 66, y - 48) if arriba else (y + 52, y + 70, y + 88)
            L.pon(texto(t, x, ys[0], 14.5, col, 800, 'c'), texto(sub, x, ys[1], 12, T['suave'], 500, 'c'), texto(cuando, x, ys[2], 11.5, c3, 700, 'c'))
    return L


# ---------- 12. equipo y cierre ----------

def _persona(nombre, rol, usuario, foto, semilla):
    def f(tema, forma):
        L = Lienzo(CW, 150, tema, f'{nombre}, {rol}', 24, semilla=semilla)
        T, (x, y) = L.T, (80, 75)
        corte = L.recorte(f'<circle cx="{x}" cy="{y}" r="44"/>')
        L.pon(L.halo(x, y, 88, fuerza=.5 if L.oscuro else .25, clase=L.late(.5, 1, 5, -semilla % 5)))
        L.pon(f'<g {corte}>' + imagen(RAIZ / f'pagina/public/img/{foto}', x - 44, y - 44, 88, 88) + '</g>', circulo(x, y, 44, 'none', f'stroke="{T["lila"]}" stroke-width="2"'))
        giro = L.clase(f'to{{transform:rotate({360 if semilla % 2 else -360}deg)}}', 18, 'linear')
        L.pon(g(f'<circle r="55" fill="none" stroke="{T["lila"]}" stroke-opacity=".5" stroke-dasharray="1 8" stroke-linecap="round"/>' + estrella(55, 0, 8, T['brillo']) + circulo(-55, 0, 2.5, T['lila']), x, y, giro))
        L.pon(texto(nombre, 158, 62, 19.5, T['texto'], 800), texto(rol, 158, 84, 13, T['suave']))
        L.pon(marca('github', 166, 107, 15, T['brillo']), texto('@' + usuario, 180, 112, 13, T['brillo'], 700))
        return L
    return f


panel('equipo-sebastian', ('ancho',))(_persona('Sebastian Rabanal', 'Full-stack e IA', 'CoreCodev', 'dev-corecodev.jpg', 91))
panel('equipo-alex', ('ancho',))(_persona('Alex Ynocencio', 'Backend, datos e IA', 'LimitCodev', 'dev-limitcodev.jpg', 92))


@panel('cierre')
def cierre(tema, forma):
    chico = forma == 'angosto'
    W, H = (400, 330) if chico else (838, 250)
    L = Lienzo(W, H, tema, 'Empieza con tu próximo yapeo: descarga LukIA para Android', semilla=101)
    T = L.T
    cx = W / 2
    L.pon(L.halo(cx, H + 40, W * .5, fuerza=.55 if L.oscuro else .25, clase=L.late(.6, 1, 7)))
    corte = L.recorte(f'<rect width="{W}" height="{H}" rx="26"/>')
    # estrellas que suben: cada una recorre todo el alto y vuelve a empezar afuera
    azar, d = random.Random(9), ''
    for i in range(26 if chico else 44):
        x, r, dur = azar.uniform(14, W - 14), azar.uniform(2, 6), azar.choice((9, 12, 15, 18))
        c = L.viaje([(0, {'x': -6, 'y': H + 10, 'r': 0, 'o': 0}, 'linear'), (dur * .15, {'x': 0, 'y': H * .85, 'r': 14, 'o': .9}, 'linear'), (dur * .75, {'x': 6, 'y': H * .25, 'r': 68, 'o': .55}, 'linear'), (dur, {'x': 8, 'y': -12, 'r': 90, 'o': 0})],
                    dur, retraso=round(azar.uniform(0, dur), 1))
        d += g(estrella(0, 0, r, T['estrella']), x, 0, c, extra='opacity="0"')
    L.pon(f'<g {corte}>{d}</g>')
    L.pon(g(logo(cx - 25, 30, 54, T), clase=L.flota(4, 6)))
    if chico:
        L.pon(texto('Empieza con', cx, 142, 33, T['texto'], 800, 'c'), texto('tu próximo yapeo', cx, 180, 33, T['texto'], 800, 'c'))
    else:
        L.pon(texto('Empieza con tu próximo yapeo', cx, 138, 37, T['texto'], 800, 'c'))
    y = H - 88 if chico else H - 84
    luz = L.degradado((0, '#5B21B6', 1), (.55, '#7C3AED', 1), (1, '#8B5CF6', 1))
    L.pon(g(caja(-131, 0, 262, 52, 26, luz, '#A78BFA', 'stroke-opacity=".6"') + g(icono('bajar', -96, 26, 22, '#fff', 2.2), clase=L.flota(2, 2.4)) + texto('Descargar para Android', -76, 32, 16.5, '#fff', 700), cx, y, L.late(1, 1.025, 3.6, propiedad='transform')))
    return L


# ---------- 13. emblemas de los títulos ----------
# El título sigue siendo texto de GitHub (por el índice, los enlaces y los lectores de pantalla): esto va encima.

def _moneda(T, r=12):
    return circulo(0, 0, r, '#F5B544', 'stroke="#FCE7B6" stroke-width="1.5"') + texto('S/', 0, r * .36, r, '#4A2B00', 800, 'c')


def _chapa(T, nombre, color):
    """Dibujo del satélite: un medio de pago, un logo o un ícono, según dónde exista."""
    if nombre == 'moneda':
        return _moneda(T, 14)
    if nombre in ('yape', 'plin', 'efectivo'):
        return medio(nombre, -13, -13, 26)
    d = circulo(0, 0, 15, T['tarjeta'], f'stroke="{T["lila"]}" stroke-opacity=".55" stroke-width="1.3"')
    return d + (icono(nombre, 0, 0, 15, color) if nombre in ICONOS and nombre != 'github' else marca(nombre, 0, 0, 15, color))


def _e_que_es(L, T):
    L.pon(g(g(logo(-22, -25, 48, T), clase=L.flota(2, 5))))


def _e_anota(L, T):
    d = caja(-15, -26, 30, 52, 7, T['alta'], T['lila'], 'stroke-width="1.8"')
    for k, w in enumerate((18, 13, 16)):
        lapiz = L.viaje([(.4 + k * .7, {'x': -w - 2}), (1.2 + k * .7, {'x': 0}), (5, {}), (5.8, {'x': -w - 2})], 6.4, ritmo=VAIVEN)
        d += f'<g {L.recorte(f"""<rect x="-9" y="{-15 + k * 11}" width="{w}" height="5" rx="2.5"/>""")}>' + caja(-9, -15 + k * 11, w, 5, 2.5, T['entra'] if k == 2 else T['brillo'], extra=f'class="{lapiz}"') + '</g>'
    L.pon(d)


def _e_hace(L, T):
    for k, (x, y, ico, col) in enumerate(((-12, -12, 'torta', T['brillo']), (12, -12, 'mic', T['sale']), (-12, 12, 'lista', T['entra']), (12, 12, 'mensaje', T['aviso']))):
        L.pon(g(g(caja(-10, -10, 20, 20, 6, T['alta'], T['borde']) + icono(ico, 0, 0, 12, col, 2.3), clase=L.late(.86, 1.06, 3.2, -k * .8, 'transform')), x, y))


def _e_instalar(L, T):
    cae = L.viaje([(0, {'y': -22, 'o': 0}), (.6, {'y': -8, 'o': 1}), (1.5, {'y': 1}), (2.1, {}), (2.6, {'y': 9, 'o': 0})], 2.8)
    L.pon(linea('M-18 8V14A6 6 0 0 0-12 20H12A6 6 0 0 0 18 14V8', T['lila'], 3), g(linea('M0-12V8M-8 0 0 8 8 0', T['brillo'], 3.4), clase=cae))


def _e_privacidad(L, T):
    L.pon(g(icono('escudo', 0, 0, 46, T['lila'], 1.7), clase=L.late(1, 1.05, 4, propiedad='transform')), icono('lock', 0, 0, 18, T['entra'], 2.5))


def _e_dentro(L, T):
    for k, col in enumerate((T['sale'], T['brillo'], T['entra'])):
        y = 13 - k * 13
        L.pon(g(f'<path d="M0 {y - 11}L23 {y}L0 {y + 11}L-23 {y}z" fill="{T["alta"]}" stroke="{col}" stroke-width="1.8" stroke-linejoin="round"/>', clase=L.flota(1 + k * 1.3, 4.4, retraso=-.3)))


def _e_camino(L, T):
    vuelta = 'M0-25A25 25 0 0 1 0 25A25 25 0 0 1 0-25'
    L.pon(linea(vuelta, T['borde'], 3), linea(vuelta, T['entra'], 3, f'pathLength="100" stroke-dasharray="{AHORA / len(HITOS) * 100} 100"'), g(marca('googleplay', 1.5, 0, 24, T['brillo']), clase=L.flota(1.3, 3.6)))


def _e_origen(L, T):
    sube = L.viaje([(0, {'y': 2, 'e': .4, 'o': 0}), (.9, {'y': -10, 'e': 1, 'o': 1}), (2.6, {'y': -15}), (3.4, {'y': -25, 'e': .7, 'o': 0})], 3.6)
    L.pon(g(icono('libro', 0, 0, 38, T['lila'], 1.7), 0, 7), g(estrella(0, 0, 8, T['aviso']), clase=sube))


def _e_codigo(L, T):
    parpadea = L.clase('0%,40%{opacity:1}50%,85%{opacity:.1}to{opacity:1}', 1.4, 'linear')
    L.pon(linea('M-13-11-23 0-13 11M13-11 23 0 13 11', T['lila'], 3.2), caja(-3, -11, 6, 22, 2, T['entra'], extra=f'class="{parpadea}"'))


def _e_equipo(L, T):
    for k, (x, col) in enumerate(((-11, T['brillo']), (11, T['entra']))):
        L.pon(g(g(circulo(0, 0, 16, T['alta'], f'stroke="{col}" stroke-width="1.8"') + icono('persona', 0, 0, 18, col, 2.1), clase=L.flota(2, 3.6, retraso=-k * 1.8)), x, 0))


def _e_tercera(L, T):
    L.pon(g(g(icono('chispas', 0, 0, 36, T['brillo'], 1.7), clase=L.late(.92, 1.06, 3, propiedad='transform'))), circulo(17, 15, 10, T['principal'], f'stroke="{T["tarjeta"]}" stroke-width="2"'), texto('3', 17, 19.5, 12.5, '#fff', 800, 'c'))


def _e_laminas(L, T):
    for k in range(3):
        d = caja(-19, -12, 38, 24, 5, T['alta'], (T['sale'], T['lila'], T['brillo'])[k], 'stroke-width="1.7"') + (estrella(0, 0, 7, T['brillo']) if k == 2 else '')
        L.pon(g(g(d, clase=L.flota(0, 4, (k - 1) * 4, dx=(k - 1) * 1.5)), (k - 1) * 4, 8 - k * 8))


def _e_hecha(L, T):
    for k, (x, y, w, col) in enumerate(((-19, -18, 22, T['brillo']), (6, -18, 13, T['entra']), (-19, 2, 13, T['sale']), (-3, 2, 22, T['aviso']))):
        L.pon(g(caja(x, y, w, 17, 4, T['alta'], col, 'stroke-width="1.8"'), clase=L.late(.45, 1, 3.6, -k * .9)))


def _e_probar(L, T):
    parpadea = L.clase('0%,40%{opacity:1}50%,85%{opacity:.1}to{opacity:1}', 1.4, 'linear')
    L.pon(caja(-23, -17, 46, 34, 7, T['alta'], T['lila'], 'stroke-width="1.8"'), linea('M-14-5-8 0-14 5', T['entra'], 2.8), caja(-2, 2, 12, 3.5, 1.7, T['brillo'], extra=f'class="{parpadea}"'))


def _e_idea(L, T):
    L.pon(g(icono('mensaje', 0, 0, 42, T['lila'], 1.5) + g(estrella(0, 0, 8, T['aviso']), 0, -1, L.late(.7, 1.15, 2.4, propiedad='transform')), clase=L.flota(1.5, 4)))


EMBLEMAS = {  # nombre: (qué muestra, dibujo del centro, satélites o None si es un título menor)
    'que-es': ('Lucas más IA', _e_que_es, ('moneda', 'chispas')), 'anota': ('Del pago a tu lista', _e_anota, ('yape', 'check')),
    'hace': ('Lo que hace', _e_hace, ('salud', 'chispas')), 'instalar': ('Descarga e instala', _e_instalar, ('github', 'android')),
    'privacidad': ('Escudo con candado', _e_privacidad, ('imagen', 'persona')), 'dentro': ('Tres capas: celular, servidor e IA', _e_dentro, ('celular', 'nube')),
    'camino': ('Mitad del camino a Google Play', _e_camino, ('cohete', 'estrella')), 'origen': ('Un libro del que sale una estrella', _e_origen, ('lista', 'chispas')),
    'desarrolladores': ('Código', _e_codigo, ('react', 'rust')), 'equipo': ('Dos personas', _e_equipo, ('github', 'estrella')),
    'tercera': ('La IA, en tercer lugar', _e_tercera, None), 'laminas': ('Láminas', _e_laminas, None), 'hecha': ('Piezas que encajan', _e_hecha, None),
    'probar': ('Terminal', _e_probar, None), 'idea': ('Mensaje', _e_idea, None),
}


def _emblema(nombre, titulo, dibujo, satelites):
    def f(tema, forma):
        if satelites:  # título de sección: ocupa todo el ancho y cierra con una línea, paralela a la que GitHub pone debajo
            W, H, k, cy = (838 if forma == 'ancho' else 400), 126, 1, 56
        else:
            W, H, k, cy = 220, 72, .72, 36
        L = Lienzo(W, H, tema, titulo, cielo=False)
        T, cx = L.T, W / 2
        if satelites:
            y = H - 2.5
            luz = L.degradado((0, T['lila'], 0), (.3, T['lila'], .55), (.5, T['brillo'], 1), (.7, T['lila'], .55), (1, T['lila'], 0), hacia='x2="1" y2="0"')
            L.pon(caja(6, y - 1, W - 12, 2, 1, luz))
            for lado in (-1, 1):  # dos luces que salen del centro hacia las puntas
                d = f'M{n(cx)} {n(y)}H{n(cx + lado * (W / 2 - 6))}'
                L.pon(L.pulso(d, T['brillo'], 4.8, 0, 14, 2.4))
            L.pon(linea(f'M{n(cx)} {cy + 47}V{n(y - 4)}', T['lila'], 1.4, 'stroke-dasharray="1 4" stroke-opacity=".7"'), estrella(cx, y, 6, T['brillo']))
        for lado in (-1, 1):  # dos estelas que llegan al medallón desde los bordes
            x0, x1 = cx + lado * min(W / 2 - 4, 190), cx + lado * 40 * k
            d = f'M{n(x0)} {n(cy + 13 * k)}Q{n((x0 + x1) / 2)} {n(cy + 13 * k)} {n(x1)} {n(cy)}'
            luz = L.degradado((0, T['lila'], 0 if lado < 0 else .8), (1, T['lila'], .8 if lado < 0 else 0), hacia='x2="1" y2="0"')
            L.pon(linea(d, luz, 1.6), L.pulso(d, T['brillo'], 3.6, 0 if lado < 0 else 1.8, 16, 2.4))
        L.pon(L.halo(cx, cy, 54 * k, fuerza=.6 if L.oscuro else .28, clase=L.late(.55, 1, 5)))
        giro = L.clase('to{transform:rotate(360deg)}', 24, 'linear')
        L.pon(g(f'<circle r="{n(46 * k)}" fill="none" stroke="{T["lila"]}" stroke-opacity=".6" stroke-width="1.6" stroke-dasharray="1 {n(46 * k * math.tau / 36 - 1)}" stroke-linecap="round"/>' + estrella(46 * k, 0, 6 * k, T['brillo']) + circulo(-46 * k, 0, 2.4 * k, T['sale']), cx, cy, giro))
        L.pon(circulo(cx, cy, 38 * k, T['tarjeta'], f'stroke="{T["lila"]}" stroke-width="1.6"'))
        adentro = L.cuerpo
        L.cuerpo = []
        dibujo(L, T)
        adentro.append(g(''.join(L.cuerpo), cx, cy, escala=k))
        L.cuerpo = adentro
        for j, s in enumerate(satelites or ()):
            d = circulo(0, 0, 15, T['tarjeta'], f'stroke="{T["lila"]}" stroke-opacity=".55" stroke-width="1.3"') + estrella(0, 0, 8, T['aviso']) if s == 'estrella' else _chapa(T, s, (T['brillo'], T['entra'])[j])
            L.pon(g(d, cx + (-86, 86)[j], cy + 9, L.flota(2.6, 4.2, retraso=-j * 2.1)))
        return L
    return f


for _n, _a in EMBLEMAS.items():
    panel(f'titulo-{_n}', ('ancho', 'angosto') if _a[2] else ('ancho',))(_emblema(_n, *_a))


# ---------- 14. barras que se despliegan ----------

ABRIR = {'hace': ('Ver todo lo que hace, en detalle', 'Nueve funciones, una por una', 'chispas'), 'recorrido': ('El recorrido completo de un gasto', 'Desde que pagas hasta que queda en tu lista', 'celular'),
         'reglas': ('Reglas del equipo', 'De tu rama a la versión publicada', 'persona'), 'paneles': ('Cómo se dibujan estos paneles', 'Python, SVG y nada de JavaScript', 'codigo')}


def _abrir(t, sub, ico, i):
    def f(tema, forma):
        chico = forma == 'angosto'
        W, H, B = (376, 94, 70) if chico else (790, 94, 68)
        L = Lienzo(W, H, tema, t, cielo=False, inicio=.9)
        T = L.T
        # dos hojas que asoman por debajo: lo que hay adentro quiere salir
        for k, (m, col) in enumerate(((34, T['sale']), (17, T['lila']))):
            L.pon(g(caja(m, B - 22, W - 2 * m, 31 - k * 9 + 5, 14, T['tarjeta'], col, f'stroke-opacity="{.45 + k * .2}"'), clase=L.flota(2.6 - k * .9, 2.8, retraso=-.2 * k)))
        fondo = L.degradado((0, T['principal'], .34 if L.oscuro else .16), (1, T['principal'], .08 if L.oscuro else .03), hacia='x2="1" y2="0"')
        vuelta = f'M20 1.5H{W - 20}A18.5 18.5 0 0 1 {W - 1.5} 20V{B - 20}A18.5 18.5 0 0 1 {W - 20} {B - 1.5}H20A18.5 18.5 0 0 1 1.5 {B - 20}V20A18.5 18.5 0 0 1 20 1.5z'
        L.pon(f'<path d="{vuelta}" fill="{T["tarjeta"]}"/><path d="{vuelta}" fill="{fondo}" stroke="{T["lila"]}" stroke-opacity=".6" stroke-width="1.5"/>', L.pulso(vuelta, T['brillo'], 7, i * 1.3, 10, 2.6))
        my, tam = B / 2, 15 if chico else 18
        L.pon(caja(14, my - 20, 40, 40, 13, T['principal']), g(g(icono(ico, 0, 0, 20, '#fff', 2.2), clase=L.flota(1.5, 3)), 34, my))
        L.pon(texto(t, 66, my - 2, tam, T['texto'], 800), texto(sub, 66, my + 17, 11.5 if chico else 13, T['suave']))
        x = W - 34
        assert 66 + ancho(t, tam, 800) < x - 20 - (0 if chico else 90), t
        if not chico:
            L.pon(texto('Toca aquí', x - 30, my + 4.5, 13.5, T['brillo'], 700, 'd'))
        onda = L.viaje([(0, {'e': .9, 'o': 0}), (.35, {'e': 1, 'o': .75}), (1.9, {'e': 1.75, 'o': 0})], 2.6, ritmo='cubic-bezier(.2,.6,.4,1)')
        L.pon(g(g(circulo(0, 0, 17, 'none', f'stroke="{T["brillo"]}" stroke-width="2"'), clase=onda, extra='opacity="0"'), x, my), circulo(x, my, 17, T['principal']))
        for k in range(2):  # dos flechas que rebotan hacia abajo, siempre a la vista
            L.pon(g(g(g(linea('M-6-3 0 3 6-3', '#fff', 2.6), clase=L.late(.4, 1, 1.3, -k * .3)), clase=L.flota(2.2, 1.3)), x, my - 3.5 + k * 7))
        return L
    return f


for _i, (_n, _a) in enumerate(ABRIR.items()):
    panel(f'abrir-{_n}')(_abrir(*_a, _i))


# ---------- 15. íconos de la lista de funciones ----------

FUNCIONES = {'compartir': 'share', 'correos': 'correo', 'frase': 'mic', 'alcanza': 'S/', 'reportes': 'torta', 'lukia': 'mensaje', 'sin-senal': 'nube', 'version': 'bajar', 'tema': 'ajustes'}


def _funcion(nombre, ico, i):
    def f(tema, forma):
        L = Lienzo(40, 40, 'oscuro', nombre, cielo=False)
        L.pon(caja(1, 1, 38, 38, 12, L.degradado((0, '#8B5CF6', 1), (1, '#5B21B6', 1))))
        L.pon(g(g(texto('S/', 0, 6, 16, '#fff', 800, 'c') if ico == 'S/' else icono(ico, 0, 0, 20, '#fff', 2.1), clase=L.flota(1.4, 3, retraso=-i * .33)), 20, 20))
        return L
    return f


for _i, (_n, _ico) in enumerate(FUNCIONES.items()):
    panel(f'ico-{_n}', ('ancho',), ('oscuro',))(_funcion(_n, _ico, _i))


# ---------- 16. el recorrido completo de un gasto ----------

@panel('recorrido')
def recorrido(tema, forma):
    """Cuatro gastos salen de tres sitios, cada uno para en quien lo conoce y todos acaban en la lista."""
    chico = forma == 'angosto'
    W, H, ciclo, turno, fin = (400, 1128, 26, 6, 25) if chico else (838, 622, 26, 6, 25)
    L = Lienzo(W, H, tema, 'El recorrido de un gasto: llega por constancia, correo o frase; las reglas, la memoria compartida, la IA o tú le ponen la categoría; y queda en tu lista', semilla=33, inicio=20.6)
    T = L.T
    if chico:
        fuentes = [(16 + k * 128, 56, 112, 84) for k in range(3)]
        lector, pasos = (16, 178, 368, 84), [(16, 324 + k * 98, 312, 72) for k in range(4)]
        filas = [(30, 762 + k * 50, 340, 44) for k in range(4)]
        titulos = [(16, 34), (16, 302), (16, 736)]
    else:
        fuentes = [(68, 80 + k * 66, 164, 54) for k in range(3)]
        lector, pasos = (24, 306, 208, 178), [(296, 80 + k * 109, 252, 77) for k in range(4)]
        filas = [(620, 86 + k * 109, 186, 72) for k in range(4)]
        titulos = [(24, 46), (296, 46), (612, 46)]
    lx, ly, lw, lh = lector
    for k, ((x, y), t) in enumerate(zip(titulos, ('Llega el gasto', '¿En qué fue?', 'Queda en tu lista'))):
        L.pon(circulo(x + 12, y - 6, 12, T['principal']), texto(str(k + 1), x + 12, y - 1.5, 13, '#fff', 800, 'c'), texto(t, x + 32, y, 17.5, T['texto'], 800))

    # por dónde va la moneda: de la fuente al lector, del lector a las reglas, y de cada paso a su fila
    if chico:
        entra = [[(x + w / 2, y + h), (x + w / 2, ly)] for x, y, w, h in fuentes]
        sigue = [(250, ly + lh), (250, pasos[0][1])]
        sale = [[(x + w, y + h / 2), (356, y + h / 2), (356, 752)] for x, y, w, h in pasos]
    else:
        entra = [[(x, y + h / 2), (46, y + h / 2), (46, ly)] for x, y, w, h in fuentes]
        sigue = [(lx + lw, 395), (264, 395), (264, 118), (296, 118)]
        sale = [[(x + w, y + h / 2), (filas[k][0] - 8, y + h / 2)] for k, (x, y, w, h) in enumerate(pasos)]
    baja = [[(a[0] + 34, a[1] + a[3]), (a[0] + 34, b[1])] for a, b in zip(pasos, pasos[1:])]

    def trazo(ps, r=12):
        """La línea con las esquinas redondeadas."""
        d = f'M{n(ps[0][0])} {n(ps[0][1])}'
        for a, b, c in zip(ps, ps[1:], ps[2:]):
            hacia = lambda p: tuple(b[i] + (max(-r, min(r, p[i] - b[i]))) for i in (0, 1))  # noqa: E731
            (px, py), (qx, qy) = hacia(a), hacia(c)
            d += f'L{n(px)} {n(py)}Q{n(b[0])} {n(b[1])} {n(qx)} {n(qy)}'
        return d + f'L{n(ps[-1][0])} {n(ps[-1][1])}'

    # el tramo común lo dibuja solo la primera: dos punteados encimados se ven macizos
    tronco = lambda rutas: [rutas[0]] + [p[:2] for p in rutas[1:]]  # noqa: E731
    guias = entra if chico else tronco(entra)
    for ps, col in [(p, T['lila']) for p in guias + [sigue] + baja] + [(p, T['entra']) for p in (tronco(sale) if chico else sale)]:
        L.pon(linea(trazo(ps), col, 2, 'stroke-opacity=".45" stroke-dasharray="1 7"'))

    def brilla(x, y, w, h, ventanas, r=18, col=None):
        for a, b in ventanas:
            L.pon(g(caja(x, y, w, h, r, col or T['lila'], col or T['lila'], 'fill-opacity=".16" stroke-width="1.8"'), clase=L.ventana(a, b, ciclo, 0, .35), extra='opacity="0"'))

    # quién manda cada gasto (fuente) y en qué momento pasa por cada sitio
    DE = (2, 0, 1, 0)
    t_lector = [k * turno + 1 for k in range(4)]
    llega = lambda k, j: k * turno + 2.75 + j * .72  # noqa: E731

    for k, ((x, y, w, h), (t, sub)) in enumerate(zip(fuentes, (('Constancia', 'Yape, Plin, banco'), ('Correo', 'el de tu banco'), ('Frase o voz', '“menú 8 lucas”')))):
        L.pon(caja(x, y, w, h, 16, T['tarjeta'], T['borde']))
        brilla(x, y, w, h, [(j * turno - .2, j * turno + 1) for j in range(4) if DE[j] == k], 16)
        cx, cy = (x + w / 2, y + 27) if chico else (x + 29, y + h / 2)
        dibujo = [medio('yape', -21, -18, 21) + medio('plin', -1, -2, 21), medio('correo', -15, -15, 30), caja(-15, -15, 30, 30, 9, T['principal']) + icono('mic', 0, 0, 17, '#fff', 2.2)][k]
        L.pon(g(g(dibujo, clase=L.flota(1.5, 4, retraso=-k)), cx, cy))
        L.pon(texto(t, x + w / 2, y + 60, 13, T['texto'], 800, 'c') + texto(sub, x + w / 2, y + 75, 10.5, T['suave'], 500, 'c') if chico else texto(t, x + 54, y + 24, 14, T['texto'], 800) + texto(sub, x + 54, y + 41, 11.5, T['suave']))

    # el lector: una constancia que se escanea y suelta el monto
    L.pon(caja(lx, ly, lw, lh, 20, T['tarjeta'], T['borde']))
    brilla(lx, ly, lw, lh, [(t, t + 1.2) for t in t_lector], 20)
    rx, ry, rw, rh = (lx + 16, ly + 12, 64, 60) if chico else (lx + 18, ly + 18, 74, 84)
    papel = L.recorte(f'<rect x="{rx}" y="{ry}" width="{rw}" height="{rh}" rx="9"/>')
    haz = L.degradado((0, T['entra'], 0), (.5, T['entra'], .75), (1, T['entra'], 0), hacia='x2="0" y2="1"')
    L.pon(caja(rx, ry, rw, rh, 9, '#F5F3FF' if L.oscuro else '#fff', T['borde']), texto('S/ 8', rx + rw / 2, ry + 24, 17, '#4C1D95', 800, 'c'),
          *(caja(rx + 12, ry + 34 + j * 10, rw - 24 - j % 2 * 14, 4, 2, '#C4B5FD') for j in range(2 if chico else 4)),
          f'<g {papel}>' + caja(rx, ry + rh / 2 - 13, rw, 26, 0, haz, extra=f'class="{L.flota(rh / 2 + 4, 3.2)}"') + '</g>')
    tx = rx + rw + 14
    if chico:
        L.pon(texto('Lo lee tu celular', tx, ly + 33, 15.5, T['texto'], 800), parrafo(['Saca el monto y el comercio.', 'La imagen no sale de ahí.'], tx, ly + 52, 12, 16, T['suave']))
    else:
        for j, (a, b) in enumerate((('S/ 8.00', T['texto']), ('Menú', T['brillo']), ('hoy', T['suave']))):
            d, _ = pastilla(T, a, tx, ry + j * 29, 11.5, b, None, 700, 25)
            L.pon(g(d, clase=L.flota(0, 3.4, retraso=-j * .6, dx=1.5)))
        L.pon(texto('Lo lee tu celular', lx + 18, ly + 130, 15, T['texto'], 800), parrafo(['Saca monto y comercio.', 'La imagen no sale de ahí.'], lx + 18, ly + 148, 12, 16, T['suave']))

    # los cuatro que pueden saber la categoría
    neutro = T['texto']
    quien = (('Las reglas', 'Unas 150 marcas conocidas', 'filtro', True), ('La memoria compartida', 'Lo que la IA ya respondió', 'nube', False), ('La IA, por turnos', 'Si una falla, sigue la otra', 'chispas', False), ('Tú decides', 'Te espera en Por revisar', 'persona', True))
    for k, ((x, y, w, h), (t, sub, ico, celu)) in enumerate(zip(pasos, quien)):
        col = T['entra'] if celu else T['lila']
        L.pon(caja(x, y, w, h, 18, T['tarjeta'], T['borde']))
        brilla(x, y, w, h, [(llega(j, k) - .15, llega(j, k) + (1 if j == k else .75)) for j in range(k, 4)], col=T['aviso'] if k == 3 else None)
        L.pon(caja(x + 13, y + 13, 42, 42, 13, T['principal'] if k < 3 else '#F5B544'), g(g(icono(ico, 0, 0, 21, '#fff' if k < 3 else '#2A1500', 2.1), clase=L.flota(1.3, 3.4, retraso=-k * .7)), x + 34, y + 34))
        L.pon(texto(t, x + 66, y + 26, 15, T['texto'], 800), texto(sub, x + 66, y + 43, 11.5, T['suave']))
        L.pon(icono('celular' if celu else 'nube', x + 72, y + 58, 11, col, 2.4), texto('en tu celular' if celu else 'en el servidor', x + 82, y + 62, 11, col, 700))
        if k == 2:
            for j, lg in enumerate(('zai', 'cloudflare', 'deepseek')):
                px = x + w - 64 + j * 22
                L.pon(g(texto('Z', px, y + 64, 13, neutro, 800, 'c') if lg == 'zai' else marca(lg, px, y + 60, 15, {'cloudflare': '#F6821F', 'deepseek': '#8CA0FF' if L.oscuro else '#4D6BFE'}[lg]), clase=L.late(.45, 1, 3.6, -j * 1.2)))
        if k == 1:
            L.pon(marca('postgresql', x + w - 20, y + 60, 16, '#86B6E8' if L.oscuro else '#336791'))
        if k < 3:
            L.pon(texto('no la conoce' if k < 2 else 'no está segura', x + 48, y + h + (17 if chico else 20), 11.5, T['suave'], 700))
            d, _ = pastilla(T, 'sí', x + w + 14, y + h / 2 - 22 if chico else y + h / 2 - 25, 11, T['entra'], T['fondo'], 800, 18, None, False, 'c')
            L.pon(d) if not chico else None

    # la lista
    if chico:
        L.pon(caja(16, 752, 368, 214, 22, T['tarjeta'], T['borde'], 'fill-opacity=".7"'))
    else:
        L.pon(telefono(T, 612, 58, 202, 446, '', 28))
    gastos = (('Menú', 'S/ 8.00', 'Comida y menú', 'comida'), ('Librería El Sol', 'S/ 24.00', 'Universidad', 'libro'), ('Inversiones J&L', 'S/ 35.00', 'Compras', 'lista'), ('Transferencia', 'S/ 50.00', 'Tú eliges', 'persona'))
    for k, ((x, y, w, h), (t, monto, cat, ico)) in enumerate(zip(filas, gastos)):
        col = T['aviso'] if k == 3 else T['entra']
        L.pon(caja(x, y, w, h, 14, 'none', T['borde'], 'stroke-dasharray="3 5"'))
        if chico:
            d = caja(x, y, w, h, 14, T['alta'], T['borde']) + icono(ico, x + 22, y + h / 2, 17, col, 2.1) + texto(t, x + 42, y + 19, 13, T['texto'], 700) + texto(cat, x + 42, y + 35, 11.5, col, 700) + texto(monto, x + w - 14, y + 27, 14, T['texto'], 800, 'd')
        else:
            chip, _ = pastilla(T, cat, x + 10, y + 41, 11.5, col, T['tarjeta'], 700, 26, ico)
            d = caja(x, y, w, h, 14, T['alta'], T['borde']) + texto(t, x + 12, y + 26, 12.5, T['texto'], 700) + texto(monto, x + w - 12, y + 26, 12.5, T['texto'], 800, 'd') + chip
        L.pon(g(d, clase=L.ventana(llega(k, k) + (1.5 if chico else 1.1), fin + .6, ciclo, 0, .5, escala=None)))

    # con eso calcula, y deja una copia
    azul, azul2 = ('#6FC3EE', '#86B6E8') if L.oscuro else ('#0F80CC', '#336791')
    ty = 990 if chico else 534
    resultados = [(16, ty, 176, 52), (208, ty, 176, 52)] if chico else [(612, ty, 97, 64), (717, ty, 97, 64)]
    for k, ((x, y, w, h), (t, ico)) in enumerate(zip(resultados, (('¿Me alcanza?', 'estrella'), ('Reportes', 'torta')))):
        cx = x + 26 if chico else x + w / 2
        cy = y + h / 2 if chico else y + 23
        L.pon(caja(x, y, w, h, 16, T['tarjeta'], T['borde']), g(g(estrella(0, 0, 11, T['brillo']) if ico == 'estrella' else icono(ico, 0, 0, 19, T['brillo'], 2.1), clase=L.late(.85, 1.1, 3, -k * 1.5, 'transform')), cx, cy))
        L.pon(texto(t, x + 46, y + 31, 13.5, T['texto'], 700) if chico else texto(t, cx, y + 52, 11.5, T['texto'], 700, 'c'))
        flecha = f'M{n(x + w / 2)} {966 if chico else 511}V{ty}'
        L.pon(linea(flecha, T['lila'], 2, 'stroke-opacity=".45"'), L.pulso(flecha, T['brillo'], 2.4, k * 1.2, 30, 2.6))
    bx, by, bw, bh = (16, 1058, 368, 54) if chico else (24, 534, 524, 64)
    m = by + bh / 2
    L.pon(caja(bx, by, bw, bh, 18, T['tarjeta'], T['borde'], 'fill-opacity=".8"'))
    if chico:
        L.pon(marca('sqlite', 40, m, 20, azul), texto('SQLite', 58, m - 2, 13, T['texto'], 800), texto('en tu celular', 58, m + 13, 11, T['suave']),
              marca('postgresql', 360, m, 20, azul2), texto('PostgreSQL', 342, m - 2, 13, T['texto'], 800, 'd'), texto('la copia', 342, m + 13, 11, T['suave'], 500, 'd'))
        ida = (142, 252)
    else:
        L.pon(marca('postgresql', 52, m, 24, azul2), texto('PostgreSQL', 74, m - 2, 14.5, T['texto'], 800), texto('la copia, para otro celular', 74, m + 15, 11.5, T['suave']),
              marca('sqlite', 520, m, 24, azul), texto('SQLite', 498, m - 2, 14.5, T['texto'], 800, 'd'), texto('tu lista, aquí, sin señal', 498, m + 15, 11.5, T['suave'], 500, 'd'))
        ida = (236, 350)
        puente = f'M548 {n(m)}H612'
        L.pon(linea(puente, T['lila'], 2, 'stroke-opacity=".45"'), L.pulso(puente, T['brillo'], 2.4, .6, 30, 2.6))
    a, b = ida
    for d, r in ((f'M{a} {n(m + 5)}H{b}', 0), (f'M{b} {n(m - 5)}H{a}', 1.4)):
        L.pon(linea(d, T['lila'], 1.6, 'stroke-opacity=".4"'), L.pulso(d, T['entra'], 2.8, r, 22, 2.6))

    # las monedas: entran en cada pieza, la encienden y salen por el otro lado
    def tramo(puntos, t, dura):
        """Keyframes de una moneda que recorre `puntos` en `dura` s: aparece al salir y se apaga al llegar."""
        hasta = [0]
        for p, q in zip(puntos, puntos[1:]):
            hasta.append(hasta[-1] + math.dist(p, q))
        total = hasta[-1]
        # el brillo sube y baja en al menos 0.15 s (o 12 px): más rápido se ve como un parpadeo
        borde = min(total / 2, max(12, .15 * total / dura))
        marcas = sorted({*hasta, borde, total - borde})

        def punto(d):
            j = max(i for i in range(len(hasta) - 1) if hasta[i] <= d) if d < total else len(hasta) - 2
            f = (d - hasta[j]) / (hasta[j + 1] - hasta[j])
            return {'x': puntos[j][0] + (puntos[j + 1][0] - puntos[j][0]) * f, 'y': puntos[j][1] + (puntos[j + 1][1] - puntos[j][1]) * f}

        return [(t + dura * d / total, punto(d) | {'o': min(1, d / borde, (total - d) / borde)}, 'linear') for d in marcas]

    for k in range(4):
        ruta = tramo(entra[DE[k]], k * turno + .1, .95) + tramo(sigue, k * turno + 1.75, .95)
        for j in range(k):
            ruta += tramo(baja[j], llega(k, j) + .4, .3)
        ruta += tramo(sale[k], llega(k, k) + .45, 1 if chico else .6)
        L.pon(g(L.halo(0, 0, 22, '#F5B544', .55) + _moneda(T, 11), clase=L.viaje(ruta, ciclo), extra='opacity="0"'))
    return L


# ---------- 17. cada parte, con su carpeta ----------

def _cadena(L, nodos, y=136):
    """Nodos en fila con su nombre debajo y la luz que pasa de uno a otro."""
    T, paso = L.T, (CW - 52) / len(nodos)
    xs = [26 + paso * (k + .5) for k in range(len(nodos))]
    for k, (a, b) in enumerate(zip(xs, xs[1:])):
        d = f'M{n(a + 26)} {y}H{n(b - 26)}'
        L.pon(linea(d, T['lila'], 2, 'stroke-opacity=".4"'), L.pulso(d, T['brillo'], 2.6, 2.6 - k * .55, 40, 2.8))
    for k, (x, (lg, col, t)) in enumerate(zip(xs, nodos)):
        d = caja(-24, -24, 48, 48, 15, T['alta'], T['borde'])
        if lg in MEDIOS:
            d = medio(lg, -22, -22, 44)
        elif lg == 'zai':
            d += texto('Z.ai', 0, 6, 16, col, 800, 'c')
        else:
            d += icono(lg, 0, 0, 23, col, 2) if lg in ICONOS and lg != 'github' else marca(lg, 0, 0, 24, col)
        L.pon(g(g(d, clase=L.flota(2, 4, retraso=-k * .7)), x, y), parrafo(t.split('|'), x, y + 44, 11.5, 14, T['texto'], 700, 'c'))


def _c_pagina(L):
    """Un navegador con el cielo de la página y un celular que se asoma."""
    T = L.T
    x, y, w, h = 46, 88, 320, 116
    L.pon(caja(x, y, w, h, 14, T['alta'], T['borde']), *(circulo(x + 16 + k * 13, y + 14, 4, c) for k, c in enumerate((T['sale'], T['aviso'], T['entra']))),
          caja(x + 62, y + 6, w - 76, 16, 8, T['tarjeta']), texto('lukia-app.github.io/lukia', x + 74, y + 18, 10, T['suave'], 700))
    corte = L.recorte(f'<rect x="{x + 1}" y="{y + 28}" width="{w - 2}" height="{h - 29}" rx="12"/>')
    d = caja(x, y + 28, w, h, 0, T['fondo']) + L.halo(x + w - 70, y + 78, 90, fuerza=.7 if L.oscuro else .35, clase=L.late(.6, 1, 5))
    for k in range(3):
        giro = L.clase(f'to{{transform:rotate({360 if k % 2 else -360}deg)}}', 14 + k * 5, 'linear')
        d += g(g(f'<circle r="{20 + k * 13}" fill="none" stroke="{T["lila"]}" stroke-opacity=".5"/>' + circulo(20 + k * 13, 0, 3.2 - k * .5, (T['entra'], T['sale'], T['aviso'])[k]), clase=giro), x + w - 70, y + 76, escala=1)
    d += g(logo(-14, -16, 31, T), x + w - 70, y + 76)
    d += texto('Tu plata,', x + 20, y + 58, 17, T['texto'], 800) + texto('casi sola', x + 20, y + 78, 17, T['brillo'], 800)
    d += g(caja(x + 20, y + 88, 84, 18, 9, T['principal']) + texto('Descargar', x + 62, y + 101, 10.5, '#fff', 700, 'c'), clase=L.late(.8, 1, 2.6))
    L.pon(f'<g {corte}>{d}</g>')


def _c_documentos(L):
    T = L.T
    for k, (t, ico, col) in enumerate((('El mapa', 'lista', T['brillo']), ('Decisiones', 'libro', T['sale']), ('Privacidad', 'escudo', T['entra']))):
        d = caja(-52, -52, 104, 110, 14, T['alta'], T['borde']) + icono(ico, 0, -24, 26, col, 1.9) + texto(t, 0, 10, 12.5, T['texto'], 800, 'c')
        d += ''.join(caja(-34, 22 + j * 10, (68, 48, 58)[j], 4, 2, T['borde']) for j in range(3))
        L.pon(g(g(d, clase=L.flota(3, 5, (k - 1) * 1.5, -k * 1.1)), 90 + k * 116, 146))


def _partes(L):
    o, T = L.oscuro, L.T
    c = lambda a, b: a if o else b  # noqa: E731
    return dict(react=c('#61DAFB', '#087EA4'), expo=T['texto'], typescript=c('#5AA2F0', '#3178C6'), kotlin=c('#B79BFF', '#7F52FF'), sqlite=c('#6FC3EE', '#0F80CC'), tailwindcss=c('#38BDF8', '#0284C7'), rust=c('#F0A37A', '#A8421C'),
                tokio=T['texto'], postgresql=c('#86B6E8', '#336791'), supabase=c('#3ECF8E', '#1F8A5B'), render=T['texto'], docker=c('#5AA9F5', '#1D63ED'), zai=T['texto'], cloudflare='#F6821F', deepseek=c('#8CA0FF', '#4D6BFE'),
                vite=c('#B794FF', '#646CFF'), gsap=c('#88CE02', '#4B7A00'), threedotjs=T['texto'], github=T['texto'], githubactions=c('#79B8FF', '#2088FF'), celular=T['brillo'], check=T['entra'])


PARTES = {
    'app': ('App', 'app/', 'Lee la constancia dentro de tu celular', [('yape', 'Compartes'), ('kotlin', 'ML Kit lee'), ('sqlite', 'Se guarda'), ('react', 'La ves')],
            [('react', 'React Native'), ('expo', 'Expo'), ('typescript', 'TypeScript'), ('tailwindcss', 'NativeWind'), ('sqlite', 'SQLite'), ('kotlin', 'Kotlin')]),
    'servidor': ('Servidor', 'server/', 'Guarda tu copia y atiende a la app', [('celular', 'La app pide'), ('rust', 'La API revisa'), ('postgresql', 'La base guarda')],
                 [('rust', 'Rust'), ('tokio', 'Axum'), ('postgresql', 'PostgreSQL'), ('supabase', 'Supabase'), ('docker', 'Docker'), ('render', 'Render')]),
    'ia': ('IA', 'server/src/', 'Por turnos, y sin inventar montos', [('zai', 'Primera'), ('cloudflare', 'Si falla'), ('deepseek', 'Si falla'), ('check', 'Cifras|revisadas')],
           [('zai', 'Z.ai'), ('cloudflare', 'Workers AI'), ('deepseek', 'DeepSeek')]),
    'pagina': ('Página', 'pagina/', 'La que presenta la app y enseña a usarla', _c_pagina, [('vite', 'Vite'), ('tailwindcss', 'Tailwind'), ('gsap', 'GSAP'), ('threedotjs', 'Three.js')]),
    'pruebas': ('Pruebas', '.github/', 'Corren solas en cada cambio', [('github', 'Pull request'), ('react', '284|de la app'), ('rust', '59 del|servidor'), ('check', 'Recién|entra')],
                [('githubactions', 'GitHub Actions'), ('react', 'Jest'), ('rust', 'cargo test')]),
    'documentos': ('Documentos', 'docs/', 'Qué se decidió y por qué', _c_documentos, []),
}


def _parte(titulo, carpeta, sub, centro, tecnos, semilla):
    def f(tema, forma):
        L = tarjeta(tema, titulo, sub, semilla)
        T, colores = L.T, _partes(L)
        w = ancho(carpeta, 12.5, 'mono') + 42
        L.pon(caja(CW - 22 - w, 26, w, 28, 10, T['alta'], T['borde']), linea(f'M{n(CW - 10 - w)} 45V35.5H{n(CW - 5.5 - w)}L{n(CW - 3.5 - w)} 37.5H{n(CW + 3 - w)}V45z', T['brillo'], 1.5), texto(carpeta, CW - w + 8, 44.5, 12.5, T['brillo'], 'mono'))
        if callable(centro):
            centro(L)
        else:
            _cadena(L, [(lg, colores.get(lg), t) for lg, t in centro])
        filas, x = [[]], 0
        for lg, t in tecnos:
            a = ancho(t, 12, 700) + 38
            if x + a > CW - 48:
                filas.append([])
                x = 0
            filas[-1].append((x, a, lg, t))
            x += a + 8
        for j, fila_ in enumerate(filas):
            if not fila_:
                continue
            x0 = (CW - fila_[-1][0] - fila_[-1][1]) / 2
            y = (230 if len(filas) > 1 else 244) + j * 34
            for x, a, lg, t in fila_:
                L.pon(caja(x0 + x, y, a, 27, 13.5, T['tarjeta'], T['borde']), texto('Z', x0 + x + 17, y + 18, 13, T['texto'], 800, 'c') if lg == 'zai' else marca(lg, x0 + x + 17, y + 13.5, 14, colores[lg]), texto(t, x0 + x + 28, y + 18, 12, T['texto'], 700))
        if not tecnos:
            L.pon(texto('Empieza por el mapa: dice qué sigue.', CW / 2, 258, 12.5, T['suave'], 500, 'c'))
        return L
    return f


for _i, (_n, _a) in enumerate(PARTES.items()):
    panel(f'parte-{_n}', ('ancho',))(_parte(*_a, 111 + _i))


# ---------- 18. probar en tu computadora ----------

@panel('probar')
def probar(tema, forma):
    """Tres carriles: qué necesitas, qué escribes y qué ves."""
    chico = forma == 'angosto'
    L = Lienzo(*((400, 690) if chico else (838, 368)), tema, 'Probar en tu computadora: la app, el servidor y la página; qué necesitas, qué escribes y qué ves', semilla=121)
    T, col = L.T, _partes(L)
    carriles = (('App', 'Node 24 y Android Studio', ('npm install', 'npm test', 'npx expo run:android'), 'react'),
                ('Servidor', 'Rust y Docker', ('cp .env.example .env', 'docker compose up -d', 'cargo run'), 'rust'),
                ('Página', 'Node 24', ('npm install', 'npm run dev'), 'vite'))
    for k, (t, pide, ordenes, lg) in enumerate(carriles):
        x, y, w, h = (16, 16 + k * 222, 368, 212) if chico else (20 + k * 270, 20, 258, 328)
        L.pon(caja(x, y, w, h, 22, T['tarjeta'], T['borde'], 'fill-opacity=".75"'), g(marca(lg, 0, 0, 24, col[lg]), x + 32, y + 33, L.flota(1.5, 4, retraso=-k)),
              texto(t, x + 54, y + 31, 17, T['texto'], 800), texto('Necesitas ' + pide, x + 54, y + 48, 11.5, T['suave']))
        tx, ty, tw = x + 14, y + 66, 196 if chico else w - 28
        L.pon(caja(tx, ty, tw, 94, 13, '#0B0A1A', '#3B2F7A'), *(circulo(tx + 14 + j * 11, ty + 13, 3, c) for j, c in enumerate(('#FB7185', '#FBBF24', '#34D399'))))
        for j, o in enumerate(ordenes):
            yy = ty + 38 + j * 20
            L.pon(texto('$', tx + 12, yy, 11.5, '#34D399', 'mono'), texto(o, tx + 25, yy, 11.5, '#EDE9FE', 'mono'))
        cursor = L.clase('0%,40%{opacity:1}50%,85%{opacity:0}to{opacity:1}', 1.2, 'linear', -k * .4)
        L.pon(caja(tx + 29 + ancho(ordenes[-1], 11.5, 'mono'), ty + 28 + (len(ordenes) - 1) * 20, 6, 13, 1, '#A78BFA', extra=f'class="{cursor}"'))
        if chico:
            rx, ry, rw, rh = x + 238, y + 66, 116, 132
            flecha = f'M{tx + tw + 2} {ty + 47}H{rx - 3}'
        else:
            rx, ry, rw, rh = x + 14, y + 190, w - 28, 124
            flecha = f'M{x + w / 2} {ty + 97}V{ry - 3}'
        L.pon(linea(flecha, T['lila'], 2, 'stroke-opacity=".45"'), L.pulso(flecha, T['brillo'], 2.2, -k * .5, 34, 2.8))
        cx = rx + rw / 2
        if k == 0:
            corte = L.recorte(f'<rect x="{rx}" y="{ry}" width="{rw}" height="{rh}" rx="13"/>')
            d = caja(0, 0, 84, 150, 14, T['fondo']) + g(logo(27, 24, 34, T)) + texto('LukIA', 42, 78, 13, T['texto'], 800, 'c') + caja(14, 88, 56, 16, 8, T['principal'])
            L.pon(caja(rx, ry, rw, rh, 13, T['alta'], T['borde']), f'<g {corte}>' + L.halo(cx, ry + 80, 70, fuerza=.5 if L.oscuro else .25, clase=L.late(.5, 1, 4))
                  + g(telefono(T, 0, 0, 84, 150, d, 16), cx - 42, ry + 22, L.flota(2.5, 4.5)) + '</g>')
        else:
            sitio = ('localhost:8080/health', '127.0.0.1:4321')[k - 1]
            L.pon(caja(rx, ry, rw, rh, 13, T['alta'], T['borde']), caja(rx + 7, ry + 7, rw - 14, 19, 9.5, T['tarjeta']))
            # en el celular la dirección no entra entera: basta el final
            L.pon(texto(sitio if not chico else (':8080/health', ':4321')[k - 1], cx, ry + 20.5, 10.5, T['suave'], 'mono', 'c'))
            if k == 1:
                onda = L.viaje([(0, {'e': .7, 'o': 0}), (.3, {'e': .8, 'o': .7}), (1.8, {'e': 1.7, 'o': 0})], 2.4, ritmo='cubic-bezier(.2,.6,.4,1)')
                L.pon(g(g(circulo(0, 0, 24, 'none', f'stroke="{T["entra"]}" stroke-width="2"'), clase=onda, extra='opacity="0"'), cx, ry + 76), circulo(cx, ry + 76, 26, T['tarjeta'], f'stroke="{T["entra"]}" stroke-width="2"'), texto('ok', cx, ry + 82, 18, T['entra'], 800, 'c'))
            else:
                giro = L.clase('to{transform:rotate(360deg)}', 16, 'linear')
                L.pon(L.halo(cx, ry + 76, 52, fuerza=.6 if L.oscuro else .3, clase=L.late(.6, 1, 4)), g(f'<circle r="36" fill="none" stroke="{T["lila"]}" stroke-opacity=".6" stroke-dasharray="1 6" stroke-linecap="round"/>' + estrella(36, 0, 6, T['brillo']) + circulo(-36, 0, 2.6, T['sale']), cx, ry + 76, giro), logo(cx - 17, ry + 57, 38, T))
    return L


# ---------- 19. de tu rama a la versión publicada ----------

@panel('reglas')
def reglas(tema, forma):
    chico = forma == 'angosto'
    W, H = (400, 544) if chico else (838, 300)
    L = Lienzo(W, H, tema, 'Tu rama sale de dev, pasa las pruebas y la revisión de otro compañero, vuelve a dev y, cuando funciona bien, llega a main', semilla=131)
    T = L.T
    # carriles: filas en la computadora, columnas en el celular
    p = (lambda a, c: (c, a)) if chico else (lambda a, c: (a, c))  # (avance, carril)
    ramas = ((62, 'main', T['entra']), (172, 'dev', T['brillo']), (292, 'tu rama', T['sale'])) if chico else ((68, 'main', T['entra']), (148, 'dev', T['brillo']), (232, 'tu rama', T['sale']))
    (cm, _, vm), (cd, _, vd), (cr, _, vr) = ramas
    ini, fin = (60, 524) if chico else (120, 814)
    sale, entra, sube = (110, 370, 466) if chico else (186, 600, 720)

    def curva(a, c1, b, c2):
        (x1, y1), (x2, y2) = p(a, c1), p(b, c2)
        m = (a + b) / 2
        (u1, v1), (u2, v2) = p(m, c1), p(m, c2)
        return f'C{n(u1)} {n(v1)} {n(u2)} {n(v2)} {n(x2)} {n(y2)}'
    punto = lambda a, c: ' '.join(map(n, p(a, c)))  # noqa: E731
    desvio = 50 if chico else 60
    camino_ = f'M{punto(sale, cd)}' + curva(sale, cd, sale + desvio, cr) + f'L{punto(entra - desvio, cr)}' + curva(entra - desvio, cr, entra, cd) + f'L{punto(sube - desvio, cd)}' + curva(sube - desvio, cd, sube, cm) + f'L{punto(fin, cm)}'
    for (c_, t, col) in ramas:
        if t != 'tu rama':
            L.pon(linea(f'M{punto(ini, c_)}L{punto(fin, c_)}', col, 3, 'stroke-opacity=".4"'))
        d, _ = pastilla(T, t, *((c_, 20) if chico else (20, c_ - 14)), 13, col, T['tarjeta'], 800, 28, None, True, 'c' if chico else 'i')
        L.pon(d)
    L.pon(linea(camino_, T['lila'], 3), L.pulso(camino_, '#fff' if L.oscuro else '#4C1D95', 6, 0, 8, 3.4))
    commits = [(sale, cd, vd), (sale + desvio + 14, cr, vr), (sale + desvio + (44 if chico else 78), cr, vr), (entra, cd, vd), (sube, cm, vm)]
    for k, (a, c_, col) in enumerate(commits):
        L.pon(g(circulo(0, 0, 8, T['fondo'], f'stroke="{col}" stroke-width="3.4"'), *p(a, c_), L.late(.9, 1.15, 3, -k * .6, 'transform')))

    def nota(a, c_, t, sub, ancla, dx=0, dy=0):
        x, y = p(a, c_)
        L.pon(texto(t, x + dx, y + dy, 13.5, T['texto'], 800, ancla), texto(sub, x + dx, y + dy + 17, 11.5, T['suave'], 500, ancla))

    # los dos guardias del pull request
    gx, gy = p(entra - desvio - (46 if chico else 70), cr)
    for k, (ico, t) in enumerate((('check', 'Pruebas'), ('persona', 'Otra mirada'))):
        x, y = (gx, gy - 24 + k * 44) if chico else (gx - 46 + k * 92, gy)
        L.pon(circulo(x, y, 16, T['tarjeta'], f'stroke="{T["entra"]}" stroke-width="2"'), icono(ico, x, y, 16, T['entra'], 2.5), texto(t, x + 22, y + 4.5, 11, T['texto'], 700) if chico else texto(t, x, y + 33, 12, T['texto'], 700, 'c'))
    if chico:
        L.pon(parrafo(['Sales', 'de dev'], cd + 18, sale - 12, 12.5, 15, T['texto'], 800), parrafo(['Entra', 'a dev'], cd + 18, entra + 5, 12.5, 15, T['texto'], 800), parrafo(['A main,', 'si anda bien'], cm + 16, sube + 5, 12.5, 15, T['texto'], 800))
        L.pon(texto('APK y servidor', cm + 16, sube + 46, 12, T['entra'], 700))
    else:
        nota(sale, cd, 'Sales de dev', 'una rama por tarea', 'c', dy=-34)
        nota(sale + desvio + 47, cr, 'Trabajas', 'sin tocar lo de los demás', 'c', dy=31)
        nota(entra, cd, 'Entra a dev', 'aquí se junta todo', 'i', dx=16, dy=28)
        nota(sube + 46, cm, 'Llega a main', 'de ahí salen el APK y el servidor', 'c', dx=-40, dy=-34)
    return L


# ---------- 19b. cómo se dibujan estos paneles ----------

@panel('taller')
def taller(tema, forma):
    """De dónde salen los paneles: lo que usan, el programa que los dibuja, las cuatro versiones y la revisión."""
    chico = forma == 'angosto'
    W, H = (400, 1158) if chico else (838, 476)
    L = Lienzo(W, H, tema, 'Cómo se dibujan los paneles: los colores de la app, la letra y los íconos entran a generar.py, que saca cada panel en cuatro versiones; revisar.mjs comprueba que ningún bucle salte', semilla=55)
    T = L.T
    archivos = sum(len(a) * len(t) for _, a, t in PANELES.values())
    if chico:
        cartas, alto = [(16, 64 + k * 88, 368) for k in range(3)], 76
        editor, vistas, checks = (16, 376, 368, 260), (16, 696, 368, 290), [(16, 1034 + k * 36, 368) for k in range(3)]
        titulos = [(16, 40), (16, 352), (16, 672)]
    else:
        cartas, alto = [(24, 76 + k * 104, 236) for k in range(3)], 92
        editor, vistas, checks = (300, 76, 250, 300), (590, 76, 224, 300), [(x, 408, 200) for x in (166, 360, 618)]
        titulos = [(24, 50), (300, 50), (590, 50)]
    for k, ((x, y), t) in enumerate(zip(titulos, ('Lo que usa', 'Lo dibuja', 'Sale en cuatro versiones'))):
        L.pon(circulo(x + 12, y - 6, 12, T['principal']), texto(str(k + 1), x + 12, y - 1.5, 13, '#fff', 800, 'c'), texto(t, x + 32, y, 17.5, T['texto'], 800))

    # 1. los ingredientes: la paleta de la app, la letra y los íconos
    colores = [T[c] for c in ('fondo', 'principal', 'brillo', 'entra', 'sale', 'aviso')]
    for k, (x, y, w) in enumerate(cartas):
        L.pon(caja(x, y, w, alto, 16, T['tarjeta'], T['borde']))
        if k == 0:
            L.pon(texto('app/src/colores.js', x + 16, y + 26, 12, T['brillo'], 'mono'))
            for j, c in enumerate(colores):
                L.pon(g(circulo(0, 0, 11, c, f'stroke="{T["borde"]}" stroke-width="1.5"'), x + 28 + j * 32, y + alto - 26, L.flota(2, 3.2, retraso=-j * .45)))
        elif k == 1:
            L.pon(texto('Aa', x + 16, y + alto / 2 + 13, 36, T['brillo'], 800), texto('Plus Jakarta Sans', x + 84, y + alto / 2 - 4, 14, T['texto'], 800), texto('va en contornos: se ve igual', x + 84, y + alto / 2 + 15, 11.5, T['suave']))
        else:
            L.pon(texto('Íconos Lucide y logos', x + 16, y + 26, 13, T['texto'], 800))
            for j, (lg, col) in enumerate((('chispas', T['brillo']), ('celular', T['entra']), ('react', '#61DAFB' if L.oscuro else '#087EA4'), ('rust', '#F0A37A' if L.oscuro else '#A8421C'), ('github', T['texto']), ('sqlite', '#6FC3EE' if L.oscuro else '#0F80CC'))):
                d = caja(-14, -14, 28, 28, 9, T['alta'], T['borde']) + (icono(lg, 0, 0, 16, col, 2) if lg in ICONOS and lg != 'github' else marca(lg, 0, 0, 16, col))
                L.pon(g(d, x + 30 + j * 34, y + alto - 24, L.flota(1.8, 3.6, retraso=-j * .6)))

    # 2. el programa
    ex, ey, ew, eh = editor
    L.pon(caja(ex, ey, ew, eh, 18, T['tarjeta'], T['borde']), caja(ex, ey, ew, 34, 0, T['alta'], extra=f'{L.recorte(f"""<rect x="{ex}" y="{ey}" width="{ew}" height="{eh}" rx="18"/>""")}'))
    L.pon(*(circulo(ex + 18 + j * 14, ey + 17, 4.5, c) for j, c in enumerate((T['sale'], T['aviso'], T['entra']))), texto('docs/readme/generar.py', ex + ew / 2 + 22, ey + 21.5, 11.5, T['suave'], 'mono', 'c'))
    codigo = [("@panel('recorrido')", T['brillo']), ('def recorrido(tema, forma):', T['texto']), ('  L = Lienzo(838, 622, tema)', T['suave']),
              ("  L.pon(texto('Llega', 32, 46))", T['suave']), ('  L.pon(L.pulso(ruta, 2.4))', T['suave']), ('  return L', T['entra'])]
    for j, (t, col) in enumerate(codigo):
        L.pon(texto(str(j + 1), ex + 20, ey + 62 + j * 24, 11, T['borde'] if L.oscuro else '#B4AFCF', 'mono', 'd'), texto(t, ex + 32, ey + 62 + j * 24, 11.5, col, 'mono'))
    marcador = L.viaje([(0, {'y': 0}), (1.6, {'y': 0}), (2, {'y': 24}), (3.6, {'y': 24}), (4, {'y': 48}), (5.6, {'y': 48}), (6, {'y': 72}), (7.6, {'y': 72}), (8, {'y': 96}), (9.6, {'y': 96}), (10, {'y': 120}), (11.6, {'y': 120}), (12, {'y': 0})], 12)
    L.pon(g(caja(ex + 8, ey + 46, ew - 16, 22, 6, T['principal'], extra='fill-opacity=".18"'), clase=marcador))
    px = ex + 16
    for t in ('texto en contornos', 'solo CSS'):
        d, w_ = pastilla(T, t, px, ey + eh - 40, 11, T['brillo'], T['alta'], 700, 24)
        L.pon(d)
        px += w_ + 10

    # 3. cuatro versiones de cada panel
    vx, vy, vw, vh = vistas
    L.pon(caja(vx, vy, vw, vh, 18, T['tarjeta'], T['borde']))
    oscuro, claro = TEMAS['oscuro'], TEMAS['claro']
    def mini(x, y, w, h, t, celu, k):
        d = caja(x, y, w, h, 7 if not celu else 9, t['fondo'], t['borde'], 'stroke-width="1.2"')
        d += caja(x + 7, y + 8, w * .5, 5, 2.5, t['texto']) + caja(x + 7, y + 17, w * .32, 4, 2, t['suave'])
        d += caja(x + 7, y + h - 14, w - 14, 6, 3, t['borde']) + caja(x + 7, y + h - 14, (w - 14) * .62, 6, 3, t['principal'])
        d += estrella(x + w - 11, y + 12, 4.5, t['brillo'])
        return g(d, clase=L.flota(1.5, 4, retraso=-k * .8))
    a, b = (vw - 36) / 2, 64
    L.pon(mini(vx + 12, vy + 16, a, b, oscuro, False, 0), mini(vx + 24 + a, vy + 16, a, b, claro, False, 1))
    L.pon(texto('computadora', vx + vw / 2, vy + 98, 11.5, T['suave'], 700, 'c'))
    for j, t in enumerate((oscuro, claro)):
        L.pon(mini(vx + vw / 2 - 52 + j * 62, vy + 110, 42, 70, t, True, 2 + j))
    L.pon(texto('celular', vx + vw / 2, vy + 198, 11.5, T['suave'], 700, 'c'))
    L.pon(texto(f'{archivos} SVG', vx + vw / 2, vy + 248, 30, T['texto'], 800, 'c'), texto(f'de {len(PANELES)} paneles, oscuros y claros', vx + vw / 2, vy + 272, 12, T['suave'], 500, 'c'))

    # cómo pasa de una columna a otra
    if chico:
        rutas = [f'M200 {64 + 3 * 88 - 12}V{titulos[1][1] - 26}', f'M200 {editor[1] + editor[3]}V{titulos[2][1] - 26}']
    else:
        rutas = [f'M260 {y + alto / 2}C280 {y + alto / 2} 280 226 300 226' for x, y, w in cartas] + ['M550 226H590']
    for k, d in enumerate(rutas):
        L.pon(linea(d, T['lila'], 2, 'stroke-opacity=".4"'), L.pulso(d, T['brillo'], 2.8, k * .5, 40, 2.6))

    # 4. la revisión
    if chico:
        L.pon(texto('Antes de subirlo, revisar.mjs comprueba:', 16, 1018, 13.5, T['texto'], 800))
    else:
        L.pon(caja(24, 396, 790, 56, 18, T['tarjeta'], T['borde']), texto('revisar.mjs', 40, 429, 13, T['brillo'], 'mono'))
    for k, ((x, y, w), t) in enumerate(zip(checks, ('Ningún bucle salta', 'Quieto con menos movimiento', 'Nada de otros sitios'))):
        d = circulo(0, 0, 12, T['entra'], 'fill-opacity=".16"') + icono('check', 0, 0, 14, T['entra'], 2.8)
        L.pon(g(d, x + 14, y + 16, L.late(.92, 1.08, 2.4, -k * .8, 'transform')), texto(t, x + 34, y + 21, 13, T['texto'], 700))
    return L


# ---------- 20. tarjetas que comparten un solo cielo ----------

def rejilla(nombre, titulo, piezas, semilla):
    """Junta tarjetas en un panel: un solo fondo y divisiones finas, en vez del mismo fondo repetido.

    Cada tarjeta se dibuja como siempre y aquí se le quita su cielo. Sus ids, keyframes y clases se renombran
    para que no choquen, y cada una se recorta a su celda: un halo no pasa a la vecina.
    """
    dibujos = [PANELES.pop(p)[0] for p in piezas]  # cada tarjeta ya no va sola en el README

    def f(tema, forma):
        cartas = [d(tema, 'ancho') for d in dibujos]
        cols = 1 if forma == 'angosto' else 2
        cw, ch = cartas[0].w, cartas[0].h
        celda = cw if cols == 1 else 419
        W, filas = celda * cols, math.ceil(len(cartas) / cols)
        L = Lienzo(W, ch * filas, tema, titulo, 26, semilla=semilla)
        T, H = L.T, ch * filas
        pausadas = []
        L.pon(f'<g {L.recorte(f"""<rect width="{W}" height="{H}" rx="26"/>""")}>')
        for j, c in enumerate(cartas):
            kf = {}
            for cuadros, k in c._kf.items():
                kf[k] = L._kf.setdefault(cuadros, f'c{j}{k}')
            cls = {}
            for regla, a in c._cls.items():
                regla = re.sub(r'animation:(k\d+)', lambda m: 'animation:' + kf[m.group(1)], regla)
                cls[a] = L._cls.setdefault(regla, f'c{j}{a}')
            ren = lambda t: re.sub(r'class="(a\d+)"', lambda m: f'class="{cls[m.group(1)]}"', re.sub(r'(id="|url\(#)i(\d+)', rf'\1c{j}i\2', t))  # noqa: E731
            L.defs.extend(ren(d) for d in c.defs)
            x, y = (j % cols) * celda + (celda - cw) / 2, (j // cols) * ch
            corte = L.recorte(f'<rect x="{n(-(celda - cw) / 2)}" width="{celda}" height="{ch}"/>')
            if c.quieto == PAUSA:
                pausadas.append(f'.c{j} *')
            L.pon(f'<g class="c{j}" transform="translate({n(x)} {n(y)})" {corte}>' + ''.join(ren(t) for t in c.cuerpo[c.tras_cielo:]) + '</g>')
        L.pon('</g>')
        # las divisiones: finas, se apagan en las puntas y llevan una estrella donde se cruzan
        vert = L.degradado((0, T['lila'], 0), (.5, T['lila'], .55), (1, T['lila'], 0), hacia='x2="0" y2="1"')
        hori = L.degradado((0, T['lila'], 0), (.5, T['lila'], .55), (1, T['lila'], 0), hacia='x2="1" y2="0"')
        for k in range(1, cols):
            L.pon(caja(k * celda - .6, 18, 1.2, H - 36, 0, vert))
        for k in range(1, filas):
            L.pon(caja(18, k * ch - .6, W - 36, 1.2, 0, hori))
            for m in range(1, cols):
                L.pon(g(estrella(0, 0, 5.5, T['brillo']), m * celda, k * ch, L.late(.35, 1, 3.4, -k * 1.1)))
        if pausadas:
            L.reglas_quieto = f'*:not({", ".join(pausadas)}){{animation:none!important}}{", ".join(pausadas)}{{animation{PAUSA}!important}}'
        return L
    panel(nombre)(f)


rejilla('hace', 'Lo que hace: ¿me alcanza?, un tope para el mes, Lukia, reportes, efectivo con una frase y sin señal',
        ['hace-alcanza', 'hace-tope', 'hace-lukia', 'hace-reportes', 'hace-frase', 'hace-sin-senal'], 201)
rejilla('cifras', 'Resultados del artículo y la encuesta', ['cifras-articulo', 'cifras-riesgo'], 202)
rejilla('partes', 'Cómo está hecha: app, servidor, IA, página, pruebas y documentos', [f'parte-{p}' for p in PARTES], 203)
rejilla('equipo', 'Sebastian Rabanal y Alex Ynocencio', ['equipo-sebastian', 'equipo-alex'], 204)


# ---------- escribir y revisar ----------

TOPE = 420_000  # bytes por archivo: GitHub los sirve comprimidos, pero el navegador los dibuja enteros


def main(filtros):
    SVG.mkdir(exist_ok=True)
    total = 0
    for nombre, (f, anchos, temas) in PANELES.items():
        if filtros and not any(nombre.startswith(x) for x in filtros):
            continue
        for forma in anchos:
            for tema in temas:
                svg = f(tema, forma).svg()
                archivo = nombre + ('-angosto' if forma == 'angosto' else '') + ('-claro' if tema == 'claro' else '') + '.svg'
                xml.dom.minidom.parseString(svg)
                afuera = [x for x in ('<text', 'font-family', 'href="http', '@import', '<script') if x in svg]
                assert not afuera, f'{archivo} depende de algo externo: {afuera}'
                assert len(svg) < TOPE, f'{archivo} pesa {len(svg)} bytes'
                (SVG / archivo).write_text(svg)
                total += len(svg)
                print(f'{len(svg) / 1024:7.1f} KB  {archivo}')
    print(f'{total / 1024:7.1f} KB  en total')


if __name__ == '__main__':
    main(sys.argv[1:])
