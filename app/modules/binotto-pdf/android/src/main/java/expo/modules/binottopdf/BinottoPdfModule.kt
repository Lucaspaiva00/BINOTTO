package expo.modules.binottopdf

import android.content.ContentValues
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.media.MediaScannerConnection
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.ParcelFileDescriptor
import android.provider.MediaStore
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

class BinottoPdfModule : Module() {
  private fun cached(uri: String): File {
    val root = requireNotNull(appContext.reactContext).cacheDir.canonicalFile
    val file = File(requireNotNull(Uri.parse(uri).path)).canonicalFile
    require(file.parentFile == root && file.name.startsWith("pericia-") && file.isFile)
    return file
  }

  override fun definition() = ModuleDefinition {
    Name("BinottoPdf")
    AsyncFunction("pages") { uri: String ->
      val file = cached(uri)
      val pages = mutableListOf<String>()
      PdfRenderer(ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)).use { pdf ->
        for (i in 0 until pdf.pageCount) {
          pdf.openPage(i).use { page ->
            val scale = 2048.0 / maxOf(page.width, page.height)
            val bmp = Bitmap.createBitmap((page.width * scale).toInt(), (page.height * scale).toInt(), Bitmap.Config.ARGB_8888)
            try {
              bmp.eraseColor(Color.WHITE)
              page.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
              val output = File(file.parentFile, file.nameWithoutExtension + "-" + (i+1) + ".png")
              output.outputStream().use { check(bmp.compress(Bitmap.CompressFormat.PNG, 100, it)) }
              pages.add(Uri.fromFile(output).toString())
            } finally { bmp.recycle() }
          }
        }
      }
      pages.toList()
    }
    AsyncFunction("save") { uris: List<String>, photos: Boolean ->
      val context = requireNotNull(appContext.reactContext)
      val folder = if (photos) Environment.DIRECTORY_PICTURES else Environment.DIRECTORY_DOWNLOADS
      val mime = if (photos) "image/png" else "application/pdf"
      for (uri in uris) {
        val file = cached(uri)
        if (Build.VERSION.SDK_INT >= 29) {
          val resolver = context.contentResolver
          val collection = if (photos) MediaStore.Images.Media.EXTERNAL_CONTENT_URI else MediaStore.Downloads.EXTERNAL_CONTENT_URI
          val values = ContentValues().apply {
            put(MediaStore.MediaColumns.DISPLAY_NAME, file.name)
            put(MediaStore.MediaColumns.MIME_TYPE, mime)
            put(MediaStore.MediaColumns.RELATIVE_PATH, folder + "/Binotto")
            put(MediaStore.MediaColumns.IS_PENDING, 1)
          }
          val destination = requireNotNull(resolver.insert(collection, values))
          try {
            requireNotNull(resolver.openOutputStream(destination)).use { out -> file.inputStream().use { it.copyTo(out) } }
            values.clear()
            values.put(MediaStore.MediaColumns.IS_PENDING, 0)
            check(resolver.update(destination, values, null, null) == 1)
          } catch (e: Exception) {
            resolver.delete(destination, null, null)
            throw e
          }
        } else {
          val dir = File(Environment.getExternalStoragePublicDirectory(folder), "Binotto")
          dir.mkdirs()
          val dest = File(dir, file.name)
          file.copyTo(dest, overwrite = true)
          MediaScannerConnection.scanFile(context, arrayOf(dest.absolutePath), arrayOf(mime), null)
        }
      }
      true
    }
  }
}
