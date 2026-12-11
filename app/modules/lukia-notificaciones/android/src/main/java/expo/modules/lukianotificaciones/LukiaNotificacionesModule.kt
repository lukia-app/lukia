package expo.modules.lukianotificaciones

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class LukiaNotificacionesModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private fun abrir(intent: Intent) {
    context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
  }

  override fun definition() = ModuleDefinition {
    Name("LukiaNotificaciones")

    Function("tienePermiso") {
      val activos = Settings.Secure.getString(context.contentResolver, "enabled_notification_listeners") ?: ""
      activos.split(":").any { ComponentName.unflattenFromString(it)?.packageName == context.packageName }
    }

    Function("abrirAjustesDeAvisos") {
      // Desde Android 11 se puede abrir directo el interruptor de LukIA
      val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS).putExtra(
          Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME,
          ComponentName(context, LectorDeAvisos::class.java).flattenToString(),
        )
      } else {
        Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
      }
      try {
        abrir(intent)
      } catch (e: Exception) {
        abrir(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
      }
    }

    Function("abrirInfoDeApp") {
      abrir(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${context.packageName}")))
    }

    Function("abrirAhorroDeBateria") {
      try {
        abrir(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
      } catch (e: Exception) {
        abrir(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${context.packageName}")))
      }
    }

    Function("ponerApps") { apps: List<String> ->
      Cola.prefs(context).edit().putStringSet("apps", apps.toSet()).apply()
    }

    Function("vaciarCola") { Cola.vaciar(context) }

    Function("ultimoAviso") { Cola.prefs(context).getLong("ultimo", 0L).toDouble() }
  }
}
