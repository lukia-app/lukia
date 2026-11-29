# ADR 0008-sin-tareas-de-fondo · Sin tareas de fondo en el servidor en la v2

- **Estado:** Propuesto
- **Fecha:** 29-nov-2026
- **Detalle:** [hosting/01](../hosting/01-capacidad.md)

## Contexto
Cloud Run con facturación por petición solo da CPU mientras atiende, y Neon se duerme a los 5 minutos. Ver el choque C1 en [conciliación](../conciliacion.md).

## Decisión
Todo el trabajo ocurre dentro de una petición. Los lotes de comercios los arma el celular (hasta 30 por petición). `/health` no toca la base. La app no sincroniza periódicamente en segundo plano mientras se use Neon.

## Alternativas descartadas
- Tarea cada 10 minutos: despierta a Neon 144 veces al día y no corre en Cloud Run sin peticiones.

## Consecuencias
Un comercio nuevo se categoriza en el siguiente sync, no al instante. Si un día hace falta, Cloud Scheduler más un endpoint, con otro hosting de base.
