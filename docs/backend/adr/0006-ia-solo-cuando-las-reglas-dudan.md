# ADR 0006-ia-solo-cuando-las-reglas-dudan · La IA solo cuando el lector del celular duda, y OCR en el celular

- **Estado:** Propuesto · **decide el usuario** (cambia las sesiones 5 y 7)
- **Fecha:** 29-nov-2026
- **Detalle:** [ia/03](../ia/03-evitar-llamadas.md), [ia/06](../ia/06-ahorro-estimado-y-riesgos.md)

## Contexto
La llamada más barata es la que no se hace. Además, las capturas del saldo pueden mostrar nombres de personas.

## Decisión
Primero un lector de frases con reglas y un diccionario de unas 150 marcas en el celular. Luego una caché compartida comercio → categoría en Postgres, sin `usuario_id` y escrita solo por la IA. Después, la IA en lote. El saldo se lee con ML Kit en el celular; `/ia/leer-saldo` queda como respaldo detrás de un interruptor.

## Alternativas descartadas
- Mandar todo a la IA: 5 a 20 veces más tokens.
- Caché escrita por los usuarios: riesgo de envenenamiento.

## Consecuencias
Se estima entre 81 % y 95 % menos tokens (INFERIDO). Requiere un development build, que ya es necesario. Hay que medirlo con el set de oro.
