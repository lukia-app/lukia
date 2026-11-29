# Servidor · 11 · Riesgos, preguntas y lo que necesita login

> Parte del [diagnóstico del backend](../README.md). Fuente: investigación del 29-nov-2026. Etiquetas: **VERIFICADO** (fuente oficial leída ese día), **NO VERIFICADO** (blog, foro o terceros), **INFERIDO** (cálculo o criterio propio).

---

## Riesgos

1. **SQLx 0.9 es nueva** (mayo de 2026; 0.9.1 del 17-nov). Hay menos ejemplos que para la 0.8, y la 0.9 rompe compatibilidad (`SqlSafeStr`, *features* de TLS). Los tutoriales viejos dan errores de compilación. Mitigación: fijar `0.9.1` y usar la documentación de docs.rs/sqlx/0.9.1.
2. **axum 0.9 en camino.** El CHANGELOG ya lista cambios que rompen compatibilidad. Si sale durante el proyecto, **no** hay que actualizar a mitad de las sesiones 0–8.
3. **MSRV 1.94:** cualquier compañero con un Rust viejo no compila. Mitigación: `rust-version = "1.94"` en `Cargo.toml` y `rustup update`.
4. **Fricción con `.sqlx`:** olvidar `cargo sqlx prepare` deja el CI en rojo. Es lo buscado, pero hay que explicarlo en el README del servidor.
5. **Pooler de Neon:** si alguien usa `SET`, `LISTEN` o migra por el pooler, aparecen fallos raros. Mitigación: las dos URLs y el ADR.
6. **`aud` equivocado:** si se configura el client ID de Android en lugar del Web Client ID, todos los logins dan 401. Mitigación: una prueba con GoogleFalso y otra manual al configurar el OAuth (sesión 3).
7. **Relojes de los celulares:** el recorte a `now() + 5 min` evita lo peor, pero un celular **atrasado** hace que sus ediciones pierdan contra otras más viejas. Es aceptable con un solo celular por usuario (INFERIDO).
8. **aws-lc-rs en la compilación** necesita un compilador de C, que ya viene en la imagen oficial de Rust y en cargo-chef. En otras imágenes puede faltar (INFERIDO; sin probar).
9. **Desconocido:** cómo trata Cloud Logging el campo `level` del JSON de tracing (puede que no lo lea como severidad). No bloquea nada.

## Preguntas abiertas

1. ¿Se usará **nonce** en el login con Google? Recomiendo que no en la v2. Si se usa, hay que guardar los nonces emitidos.
2. ¿**Un celular o varios** por usuario a la vez? Cambia cuánto importa el desfase de reloj (punto 6.5).
3. ¿Qué **proveedor de respaldo** de IA y si ambos exponen la API compatible con OpenAI? Lo decide la investigación de IA. La estructura (`cliente_openai.rs` + `respaldo.rs`) sirve para los dos casos si la respuesta es sí (INFERIDO).
4. ¿Caducidad de las sesiones (180 días renovables) y `POST /auth/salir`? Son agregados al mapa y requieren el visto bueno del usuario.
5. ¿Las migraciones van **al arrancar** (lo recomendado, simple) o como paso aparte del despliegue? Depende del hosting elegido en la sesión 8.
6. ¿Valor exacto del límite diario de IA (se proponen 30 llamadas, con `/categorizar` costando 1 por lote)?

## Necesita login

- **Google Cloud Console → Google Auth Platform → Clients:** el **Web Client ID**, que va en `GOOGLE_CLIENT_IDS`. https://console.cloud.google.com/auth/clients
- **Neon Console → Connect:** las dos cadenas de conexión (con y sin `-pooler`) y la región del proyecto, para ponerlo cerca del servidor. https://console.neon.tech/
- **Cloud Run / Koyeb:** dónde se cargan las variables secretas y el tiempo máximo por petición. Va con la sesión 8.
