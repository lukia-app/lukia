# Hosting · 01 · Resumen y capacidad por escenario

> Parte del [diagnóstico del backend](../README.md). Fuente: investigación del 29-nov-2026. Etiquetas: **VERIFICADO** (fuente oficial leída ese día), **NO VERIFICADO** (blog, foro o terceros), **INFERIDO** (cálculo o criterio propio).

## Resumen

1. **Servidor: Cloud Run en `us-east4` (Virginia del Norte)** aguanta gratis los tres escenarios, pero solo con 0.25 vCPU y concurrencia 1. Con 1 vCPU y concurrencia 80 deja de ser gratis cerca de **840 usuarios activos al día** (INFERIDO).
2. La razón: Cloud Run cobra el **tiempo de pared** de cada petición, no la CPU real. Las rutas de IA esperan 1.5 a 4 s al proveedor, y esa espera cuenta como tiempo facturable.
3. **Neon gratis solo sirve para la prueba cerrada.** Con 20 usuarios gasta unas 48 de sus 100 CU-horas. Pasa el tope cerca de **60 usuarios activos al día**: la base se queda despierta todo el día y no llega a "dormirse" (INFERIDO).
4. Para el lanzamiento (200 usuarios/día) hace falta una base **sin límite de horas de cómputo**. Supabase Free (500 MB, encendida siempre) o Aiven Free (1 GB) siguen en 0 USD.
5. Con éxito (2000 usuarios/día) el cuello de botella pasa a ser el **almacenamiento**: unos 150 MB al mes. Supabase se llena en unos 3 meses y Aiven en unos 6. Después cuesta unos **19 USD/mes** (Neon Launch), **25 USD/mes** (Supabase Pro) o **~1.2 USD/mes** (todo en Fly.io con Postgres Developer de 4 USD), todo INFERIDO.
6. **Todas las opciones decentes piden tarjeta**: Google Cloud, Fly.io, Koyeb (retención de 29 USD), Northflank y Oracle. Las que no la piden (Render, Railway Free) se duermen y tardan en despertar.
7. Latencia medida hoy desde Lima: **Santiago 30 ms**, Miami 62 ms, São Paulo 77 ms, Washington 87 ms. Desde Lima, São Paulo casi no gana a Virginia. Además, en Santiago la base de datos estaría a 47 ms del servidor (Neon no tiene región en Chile).
8. **Combinación recomendada:** Cloud Run `us-east4` con Postgres en `us-east-1` (Neon para la prueba cerrada; Supabase o Aiven antes de pasar de ~50 usuarios/día).
9. No hace falta un monitoreo pagado a esta escala. Basta con un presupuesto con alerta en GCP, la pantalla de uso de la base y **una** prueba de carga local con `oha` para medir la CPU y la memoria por petición.
10. Para Play: HTTPS ya viene incluido. Hay que declarar en la política que los datos están en EE. UU. y que Neon guarda historial de cambios hasta 6 h después de un borrado.

## Supuestos de carga (INFERIDO, todos los cálculos salen de aquí)

Script reproducible: [`calc/capacidad.py`](calc/capacidad.py) (`python3 -I docs/backend/hosting/calc/capacidad.py`). Compara el mapa tal cual con el uso de IA optimizado de [ia/03](../ia/03-evitar-llamadas.md).

| Petición por usuario activo/día | Cantidad | Tiempo de pared supuesto | Segundos facturables |
|---|---|---|---|
| `/ia/interpretar` | 2 | 1.5 s (espera a la IA) | 3.0 |
| `/ia/categorizar` (3 comercios en 1 lote) | 1 | 2.0 s | 2.0 |
| `/ia/leer-saldo` | 0.3 | 4.0 s (imagen) | 1.2 |
| `POST /sync` | 4 | 0.25 s | 1.0 |
| `GET /resumen` | 2 | 0.15 s | 0.3 |
| `/auth/google` | 0.03 | 0.5 s | 0.015 |
| **Total** | **9.33 peticiones** | | **7.5 s/día** |

