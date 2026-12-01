# IA · 05 · Medición y set de oro

> Parte del [diagnóstico del backend](../README.md). Fuente: investigación del 29-nov-2026. Etiquetas: **VERIFICADO** (fuente oficial leída ese día), **NO VERIFICADO** (blog, foro o terceros), **INFERIDO** (cálculo o criterio propio).

### 4. Cómo medir

**Tabla `uso_ia` ampliada** (el mapa tiene `usuario_id, dia, llamadas`. Se agregan la ruta y los tokens. El límite diario, el 429, sigue sumando `llamadas`):

```sql
CREATE TABLE uso_ia (
  usuario_id      uuid NOT NULL REFERENCES usuarios ON DELETE CASCADE,
  dia             date NOT NULL,
  ruta            text NOT NULL,             -- interpretar | categorizar | leer-saldo
  llamadas        int  NOT NULL DEFAULT 0,   -- llamadas reales al proveedor (incluye reintentos)
  evitadas        int  NOT NULL DEFAULT 0,   -- comercios resueltos por comercios_cache
  tokens_entrada  int  NOT NULL DEFAULT 0,   -- usage.prompt_tokens
  tokens_cache    int  NOT NULL DEFAULT 0,   -- prompt_cache_hit_tokens (DeepSeek) o cached_tokens (Z.ai)
  tokens_salida   int  NOT NULL DEFAULT 0,   -- usage.completion_tokens
  PRIMARY KEY (usuario_id, dia, ruta)
);
-- Cada llamada hace un upsert: INSERT ... ON CONFLICT (usuario_id, dia, ruta) DO UPDATE SET llamadas = uso_ia.llamadas + 1, ...
```

- Alarma simple: si `usage.completion_tokens_details.reasoning_tokens > 0`, se registra un aviso. Significa que el thinking quedó encendido.
- Las llamadas que se evitan en el celular (lector, diccionario de marcas, OCR) se miden **fuera de línea con el set de oro**, no en producción, para no cambiar el contrato de `/sync`. Opcional más adelante: mandar contadores diarios sin texto en `/sync`.

**Set de oro** (un solo archivo JSON en el repo, por ejemplo `docs/ia-oro.json`, con datos inventados):

- 30 frases y 20 comercios.
- Además, 10 capturas de saldo sintéticas o con los datos tapados, para el OCR.

Borrador del set de oro:

| Frase | t | s | k | m |
|---|---|---|---|---|
| menu 8 lucas efectivo | g | 8 | comida | efectivo |
| pasaje 1.50 | g | 1.50 | pasajes | efectivo |
| combi 2 soles | g | 2 | pasajes | efectivo |
| almuerzo 12 con 50 | g | 12.50 | comida | efectivo |
| dos lucas chicle | g | 2 | comida | efectivo |
| luca y media de caramelos | g | 1.50 | comida | efectivo |
| s/ 7.90 desayuno | g | 7.90 | comida | efectivo |
| 50 céntimos de pan | g | 0.50 | comida | efectivo |
| chifa 15 lucas con los patas | g | 15 | comida | efectivo |
| gaseosa y galletas 4.50 | g | 4.50 | comida | efectivo |
| pagué 20 al delivery | g | 20 | comida | efectivo |
| copias 3.20 | g | 3.20 | universidad | efectivo |
| impresiones 0.50 | g | 0.50 | universidad | efectivo |
| matrícula 350 | g | 350 | universidad | efectivo |
| recarga claro 5 | g | 5 | celular | efectivo |
| internet 30 | g | 30 | celular | efectivo |
| taxi a la u 12 | g | 12 | pasajes | efectivo |
| pasaje ida y vuelta 5 | g | 5 | pasajes | efectivo |
| entrada al cine 18 | g | 18 | salidas | efectivo |
| polo 35 | g | 35 | compras | efectivo |
| pastillas 6.80 botica | g | 6.80 | salud | efectivo |
| le di 10 a mi hermano | g | 10 | personas | efectivo |
| me dieron 50 de propina | i | 50 | mesada | efectivo |
| mi mamá me yapeó 100 | i | 100 | mesada | yape |
| cachuelo de diseño 80 | i | 80 | cachuelo | efectivo |
| me devolvieron 20 | i | 20 | devolucion | efectivo |
| vendí mi libro 40 | i | 40 | otros | efectivo |
| 8 lucas | g | 8 | otros | efectivo |
| menu | g | null | comida | efectivo |
| regalo cumple 25 | g | 25 | compras | efectivo |

| Comercio crudo | Llave esperada | k |
|---|---|---|
| TAMBO+ SAN ISIDRO | TAMBO | comida |
| PLAZA VEA | PLAZA VEA | comida |
| OXXO AV AREQUIPA 1234 | OXXO | comida |
| IZI*BODEGA DOÑA ROSA | BODEGA DONA ROSA | comida |
| TOTTUS | TOTTUS | comida |
| BEMBOS | BEMBOS | comida |
| KFC JOCKEY PLAZA | KFC JOCKEY PLAZA | comida |
| RAPPI*PERU | RAPPI | comida |
| INKAFARMA 245 | INKAFARMA | salud |
| MIFARMA | MIFARMA | salud |
| CINEPLANET SALAVERRY | CINEPLANET SALAVERRY | salidas |
| NETFLIX.COM | NETFLIX COM | salidas |
| STEAM PURCHASE | STEAM PURCHASE | salidas |
| UBER *TRIP | UBER TRIP | pasajes |
| DIDI | DIDI | pasajes |
| MOVISTAR RECARGA | MOVISTAR RECARGA | celular |
| CLARO PERU | CLARO | celular |
| SAGA FALABELLA | SAGA FALABELLA | compras |
| PROMART | PROMART | compras |
| LIBRERIA CRISOL | LIBRERIA CRISOL | universidad |

Notas sobre el set:

- Los casos ambiguos (Tambo y Plaza Vea como comida o compras; "regalo cumple" como compras o salidas) se deciden **una vez** con el usuario y quedan fijos en el set.
- "le di 10 a mi hermano" sirve para comprobar `personas`.

Sigue en [05b-como-correr-y-metas](05b-como-correr-y-metas.md).
