# ADR 0012 · Supabase Free desde la prueba cerrada hasta unos 400 MB

- **Estado:** Propuesto y recomendado. **Decide el usuario** (cambia el mapa, que dice "Postgres gratis (Neon)")
- **Fecha:** 29-nov-2026
- **Detalle:** [hosting/02](../hosting/02-opciones.md), [ADR 0007](0007-base-de-datos-intercambiable.md), [conciliación C3](../conciliacion.md)

## Contexto
Neon Free cobra en CU-horas cada vez que la base despierta. Por eso se acaba cerca de los 60 usuarios activos al día y deja la app caída hasta el mes siguiente. LukIA es gratis y no tiene ingresos, así que la base no debería costar nada hasta que el tamaño lo exija.

## Lo verificado el 29-nov-2026

| Dato | Cita | Fuente |
|---|---|---|
| Espacio | "500 MB database size per project included" | https://supabase.com/pricing |
| Salida de datos | "5 GB egress" | https://supabase.com/pricing |
| Proyectos | "Limit of 2 active projects" | https://supabase.com/pricing |
| Pausa | "Free projects are paused after 1 week of inactivity" | https://supabase.com/pricing |
| Copias | "Automatic backups" y PITR: "Not included" en Free | https://supabase.com/pricing |
| Pooler (modos y puertos) | Modo sesión en el puerto 5432 y modo transacción en el 6543 | https://supabase.com/docs/guides/database/connecting-to-postgres |
| Pooler (IPv4) | "IPv4-only on every plan, in both session and transaction mode" | https://supabase.com/docs/guides/database/connecting-to-postgres |
| Consultas preparadas | Modo transacción: "doesn't support prepared statements". Modo sesión: "it supports prepared statements" | https://supabase.com/docs/guides/troubleshooting/supavisor-faq-YyP5tI |
| Conexión directa | Solo IPv6 en Free; IPv4 es un add-on desde el plan Pro | https://supabase.com/docs/guides/database/connecting-to-postgres |
| Cómputo Nano (Free) | 60 conexiones, 200 clientes en el pooler y 15 de pool por defecto | https://supabase.com/docs/guides/platform/compute-and-disk |

## Decisión
- **Desde la prueba cerrada** se usa Supabase Free en `us-east-1`, junto a Cloud Run `us-east4`. No hace falta pasar por Neon ni migrar a mitad de camino.
- **Dos proyectos,** que es el máximo gratis: `lukia-prod` y `lukia-prueba`.
- **Las dos URLs** (`DATABASE_URL` y `DATABASE_URL_DIRECTA`) apuntan al **pooler en modo sesión (puerto 5432)**:
  - SQLx usa consultas preparadas, y ese modo las acepta.
  - Funciona por IPv4. Cloud Run y GitHub Actions no tienen IPv6 garantizado (INFERIDO).
  - Las migraciones necesitan el *advisory lock*, que vive en la sesión.
- **El tamaño del pool:** `max_connections` de SQLx en 3 y `--max-instances` en 5, así que se usan como máximo 15 conexiones, el pool por defecto. Se revisa en la prueba de carga.
- **Una copia diaria** con `pg_dump`. Supabase Free no tiene copias automáticas: "We recommend that free tier plan projects regularly export their data".
  - La corre un workflow programado y separado, con un *environment* protegido.
  - Se cifra con `age` usando una llave pública. La privada nunca está en el repo ni en el CI.
  - Se guarda 7 días.
  - Esa conexión diaria evita además la pausa de 7 días.
- **Cuándo salir:**
  - Al pasar los **400 MB**, que con 2000 usuarios al día es en unos 2–3 meses ([hosting/01](../hosting/01-capacidad.md)).
  - Si hace falta una garantía de servicio.
  - Se sale con un `pg_dump` y un restore hacia Fly Managed Postgres (unos 1.2 USD al mes) o hacia Supabase Pro (25 USD). Solo cambian las dos variables.

## Alternativas descartadas
- **Neon Free:** se apaga cerca de los 60 usuarios al día.
- **Neon Launch:** de 15 a 19 USD al mes.
- **Oracle Always Free:** el equipo tendría que operar los parches, el TLS y las copias, y Oracle recupera las VM inactivas.
- **Aiven Free:** se apaga por inactividad, sin decir cuándo, y su página dice "no usar en producción".
- **Fly Postgres desde el inicio:** pide tarjeta y no tiene pooler. Queda como el plan de salida.

## Consecuencias
- 0 USD por la base durante el lanzamiento.
- Las copias quedan a cargo del equipo, y la restauración se prueba en la sesión 8.
- La política debe decir "Supabase (AWS, EE. UU.)" y que no hay historial de restauración del proveedor; solo la copia diaria propia, de 7 días.
- Las regiones de Supabase se tomaron de [hosting/02](../hosting/02-opciones.md), no de la lectura de hoy.
