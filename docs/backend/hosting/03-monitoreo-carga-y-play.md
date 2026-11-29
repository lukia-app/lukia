# Hosting · 03 · Monitoreo, prueba de carga y Google Play

> Parte del [diagnóstico del backend](../README.md). Fuente: investigación del 29-nov-2026. Etiquetas: **VERIFICADO** (fuente oficial leída ese día), **NO VERIFICADO** (blog, foro o terceros), **INFERIDO** (cálculo o criterio propio).

### Monitoreo que ya viene gratis

- **Cloud Run:**
  - La métrica `container/billable_instance_time` es exactamente lo que se factura; se compara con la tabla de arriba (VERIFICADO, https://cloud.google.com/run/pricing).
  - Logging incluye 50 GiB al mes.
  - Los presupuestos con alerta avisan, pero **no cortan** el gasto. El tope real es `--max-instances`.
- **Neon:**
  - La pantalla Monitoring muestra RAM, CPU, conexiones y tamaño de la base, con 1 día de historia en Free.
  - Free no tiene avisos de gasto (VERIFICADO, https://neon.com/docs/introduction/plans).
  - Hay que mirar a mano las CU-h del mes en Usage.
- **Supabase:** la pantalla de uso del proyecto (Necesita login).
- **¿Hace falta más?** No para 2000 usuarios/día. El volumen de tráfico no es el riesgo: el pico es de ~0.35 peticiones/s de media en la hora más cargada. Lo que hay que vigilar son los **cupos** (CU-h, almacenamiento, vCPU-s) (INFERIDO).
- **No usar un monitor de disponibilidad externo** que llame a una ruta que toque la base: despertaría Neon cada pocos minutos. `/health` no debe consultar Postgres. Hoy no lo hace (`server/src/main.rs`).

### Prueba de carga mínima recomendada (no ejecutada)

Objetivo: medir la **CPU y la memoria reales por petición** y comprobar que 0.25 vCPU basta. No se busca la capacidad máxima.

1. Levantar Postgres local con límites, como pide la memoria del equipo:

   ```bash
   podman run --rm --init -d --name pg-carga --cpuset-cpus=2 --memory=1g \
     -e POSTGRES_PASSWORD=local -p 127.0.0.1:5433:5432 docker.io/library/postgres:18
   ```

2. Correr el servidor con IA falsa, con un retraso configurable (1.5 s) para imitar la espera real.
3. Limitar el servidor a un núcleo con `taskset -c 0`, o meterlo en un contenedor con `--cpus=0.25` para imitar Cloud Run.
4. Lanzar `oha` (si no está instalado, pedir permiso antes de instalarlo) contra cada ruta, con 10 veces el pico esperado y durante 2 minutos:

   ```bash
   oha -z 2m -q 5 -c 10 -m POST -H "content-type: application/json" \
     -H "Authorization: Bearer <token-de-prueba>" -d @sync.json http://127.0.0.1:8080/sync
   ```

5. Repetir con `/resumen` y `/ia/interpretar`, con la IA falsa.

**Cifras a reportar:**
- Por ruta: peticiones/s sin errores, latencia p50/p95/p99 y % de errores.
- **CPU del proceso en segundos cada 1 000 peticiones**: `utime+stime` de `/proc/<pid>/stat` antes y después, o `podman stats`.
- RSS máximo, para elegir 256 o 512 MiB.
- Consultas por petición y su tiempo medio: `pg_stat_statements`.
- Con la IA falsa: confirmar que con concurrencia 1 cada petición ocupa la instancia todo el retraso. Así se valida el supuesto de "tiempo de pared".

### Google Play

- **Borrado de cuenta** (VERIFICADO, https://support.google.com/googleplay/android-developer/answer/13327111):
  - Hace falta un camino dentro de la app **y** un enlace web para pedir el borrado.
  - Se deben borrar los datos asociados, también en los proveedores (Neon, Supabase o Cloud Logging).
  - Si algo se retiene, hay que decirlo en la política.
- **Retención en Neon:** Free guarda un historial de restauración de hasta 6 h (VERIFICADO, https://neon.com/docs/introduction/plans). Los datos borrados se pueden recuperar durante ese tiempo, así que hay que declararlo. En los registros de Cloud Run no hay que escribir correos ni tokens.
- **HTTPS:** Android bloquea el tráfico sin cifrar por defecto. Cloud Run (`*.run.app`), Fly, Koyeb y Render dan HTTPS con certificado incluido. En el formulario de Seguridad de los datos: "cifrado en tránsito: sí" (INFERIDO).
- **Ubicación de los datos:** el formulario de Play no pide el país (NO VERIFICADO). Igual hay que escribir en la política de privacidad que los datos se guardan en EE. UU. (Virginia) con Google Cloud y Neon o Supabase. La ley peruana 29733 regula el flujo transfronterizo (reglamento D.S. 016-2024-JUS, vigente desde el 30-mar-2025). Qué hay que informar exactamente queda para la investigación legal (NO VERIFICADO: https://www.gob.pe/institucion/anpd/normas-legales/6554453-16-2024-jus).

