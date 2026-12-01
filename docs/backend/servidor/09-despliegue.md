# Servidor · 09 · Build y despliegue

> Parte del [diagnóstico del backend](../README.md). Fuente: investigación del 29-nov-2026. Etiquetas: **VERIFICADO** (fuente oficial leída ese día), **NO VERIFICADO** (blog, foro o terceros), **INFERIDO** (cálculo o criterio propio).

### 11. Build y despliegue

```dockerfile
# server/Dockerfile — misma versión de Rust en todas las etapas (aviso de cargo-chef, VERIFICADO)
FROM lukemathwalker/cargo-chef:latest-rust-1 AS chef
WORKDIR /app

FROM chef AS planner
COPY . .
RUN cargo chef prepare --recipe-path recipe.json

FROM chef AS builder
COPY --from=planner /app/recipe.json recipe.json
RUN cargo chef cook --release --recipe-path recipe.json   # capa en caché: dependencias
COPY . .
ENV SQLX_OFFLINE=true
RUN cargo build --release --bin lukia-server

FROM gcr.io/distroless/cc-debian13:nonroot
COPY --from=builder /app/target/release/lukia-server /lukia-server
ENTRYPOINT ["/lukia-server"]
```

- **Por qué `distroless/cc` y no `static`:**
  - El binario normal de Rust enlaza glibc y libgcc, y `cc` las trae. También trae `ca-certificates`, que reqwest 0.13 necesita porque usa los certificados del sistema mediante `rustls-platform-verifier` (VERIFICADO).
  - `static` exigiría compilar para musl: más lento y con más trampas.
  - `debian:trixie-slim` también sirve, pero pesa más y trae shell (INFERIDO).
- **Perfil de release:** `[profile.release] strip = true, lto = "thin"`.
  - Tamaño estimado: ~10–20 MB el binario y ~35–45 MB la imagen (INFERIDO; hay que medirlo con `docker images`).
  - El arranque en frío lo domina la descarga de la imagen y el despertar de Neon, no Rust, que arranca en milisegundos (INFERIDO). Con `connect_lazy` el proceso escucha al instante.
- **Puerto:** se mantiene `PORT` (default 8080) y el bind en `0.0.0.0` (VERIFICADO, Cloud Run). Hay que quitar los `unwrap` de hoy.
- **Apagado ordenado:**

  ```rust
  axum::serve(listener, app(estado)).with_graceful_shutdown(apagado::senal()).await?;
  // apagado.rs: tokio::select! { ctrl_c, signal(SignalKind::terminate()).recv() }
  ```

  Cloud Run da 10 s tras SIGTERM (VERIFICADO). Las llamadas a la IA tienen un tope de 12–20 s, así que alguna puede cortarse. El celular reintenta y la idempotencia de `/sync` lo cubre (INFERIDO).
- **Construir en esta laptop:** `docker build -t lukia-server server/` (podman-docker). Para probar la imagen: `docker run --rm --init --cpuset-cpus 0-1 --memory 256m -e PORT=8080 -p 127.0.0.1:8080:8080 …`.

