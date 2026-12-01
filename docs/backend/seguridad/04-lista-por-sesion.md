# Seguridad · 04 · Lista por sesión del mapa

> Parte de [seguridad](README.md). Una sesión no se cierra si falta algún punto de su lista o la prueba que lo cubre.

## Sesión 3 · Servidor base, login y borrado

- [ ] Verificar el `id_token` entero: firma, `aud` igual al Web Client ID, `iss`, `exp` y `email_verified`. Con pruebas para un token vencido, un `aud` ajeno y una firma falsa (todas dan 401).
- [ ] Token de sesión de 32 bytes aleatorios; en la base, solo su SHA-256. Con `expira_en` y `usado_en`, y `POST /auth/salir`.
- [ ] `DELETE /cuenta` borra todo por CASCADE. La prueba cuenta 0 filas del usuario en cada tabla.
- [ ] Rol `lukia_app` sin permisos de DDL y `sslmode=verify-full`.
- [ ] `ApiError` responde mensajes genéricos. Clippy con `unwrap_used` y `expect_used` en `deny`.
- [ ] `.env.example` sin valores. Secretos en `SecretString`, que no aparecen en `Debug` ni en los logs.
- [ ] `cargo deny check` en el CI y `cargo build --locked`.
- [ ] Protección de push y 2FA activados. Correos `noreply` configurados en el equipo.

## Sesión 4 · `/sync` (movimientos y saldos)

- [ ] El `usuario_id` sale solo del token.
- [ ] Prueba de `id_ajeno` con movimientos y con saldos.
- [ ] Deduplicación por id en Rust. Un lote con un uuid repetido no falla.
- [ ] La tabla de validación de [02](02-datos-de-usuarios.md) aplicada, con una prueba por regla.
- [ ] `deny_unknown_fields`. Un campo `nombre` de más se rechaza.
- [ ] Huella de 64 caracteres hexadecimales, o `huella_invalida`.
- [ ] Topes de 500 elementos y 512 KiB. Con 501 responde 422.

## Sesión 5 · IA

- [ ] `/ia/*` responde 401 sin token.
- [ ] Cupo por cuenta y tope global, en la misma transacción. La cuota se devuelve con el `dia` de la reserva.
- [ ] Topes de entrada y `max_tokens`.
- [ ] La salida de la IA se valida con un esquema cerrado. Una IA falsa "maliciosa" no guarda nada.
- [ ] El prompt de sistema es fijo y el texto del usuario va solo en el mensaje `user`.
- [ ] Timeout total de 18 s dentro del handler.
- [ ] Ningún log guarda la frase, el comercio ni el monto. Lo comprueba una prueba que captura los logs.
- [ ] Claves de IA solo en los secretos de producción. El CI usa `IaFalsa`.

## Sesión 6 · Lectura de notificaciones (app)

- [ ] El nombre de la persona nunca sale del celular, y una prueba del lector lo comprueba.
- [ ] La huella es un SHA-256 calculado en el celular.
- [ ] Las capturas reales quedan fuera del repo. Las pruebas usan textos inventados.

## Sesión 7 · Resumen y saldo

- [ ] El OCR corre en el celular y solo viaja el número.
- [ ] `/ia/leer-saldo` queda apagado por defecto (`LEER_SALDO_IA=false`).

## Sesión 8 · Publicación

- [ ] Play Integrity en `/auth/google` con `EXIGIR_INTEGRIDAD=true` en producción, probado en la prueba cerrada.
- [ ] Cloud Run con `--max-instances`, una alerta de presupuesto y DeepSeek sin recarga automática.
- [ ] Política de privacidad, "Seguridad de los datos" y página de borrado publicadas ([play/](../play/privacidad-y-play.md)).
- [ ] Primera copia `pg_dump` cifrada y su restauración probada.
- [ ] Prueba de carga con `oha` contra el servidor de prueba, nunca contra producción ([hosting/03](../hosting/03-monitoreo-carga-y-play.md)).
