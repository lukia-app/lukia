# Revisión del constructor: correcciones que mandan

> Parte del [diagnóstico del backend](README.md). Sigue a la [conciliación](conciliacion.md) (C1–C12).

Los puntos C13 a C18 salen de la revisión de un "constructor" que leyó todo como si tuviera que programarlo. Cuando un documento de `ia/`, `servidor/` u `hosting/` dice otra cosa, **manda lo que está aquí**.

## C13. Una sola política de IA: intentos, tiempos y pausa

Había tres versiones distintas de los reintentos (`servidor/05`, `ia/02`, `ia/04`), dos de los timeouts (12/20 s frente a 8 s) y dos mecanismos de pausa (cortacircuito tras 5 fallos frente a pausa desde el primer 429).

1. **Cada proveedor se intenta como máximo una vez por petición.** Ante 429, 5xx, timeout o JSON inválido se pasa al siguiente de la cadena.
2. **El reintento "Solo el json válido." se elimina.** El JSON inválido cuenta como un fallo del proveedor.
3. **Tiempos:**
   - 8 s por intento de texto y 15 s por intento de imagen. El `connect_timeout` es de 3 s.
   - Toda la cadena va envuelta en `tokio::time::timeout(18 s)` dentro del handler.
   - La capa global de 25 s queda solo como red de seguridad. Si cortara ella, el handler se descarta y `devolver_cuota` no corre.
4. **Si todos fallan:** el servidor devuelve la cuota y responde `503` con `Retry-After`. No responde 502. El celular se queda con su vista previa o con el lector local, porque el servidor no tiene el lector.
5. **Una sola pausa:** con 429 o 5xx, el proveedor queda en pausa por `Retry-After`, o 60 s si no lo manda. No hay un contador de fallos aparte.

## C14. Cuota: dos columnas y el SQL corregido

- **El problema:** `llamadas` servía a la vez como cuota y como medición. Así, cada fallo del proveedor gastaba cupo del usuario.
- **La solución:** dos columnas.
  - `reservadas` es la cuota. Se devuelve si el proveedor falla.
  - `llamadas_proveedor` es la medición. Cuenta cada intento, también los fallidos.
- **Los límites** se configuran con tres variables: `LIMITE_INTERPRETAR=20`, `LIMITE_CATEGORIZAR=10` y `LIMITE_LEER_SALDO=5`.
- **La reserva:**

```sql
INSERT INTO uso_ia (usuario_id, dia, ruta, reservadas)
SELECT $1, (now() AT TIME ZONE 'America/Lima')::date, $2, $3
WHERE $3 <= $4                                   -- la primera fila del día también respeta el límite
ON CONFLICT (usuario_id, dia, ruta) DO UPDATE
  SET reservadas = uso_ia.reservadas + EXCLUDED.reservadas
  WHERE uso_ia.reservadas + EXCLUDED.reservadas <= $4
RETURNING dia, reservadas;                       -- sin fila: 429
```

- **La devolución** usa el `dia` que devolvió la reserva, no `now()`. Así, una llamada que cruza la medianoche de Lima devuelve el cupo al día correcto.

## C15. El UPSERT de `/sync`: tres arreglos

