package expo.modules.lukiaconstancias

import android.annotation.SuppressLint
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService

/** Abre "Anotar efectivo". Lo usan el atajo del ícono y el mosaico. */
fun abrirAnotar(context: Context): Intent =
  Intent(Intent.ACTION_VIEW, Uri.parse("lukia://anotar-efectivo")).setPackage(context.packageName)

/** "Anotar gasto" en los ajustes rápidos: se baja la cortina y se anota, sin buscar la app. */
class MosaicoAnotar : TileService() {
  override fun onStartListening() {
    // sin esto el mosaico puede quedar como "no disponible"
    qsTile?.apply { state = Tile.STATE_INACTIVE; updateTile() }
  }

  // con el celular bloqueado, primero se pide el bloqueo: LukIA muestra plata
  override fun onClick() = if (isLocked) unlockAndRun(::abrir) else abrir()

  @SuppressLint("StartActivityAndCollapseDeprecated")
  private fun abrir() {
    val intent = abrirAnotar(this).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      startActivityAndCollapse(PendingIntent.getActivity(this, 0, intent, PendingIntent.FLAG_IMMUTABLE))
    } else {
      @Suppress("DEPRECATION")
      startActivityAndCollapse(intent)
    }
  }
}
