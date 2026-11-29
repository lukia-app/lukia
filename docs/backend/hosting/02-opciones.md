# Hosting · 02 · Opciones de servidor y de Postgres

> Parte del [diagnóstico del backend](../README.md). Fuente: investigación del 29-nov-2026. Etiquetas: **VERIFICADO** (fuente oficial leída ese día), **NO VERIFICADO** (blog, foro o terceros), **INFERIDO** (cálculo o criterio propio).

## Hallazgos con fuentes

### Servidores

| Opción | Lo gratis | ¿Tarjeta? | ¿Se duerme? / arranque | Región útil para Lima | Fuente |
|---|---|---|---|---|---|
| **Google Cloud Run** (facturación por petición) | 2 M peticiones, 180 000 vCPU-s y 360 000 GiB-s al mes. El cupo se aplica como descuento con precios Tier 1. Salida: 1 GiB gratis **solo dentro de Norteamérica** | Sí: hace falta una cuenta de facturación. La prueba de 300 USD dura 90 días; después hay que pasar a una cuenta de pago para no perder el servicio | Mínimo 0 instancias. Las inactivas que no son mínimas no se cobran. El arranque en frío de Rust es corto (sin cifra oficial) | `us-east4` es Tier 1. `southamerica-west1` (Santiago) y `southamerica-east1` (São Paulo) son Tier 2 | VERIFICADO: https://cloud.google.com/run/pricing · https://cloud.google.com/free/docs/free-cloud-features |
| Koyeb, instancia Free | 1 por organización: 0.1 vCPU, 512 MB, 2 GB SSD. 100 GB/mes de salida por cuenta | Sí: retención de 29 USD que se cancela al instante | Se duerme tras **1 h** sin tráfico (no configurable). "No usar en producción" | Solo Frankfurt o Washington D.C. | VERIFICADO: https://www.koyeb.com/docs/reference/instances · https://www.koyeb.com/docs/run-and-scale/scale-to-zero · https://www.koyeb.com/docs/faqs/pricing |
| Fly.io, plan Free | 5 USD de uso al mes **con tarjeta** (1 USD sin tarjeta). Hasta 3 máquinas. shared-cpu-1x de 256 MB siempre encendida: 2.19 USD/30 días en `iad` | Sí, para los 5 USD (la misma página dice que toda organización necesita tarjeta) | Encendida siempre, o auto-stop | `iad`, `gru`. En la calculadora de la página, `gru` tiene un recargo de ×1.615 | VERIFICADO: https://fly.io/docs/about/pricing/ |
| Render Free | 750 h/mes, 0.1 CPU, 512 MB | No | Se duerme tras **15 min** y tarda **~1 min** en despertar | No consta | VERIFICADO: https://render.com/docs/free |
| Railway Free | 1 USD de uso al mes, 1 proyecto, 3 servicios | No | Se duerme tras 5–10 min sin tráfico **saliente**: una conexión abierta a la base lo mantiene despierto y quema el dólar. No se elige región | Railway la elige | VERIFICADO: https://docs.railway.com/pricing/free-plan |
| Northflank Sandbox | 2 servicios, 2 jobs y 1 base de datos, hasta 20 USD/mes de recursos | Sí | "Siempre encendido, sin dormir" | Regiones del plan gratis sin confirmar | VERIFICADO: https://northflank.com/pricing. Regiones: NO VERIFICADO |
| Oracle Always Free | A1 Arm: 1 500 OCPU-h y 9 000 GB-h/mes (**2 OCPU y 12 GB**, antes eran 4/24). 2 VM AMD micro. 10 TB/mes de salida | Sí: verificación con tarjeta | Siempre encendida. **Oracle puede recuperar las VM inactivas** (p95 de CPU, red y memoria bajo 20 % durante 7 días). Hay errores de "out of host capacity" | Santiago, Valparaíso, Bogotá, São Paulo y Vinhedo | VERIFICADO: https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm |
| Shuttle (Rust) | — | — | **Cerró**: el plan Pro terminó el 16-ene-2026 | — | NO VERIFICADO (búsqueda; su página de precios da 404): https://docs.shuttle.dev/docs/shuttle-shutdown.md |

