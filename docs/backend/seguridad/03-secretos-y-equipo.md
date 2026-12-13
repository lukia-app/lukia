# Seguridad · 03 · Secretos y datos del equipo

> Parte de [seguridad](README.md). Cubre los atacantes A7 y A8. **El repo `lukia-app/lukia` es público** (comprobado el 29-nov-2026 con `gh api`). Todo lo que entre a git, incluso en una rama o en un commit que después se borra, se puede leer y copiar.

## 1. Qué nunca entra a git

| Cosa | Dónde vive | Estado |
|---|---|---|
| `app/lukia-upload.jks` y `app/credentials.json` | La máquina de quien firma, más un respaldo privado | Ya los ignora `app/.gitignore` (comprobado con `git check-ignore`) |
| Claves de Z.ai, Cloudflare y DeepSeek | En local, `server/.env` de cada desarrollador (ya ignorado por el `.gitignore` de la raíz). GitHub Secrets para el CI y Secret Manager o variables secretas para producción | DeepSeek local: listo el 13-dic-2026. CI y producción: pendiente (sesión 5) |
| `DATABASE_URL` y `DATABASE_URL_DIRECTA` | Igual que las claves de IA. En local, `.env`, que ya está ignorado | Pendiente (sesión 3) |
| La cuenta de servicio de Play Integrity | Secret Manager | Pendiente (sesión 8) |
| Copias de la base | Un lugar privado y cifrado | Ver [02](02-datos-de-usuarios.md) |

- **Una clave por entorno:** local (o IA falsa), CI (IA falsa, sin claves reales) y producción. Si se filtra una, se rota solo esa.
- **Si una clave llega a git**, se rota de inmediato en el panel del proveedor. Borrar el commit no basta, porque ya pudo copiarse.
- **Activar la protección de push y el escaneo de secretos de GitHub** en el repo: Settings → Code security. Que sea gratis para repos públicos está NO VERIFICADO aquí; hay que confirmarlo en Settings.
- **`.env.example`** lleva solo los nombres de las variables, nunca los valores.
- **Una clave por desarrollador.** Cada persona del equipo tiene su propia clave de DeepSeek, creada en https://platform.deepseek.com/api_keys con su nombre. Todas gastan el mismo saldo, pero si se filtra una se borra solo esa, sin cortar a los demás.
- **Cómo preparar la clave en local:**
  1. `cp server/.env.example server/.env` y `chmod 600 server/.env`.
  2. Abrir `server/.env` con un editor y pegar la clave en `DEEPSEEK_API_KEY=`. No usar `echo sk-... > .env`: la clave quedaría en el historial de la terminal.
  3. Comprobar sin mostrar la clave: `git check-ignore -v server/.env` debe nombrar `.gitignore`, y `git status --short` no debe listar `server/.env`.
- **Cómo pasar una clave nueva:** por un canal que se borre solo (mensaje temporal o un enlace de un solo uso). Nunca por un issue, un PR, un commit ni un chat que guarde el historial.

## 2. Los datos personales del equipo

- **Los commits muestran el correo del autor.** En un repo público queda a la vista y en el historial para siempre. Cada integrante configura el correo `noreply` de GitHub:
  1. En GitHub, Settings → Emails → "Keep my email address private".
  2. En la terminal:

     ```bash
     git config --global user.email "<id>+<usuario>@users.noreply.github.com"
     ```
- **Hacia afuera, solo el correo del proyecto** (`lukia0088@gmail.com`): en Play, en la política y en la página de borrado. Nunca correos personales ni teléfonos.
- **La tarjeta de Google Cloud:** a nombre de quien acepte, con una alerta de presupuesto de 1 USD. El techo real es `--max-instances` ([01](01-abuso-de-ia.md)). Solo esa persona y un respaldo tienen el rol de facturación.
- **Las capturas de notificaciones para la sesión 6** se guardan fuera del repo, con los nombres y números tapados. Al repo solo entran como texto inventado en las pruebas.

## 3. Cuentas y permisos

- **2FA obligatorio** en la organización de GitHub y en Google (Play Console, Cloud y el correo del proyecto).
- **Mínimo privilegio:**
  - Los colaboradores tienen *write*, no *admin*.
  - `main` y `dev` ya están protegidas.
  - En producción, solo 2 personas tienen acceso a la base y a Secret Manager.
- **El CI no tiene claves reales de IA ni de base:** usa la IA falsa y Postgres en un servicio del propio CI. Así un PR desde un fork no puede robar secretos.
- **Si alguien deja el equipo,** se le quitan los accesos y se rotan las claves que pudo ver.

## 4. Dependencias

- **`Cargo.lock` en git** y `cargo build --locked` en el CI y en el Dockerfile.
- **`cargo deny check`** en el CI revisa los avisos de RustSec, las licencias y las fuentes de los crates. Hay que instalarlo en el CI con `taiki-e/install-action` (pendiente de aprobar).
- **Dependabot o Renovate** cada semana para Cargo y npm. Los PR pasan por el CI como cualquier otro.
- **Ningún crate nuevo sin revisarlo:** su mantenimiento, sus descargas y su `unsafe`.

## 5. Si pasa algo

1. **Clave filtrada:** se rota, se revisa su uso en el panel del proveedor y se anota en `docs/incidentes.md`, sin la clave.
2. **Datos de usuarios expuestos:**
   - Se corta el acceso: se rota `DATABASE_URL` y se borran todas las sesiones.
   - Se avisa a los afectados por correo.
   - Se evalúa con la facultad el aviso a la ANPD (Ley 29733).
3. **Abuso de la IA:**
   - Se baja el tope global por variable de entorno, sin desplegar.
   - Si hace falta, se apaga la ruta con `IA_ACTIVA=false`.
