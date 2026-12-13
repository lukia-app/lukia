package expo.modules.lukiaconstancias

import android.app.StatusBarManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.drawable.Icon
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.Build
import android.view.WindowInsetsController
import android.view.inspector.WindowInspector
import androidx.core.content.pm.ShortcutInfoCompat
import androidx.core.content.pm.ShortcutManagerCompat
import androidx.core.graphics.drawable.IconCompat
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// La misma categoría que el share-target de res/xml/lukia_compartir.xml
private const val CATEGORIA = "com.lukiapp.finanzas.ANOTAR"
// Lado mayor de la página de un PDF al pasarla a imagen: suficiente para leer letra chica sin gastar memoria
private const val LADO_PDF = 2000

private fun esPdf(context: Context, uri: Uri): Boolean =
  context.contentResolver.openInputStream(uri)?.use { entrada ->
    val inicio = ByteArray(4)
    entrada.read(inicio) == 4 && String(inicio, Charsets.US_ASCII) == "%PDF"
  } ?: false

/** La primera página de un PDF como imagen, con fondo blanco (el PDF no trae fondo). */
private fun primeraPagina(context: Context, uri: Uri): Bitmap {
  val archivo = context.contentResolver.openFileDescriptor(uri, "r") ?: throw IllegalArgumentException("No se pudo abrir el PDF")
  PdfRenderer(archivo).use { pdf ->
    pdf.openPage(0).use { pagina ->
      val escala = LADO_PDF.toFloat() / maxOf(pagina.width, pagina.height)
      val imagen = Bitmap.createBitmap((pagina.width * escala).toInt(), (pagina.height * escala).toInt(), Bitmap.Config.ARGB_8888)
      imagen.eraseColor(Color.WHITE)
      pagina.render(imagen, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
      return imagen
    }
  }
}

class LukiaConstanciasModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("LukiaConstancias")

    // Devuelve cada línea con su lugar en la imagen: quién va al lado de quién lo decide src/constancias.ts.
    // Sirve con fotos y con PDF (muchos bancos comparten la constancia así): del PDF se lee la primera página.
    AsyncFunction("leerTexto") { uri: String, promise: Promise ->
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      val origen = Uri.parse(uri)
      val imagen = if (esPdf(context, origen)) InputImage.fromBitmap(primeraPagina(context, origen), 0) else InputImage.fromFilePath(context, origen)
      val lector = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
      lector.process(imagen)
        .addOnSuccessListener { resultado ->
          promise.resolve(
            resultado.textBlocks.flatMap { it.lines }.mapNotNull { linea ->
              linea.boundingBox?.let {
                mapOf("texto" to linea.text, "x" to it.left, "y" to it.top, "alto" to it.height())
              }
            },
          )
        }
        .addOnFailureListener { promise.reject("ERR_LEER_TEXTO", it.message, it) }
        .addOnCompleteListener { lector.close() }
    }

    // "Anotar en LukIA" en la fila de arriba de Compartir (Android 10+). Cada vez que se usa, Android lo sube más.
    // Al mantener apretado el ícono de LukIA abre "Anotar efectivo".
    Function("publicarAtajo") {
      val context = appContext.reactContext ?: return@Function null
      val atajo = ShortcutInfoCompat.Builder(context, "anotar")
        .setShortLabel("Anotar en LukIA")
        .setIcon(IconCompat.createWithResource(context, context.applicationInfo.icon))
        .setIntent(abrirAnotar(context))
        .setLongLived(true)
        .setCategories(setOf(CATEGORIA))
        .build()
      ShortcutManagerCompat.pushDynamicShortcut(context, atajo)
    }

    // Desde Android 13 se puede ofrecer el mosaico; antes solo lo agrega el usuario, editando los ajustes rápidos.
    Constant("puedeOfrecerMosaico") { Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU }

    // Android pregunta con su propio cuadro. true si quedó puesto (o ya estaba).
    AsyncFunction("ofrecerMosaico") { promise: Promise ->
      val activity = appContext.throwingActivity
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return@AsyncFunction promise.resolve(false)
      activity.getSystemService(StatusBarManager::class.java).requestAddTileService(
        ComponentName(activity, MosaicoAnotar::class.java),
        activity.getString(R.string.mosaico_anotar),
        Icon.createWithResource(activity, R.drawable.ic_anotar_gasto),
        activity.mainExecutor,
      ) { resultado ->
        promise.resolve(
          resultado == StatusBarManager.TILE_ADD_REQUEST_RESULT_TILE_ADDED ||
            resultado == StatusBarManager.TILE_ADD_REQUEST_RESULT_TILE_ALREADY_ADDED,
        )
      }
    }.runOnQueue(Queues.MAIN)

    // Los botones de Android (atrás, inicio, recientes) del color del tema de LukIA. React Native los pinta una sola
    // vez, con el modo del celular: en modo noche y con LukIA clara quedaban blancos sobre una franja gris.
    // Va en todas las ventanas porque cada hoja (Modal) es una ventana aparte.
    // shortcut: solo Android 11+; en los anteriores la franja sigue gris, pero se lee.
    AsyncFunction("pintarBotonesDeAndroid") { claro: Boolean ->
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        val marca = WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
        WindowInspector.getGlobalWindowViews().forEach {
          it.windowInsetsController?.setSystemBarsAppearance(if (claro) marca else 0, marca)
        }
      }
    }.runOnQueue(Queues.MAIN)
  }
}
