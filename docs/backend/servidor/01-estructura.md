# Servidor · 01 · Estructura de carpetas y módulos

> Parte del [diagnóstico del backend](../README.md). Fuente: investigación del 29-nov-2026. Etiquetas: **VERIFICADO** (fuente oficial leída ese día), **NO VERIFICADO** (blog, foro o terceros), **INFERIDO** (cálculo o criterio propio).

### 1. Estructura de carpetas y módulos

**Comparación de patrones**

| Patrón | Ventaja | Costo para un equipo de estudiantes | Veredicto |
|---|---|---|---|
| realworld-axum-sqlx (por funcionalidad, SQL en el handler) | Muy poco código y fácil de seguir | Los handlers crecen y mezclan HTTP con SQL; cuesta probar la lógica sin HTTP | Base buena; se separa el SQL en `repo.rs` |
| zero2prod (lib/main, config, telemetry, pruebas de API) | Pruebas de punta a punta desde el día 1 y tipos que se validan solos | Ninguno relevante | Se toma completo |
| Hexagonal completo (puertos para todo) | Dominio aislado y todo intercambiable | Un trait y un adaptador por tabla, mucho código "pasamanos", y los genéricos asustan | Solo para IA y Google |

**Elección (INFERIDO):** **"por funcionalidad, con capas finas"**.

- Cada carpeta es una funcionalidad del mapa. Dentro, `handlers.rs` (HTTP), `repo.rs` (SQL) y la lógica pura en su propio archivo cuando existe.
- **No hay `services/` de pasamanos.** Solo aparece una capa de servicio donde hay lógica de verdad (`ia/respaldo.rs`, `resumen/calculo.rs`).
- **Razones:**
  1. Un estudiante encuentra todo lo de `/sync` en una sola carpeta.
  2. Los archivos quedan chicos sin inventar abstracciones.
  3. Lo único que de verdad cambia (el proveedor de IA, que se puede reabrir) queda detrás de un trait.

**Árbol propuesto** (las líneas son estimadas, todas por debajo de ~100):

```text
server/
├── Cargo.toml                 dependencias, [lints] (unwrap_used = deny)
├── clippy.toml                allow-unwrap-in-tests / allow-expect-in-tests
├── Dockerfile                 multietapa con cargo-chef → distroless cc nonroot
├── .dockerignore              target/, .env
├── .sqlx/                     metadatos de las consultas (EN GIT, los genera cargo sqlx prepare)
├── migrations/
│   ├── 0001_usuarios_sesiones.sql   usuarios, sesiones (ON DELETE CASCADE)
│   ├── 0002_movimientos.sql         movimientos + version + índice (usuario_id, version)
│   └── 0003_saldos_uso_ia.sql       saldos, uso_ia (PK usuario_id, dia, ruta; ver ADR 0004)
├── src/
│   ├── main.rs        (~35) lee la config, arranca la telemetría, migra, arma AppState, serve + apagado
│   ├── lib.rs         (~15) declara los módulos y re-exporta `app(estado) -> Router`
│   ├── config.rs      (~60) Config::desde_env() -> anyhow::Result<Config>, secretos en SecretString
│   ├── estado.rs      (~30) AppState { db, ia, google, http, config } (Clone, todo en Arc)
│   ├── error.rs       (~80) ApiError (thiserror) + IntoResponse + JSON {error, mensaje}
│   ├── rutas.rs       (~70) Router: rutas por módulo + capas (request-id, trace, timeout, límites, catch-panic)
│   ├── telemetria.rs  (~30) tracing-subscriber: JSON en producción, legible en local
│   ├── apagado.rs     (~20) espera SIGTERM o Ctrl+C
│   ├── dominio/
│   │   ├── mod.rs
│   │   ├── tipos.rs        (~80) Centimos (newtype validado), Tipo, Metodo, Origen (enums serde + sqlx::Type)
│   │   └── categoria.rs    (~60) enum Categoria de la sección 6 del mapa + qué categoría va con qué tipo
│   ├── auth/
│   │   ├── mod.rs
│   │   ├── google.rs       (~95) trait VerificadorGoogle + VerificadorJwks (caché de JWKS)
│   │   ├── token.rs        (~40) generar 32 bytes, codificar en base64url, sha256
│   │   ├── extractor.rs    (~50) Usuario: FromRequestParts (Bearer → hash → sesiones)
│   │   ├── repo.rs         (~60) upsert_usuario, crear_sesion, usuario_por_token, borrar_cuenta
│   │   └── handlers.rs     (~60) POST /auth/google, DELETE /cuenta, POST /auth/salir
│   ├── sync/
│   │   ├── mod.rs
│   │   ├── modelo.rs       (~80) CambioEntrada (DTO) → validar() → Movimiento; RespuestaSync
│   │   ├── repo.rs         (~95) aplicar_cambios (UNNEST + LWW), cambios_desde(cursor, límite)
│   │   └── handlers.rs     (~50) POST /sync (transacción: bloquear usuario, aplicar, leer)
│   ├── ia/
│   │   ├── mod.rs
│   │   ├── proveedor.rs    (~45) trait ProveedorIa + ErrorIa (Timeout, Limite, Respuesta, Red)
│   │   ├── cliente_openai.rs (~95) cliente reqwest para APIs "chat completions" compatibles (DeepSeek / Z.ai)
│   │   ├── falsa.rs        (~45) IaFalsa: respuestas fijas o programables (pruebas y desarrollo sin clave)
│   │   ├── respaldo.rs     (~70) primario → 1 reintento → secundario; cortacircuito con atómicos
│   │   ├── prompts.rs      (~60) textos de sistema cortos + forma del JSON esperado
│   │   ├── validar.rs      (~90) revisa campo por campo el JSON de la IA → tipos del dominio
│   │   ├── cuota.rs        (~40) reservar_cuota / devolver_cuota (SQL atómico)
│   │   └── handlers.rs     (~85) /ia/interpretar, /ia/categorizar, /ia/leer-saldo
│   └── resumen/
│       ├── mod.rs
│       ├── calculo.rs      (~90) funciones puras: ritmo, día sin plata, sobrante (con muchas pruebas unitarias)
│       ├── repo.rs         (~50) totales del mes, por categoría, por día, último saldo
│       └── handlers.rs     (~40) GET /resumen?mes=AAAA-MM
└── tests/
    ├── comun/mod.rs   (~70) app_de_prueba(pool) con IaFalsa y GoogleFalso; peticion(), cuerpo_json()
    ├── auth.rs        login nuevo/existente, token inválido → 401, borrar cuenta borra todo
    ├── sync.rs        LWW, idempotencia, cursor, otro usuario no pisa, lote > 500 → 422
    ├── ia.rs          cuota → 429, JSON inválido de la IA → 502, respaldo
    └── resumen.rs     proyección con datos inventados
```

**Reglas de tamaño** (INFERIDO):

- Un archivo por responsabilidad. Si pasa de ~120 líneas, se parte; las pruebas unitarias del mismo archivo no cuentan.
- Activa `clippy::too_many_lines`, que por defecto avisa en funciones de más de 100 líneas, en `[lints.clippy]`. Con `-D warnings` el CI lo hará cumplir.
- Opcional en el CI: una línea que avisa si hay archivos grandes.

  ```bash
  find src -name '*.rs' -exec wc -l {} + | awk '$2!="total" && $1>150 {print; bad=1} END {exit bad}'
  ```

