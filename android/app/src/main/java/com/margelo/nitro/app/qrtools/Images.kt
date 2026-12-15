package com.margelo.nitro.app.qrtools

import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.os.Build
import android.provider.MediaStore.Images.Media
import androidx.core.content.FileProvider
import androidx.work.*
import java.io.File
import java.util.UUID
import java.util.concurrent.TimeUnit

internal object Images {
  fun file(context: Context) = File(context.cacheDir, "qrnow").apply { mkdirs() }
    .resolve("${UUID.randomUUID()}.png")
  fun uri(context: Context, file: File) =
    FileProvider.getUriForFile(context, context.packageName + ".images", file)

  fun share(context: Context, bytes: ByteArray): Intent {
    val file = file(context)
    val request = OneTimeWorkRequestBuilder<ClearSharedImage>()
      .setInputData(workDataOf("file" to file.name)).setInitialDelay(1, TimeUnit.HOURS).build()
    WorkManager.getInstance(context).enqueue(request).result.get(10, TimeUnit.SECONDS)
    file.writeBytes(bytes)
    return Intent.createChooser(Intent(Intent.ACTION_SEND).apply {
      type = "image/png"
      putExtra(Intent.EXTRA_STREAM, uri(context, file))
      addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    }, null)
  }

  // Explicit exports never enter the temporary handoff ledger.
  fun save(context: Context, bytes: ByteArray): Boolean {
    if (Build.VERSION.SDK_INT < 29) return false
    val resolver = context.contentResolver
    val uri = requireNotNull(resolver.insert(Media.EXTERNAL_CONTENT_URI, ContentValues().apply {
      put(Media.DISPLAY_NAME, "QR-${UUID.randomUUID()}.png")
      put(Media.RELATIVE_PATH, "Pictures/QRNow/Saved/")
      put(Media.MIME_TYPE, "image/png")
      put(Media.IS_PENDING, 1)
    }))
    try {
      requireNotNull(resolver.openOutputStream(uri)).use { it.write(bytes) }
      check(resolver.update(uri, ContentValues().apply { put(Media.IS_PENDING, 0) }, null, null) == 1)
      return true
    } catch (_: Exception) {
      resolver.delete(uri, null, null)
      return false
    }
  }
}

// Queued WorkManager jobs retain this name across app upgrades.
@androidx.annotation.Keep
class ClearSharedImage(context: Context, params: WorkerParameters) : Worker(context, params) {
  override fun doWork(): Result {
    val name = inputData.getString("file") ?: return Result.failure()
    if (!Regex("[0-9a-f-]{36}\\.png").matches(name)) return Result.failure()
    val file = File(applicationContext.cacheDir, "qrnow/$name")
    return if (!file.exists() || file.delete()) Result.success() else Result.retry()
  }
}