- **CPU real:** unos 20 ms por petición, unos 0.19 s de CPU por usuario al día. **No sirve para calcular el costo**: Cloud Run (facturación por petición) cobra la vCPU *asignada* mientras haya al menos una petición en curso, redondeado a 100 ms (VERIFICADO, https://cloud.google.com/run/pricing). Lo que pesa es el tiempo de pared.
- **Reparto horario:** casi todo el tráfico entre 07:00 y 24:00 hora de Lima, con picos a las 13:00 y entre 19:00 y 21:00. La madrugada es casi cero.
- **Sesiones que despiertan la base:** 4 por usuario al día, de ~1 minuto cada una. **No** hay sincronización periódica en segundo plano.
- **Tráfico de salida:** ~30 KB/usuario/día hacia la app (JSON comprimido y cabeceras TLS). A la IA salen ~51 KB/usuario/día: la captura comprimida en el celular a ~150 KB × 0.3 al día, más los textos.
- **Fila de `movimientos`:** ~230 B de datos con cabecera y ~170 B de índices (pk uuid, `(usuario_id, actualizado_en)`, `huella`). Con espacio libre y versiones viejas por LWW, se redondea a **0.5 KB por fila**. Se suponen **5 movimientos por usuario activo al día**, unos 75 KB al mes.

### Resultado por escenario (INFERIDO)

| | Prueba cerrada (20/día) | Lanzamiento (200/día) | Éxito (2000/día) |
|---|---|---|---|
| Peticiones/mes | 5 600 | 56 000 | 560 000 |
| Cloud Run vCPU-s/mes con 1 vCPU y concurrencia 80 | ~4 500 | ~45 000 | ~402 000 |
| Cloud Run vCPU-s/mes con 0.25 vCPU y concurrencia 1 | ~1 100 | ~11 300 | ~113 000 |
| Memoria GiB-s/mes (0.5 GiB) | ~2 300 | ~23 000 | ~201 000 a 225 000 |
| Salida hacia la app | 0.02 GB | 0.18 GB | 1.8 GB |
| Salida hacia la IA | 0.03 GB | 0.31 GB | 3.1 GB |
| Crecimiento de la base | ~2 MB/mes | ~15 MB/mes | ~150 MB/mes |
| Horas de cómputo encendido en Neon | ~193 h | ~578 h | ~703 h (de 720) |
| CU-horas en Neon (0.25 CU) | **~48** de 100 | **~145** de 100 | **~176** de 100 |

Notas:
- El solape de peticiones (varias en la misma instancia) se calculó con el modelo M/G/∞ por hora. Solo ahorra algo a 2000 usuarios (11 %).
- Con 8 sesiones por usuario al día en vez de 4, Neon gasta 80 CU-h con 20 usuarios: sigue dentro del límite, pero con poco margen.
- Una sincronización periódica en segundo plano (WorkManager cada 15–30 min) mantendría Neon despierto las 24 h: unas 180 CU-h, **fuera del plan gratis incluso con 20 usuarios**.

### Puntos de corte (INFERIDO)

| Límite gratis | Se pasa con… |
|---|---|
| Neon 100 CU-h/mes (0.25 CU, se duerme tras 5 min) | **~60 usuarios activos/día** |
| Cloud Run 180 000 vCPU-s, 1 vCPU y concurrencia 80, región Tier 1 | ~840 usuarios/día |
| Lo mismo en región Tier 2 (Santiago o São Paulo) | ~590 usuarios/día |
| Cloud Run con 0.25 vCPU y concurrencia 1, Tier 1 | **~3 200 usuarios/día** |
| Lo mismo en Tier 2 | ~2 280 usuarios/día |
| Cloud Run 2 M peticiones | ~7 100 usuarios/día |
| Neon 1 GB de almacenamiento | ~5.5 años con 200/día · **~6.5 meses** con 2000/día |
| Supabase 500 MB | ~33 meses con 200/día · **~3.3 meses** con 2000/día |
| Neon 5 GB de salida | más de 2000 usuarios/día (~1.2 GB/mes de lecturas) |

