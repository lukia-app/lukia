# Hosting · 04 · Recomendación, riesgos y preguntas

> Parte del [diagnóstico del backend](../README.md). Fuente: investigación del 29-nov-2026. Etiquetas: **VERIFICADO** (fuente oficial leída ese día), **NO VERIFICADO** (blog, foro o terceros), **INFERIDO** (cálculo o criterio propio).

## Recomendación

| Escenario | Servidor | Base | Costo mensual (INFERIDO) | ¿Gratis? |
|---|---|---|---|---|
| Prueba cerrada (20/día) | Cloud Run `us-east4`, mínimo 0 instancias, máximo 3 | Neon Free `aws-us-east-1`, autoescala con **máximo 0.25 CU** | ~0.01 USD (salida a Perú a 0.19/GiB) | **Sí** (48 de 100 CU-h) |
| Lanzamiento (200/día) | Cloud Run `us-east4`, **0.25 vCPU, 256–512 MiB, concurrencia 1, máximo 10** | **Supabase Free `us-east-1`** (o Aiven Free). Neon Free no alcanza (145 CU-h) | ~0.10 USD | **Sí**, si se cambia de Neon antes de ~60 usuarios/día |
| Éxito (2000/día) | Lo mismo (113 000 de 180 000 vCPU-s) | Supabase Free hasta ~500 MB (~3 meses) | ~1 USD de salida (1.8 GB a Perú más 3.1 GB a la IA) | **Sí, unos 3 meses**; después se paga la base |
| Éxito, cuando se llena la base | Cloud Run igual | a) Neon Launch: 176 CU-h × 0.106 ≈ 18.6 USD + ~0.35 USD/GB · b) Supabase Pro: 25 USD · c) **Fly.io todo junto**: app `iad` de 2.19 USD + Postgres Developer de 4 USD − 5 USD de crédito ≈ **1.2 USD** (5 GB, alcanza para años) · d) Oracle Always Free con Postgres propio: 0 USD con trabajo de operación | 1–25 USD | No |

Si se usa Cloud Run con 1 vCPU y concurrencia 80, a 2000 usuarios/día cuesta:
- CPU: (402 000 − 180 000) × 0.000024 ≈ **5.3 USD**.
- Salida: ~1 USD.
- Total: ~6.3 USD/mes.

Con 0.25 vCPU sale ~1 USD (INFERIDO).

Ajustes concretos:
1. Cloud Run con `--min-instances=0` y `--max-instances` como tope de gasto (3 en la prueba, 10 al lanzar). Presupuesto con alerta de 1 USD.
2. El servidor y la base en la **misma región de Virginia**.
3. Comprimir la captura en el celular a unos 150 KB antes de subirla: es la mayor parte de la salida.
4. Nada de sincronización periódica en segundo plano mientras se use Neon. Si existe, que sea poco frecuente y en lote.
5. Que `/health` siga sin tocar Postgres.

## Riesgos

- **Neon sin CU-h deja la app caída** hasta el mes siguiente (no es solo más lenta). Hay que cambiar de base antes de ~60 usuarios/día o pasar a Launch (unos 15 USD con 200 usuarios).
- **La espera a la IA es tiempo facturable** en Cloud Run. Si el proveedor de IA se vuelve lento (5–10 s), el tiempo facturable se duplica o triplica. Hay que poner un timeout al cliente `reqwest`, por ejemplo de 8 s.
- **Concurrencia 1** significa más instancias y más arranques en frío en los picos. Se mitiga con un binario pequeño y un pool de SQLx perezoso. Hay que medirlo con la prueba de carga.
- **La tarjeta:** sin tarjeta no hay una opción buena. La prueba gratis de GCP dura 90 días; después hace falta una cuenta de pago para seguir usando el cupo gratis.
- **Supabase:** "no usar para producción" no lo dice, pero Aiven y Koyeb sí lo dicen de sus planes gratis. Ninguno da garantía de servicio.
- **Copias de seguridad:**
  - Neon Free solo permite restaurar 6 h hacia atrás.
  - Prisma Postgres Free no tiene copias.
  - Hace falta un `pg_dump` periódico guardado en un lugar privado, porque contiene correos.
- **Los planes gratis cambian sin aviso**: CockroachDB quitó el suyo en sep-2026, Shuttle cerró y Oracle redujo A1 de 4/24 a 2/12. Conviene revisarlos cada 3 meses.

## Preguntas abiertas

1. ¿El equipo tiene una tarjeta (aunque sea de débito Visa o Mastercard sin PIN) para GCP, Fly o Koyeb? ¿A nombre de quién?
2. ¿Dónde está el servidor del proveedor de IA elegido (China o EE. UU.)? Eso cambia la salida (0.23 o 0.12 USD/GiB) y la latencia desde Virginia.
3. ¿El pooler de Supabase en modo sesión acepta los *prepared statements* de SQLx? Las conexiones directas de Supabase serían solo IPv6, y Cloud Run no sale por IPv6 sin VPC. NO VERIFICADO: hay que probarlo.
4. ¿El historial de restauración de Neon (6 h) cuenta dentro del 1 GB de almacenamiento?
5. ¿Fly Managed Postgres acepta conexiones desde fuera de Fly? Si no, la opción (c) obliga a llevar también la app a Fly.
6. ¿Qué tamaños de máquina y qué regiones permite el Sandbox de Northflank? Podría ser "app + Postgres siempre encendidos" por 0 USD.
7. ¿Cada cuánto apaga Aiven una base gratis "inactiva"? ¿En qué regiones se ofrece el plan gratis?
8. ¿La app sincronizará en segundo plano? Si sí, ¿cada cuánto? Esto decide si Neon sirve.

## Necesita login

- Uso real de facturación y presupuestos de GCP: https://console.cloud.google.com/billing
- Precio exacto por región en la calculadora: https://cloud.google.com/products/calculator
- CU-h, almacenamiento y salida del mes en Neon: https://console.neon.tech (sección Usage)
- Uso del proyecto en Supabase: https://supabase.com/dashboard (Usage)
- Recursos permitidos en el Sandbox de Northflank: https://app.northflank.com
- Regiones de Postgres en Fly y acceso público: https://fly.io/dashboard
- Regiones del plan gratis de Aiven: https://console.aiven.io

---

**Lo que no se comprobó:**
- No se ejecutó ninguna prueba de carga.
- Las latencias de IA (1.5 a 4 s) y el tamaño de fila son supuestos.
- Los precios Tier 2 de Cloud Run salen del HTML de la página y no están confirmados en la calculadora.

**Riesgo principal:** toda la conclusión depende del tiempo de pared por petición de IA. Medirlo es lo primero.
