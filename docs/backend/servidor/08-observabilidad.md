# Servidor · 08 · Observabilidad y privacidad de los logs

> Parte del [diagnóstico del backend](../README.md). Fuente: investigación del 29-nov-2026. Etiquetas: **VERIFICADO** (fuente oficial leída ese día), **NO VERIFICADO** (blog, foro o terceros), **INFERIDO** (cálculo o criterio propio).

### 10. Observabilidad y privacidad

```rust
// rutas.rs (orden: de afuera hacia adentro)
ServiceBuilder::new()
    .layer(SetRequestIdLayer::x_request_id(MakeRequestUuid))
    .layer(SetSensitiveRequestHeadersLayer::new([AUTHORIZATION]))
    .layer(TraceLayer::new_for_http().make_span_with(|req: &Request<_>| {
        let ruta = req.extensions().get::<MatchedPath>().map(MatchedPath::as_str).unwrap_or("?");
        let id = req.headers().get("x-request-id").and_then(|v| v.to_str().ok()).unwrap_or("-");
        tracing::info_span!("http", metodo = %req.method(), ruta, request_id = id)
    }))
    .layer(PropagateRequestIdLayer::x_request_id())
    .layer(CatchPanicLayer::new())
    .layer(TimeoutLayer::with_status_code(StatusCode::SERVICE_UNAVAILABLE, Duration::from_secs(25)))
```

- **Producción:** `tracing_subscriber::fmt().json()` con `EnvFilter`, `RUST_LOG=info,sqlx=warn,tower_http=info`. En local, el formato legible.
- **Qué se registra:** método, **ruta con plantilla** (`MatchedPath`, no la URI cruda), estado, latencia, `request_id` y `usuario_id` (uuid interno). En las llamadas a la IA: proveedor, modelo, latencia, tokens usados, reintento sí/no y estado.
- **Qué NO se registra nunca:**
  - Cuerpos de petición o respuesta.
  - El texto de la frase, nombres de comercio, imágenes, `id_token` y la cabecera `Authorization`.
  - Los mensajes crudos de error del proveedor (pueden repetir el texto que les mandamos).
- **Cómo se hace cumplir:**
  - `#[tracing::instrument(skip_all, fields(usuario_id = %u.0))]` en los handlers.
  - Los DTOs con texto implementan `Debug` a mano (`Frase { texto: "<oculto>" }`) o no implementan `Debug`.
  - Una prueba que revisa que el texto de la frase no aparece en los logs capturados es opcional, pero se escribe barata con `tracing-subscriber` y un writer en memoria (INFERIDO).

