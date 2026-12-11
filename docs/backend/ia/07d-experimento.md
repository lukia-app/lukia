# IA · 07d · Experimento para medir la capa

> Parte de [ia/07 · Capa intermedia](07-capa-intermedia.md). Etiquetas: **VERIFICADO**, **NO VERIFICADO** e **INFERIDO** (cuentas en [`calc/`](calc/)).

## Pasos

Nada de esto se ejecutó. **Cada paso necesita el visto bueno del equipo**: los pasos 4 y 5 descargan una imagen y un modelo, y el paso 3 usa las API keys.

**1. Set de oro** (extender el de `ia/05`): 100 frases **sintéticas**.

- 40 "seguras" del lector, 30 con monto pero sin categoría, 20 sin monto y 10 con errores de tipeo o jerga rara.
- Cada una con su JSON esperado.
- Sin datos reales de nadie.

**2. Medir el lector sin IA** (Jest), comparando antes y después de la sección 7:

- Porcentaje de "seguro".
- Acierto de monto, que debe ser 100 % cuando el lector dice "seguro".
- Porcentaje que llega a la IA.

**3. Medir los tokens reales y la precisión por proveedor** (script manual de `ia/05b`, con IA real). Comparar cuatro variantes:

- prompt completo en español,
- prompt completo en inglés,
- prompt parcial (`SOLO_CATEGORIA`),
- frase traducida a mano al inglés (solo para medir la jerga; no es una propuesta).

Guardar de cada respuesta `usage.prompt_tokens`, `completion_tokens`, `prompt_cache_hit_tokens` / `cached_tokens` y `reasoning_tokens`, y calcular la exactitud por campo.

**4. (Opcional) Velocidad real de un modelo pequeño en 2 vCPU**, para cerrar la pregunta 4 con datos:

```bash
mkdir -p ~/modelos-prueba
# Descarga ~397 MB (pide permiso antes)
curl -L -o ~/modelos-prueba/qwen3-0.6b-q4km.gguf \
  https://huggingface.co/unsloth/Qwen3-0.6B-GGUF/resolve/main/Qwen3-0.6B-Q4_K_M.gguf

# Imagen oficial de llama.cpp (fijar el digest después del primer pull)
podman pull ghcr.io/ggml-org/llama.cpp:full
podman run --rm --init --entrypoint ls ghcr.io/ggml-org/llama.cpp:full /app   # confirmar la ruta de llama-bench

# Lectura del prompt (64 tokens, como el nuestro) y generación de 16 tokens, con 2 hilos y límites de Cloud Run
podman run --rm --init --cpuset-cpus=0-1 --memory=2g \
  -v ~/modelos-prueba:/m:ro,Z --entrypoint /app/llama-bench \
  ghcr.io/ggml-org/llama.cpp:full -m /m/qwen3-0.6b-q4km.gguf -t 2 -p 64 -n 16 -r 5
```

**5. (Opcional) Arranque en frío y latencia de punta a punta** con un servidor y un esquema JSON:

```bash
podman run --rm --init --cpuset-cpus=0-1 --memory=2g -p 127.0.0.1:8085:8080 \
  -v ~/modelos-prueba:/m:ro,Z ghcr.io/ggml-org/llama.cpp:server \
  -m /m/qwen3-0.6b-q4km.gguf -t 2 --parallel 1 -c 512 --host 0.0.0.0 --port 8080 &
time (until curl -sf http://127.0.0.1:8085/health >/dev/null; do sleep 0.2; done)   # arranque en frío local
```

Después, correr las 100 frases contra `http://127.0.0.1:8085/v1/chat/completions` con `response_format` y el esquema de `ia/04`, y anotar el tiempo por frase y la exactitud. Con eso se recalcula `calc/capa_intermedia.py`, reemplazando `PP` y `TG` por lo medido.

- **Ojo:** la laptop no es la CPU de Cloud Run. La cifra sirve como orden de magnitud.
- Para el arranque en frío real habría que desplegar en Cloud Run, que necesita cuenta.
