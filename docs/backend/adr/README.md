# Decisiones de arquitectura (ADR)

Cada archivo guarda **una** decisión: el contexto, la decisión, las alternativas descartadas y las consecuencias. Una página como máximo. Si una decisión cambia, se escribe un ADR nuevo que reemplaza al anterior; el viejo no se borra.

| ADR | Decisión | Estado |
|---|---|---|
| [0001](0001-modulos-por-funcionalidad.md) | Módulos por funcionalidad con capas finas | Propuesto |
| [0002](0002-repos-sin-trait.md) | Repositorios sin trait, probados contra Postgres real | Propuesto |
| [0003](0003-sync-cursor-por-version.md) | Cursor de `/sync` por versión; gana el cambio más reciente | Propuesto |
| [0004](0004-cuota-ia-en-postgres.md) | Cuota de IA en Postgres por usuario, día y ruta | Propuesto |
| [0005](0005-cadena-de-proveedores-ia.md) | Cadena de IA: Z.ai → Cloudflare → DeepSeek | **Decide el usuario** |
| [0006](0006-ia-solo-cuando-las-reglas-dudan.md) | IA solo cuando el lector duda; OCR en el celular | **Decide el usuario** |
| [0007](0007-base-de-datos-intercambiable.md) | Base intercambiable; Neon gratis solo para la prueba | **Decide el usuario** |
| [0008](0008-sin-tareas-de-fondo.md) | Sin tareas de fondo en la v2 | Propuesto |
| [0009](0009-huella-hash-sin-indice-unico.md) | Huella como hash, sin índice único (plan B anotado) | Aceptado, revisable |
| [0010](0010-columna-por-revisar.md) | Columna `por_revisar` en movimientos | Aceptado |
| [0011](0011-saldos-en-sync.md) | Saldos dentro de `/sync` | Aceptado |
| [0012](0012-supabase-free-para-el-lanzamiento.md) | Supabase Free desde la prueba cerrada | **Recomendado; decide el usuario** |
