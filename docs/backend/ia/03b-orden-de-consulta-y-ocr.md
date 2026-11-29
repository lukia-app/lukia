# IA · 03b · Recomendación: orden de consulta y OCR

> Parte del [diagnóstico del backend](../README.md). Fuente: investigación del 29-nov-2026. Etiquetas: **VERIFICADO** (fuente oficial leída ese día), **NO VERIFICADO** (blog, foro o terceros), **INFERIDO** (cálculo o criterio propio).

## Recomendación

### 1. Evitar llamadas (orden de consulta)

**Frases de efectivo (`/ia/interpretar`):** primero un lector con reglas en el celular (TypeScript, junto a `leerMonto` de `app/gastos.ts`).

1. **Monto:**
   - Expresión regular para `\d+([.,]\d{1,2})?`, `S/`, `s/.` y "8 con 50".
   - Palabras de número de "uno" a "cien", "medio" o "media" ("luca y media" = 1.50).
   - Jerga: "luca(s)" y "mango(s)" = sol.
   - Por verificar con estudiantes: "china" = 0.50. Si no se confirma, no se incluye.
2. **Tipo:** es ingreso si aparece "me dieron", "me pagaron", "me yapearon", "propina", "mesada", "cachuelo", "me devolvieron", "vendí", "cobré" o "recibí". Si no, es gasto.
3. **Categoría:** un diccionario palabra → categoría de unas 150 palabras ("menu", "almuerzo", "chifa", "pollo" → comida; "pasaje", "combi", "taxi", "metropolitano" → pasajes; "copias", "impresiones", "matrícula" → universidad; "recarga", "internet" → celular; y así).
4. **Método:** "yape", "plin", "tarjeta". Si no aparece ninguno, efectivo.
5. **Decisión (umbral):**
   - **Seguro**: exactamente un monto y una categoría encontrada. Se muestra la vista previa y **no se llama a la IA**.
   - **Dudoso**: monto sin categoría, o dos montos distintos. Se llama a la IA si hay internet. Sin internet se guarda como "por revisar" y la vista previa muestra "Otros".
   - **Falla**: no hay monto. Se llama a la IA. Sin internet queda pendiente.
   - Por qué este umbral basta: el usuario **siempre ve la vista previa y confirma** (mapa, pantalla 5). Un error del lector cuesta un toque, no un dato malo guardado.
6. Meta medible: que el lector resuelva ≥70 % de las frases del set de oro sin IA y con **100 % de acierto en el monto** cuando dice "seguro". Si no llega, se amplía el diccionario, no el prompt.

**Comercios (`/ia/categorizar`):** cuatro niveles, del más barato al más caro.

1. **Caché del usuario en el celular** (`comercios_locales(comercio_norm, categoria)`, igual que `contrapartes_locales`): guarda lo que el usuario ya corrigió o ya vio. Manda sobre todo lo demás.
   - Ojo: por definición, un comercio "nuevo para el usuario" nunca acierta aquí. Esta caché solo evita repetir comercios que ya conoce.
2. **Diccionario de marcas dentro de la app** (~150 cadenas peruanas: Tambo, Oxxo, Plaza Vea, Tottus, Metro, Wong, Mass, Inkafarma, Mifarma, Bembos, KFC, Rappi, PedidosYa, Uber, DiDi, InDrive, Cineplanet, Cinemark, Claro, Movistar, Entel, Bitel, Saga Falabella, Ripley, Oechsle, Sodimac, Promart, Crisol…). Se busca por "contiene" sobre el texto en mayúsculas. Funciona sin internet y no cuesta nada. Si los comercios siguen una ley de Zipf, estas 150 cubren entre el 32 % y el 51 % de los pagos (INFERIDO, simulación de la sección 5).
3. **Caché compartida en Postgres** (todos los usuarios): la consulta va por una llave normalizada exacta (normalización abajo).
4. **IA en lote**: solo lo que falló en los tres niveles anteriores. Mientras tanto, el movimiento queda como "Otros (por categorizar)" y se corrige en el siguiente sync.

**Normalización de la llave** (en Rust, en el servidor, para no confiar en el cliente):

1. Mayúsculas y quitar tildes (`unaccent` en SQL, o un mapa simple en Rust).
2. Quitar los prefijos de pasarelas de pago: `IZI*`, `MERPAGO*`, `PAYU*`, `NIUBIZ`, `CULQI*`, `DLO*`. La lista se confirma con las capturas reales de la sesión 6.
3. Cambiar todo lo que no sea letra o dígito por un espacio (`TAMBO+` → `TAMBO`).
4. Quitar las palabras con dígitos, las de una letra y las palabras vacías: `SAC SA SAA SRL EIRL PERU TDA TIENDA SUC LOCAL AV JR CC`.
   - **No** quitar `PLAZA` ni `METRO` sueltas: son parte de marcas.