Precios de Cloud Run después del cupo gratis (VERIFICADO, https://cloud.google.com/run/pricing):
- **Tier 1:** 0.000024 USD por vCPU-s, 0.0000025 USD por GiB-s y 0.40 USD por millón de peticiones.
- **Tier 2:** en la misma página aparecen 0.0000336 por vCPU-s y 0.0000035 por GiB-s.
- **Efecto en Tier 2:** el cupo gratis se aplica como descuento a precio Tier 1, así que en Santiago o São Paulo equivale a unos 128 600 vCPU-s (INFERIDO).

Revisión del 29-nov-2026 de la documentación oficial de Cloud Run (VERIFICADO):
- **El cupo de la facturación por petición no cambió:** 180 000 vCPU-s, 360 000 GiB-s y 2 M peticiones al mes, sumado por cuenta de facturación. `us-east4` sigue en Tier 1. Fuentes: https://cloud.google.com/run/pricing y https://cloud.google.com/run/docs/locations
- **La facturación por instancia no conviene:** da más cupo (240 000 vCPU-s y 450 000 GiB-s, a 0.000018 USD por vCPU-s y sin cobro por petición), pero cobra "the entire lifecycle of each instance, even when there are no incoming requests". Fuente: https://cloud.google.com/run/docs/configuring/billing-settings
- **Una instancia inactiva vive como máximo 15 minutos** si no es mínima. Fuente: https://cloud.google.com/run/docs/container-contract
- **Límites que importan:** 100 instancias por proyecto y región, y 32 MiB por petición HTTP/1. `--max-instances` debe quedar muy por debajo de 100. Fuente: https://cloud.google.com/run/quotas
- **La salida a Sudamérica:** la página de red solo mostró las tablas de `us-central1` hacia Norteamérica y Europa (0.12 USD/GiB después del primer GiB). El 0.19 USD/GiB hacia Sudamérica queda sin volver a confirmar.

Reglas de Cloud Run con menos de 1 vCPU (VERIFICADO, https://cloud.google.com/run/docs/configuring/services/cpu):
- Mínimo 0.08 vCPU.
- Concurrencia máxima obligatoria de **1**.
- Solo con facturación por petición.
- Entorno de primera generación.
- Hasta 512 MiB de memoria si la vCPU es menor de 0.5.

Salida de Google Cloud con Premium Tier (VERIFICADO, https://cloud.google.com/vpc/network-pricing):

| Destino | Precio |
|---|---|
| Norteamérica | 1 GiB gratis, después 0.12 USD/GiB |
| **Sudamérica (Perú)** | **0.19 USD/GiB, sin cupo gratis** |
| China | 0.23 USD/GiB |

Otros cupos gratis de GCP (VERIFICADO, https://cloud.google.com/free/docs/free-cloud-features):
- Artifact Registry: 0.5 GB.
- Cloud Build: 2 500 min.
- Secret Manager: 6 versiones y 10 000 accesos.
- Logging: 50 GiB por proyecto.

### Postgres

| Opción | Lo gratis | Cómputo | ¿Se duerme? | Región | Fuente |
|---|---|---|---|---|---|
| **Neon Free** | 100 proyectos, **100 CU-h por proyecto al mes**, 1 GB por proyecto (20 GB en total), 5 GB de salida por proyecto, 10 ramas. Historial de restauración: 6 h. Métricas: 1 día | Autoescala hasta 2 CU. 0.25 CU = 1 GB de RAM; 100 CU-h equivalen a 400 h a 0.25 CU | Tras **5 min** (fijo en Free). Despierta "en unos cientos de ms". **Si se acaban las CU-h, el cómputo se suspende hasta el mes siguiente** (SQLSTATE 53000) | `aws-us-east-1`, `aws-sa-east-1` (São Paulo) y otras | VERIFICADO: https://neon.com/pricing · https://neon.com/docs/introduction/plans · https://neon.com/docs/introduction/scale-to-zero · https://neon.com/docs/introduction/regions |
| Neon Launch (si se pasa) | 0.106 USD/CU-h y 0.35 USD/GB-mes. Sin cuota mínima; no se cobran facturas de menos de 0.50 USD | — | 5 min; se puede desactivar | — | VERIFICADO: https://neon.com/docs/introduction/plans |
| Neon, conexiones | Pooler PgBouncer en modo transacción, hasta 10 000 conexiones. Con 0.25 CU: 112 `max_connections` (105 para la app). Admite *prepared statements* de protocolo (sirve para SQLx) | — | — | — | VERIFICADO: https://neon.com/docs/connect/connection-pooling |
| **Supabase Free** | 500 MB de base, 5 GB de salida (+5 GB en caché), 2 proyectos activos, 50 000 MAU | CPU compartida, 500 MB de RAM, **sin límite de horas** | **Se pausa tras 1 semana sin actividad** (con uso diario no pasa) | `us-east-1`, `sa-east-1` (São Paulo) y otras | VERIFICADO: https://supabase.com/pricing · https://supabase.com/docs/guides/platform/regions |
| Aiven Free (PostgreSQL) | 1 GB de disco, 1 CPU, 1 GB de RAM, VM dedicada, red incluida | Siempre encendida | **Se apaga tras un período de inactividad** (avisan por correo; no dicen cuánto) | "Regiones seleccionadas" (no dice cuáles) | VERIFICADO: https://aiven.io/free-postgresql-database |
| Prisma Postgres Free | 200 000 operaciones al mes, 2 GB, **sin copias de seguridad** | — | — | — | VERIFICADO: https://www.prisma.io/pricing |
| Fly Managed Postgres Developer | 4 USD/mes (cabe en los 5 USD con tarjeta): shared-1x, 256 MB de RAM, hasta 5 GB, **sin pooler**, con copias de seguridad | — | Se pausa tras 15 min sin conexiones | Dentro de la red privada de Fly; acceso externo sin confirmar | VERIFICADO: https://docs.fly.io/mpg · https://fly.io/docs/about/pricing/ |
| CockroachDB | **Ya no hay plan Basic gratis** para clusters nuevos desde el 15-sep-2026. Solo una prueba de 30 días con 400 USD | — | — | — | VERIFICADO: https://www.cockroachlabs.com/pricing/. Fecha: NO VERIFICADO, https://pricingsaas.com/companies/cockroachlabs/diffs/2026W39 |
| Xata | Sin plan gratis en la nube (desde 0.012 USD/h); solo instalarlo uno mismo | — | — | — | VERIFICADO: https://xata.io/pricing |
| Postgres en la misma VM | En Oracle Always Free: 0 USD, pero las copias, los parches y el TLS corren por cuenta del equipo | — | Riesgo de que Oracle recupere la VM inactiva | Santiago | INFERIDO |

### Latencia desde Lima (NO VERIFICADO: WonderNetwork, mediana de unas 336 mediciones de `ping` mostradas hoy)

| Destino | RTT | Región de nube que lo representa |
|---|---|---|
| Santiago | **29.6 ms** | Cloud Run `southamerica-west1`, Oracle `sa-santiago-1` |
| Miami | 61.9 ms | — |
| São Paulo | 77.4 ms | Cloud Run `southamerica-east1`, Neon y Supabase `sa-east-1`, Fly `gru` |
| Washington | 87.4 ms | Cloud Run `us-east4`, Neon y Supabase `us-east-1`, Fly `iad`, Koyeb Washington |
| Dallas | 89.5 ms | Cloud Run `us-south1` |
| Frankfurt | 177 ms | Koyeb Frankfurt (descartado) |
| Santiago ↔ São Paulo | 47.2 ms | Servidor en Santiago con base en São Paulo |

Fuentes:
- https://wondernetwork.com/pings/Lima/Santiago
- https://wondernetwork.com/pings/Lima/Sao%20Paulo
- https://wondernetwork.com/pings/Lima/Washington
- https://wondernetwork.com/pings/Lima/Miami
- https://wondernetwork.com/pings/Lima/Dallas
- https://wondernetwork.com/pings/Lima/Frankfurt
- https://wondernetwork.com/pings/Santiago/Sao%20Paulo

Lectura (INFERIDO):
- **Datos móviles:** en un celular con datos móviles en Perú hay que sumar unos 30–60 ms.
- **Base cerca del servidor:** una sincronización hace ~5 consultas. Si la base está en otra ciudad, cada consulta paga el viaje de ida y vuelta. Con el servidor en Santiago y la base en São Paulo, eso suma ~240 ms por sincronización. Por eso el servidor y la base deben estar **en la misma ciudad**.
- **São Paulo frente a Virginia:** São Paulo solo ahorra ~10 ms frente a Virginia, y en Cloud Run es Tier 2 (40 % más caro y menos cupo gratis). Virginia gana.

