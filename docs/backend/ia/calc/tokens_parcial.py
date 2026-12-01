"""Tokens de la variante "pregunta parcial": el lector ya resolvió monto, tipo y método;
al modelo grande solo se le pide la categoría. Reusa el BPE de tokens_es_en.py."""
import runpy, sys, io, contextlib
with contextlib.redirect_stdout(io.StringIO()):
    g = runpy.run_path(str(__import__("pathlib").Path(__file__).with_name("tokens_es_en.py")))
count = g["count"]
sys_k = ('Categoria de un gasto de universitario peruano. Responde json {"k":...}.\n'
         'k: comida pasajes universidad celular salidas compras salud personas otros\n'
         'Ejemplo: chifa -> {"k":"comida"}')
for nombre, txt in [("sistema solo-categoria", sys_k), ("usuario 'chifa con mi pata'", "chifa con mi pata"),
                    ("salida {\"k\":\"comida\"}", '{"k":"comida"}'),
                    ("salida completa", '{"t":"g","s":"8","k":"comida","m":"efectivo","n":"menú"}'),
                    ("salida compacta sin n", '{"t":"g","s":"8","k":"comida","m":"efectivo"}'),
                    ("formato maquina 'g|8|comida|efectivo'", "g|8|comida|efectivo")]:
    print(f"{nombre:40} {count(txt):4} tokens")
for nombre, txt in [("arreglo json", '["g","8","comida","efectivo",null]'),
                    ("json sin comillas en valores cortos k", '{"k":"c"}'),
                    ("frase traducida 'yapeé 20 a mi pata'->'sent 20 via yape to my friend'", "sent 20 via yape to my friend")]:
    print(f"{nombre:40} {count(txt):4} tokens")
