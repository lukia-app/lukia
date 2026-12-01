"""Capacidad de LukIA: Cloud Run + Neon por escenario (todo INFERIDO).

Corre con: python3 -I docs/backend/hosting/calc/capacidad.py
Compara el mapa tal cual ("mapa") con las optimizaciones de ia/03-evitar-llamadas.md ("optimizado").
Los supuestos están en hosting/01-capacidad.md; cámbialos aquí y vuelve a correrlo.
"""
import math

# Peso del tráfico por hora local (Lima, 00h..23h): picos a las 13h y de 19h a 21h.
PESO_HORA = [1.5, 0.7, 0.3, 0.2, 0.2, 0.4, 1.5, 4, 5, 4.5, 4.5, 5, 7, 8, 6, 5, 5, 5.5, 6.5, 7, 7.5, 7.5, 6, 3.5]
SESIONES = 4          # aperturas que tocan la base por usuario activo al día
VENTANA_MIN = 5 + 1   # Neon se duerme 5 min después de la última consulta; ~1 min de sesión
NEON_CU = 0.25        # tamaño mínimo de cómputo
NEON_CU_H_GRATIS = 100

# (peticiones por usuario activo al día, segundos de pared por petición)
MAPA = {"interpretar": (2, 1.5), "categorizar": (1, 2.0), "leer-saldo": (0.3, 4.0),
        "sync": (4, 0.25), "resumen": (2, 0.15), "auth": (0.03, 0.5)}
# Lector en el celular resuelve 80 % de frases; marcas + caché ~60 % de comercios; OCR 90 % de saldos.
OPTIMIZADO = {**MAPA, "interpretar": (0.4, 1.5), "categorizar": (0.4, 2.0), "leer-saldo": (0.03, 4.0)}


def neon_cu_h(usuarios: int) -> float:
    total = sum(PESO_HORA)
    encendido = 0.0
    for peso in PESO_HORA:
        llegadas_min = usuarios * SESIONES * (peso / total) / 60
        encendido += 1 - math.exp(-llegadas_min * VENTANA_MIN)  # fracción de la hora despierta
    return encendido * 30 * NEON_CU


def cloud_run_vcpu_s(perfil: dict, usuarios: int, vcpu: float) -> float:
    pared = sum(n * s for n, s in perfil.values())
    return usuarios * pared * 30 * vcpu


assert abs(neon_cu_h(0)) < 1e-9
for nombre, perfil in (("mapa", MAPA), ("optimizado", OPTIMIZADO)):
    for u in (20, 60, 200, 2000):
        pet = u * sum(n for n, _ in perfil.values()) * 30
        print(f"{nombre:10} {u:5}/día  peticiones/mes {pet:9,.0f}  "
              f"vCPU-s/mes 1vCPU {cloud_run_vcpu_s(perfil, u, 1):9,.0f} | 0.25vCPU {cloud_run_vcpu_s(perfil, u, 0.25):8,.0f} "
              f"(gratis 180,000)  Neon CU-h {neon_cu_h(u):5.0f} (gratis {NEON_CU_H_GRATIS})")
