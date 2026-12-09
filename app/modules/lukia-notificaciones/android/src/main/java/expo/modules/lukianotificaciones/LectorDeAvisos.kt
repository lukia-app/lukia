package expo.modules.lukianotificaciones

import android.app.Notification
import android.content.Context
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import org.json.JSONObject
import java.io.File

/** Android le pasa cada aviso; solo se guardan los de las apps activadas. */
class LectorDeAvisos : NotificationListenerService() {
  override fun onNotificationPosted(sbn: StatusBarNotification) = Cola.agregar(this, sbn)

  // Al reconectarse revisa los avisos que siguen en la barra; los repetidos se descartan en JS por su huella
  override fun onListenerConnected() {
    activeNotifications?.forEach { Cola.agregar(this, it) }
  }
}

object Cola {
  private const val PREFS = "lukia_avisos"
  private const val ARCHIVO = "avisos.jsonl"
  private val CODIGO = Regex("""(c[oó]digo|clave|otp|token|contrase[nñ]a|verificaci[oó]n)""", RegexOption.IGNORE_CASE)
  private val DIGITOS = Regex("""\b\d{4,8}\b""")

  fun prefs(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  fun esCodigo(texto: String) = CODIGO.containsMatchIn(texto) && DIGITOS.containsMatchIn(texto)

  @Synchronized
  fun agregar(ctx: Context, sbn: StatusBarNotification) {
    // Lo primero es el nombre de la app: si no está activada, el texto ni se mira
    val apps = prefs(ctx).getStringSet("apps", emptySet()) ?: emptySet()
    if (sbn.packageName !in apps) return
    val n = sbn.notification
    if (n.flags and Notification.FLAG_GROUP_SUMMARY != 0) return
    val extras = n.extras
    val titulo = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString() ?: ""
    val texto = (extras.getCharSequence(Notification.EXTRA_BIG_TEXT) ?: extras.getCharSequence(Notification.EXTRA_TEXT))
      ?.toString() ?: ""
    if (texto.isBlank() || esCodigo("$titulo $texto")) return
    val linea = JSONObject()
      .put("app", sbn.packageName)
      .put("titulo", titulo)
      .put("texto", texto)
      .put("hora", sbn.postTime)
    File(ctx.filesDir, ARCHIVO).appendText(linea.toString() + "\n")
    prefs(ctx).edit().putLong("ultimo", System.currentTimeMillis()).apply()
  }

  /** Devuelve los avisos guardados y vacía la cola. */
  @Synchronized
  fun vaciar(ctx: Context): List<String> {
    val archivo = File(ctx.filesDir, ARCHIVO)
    if (!archivo.exists()) return emptyList()
    val lineas = archivo.readLines().filter { it.isNotBlank() }
    archivo.delete()
    return lineas
  }
}
