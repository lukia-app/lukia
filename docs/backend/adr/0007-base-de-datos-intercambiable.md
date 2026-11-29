# ADR 0007-base-de-datos-intercambiable · Base de datos intercambiable; Neon gratis solo para la prueba cerrada

- **Estado:** Propuesto · **decide el usuario** la base del lanzamiento
- **Fecha:** 29-nov-2026
- **Detalle:** [hosting/01](../hosting/01-capacidad.md), [hosting/04](../hosting/04-recomendacion-y-riesgos.md)

## Contexto
Neon gratis se acaba cerca de los 60 usuarios activos al día, y entonces la base se apaga hasta el mes siguiente. Ver el choque C3 en [conciliación](../conciliacion.md).

## Decisión
El código solo conoce `DATABASE_URL` (con pooler) y `DATABASE_URL_DIRECTA` (migraciones). No usa `SET` de sesión, `LISTEN` ni nada exclusivo de Neon. Neon gratis se usa en la prueba cerrada. Antes de unos 50 usuarios al día se pasa a la base que elija el usuario.

## Alternativas descartadas
- Quedarse en Neon gratis: la app se cae.

## Consecuencias
Hay que vigilar las CU-horas en el panel de Neon cada semana durante la prueba.
