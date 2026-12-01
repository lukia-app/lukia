# Servidor · 05 · IA: cuota, límites, timeouts y respaldo

> Parte del [diagnóstico del backend](../README.md). Fuente: investigación del 29-nov-2026. Etiquetas: **VERIFICADO** (fuente oficial leída ese día), **NO VERIFICADO** (blog, foro o terceros), **INFERIDO** (cálculo o criterio propio).

### 7. IA: cuota, límites, timeouts, reintentos y respaldo

**Cuota diaria por usuario: contador atómico en Postgres (recomendado).**

```sql
-- ia/cuota.rs → reservar_cuota(usuario, costo, limite)
INSERT INTO uso_ia (usuario_id, dia, llamadas)
VALUES ($1, (now() AT TIME ZONE 'America/Lima')::date, $2)
ON CONFLICT (usuario_id, dia) DO UPDATE SET llamadas = uso_ia.llamadas + $2
WHERE uso_ia.llamadas + $2 <= $3
RETURNING llamadas;          -- sin fila devuelta → 429
```

- **Por qué no `tower_governor`** (INFERIDO):
  1. Su estado vive en la memoria de cada instancia. Cloud Run y Koyeb escalan a cero y a varias instancias, así que el límite se reiniciaría o se multiplicaría.
  2. El mapa pide un límite **diario**, y eso es un dato que debe persistir.
- `tower_governor` 0.8 sirve solo como freno opcional contra ráfagas por IP en `/auth/google`. Detrás del proxy de Cloud Run hace falta un extractor de IP basado en `X-Forwarded-For`. No es necesario para la prueba cerrada.
- **Reservar antes de llamar a la IA y devolver** (`llamadas - costo`) si el proveedor falla por su culpa. Así un caído no gasta la cuota del usuario.
- **Costo por llamada:** `/ia/categorizar` puede costar 1 por lote, porque el lote existe para gastar menos. El tamaño del lote se limita a 30 comercios (conciliación C1).

**Límites de cuerpo** (INFERIDO; el valor por defecto de axum es 2 MB, VERIFICADO):

| Ruta | Límite |
|---|---|
| global | `DefaultBodyLimit::max(64 KiB)` |
| `/sync` | 512 KiB |
| `/ia/leer-saldo` | 2 MiB |

Para `/ia/leer-saldo`, el celular reduce la captura a unos 1080 px de ancho en JPEG con calidad ~70 (≈150–400 KB) antes de mandarla en base64, que pesa +33 %. El servidor revisa los "bytes mágicos" del JPEG o PNG y descarta todo lo demás.

**Timeouts (reqwest 0.13.5, VERIFICADO en el código fuente: `timeout`, `connect_timeout`, `read_timeout`):**

```rust
let http = reqwest::Client::builder()
    .connect_timeout(Duration::from_secs(3))
    .timeout(Duration::from_secs(12))          // texto
    .build()?;
// imagen: .timeout(Duration::from_secs(20)) en ese RequestBuilder
```

Además, una capa global `TimeoutLayer::with_status_code(StatusCode::SERVICE_UNAVAILABLE, Duration::from_secs(25))`. **No usar `TimeoutLayer::new`**: está deprecada y con `-D warnings` rompe el CI (VERIFICADO).

**Reintentos y respaldo (`ia/respaldo.rs`, sin crates extra, INFERIDO):**

1. Se reintenta **una sola vez**, y solo ante timeout, error de red, 429 o 5xx. La espera es aleatoria de 300–800 ms, o `Retry-After` si es menor de 2 s.
2. Si vuelve a fallar → se pasa al proveedor secundario (por ejemplo, DeepSeek ↔ Z.ai; se decide en otra investigación).
3. **Cortacircuito:**
   - Después de 5 fallos seguidos del primario, se guarda en un `AtomicU64` la hora en que se vuelve a probar (por ejemplo, ahora + 60 s). Mientras tanto se va directo al secundario.
   - Un éxito vuelve el contador a 0.
   - Son unas 30 líneas, sin `failsafe` (último release en 2024) ni `backon`.
4. Si ninguno responde → `503` con `Retry-After`. El celular guarda la frase como "pendiente" (mapa, pantalla 5).
5. **Se valida siempre lo que responde la IA** (`ia/validar.rs`): `serde_json` hacia un struct estricto y después se revisa campo por campo (que la categoría exista, que `centimos > 0`). Si no pasa → `502 IaRespuesta`, sin guardar nada.

