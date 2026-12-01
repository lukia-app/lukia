# Seguridad · 02 · Proteger los datos de los usuarios

> Parte de [seguridad](README.md). Cubre los atacantes A3, A5 y A6. Complementa a [play/privacidad-y-play.md](../play/privacidad-y-play.md).

## 1. Guardar lo mínimo

- **No se guardan nombres de personas.** El DTO de `/sync` no tiene ese campo, y `deny_unknown_fields` rechaza lo que sobre.
- **La huella viaja como SHA-256 en hexadecimal** ([ADR 0009](../adr/0009-huella-hash-sin-indice-unico.md)), nunca con el texto del aviso.
- **Del saldo solo viaja el número** ([ADR 0011](../adr/0011-saldos-en-sync.md)). La captura no sale del celular.
- **El correo solo se usa para el borrado manual** ([play/borrar-cuenta.md](../play/borrar-cuenta.md)). La identidad es el `sub` de Google.
- **La nota es libre**, de hasta 60 caracteres, y el usuario podría escribir un nombre en ella. La app avisa con un texto de ayuda: "No pongas nombres".

## 2. Entrar y mantener la sesión

- **El `id_token` de Google se verifica entero:**
  - la firma, con los JWK de Google y su `Cache-Control`;
  - el `aud`, que debe ser el Web Client ID;
  - el `iss`, el `exp` y `email_verified = true`.

  Fuente: [servidor/00](../servidor/00-versiones-y-fuentes.md).
- **El token de sesión:**
  - Son 32 bytes de `getrandom`, en base64url.
  - La base guarda **solo su SHA-256**. Si se filtra la base, los tokens no sirven.
- **La caducidad** se propone en 90 días, renovables con el uso (`usado_en`).
  - Se agrega `POST /auth/salir`, que borra la sesión.
  - `DELETE /cuenta` borra todas las sesiones por CASCADE.
  - La tabla `sesiones` del mapa gana `usado_en` y `expira_en` (migración 0001).
- **En el celular,** el token va en `expo-secure-store`, que usa el Keystore de Android. Nunca va en SQLite ni en AsyncStorage.
- **Nada de tokens en la URL ni en los logs.**

## 3. Cada quien ve solo lo suyo

- **El `usuario_id` sale del token, nunca del cuerpo ni de la URL.** Todas las consultas llevan `WHERE usuario_id = $1`.
- **`/sync` protege las filas ajenas:**
  - Con `RETURNING id`, el UPSERT sabe qué filas tocó.
  - Un uuid de otro usuario va a `rechazados` con el motivo `id_ajeno` ([revisión C15](../revision-del-constructor.md)).
  - Ningún mensaje dice a quién pertenece ese uuid.
- **Prueba obligatoria:** el usuario B manda el uuid de un movimiento de A. El movimiento de A no cambia, B recibe `id_ajeno`, y la siguiente respuesta de B no trae nada de A. Vale igual para los `saldos`.

## 4. Validar todo lo que entra

| Campo | Regla |
|---|---|
| `centimos` (movimiento) | Entre 1 y 10 000 000 |
| `centimos` (saldo) | Entre 0 y 10 000 000 |
| `fecha` | Entre 2020 y mañana |
| `actualizado_en` | Recortado a `now() + 5 min` |
| `tipo`, `metodo`, `origen` y `categoria` | Del enum; la categoría debe coincidir con el tipo |
| `comercio` y `nota` | 60 caracteres como máximo, sin caracteres de control |
| `huella` | 64 caracteres hexadecimales |
| Cuerpo del pedido | 64 KiB en general y 512 KiB en `/sync` |

- **Los errores del servidor son genéricos** (`{"error":"pedido_invalido"}`). Nunca devuelven SQL, rutas ni trazas.

## 5. En tránsito y en reposo

- **En tránsito, solo HTTPS.** Cloud Run lo da, y Android bloquea el tráfico sin cifrar por defecto. Hay que dejar `usesCleartextTraffic` en `false`.
- **Hacia Postgres, TLS con `sslmode=verify-full`.** `require` no basta, porque no comprueba el certificado.
- **En reposo**, el proveedor cifra el disco (Neon, Supabase o GCP). Lo que no cubre es quien tiene la clave de la base: eso está en [03](03-secretos-y-equipo.md).
- **Dos roles en Postgres:**
  - El dueño hace las migraciones con `DATABASE_URL_DIRECTA` y solo se usa en el despliegue.
  - `lukia_app` usa `DATABASE_URL` y solo tiene `SELECT, INSERT, UPDATE, DELETE` sobre las tablas. Sin `CREATE`, `DROP` ni `TRUNCATE`.
- **El celular:**
  - El SQLite local no va cifrado. Está en el espacio privado de la app y con `allowBackup=false`, que ya está configurado.
  - Cifrarlo con SQLCipher queda para la v3. Se dice en la política.

## 6. Copias y logs

- **Copia con `pg_dump`:** semanal, cifrada con `age` antes de salir de la máquina y guardada en un lugar privado, nunca en el repo. Se borra a los 30 días.
- **Los logs no guardan** correos, tokens, frases, comercios ni montos. Guardan la ruta, el estado, la latencia, el proveedor, los tokens y un id de petición ([servidor/08](../servidor/08-observabilidad.md)).
- **Retención de logs:** Cloud Logging guarda 30 días por defecto (NO VERIFICADO en este documento). Hay que declararlo en la política.
