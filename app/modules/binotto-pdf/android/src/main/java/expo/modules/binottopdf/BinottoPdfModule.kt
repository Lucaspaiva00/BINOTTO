package expo.modules.binottopdf

import android.content.ClipData
import android.content.Intent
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
import androidx.core.content.FileProvider
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

class BinottoPdfModule : Module() {
  private var pendingShare: Promise? = null
  private val shareRequestCode = 8525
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
    AsyncFunction("shareImages") { uris: List<String>, promise: Promise ->
      if (pendingShare != null) {
        promise.reject("SHARE", "Compartilhamento em andamento.", null)
      } else {
        try {
          val context = requireNotNull(appContext.reactContext)
          val images = uris.map { cached(it) }
          require(images.isNotEmpty() && images.all { it.extension.equals("png", ignoreCase = true) })
          val contentUris = ArrayList(images.map {
            FileProvider.getUriForFile(context, context.packageName + ".SharingFileProvider", it)
          })
          val send = Intent(Intent.ACTION_SEND_MULTIPLE).apply {
            type = "image/png"
            putParcelableArrayListExtra(Intent.EXTRA_STREAM, contentUris)
            clipData = ClipData.newUri(context.contentResolver, "Binotto", contentUris.first()).apply {
              contentUris.drop(1).forEach { addItem(ClipData.Item(it)) }
            }
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
          }
          pendingShare = promise
          appContext.throwingActivity.startActivityForResult(Intent.createChooser(send, null), shareRequestCode)
        } catch (e: Exception) {
          pendingShare = null
          promise.reject("SHARE", "Não foi possível compartilhar as imagens.", e)
        }
      }
    }
    OnActivityResult { _, (requestCode) ->
      if (requestCode == shareRequestCode) {
        pendingShare?.resolve(null)
        pendingShare = null
      }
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
