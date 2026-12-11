# ADR 0001-modulos-por-funcionalidad · Módulos por funcionalidad con capas finas

- **Estado:** Propuesto
- **Fecha:** 29-nov-2026
- **Detalle:** [servidor/01](../servidor/01-estructura.md)

## Contexto
Un equipo de estudiantes construye 8 rutas en unas 2 semanas. Necesita encontrar rápido el código de cada ruta, archivos chicos y pruebas fáciles.

## Decisión
Una carpeta por funcionalidad del mapa (`auth/`, `sync/`, `ia/`, `resumen/`). Cada una tiene `handlers.rs` (HTTP), `repo.rs` (SQL) y la lógica pura en su propio archivo. `lib.rs` y `main.rs` van separados. Ningún archivo pasa de ~120 líneas, sin contar las pruebas.

## Alternativas descartadas
- SQL dentro del handler (realworld-axum-sqlx): mezcla HTTP con SQL y cuesta probarlo.
- Hexagonal completo: un trait y un adaptador por tabla, demasiado código que solo pasa datos.

## Consecuencias
Hay pruebas de la app entera desde el primer día. Solo lo externo (la IA y Google) va detrás de un trait. Si un archivo crece, se parte.
