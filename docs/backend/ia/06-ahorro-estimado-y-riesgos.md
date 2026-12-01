# IA · 06 · Ahorro estimado, riesgos y preguntas

> Parte del [diagnóstico del backend](../README.md). Fuente: investigación del 29-nov-2026. Etiquetas: **VERIFICADO** (fuente oficial leída ese día), **NO VERIFICADO** (blog, foro o terceros), **INFERIDO** (cálculo o criterio propio).

### 5. Estimación de tokens por día (INFERIDO)

**Supuestos (por usuario activo al día, según CONTEXTO):** 2 frases, 3 comercios nuevos, 0,3 capturas y 4 syncs. Los syncs no llaman a la IA.

**"Antes"** = el mapa tal cual, con prompts típicos y largos, sin lector, sin caché y con thinking apagado:

- `interpretar`: 2 llamadas de 400 tokens de entrada + 50 de salida.
- `categorizar`: 2 llamadas por día (los 3 comercios repartidos en los syncs), de 372 de entrada + 33 de salida.
- `leer-saldo`: 0,3 llamadas con la captura completa (1024 tokens, el tope) + 200 de prompt + 30 de salida.

**"Después"** = todo lo de arriba:

- El lector resuelve el 80 % de las frases. El 20 % restante va a la IA con 165 tokens de entrada + 25 de salida.
- El diccionario de marcas cubre el 51 % de los comercios (caso optimista) o el 32 % (pesimista).
- La caché compartida acierta según la simulación de abajo.
- Peor caso de lotes: 1 llamada por comercio, de 158 de entrada + 11 de salida.
- El OCR resuelve el 90 % de las capturas. El 10 % restante va a visión con `detail: low`: 340 de entrada + 15 de salida.

**Simulación de la caché compartida** (Python, semilla fija; INFERIDO):

- Los comercios siguen una ley de Zipf.
- Caso optimista: 30 000 comercios distintos y exponente 1,0.
- Caso pesimista: 100 000 comercios y exponente 0,9.
- El acierto se mide sobre lo que el diccionario no cubre.

| Usuarios/día | Acierto día 1 | Día 7 | Día 30 (opt. / pes.) |
|---|---|---|---|
| 20 | 0 % | 14 % / 2 % | 33 % / 12 % |
| 200 | 6 % / 3 % | 30 % / 19 % | 60 % / 39 % |
| 2000 | 21 % / 14 % | 68 % / 53 % | 91 % / 77 % |

**Resultado a 30 días** (precio pico de DeepSeek `deepseek-flash`, sin contar la caché de prefijo, o sea, conservador):

| Escenario | Antes: tokens/día | Antes: llamadas/día | Antes: USD/mes | Después: tokens/día (opt.–pes.) | Después: llamadas/día | Después: USD/mes | Ahorro de tokens |
|---|---|---|---|---|---|---|---|
| Prueba cerrada, 20 | 41 700 | 86 | 0,47 | 5 100 – 7 800 | 28 – 45 | 0,06 – 0,09 | 81–88 % |
| Lanzamiento, 200 | 417 000 | 860 | 4,70 | 37 000 – 59 000 | 204 – 335 | 0,43 – 0,67 | 86–91 % |
| Éxito, 2000 | 4 170 000 | 8 600 | 47,00 | 218 000 – 332 000 | 1 125 – 1 798 | 2,61 – 3,83 | 92–95 % |

- Con 2000 usuarios, las llamadas que quedan son sobre todo frases (~800 al día) y comercios (265–938 al día).
- Con el lote global del servidor cada 10 minutos, los comercios bajan a ≤144 llamadas al día. Sus tokens bajan de ~158k a ~35k en el caso pesimista, porque el prompt de sistema se paga una vez por lote.
- Si por error queda el thinking encendido, "antes" sube a ~6,75 M tokens al día con 2000 usuarios, suponiendo +300 tokens de razonamiento por llamada (INFERIDO). Por eso está la alarma de `reasoning_tokens`.
- Para Z.ai gratis: si el límite real fuera ~1000 peticiones al día (NO VERIFICADO), el escenario de 2000 usuarios solo entra con el lote global de comercios, que da ~800 + 144 + 60 ≈ 1000. Queda justo, así que necesitaría un respaldo de pago (DeepSeek) para lo que exceda.

