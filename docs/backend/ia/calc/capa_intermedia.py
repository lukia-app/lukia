"""Comparación de opciones de "capa intermedia" para /ia/interpretar (INFERIDO).
Uso: python3 -I capa_intermedia.py
Fuentes de los precios: ver ../07-capa-intermedia.md (DeepSeek, Cloudflare, Cloud Run)."""

DIAS = 30
# --- carga (ia/06, 2000 usuarios, después de optimizar) ---
USUARIOS = 2000
FRASES_IA_DIA = USUARIOS * 2 * 0.20          # 800 frases/día llegan al servidor
# --- tokens medidos con BPE Qwen (calc/tokens_es_en.py, tokens_parcial.py) ---
SYS_FULL, USR, OUT_FULL = 186, 8, 25          # prompt fijo, frase, salida JSON
SYS_K, OUT_K = 49, 6                          # variante "solo categoría"
PLANTILLA = 8                                 # marcas de rol del chat (shortcut: estimado, medir con usage)
FRAC_PARCIAL = 0.6                            # de las frases dudosas, cuántas ya traen monto (supuesto)
FALLBACK_LOCAL = 0.10                         # modelo pequeño inseguro -> va al grande (supuesto)
# --- precios ---
DS_IN_HIT, DS_IN_MISS, DS_OUT = 0.006e-6, 0.30e-6, 1.2e-6     # USD/token, deepseek-flash pico
CF_USD_NEURON = 0.011 / 1000
CF = {"glm47": (5500e-6, 36400e-6), "llama1b": (2457e-6, 18252e-6), "m2m100": (31050e-6, 31050e-6)}
CF_GRATIS = 10_000                            # neuronas/día
CR_VCPU, CR_GIB = 0.000024, 0.0000025         # USD por vCPU-s y GiB-s, Tier 1
CR_GRATIS_VCPU, CR_GRATIS_GIB = 180_000, 360_000
BASE_VCPU_S = 170_100                         # hosting/calc/capacidad.py, optimizado, 2000/día, 1 vCPU

def grande(inp_sys, inp_var, out):
    """tokens y USD de una llamada al modelo grande (DeepSeek), prompt fijo en caché."""
    usd = inp_sys * DS_IN_HIT + inp_var * DS_IN_MISS + out * DS_OUT
    neur = (inp_sys + inp_var) * CF["glm47"][0] + out * CF["glm47"][1]
    return inp_sys + inp_var + out, usd, neur

# tiempos de CPU del modelo pequeño en Cloud Run con 2 vCPU (rango INFERIDO, sin medir)
PP = (150, 400)    # tokens/s de lectura del prompt
TG = (20, 40)      # tokens/s de generación

def t_local(pre, gen):
    return (pre / PP[1] + gen / TG[1], pre / PP[0] + gen / TG[0])

filas = []
# A. sin capa
tok, usd, neur = grande(SYS_FULL + PLANTILLA, USR, OUT_FULL)
filas.append(("A sin capa", tok, usd, neur, (0, 0), 0))
# B. normalización + pregunta parcial
t1 = grande(SYS_K + PLANTILLA, USR, OUT_K)
t2 = grande(SYS_FULL - 25 + PLANTILLA, USR, OUT_FULL)   # sin la línea de jerga: el lector ya normalizó
tok = FRAC_PARCIAL * t1[0] + (1 - FRAC_PARCIAL) * t2[0]
usd = FRAC_PARCIAL * t1[1] + (1 - FRAC_PARCIAL) * t2[1]
neur = FRAC_PARCIAL * t1[2] + (1 - FRAC_PARCIAL) * t2[2]
filas.append(("B normalizar+parcial", tok, usd, neur, (0, 0), 0))
# C. traducción con modelo pequeño en contenedor (prompt 40 + frase 8; salida 10)
tok, usd, neur = grande(176 + PLANTILLA, 8, OUT_FULL)      # medido: inglés ahorra 10 en sistema, ~0 en frase
filas.append(("C traducir (contenedor)", tok, usd, neur, t_local(40 + 8 + PLANTILLA, 10), 2))
# C'. traducción con m2m100 de Cloudflare (sin contenedor): solo neuronas extra
m2m = (8 * CF["m2m100"][0] + 10 * CF["m2m100"][1])
# D. modelo pequeño afinado reemplaza (prompt corto ~20; salida 20 con gramática)
tok, usd, neur = (x * FALLBACK_LOCAL for x in grande(SYS_FULL + PLANTILLA, USR, OUT_FULL))
filas.append(("D pequeño reemplaza (contenedor)", tok, usd, neur, t_local(20 + PLANTILLA, 20), 2))
# E. modelo en el celular
filas.append(("E en el celular", tok, usd, neur, (0, 0), 0))

print(f"Carga: {FRASES_IA_DIA:.0f} frases/día llegan al servidor ({USUARIOS} usuarios)\n")
print(f"{'opción':34}{'tok grande/llam':>16}{'tok grande/día':>15}{'USD DS/mes':>11}"
      f"{'neur CF/día':>12}{'vCPU-s extra/mes':>20}{'USD CloudRun extra/mes':>26}")
for nombre, tok, usd, neur, (tmin, tmax), vcpu in filas:
    # el contenedor (2 vCPU, 2 GiB) + el servidor Rust que espera (1 vCPU, 0.5 GiB) durante ese tiempo
    extra = [FRASES_IA_DIA * DIAS * t * (vcpu + (1 if vcpu else 0)) for t in (tmin, tmax)]
    gib = [FRASES_IA_DIA * DIAS * t * (2 + 0.5) if vcpu else 0 for t in (tmin, tmax)]
    total = [BASE_VCPU_S + e for e in extra]
    usd_cr = [max(0, tt - CR_GRATIS_VCPU) * CR_VCPU for tt in total]
    print(f"{nombre:34}{tok:16.0f}{tok*FRASES_IA_DIA:15,.0f}{usd*FRASES_IA_DIA*DIAS:11.3f}"
          f"{neur*FRASES_IA_DIA:12.0f}{extra[0]:9,.0f}-{extra[1]:<9,.0f}{usd_cr[0]:12.2f}-{usd_cr[1]:<.2f}"
          f"   (GiB-s extra {gib[0]:,.0f}-{gib[1]:,.0f})")
print(f"\nBase del servidor optimizado: {BASE_VCPU_S:,} vCPU-s/mes; margen gratis {CR_GRATIS_VCPU-BASE_VCPU_S:,}.")
print(f"m2m100 en Cloudflare: {m2m:.3f} neuronas por frase traducida = {m2m*FRASES_IA_DIA:.0f}/día;"
      f" ahorro máximo en el grande ≈ {(10*CF['glm47'][0]):.3f} neuronas/frase ({m2m/(10*CF['glm47'][0]):.0f}× más gasto que ahorro)")
a = grande(SYS_FULL + PLANTILLA, USR, OUT_FULL)
print(f"Capacidad gratis de CF con A: {CF_GRATIS/a[2]:,.0f} frases/día; con B: {CF_GRATIS/filas[1][3]:,.0f} frases/día")

# autoprueba: el orden de magnitud esperado
assert filas[1][1] < filas[0][1] and filas[2][1] > 0.9 * filas[0][1]