1. **Un uuid repetido en el mismo lote** hace fallar la sentencia entera con `ON CONFLICT DO UPDATE command cannot affect row a second time` (VERIFICADO: https://www.postgresql.org/docs/current/sql-insert.html). Antes del SQL, Rust deja una sola versión por id: la de `actualizado_en` mayor.
2. **Un uuid que es de otro usuario** se descartaba sin avisar. El UPSERT lleva `RETURNING id`. Los ids del lote que no vuelven, y que tampoco perdieron por antigüedad, van a `rechazados` con el motivo `id_ajeno`. Para distinguir ese caso, se consultan esos ids antes del UPSERT, dentro de la misma transacción.
3. **El eco:** la lectura `version > cursor` excluye los ids que acaban de llegar en ese mismo pedido (`AND NOT (id = ANY($ids))`). Así, la respuesta no repite lo que el celular acaba de mandar.

## C16. Una sola línea base de tokens

- **El choque:** `ia/02` calcula unos 1850 tokens y 3,3 llamadas por usuario al día. `ia/06` calcula unos 2086 tokens y 4,3 llamadas.
- **Las diferencias:**
  - `categorizar`: 1 o 2 llamadas al día.
  - La imagen: 1500 o 1024 tokens.
  - La salida de `interpretar`: 60 o 50 tokens.
- **La base oficial es la de `ia/06`**, sin caché de prefijo: 4,3 llamadas y unos 2100 tokens por usuario al día. Contra ella se mide el "81–95 % menos" del README. La cifra de `ia/02` es la misma carga con la caché de prefijo de DeepSeek ya descontada. Por eso su costo "antes" es de unos 25 USD y no de 47 USD.
- Los dos números son INFERIDOS. Los reales salen de `uso_ia` en la prueba cerrada.

## C17. Valores únicos que estaban repetidos con cifras distintas

| Dato | Valor que manda | Antes decían |
|---|---|---|
| Comercios por lote | 30 | 20 (`servidor/05`) |
| Largo de `comercio` y `nota` en `/sync` | 60 caracteres | 120 (`servidor/04`) |
| Llave de la caché de comercios | 40 caracteres, normalizada desde el texto de hasta 60 | — |
| Captura de saldo (solo con el respaldo encendido) | Recorte del 50 % superior, lado largo ≤ 768 px, WebP o JPEG de ~150 KB como máximo | 1080 px y 150–400 KB (`servidor/05`) |
| Cloud Run `--max-instances` | 3 en la prueba cerrada y 5 al lanzar | 10 (`hosting/04`) |
| Cloud Run | 1 vCPU y concurrencia 20 (C4) | 0.25 vCPU y concurrencia 1 (`hosting/04`) |

El cupo gratis de Cloud Run con 2000 usuarios solo alcanza **si se aplica ADR 0006**. Con el perfil del mapa sin cambios son unos 450 000 vCPU-s, unos 6,5 USD al mes (`capacidad.py`).

## C18. Google necesita dos clientes OAuth, no uno

- **El mapa** (`mapa`, "Sesión 3") solo pide el cliente de **Android**.
- **El problema:** el `aud` del token que llega al servidor es el **Web Client ID**. Ese es el valor que la app pasa como `webClientId` / `serverClientId`. Si no existe, todos los logins dan 401.
- **La solución:** en la sesión 3 se crean los dos clientes en el mismo proyecto de Google Cloud. El de Android lleva las dos huellas SHA-1. El servidor solo conoce el Web Client ID, en `GOOGLE_CLIENT_ID`.

## C19. Un respaldo de pago que procese en Singapur en lugar de China (propuesta)

- **Lo nuevo:** el 29-nov-2026 se verificó que `GLM-4.7-FlashX` cuesta 0,07 USD por millón de tokens de entrada y 0,40 USD por millón de salida, con 3 peticiones a la vez.
- **La comparación:** es el mismo modelo de la cadena gratis, así que funciona con el mismo prompt y el mismo set de oro. Además procesa en Singapur. DeepSeek procesa en China, cambia de modelo y tiene su hora pico justo en la noche de Lima ([C10](conciliacion.md)).
- **La propuesta:** el tercer eslabón de la cadena pasa a ser `GLM-4.7-FlashX`, y DeepSeek queda como cuarto y opcional. Así la política de privacidad nombra 2 proveedores en lugar de 3.
- **Decide el usuario**, porque cambia el ADR 0005.
- **`GLM-5.3-Flash` no se usa como respaldo** aunque permita 50 peticiones a la vez: no deja apagar el razonamiento ([ia/01](ia/01-proveedores.md)), y eso gasta más tokens de salida.