5. Quitar al final los nombres de distritos o ciudades (lista de unos 60: SAN ISIDRO, LINCE, MIRAFLORES, SURCO, AREQUIPA…), siempre que quede al menos una palabra.
6. Cortar a 40 caracteres.

Ejemplos:

- `TAMBO+ SAN ISIDRO` → `TAMBO`
- `PLAZA VEA` → `PLAZA VEA`
- `OXXO AV AREQUIPA 1234` → `OXXO`
- `IZI*BODEGA DOÑA ROSA` → `BODEGA DONA ROSA`

La búsqueda difusa con `pg_trgm` queda para después, solo si la caché exacta se queda corta: puede juntar comercios distintos.

**Tabla mínima** (sin `usuario_id`, para que no identifique a nadie):

```sql
CREATE TABLE comercios_cache (
  llave      text PRIMARY KEY,          -- comercio normalizado
  categoria  text NOT NULL,             -- código de la lista cerrada
  version    smallint NOT NULL,         -- versión del prompt y de las categorías
  creado_en  timestamptz NOT NULL DEFAULT now()
);
```

**Envenenamiento (v1):** a la caché compartida **solo escribe la IA**. Las correcciones del usuario van a su `comercios_locales` y a su `movimiento`, nunca a la caché de todos. Así, un usuario no puede cambiar lo que ven los demás.

- Fase 2, solo si la medición muestra errores repetidos de la IA: reemplazar la entrada cuando ≥3 usuarios distintos corrigieron la misma llave a la misma categoría. Haría falta una tabla de votos con `ON DELETE CASCADE` hacia `usuarios`.
- Si cambian las categorías o el prompt: subir `version`, y las entradas viejas se recalculan cuando alguien las consulta.

**Privacidad de la caché compartida:**

- No agrega datos personales nuevos: el nombre del comercio ya llega al servidor en `movimientos.comercio`, según el mapa. La caché solo devuelve una categoría y no guarda quién la pidió.
- El riesgo real está antes: que el lector del celular confunda una persona con un comercio. Defensa en el celular: no mandar como comercio nada que venga de un aviso de transferencia o Yape a persona, ni nada que solo tenga 2–4 palabras con forma de nombre propio, sin señales de comercio (`*`, dígitos, SAC, marcas).
- En el servidor: rechazar llaves de más de 60 caracteres y peticiones de más de 30 comercios.
- `DELETE /cuenta` no necesita tocar esta tabla, porque no tiene vínculo con usuarios. Hay que decirlo en la política: "los nombres de comercio se guardan sin vínculo con tu cuenta para categorizar".

**Cola sin internet y lotes:**

- Las frases sin internet ya se resuelven en el celular (lector). Solo las "dudosas" o "falla" esperan en la cola. Con ~0,4 por usuario al día no vale la pena juntarlas en lote: se mandan de a una al reconectar.
- Los comercios pendientes se juntan en el celular y salen en **una** petición por sync, con un máximo de 30.
- En el servidor (opcional, recomendado si se usa Z.ai gratis): una tarea de fondo cada 10 minutos junta los comercios que faltan de **todos** los usuarios en una sola llamada. Son como máximo 144 llamadas al día, sin importar cuántos usuarios haya.

### 2. Captura de saldo: OCR en el celular primero

1. El usuario elige la captura con `expo-image-picker`, que ya está en el stack.
2. `recognizeText(uri)` de `@infinitered/react-native-mlkit-text-recognition`, con el modelo **incluido** (+4 MB) para que funcione sin internet desde el primer uso. Se puede elegir el de Play services (+260 KB) si se acepta que la primera vez descargue el modelo.
3. Expresión regular sobre cada línea: `S\/\.?\s?(\d{1,3}(?:[,\s]\d{3})*|\d+)(?:[.,](\d{2}))?`.
4. Se elige el saldo así:
   1. Si un monto está en la misma línea o bloque que "saldo" o "disponible", se toma ese.
   2. Si no, se toma el monto con el **recuadro más alto** (`frame.bottom - frame.top`): en Yape y en las apps de bancos el saldo es el texto más grande (INFERIDO; se confirma con las capturas reales).
5. Se muestran los montos encontrados como botones, con el elegido ya marcado. El usuario confirma con un toque. **Cero llamadas a la IA** y la imagen no sale del celular.
6. Solo si no se encuentra ningún monto: se ofrece escribirlo a mano. `/ia/leer-saldo` con visión queda como respaldo detrás de un interruptor, y se activa solo si el OCR falla en más del 10 % de las capturas del set de oro.
   - Si se usa: recortar al 50 % superior de la pantalla, achicar a ≤768 px de lado mayor, JPEG calidad 70, `detail: "low"` (DeepSeek la lleva a 512×512).
   - Costo esperado: ≤1024 tokens (tope oficial), probablemente ~300 (INFERIDO). Con GLM-4.6V-Flash, ~330 tokens (INFERIDO).
   - Aviso: Yape y varios bancos ocultan el saldo por defecto. La pantalla debe decir "muestra tu saldo antes de la captura".