## Riesgos

- **Montos equivocados:** es el error más caro (dinero). Mitigación: el monto lo decide el lector, o se comprueba contra los números de la frase; se convierte con enteros en Rust; y el usuario confirma.
- **Lector demasiado optimista:** un "seguro" con la categoría mal puesta. El usuario lo corrige en la vista previa. Se mide con el set de oro y se ajusta el diccionario.
- **Normalización que junta comercios distintos** (por ejemplo, quitar un distrito que en realidad es parte de la marca). Mitigación: la lista de palabras que se quitan es pequeña y explícita, con prueba de las 20 llaves, y sin búsqueda difusa en v1.
- **Nombres de personas en la caché compartida** si el lector del celular confunde una transferencia con un comercio. Va contra una anti-meta. Mitigación: el filtro en el celular descrito arriba y pruebas con las capturas reales de la sesión 6.
- **La captura de saldo a la IA puede llevar nombres** (la lista de movimientos de Yape). Con OCR en el celular la imagen no sale. Si se activa el respaldo con visión, recortar a la zona del saldo.
- **Paquete de ML Kit sin probar en Expo SDK 58 / RN 0.88:** tiene `peerDependencies "*"`, sin garantía. Alternativa: llamar a ML Kit desde el mismo módulo Kotlin propio (unas decenas de líneas), que el equipo ya mantiene.
- **Modo JSON sin esquema:** el modelo puede inventar claves o categorías. `serde` las rechaza y el reintento es único.
- **Caché de prefijo "best-effort":** no se puede prometer ahorro por caché. Las cifras de arriba no lo cuentan.
- **Límites gratis de Z.ai desconocidos:** con 1 petición simultánea, dos usuarios a la vez ya chocan. Hace falta una cola en el servidor o un respaldo de pago.
- **La simulación de Zipf es un supuesto:** el acierto real de la caché puede ser menor si los estudiantes compran en bodegas muy locales. Medir con `uso_ia.evitadas`.

## Preguntas abiertas

1. ¿"china" = 50 céntimos, "mango" = sol y otras jergas se usan de verdad entre los testers? Hay que confirmarlo con 3–4 estudiantes antes de meterlas al lector.
2. ¿Tambo y Plaza Vea son "comida" o "compras" para esta app? Lo decide el usuario una vez y queda fijo en el set de oro.
3. ¿GLM-4.7-Flash acepta `thinking: disabled` y `response_format: json_object`? Se prueba con la cuenta y se mira `reasoning_tokens`.
4. ¿Cuántos tokens cuesta de verdad una captura de 512×512 en DeepSeek y en GLM-4.6V-Flash? Se mide con `usage` o con la calculadora oficial.
5. ¿Funciona `@infinitered/react-native-mlkit-text-recognition` 5.0.1 con Expo SDK 58? ¿O conviene llamar a ML Kit desde el módulo Kotlin propio?
6. ¿Qué prefijos de pasarela aparecen en los avisos reales de los bancos peruanos (IZI, MERPAGO, NIUBIZ…)? Sale de las capturas de la sesión 6.
7. ¿Se acepta que un comercio nuevo se vea como "Otros (por categorizar)" hasta 10 minutos, si se usa el lote global?

## Necesita login

- Límites oficiales (RPM, concurrencia y cuota diaria) de los modelos Flash gratis de Z.ai: en la consola de la API de Z.ai (https://z.ai, sección de API keys o límites; no confirmé la ruta exacta). Según terceros, la página pública de límites redirige al inicio de sesión (NO VERIFICADO).
- Saldo, consumo real por día y posible solicitud de más concurrencia en DeepSeek: https://platform.deepseek.com/usage
