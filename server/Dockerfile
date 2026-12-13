# Imagen del servidor para Render (o cualquier hosting de contenedores)
FROM rust:1-slim AS build
WORKDIR /app
COPY Cargo.toml Cargo.lock ./
COPY src src
COPY migrations migrations
RUN cargo build --release --locked

FROM debian:trixie-slim
# certificados para hablar por https con Google y la IA; pdftotext (poppler-utils) para los estados de cuenta
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates poppler-utils && rm -rf /var/lib/apt/lists/*
COPY --from=build /app/target/release/lukia-server /usr/local/bin/lukia-server
USER nobody
CMD ["lukia-server"]
