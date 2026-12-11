"""Cuenta tokens de frases en español y su traducción al inglés con el tokenizador
BPE de Qwen2/Qwen3 (vocabulario ~151k), leído de un archivo local ya descargado.
Es un APROXIMADO de GLM-4.x y DeepSeek-V3 (ambos usan BPE de bytes con 128k-151k).
Uso: python3 -I tokens_es_en.py <carpeta con vocab.json y merges.txt>
Sin dependencias: BPE de bytes implementado a mano (mismo algoritmo que GPT-2)."""
import json, re, sys
from pathlib import Path

d = Path(sys.argv[1])
vocab = json.loads((d / "vocab.json").read_text())
ranks = {}
for i, line in enumerate((d / "merges.txt").read_text().splitlines()):
    if line.startswith("#version") or not line.strip():
        continue
    a, b = line.split(" ")
    ranks[(a, b)] = i

# tabla bytes->unicode de GPT-2
bs = list(range(33, 127)) + list(range(161, 173)) + list(range(174, 256))
cs = bs[:]
n = 0
for b in range(256):
    if b not in bs:
        bs.append(b); cs.append(256 + n); n += 1
b2u = {b: chr(c) for b, c in zip(bs, cs)}

# shortcut: regex de Qwen2 aproximada sin \p{L} (re de la stdlib), basta para texto latino
L = r"[^\W\d_]"
PAT = re.compile(
    r"(?i:'s|'t|'re|'ve|'m|'ll|'d)|[^\r\n\w]?" + L + r"+|\d| ?[^\s\w]+[\r\n]*|\s*[\r\n]+|\s+(?!\S)|\s+"
)


def bpe(word):
    parts = list(word)
    while len(parts) > 1:
        pairs = [(ranks.get((parts[i], parts[i + 1]), 1e18), i) for i in range(len(parts) - 1)]
        r, i = min(pairs)
        if r == 1e18:
            break
        parts[i:i + 2] = [parts[i] + parts[i + 1]]
    return parts


def count(text):
    t = 0
    for w in PAT.findall(text):
        u = "".join(b2u[b] for b in w.encode("utf-8"))
        toks = bpe(u)
        assert all(x in vocab for x in toks), (w, toks)
        t += len(toks)
    return t


# autoprueba del BPE: palabras comunes en inglés deben ser 1 token
assert count("hello") == 1 and count(" world") == 1, "BPE roto"

pares = [
    ("menu 8 lucas efectivo", "lunch 8 soles cash"),
    ("pasaje 2.50", "bus fare 2.50"),
    ("luca y media chifa", "1.50 soles chinese food"),
    ("yapeé 20 a mi pata", "sent 20 via yape to my friend"),
    ("almuerzo 12 con tarjeta", "lunch 12 by card"),
    ("me yapearon 50 de mi vieja", "my mom sent me 50 via yape"),
    ("copias 3 soles", "photocopies 3 soles"),
    ("recarga claro 10", "claro top-up 10"),
    ("combi 1.50 a la u", "minibus 1.50 to college"),
    ("cachuelo 80 lucas", "side job 80 soles"),
    ("menu 8 con 50", "lunch 8.50"),
    ("taxi 15 plin", "taxi 15 plin"),
]

es_total = en_total = 0
print(f"{'frase es':32} tok | {'frase en':32} tok")
for es, en in pares:
    a, b = count(es), count(en)
    es_total += a; en_total += b
    print(f"{es:32} {a:3} | {en:32} {b:3}")
print(f"TOTAL frases: es={es_total} en={en_total} ratio es/en={es_total/en_total:.2f}"
      f" promedio es={es_total/len(pares):.1f} en={en_total/len(pares):.1f}")

sys_es = (
    'Convierte la frase de un universitario peruano sobre plata a json.\n'
    'luca=mango=sol; "8 con 50"=8.50; "luca y media"=1.50.\n'
    't: g gasto | i ingreso. s: monto en soles como texto ("8.50") o null. k: categoría. '
    'm: efectivo|yape|plin|tarjeta|otro (efectivo si no dice). n: nota de 1 a 3 palabras o null.\n'
    'k si t=g: comida pasajes universidad celular salidas compras salud personas otros\n'
    'k si t=i: mesada cachuelo devolucion otros\n'
    'Ejemplo: menu 8 lucas -> {"t":"g","s":"8","k":"comida","m":"efectivo","n":"menú"}'
)
sys_en = (
    'Convert a Peruvian college student\'s money phrase to json.\n'
    'luca=mango=sol; "8 con 50"=8.50; "luca y media"=1.50.\n'
    't: g expense | i income. s: amount in soles as text ("8.50") or null. k: category. '
    'm: efectivo|yape|plin|tarjeta|otro (efectivo if not stated). n: note of 1 to 3 words or null.\n'
    'k if t=g: comida pasajes universidad celular salidas compras salud personas otros\n'
    'k if t=i: mesada cachuelo devolucion otros\n'
    'Example: menu 8 lucas -> {"t":"g","s":"8","k":"comida","m":"efectivo","n":"menú"}'
)
a, b = count(sys_es), count(sys_en)
print(f"PROMPT sistema: es={a} en={b} ahorro={a-b} ({(a-b)/a:.0%}) chars es={len(sys_es)}"
      f" -> {a/len(sys_es):.3f} tok/char")
salida = '{"t":"g","s":"8","k":"comida","m":"efectivo","n":"menú"}'
print(f"SALIDA json: {count(salida)} tokens")
# Pequeña prueba de fertilidad en prosa (no jerga) para comparar con Petrov et al.
pro_es = ("El estudiante compró un almuerzo en la cafetería de la universidad y pagó con su tarjeta "
          "porque no tenía efectivo después de pagar el pasaje del autobús.")
pro_en = ("The student bought lunch at the university cafeteria and paid with his card "
          "because he had no cash after paying the bus fare.")
a, b = count(pro_es), count(pro_en)
print(f"PROSA: es={a} en={b} ratio={a/b:.2f}")
