package expo.modules.lukiaconstancias

import android.net.Uri
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class LukiaConstanciasModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("LukiaConstancias")

    // Devuelve cada línea con su lugar en la imagen: quién va al lado de quién lo decide src/constancias.ts
    AsyncFunction("leerTexto") { uri: String, promise: Promise ->
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      val imagen = InputImage.fromFilePath(context, Uri.parse(uri))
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
  }
}
