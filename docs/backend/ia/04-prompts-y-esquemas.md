# IA · 04 · Prompts mínimos y esquemas JSON

> Parte del [diagnóstico del backend](../README.md). Fuente: investigación del 29-nov-2026. Etiquetas: **VERIFICADO** (fuente oficial leída ese día), **NO VERIFICADO** (blog, foro o terceros), **INFERIDO** (cálculo o criterio propio).

### 3. Prompts mínimos

Reglas comunes:

- El mensaje de **sistema es idéntico byte a byte** en todas las llamadas de una ruta, guardado como `const` en Rust. Sin fecha, sin id de usuario, sin espacios variables. Lo único que cambia va en el mensaje de usuario, al final. Así la caché automática de DeepSeek y la de Z.ai pueden acertar el prefijo.
  - Con prompts de ~150 tokens el ahorro por caché es de centavos. Igual cuesta cero y se mide con `prompt_cache_hit_tokens`.
- `thinking: {"type":"disabled"}`, `temperature: 0`, `response_format: {"type":"json_object"}`, `stream: false`.
- `max_tokens`: 60 en `interpretar`, `10 + 8×N` en `categorizar` y 20 en `leer-saldo`. Si `finish_reason` es `length`, se trata como falla.
- Claves de una letra y categorías como **palabras cortas** de una lista cerrada. No uso números: una palabra como `comida` cuesta 1–2 tokens y el modelo entiende su sentido, mientras que un código como `G1` ahorra ~1 token y se equivoca más (INFERIDO; se compara en el set de oro si hace falta).
- **Un solo ejemplo** por ruta. DeepSeek lo exige para el modo JSON, y además sirve como especificación del formato. Más ejemplos, solo si el set de oro lo justifica.
- El modelo **no convierte a céntimos**. Devuelve el monto en soles como texto (`"8.50"`) y Rust lo convierte con la misma regla que `leerMonto`, con enteros. Si la frase trae dígitos, el monto de la IA debe ser uno de los números del texto, y si no coincide gana el lector. Esto frena montos inventados.
- Entrada máxima: 200 caracteres por frase y 60 por comercio. Así se limita el costo y el texto que podría colar instrucciones.
- **Reintento:**
  1. Si llega un 429, un 5xx, un tiempo agotado o `content` vacío: un reintento con la misma petición.
  2. Si el JSON llega pero no pasa la validación: un reintento agregando al mensaje de usuario "Solo el json válido." (~5 tokens).
  3. Si vuelve a fallar: se usa el resultado del lector, o "Otros (por revisar)". **Nunca se bloquea al usuario.** Nunca hay más de 2 llamadas por petición.

**Borrador `interpretar`** (sistema, ~150 tokens según la regla de 0,3 tokens por carácter; INFERIDO):

```text
Convierte la frase de un universitario peruano sobre plata a json.
luca=mango=sol; "8 con 50"=8.50; "luca y media"=1.50.
t: g gasto | i ingreso. s: monto en soles como texto ("8.50") o null. k: categoría. m: efectivo|yape|plin|tarjeta|otro (efectivo si no dice). n: nota de 1 a 3 palabras o null.
k si t=g: comida pasajes universidad celular salidas compras salud personas otros
k si t=i: mesada cachuelo devolucion otros
Ejemplo: menu 8 lucas -> {"t":"g","s":"8","k":"comida","m":"efectivo","n":"menú"}
```

Usuario: la frase tal cual, por ejemplo `pasaje 1.50`. Salida esperada: ~20–25 tokens.

**Borrador `categorizar`** (sistema, ~150 tokens; INFERIDO):

```text
Clasifica comercios de Perú (nombres de pagos con tarjeta o QR). Responde json con una clave por número de línea.
k: comida pasajes universidad celular salidas compras salud otros ? (? si no sabes)
comida: restaurantes, bodegas, minimarkets, supermercados, delivery. compras: ropa, tecnología, tiendas por departamento, ferreterías. salidas: cine, bares, juegos, streaming. universidad: copias, librerías. celular: recargas e internet.
Ejemplo: 1 TAMBO / 2 CINEPLANET -> {"1":"comida","2":"salidas"}
```

Usuario: una línea por comercio ya normalizado, por ejemplo `1 PLAZA VEA\n2 INKAFARMA`. Cuesta ~8 tokens de entrada y ~6 de salida por comercio (INFERIDO).

- Se usan claves por número en vez de un arreglo porque así, si el modelo se salta uno, no se corren los demás.
- Una respuesta `?` **no se guarda** en la caché compartida: queda como "Otros (por revisar)".

**Borrador `leer-saldo`** (solo de respaldo, ~40 tokens más la imagen):

```text
Lee el saldo disponible en soles de esta captura de Yape o de un banco peruano. Responde json {"s":"1234.50"} o {"s":null} si no se ve.
```

**Esquemas JSON de la salida de la IA** (documentan el contrato. En Rust se validan con `serde`: `#[serde(deny_unknown_fields)]` y `enum` con `rename_all = "lowercase"`. **No** hace falta agregar un crate de JSON Schema, ni mandar el esquema al modelo, porque cuesta tokens):

```json
{
  "$id": "interpretar.salida",
  "type": "object",
  "additionalProperties": false,
  "required": ["t", "s", "k", "m", "n"],
  "properties": {
    "t": { "enum": ["g", "i"] },
    "s": { "type": ["string", "null"], "pattern": "^\\d{1,6}([.,]\\d{1,2})?$" },
    "k": { "enum": ["comida","pasajes","universidad","celular","salidas","compras","salud","personas","otros","mesada","cachuelo","devolucion"] },
    "m": { "enum": ["efectivo","yape","plin","tarjeta","otro"] },
    "n": { "type": ["string", "null"], "maxLength": 40 }
  }
}
```

Regla extra en Rust: si `t = "i"`, entonces `k` tiene que ser `mesada`, `cachuelo`, `devolucion` u `otros`. Si `t = "g"`, `k` no puede ser una de las de ingreso. La ruta responde al celular con el contrato del mapa: `{tipo, centimos, categoria, metodo, nota}`.

```json
{
  "$id": "categorizar.salida",
  "type": "object",
  "additionalProperties": false,
  "patternProperties": {
    "^[1-9][0-9]?$": { "enum": ["comida","pasajes","universidad","celular","salidas","compras","salud","otros","?"] }
  }
}
```

Regla extra en Rust: las claves tienen que ser exactamente `1..N`. Si falta alguna, ese comercio queda "por revisar". No se reintenta todo el lote.

```json
{
  "$id": "leer-saldo.salida",
  "type": "object",
  "additionalProperties": false,
  "required": ["s"],
  "properties": {
    "s": { "type": ["string", "null"], "pattern": "^\\d{1,7}([.,]\\d{2})?$" }
  }
}
```

Regla extra en Rust: el saldo se acepta si está entre 0 y S/ 1 000 000. Si no, es `null` y el usuario lo escribe.

