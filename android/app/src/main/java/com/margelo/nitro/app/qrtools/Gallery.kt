package com.margelo.nitro.app.qrtools

import android.content.ContentValues
import android.content.Context
import android.net.Uri
import android.provider.MediaStore
import android.provider.MediaStore.Images.Media
import androidx.work.*
import java.util.UUID
import java.util.concurrent.TimeUnit

// One outstanding copy. The picker never passes a URI to this class.
internal object Gallery {
  private const val folder = "Pictures/QRNow/"
  private const val delay = 5 * 60_000L
  private fun ledger(context: Context) = context.getSharedPreferences("handoff", Context.MODE_PRIVATE)

  @Synchronized fun publish(context: Context, bytes: ByteArray): String {
    val prefs = ledger(context)
    if (prefs.contains("uri")) {
      if (!expire(context)) return "pending"
    }
    val resolver = context.contentResolver
    val name = "QRNow-${UUID.randomUUID()}.png"
    val values = ContentValues().apply {
      put(Media.DISPLAY_NAME, name)
      put(Media.RELATIVE_PATH, folder)
      put(Media.MIME_TYPE, "image/png")
      put(Media.IS_PENDING, 1)
    }
    // Pending rows stay private and expire in MediaStore if killed before commit.
    val uri = requireNotNull(resolver.insert(Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), values))
    try {
      check(prefs.edit().putString("uri", uri.toString()).putString("name", name)
        .putLong("deadline", System.currentTimeMillis() + delay).commit())
      val request = OneTimeWorkRequestBuilder<RemoveCopyWorker>()
        .setInitialDelay(delay, TimeUnit.MILLISECONDS).build()
      WorkManager.getInstance(context).enqueue(request).result.get(15, TimeUnit.SECONDS)
      requireNotNull(resolver.openOutputStream(uri)).use { it.write(bytes) }
      check(resolver.openInputStream(uri)?.use { it.readBytes().contentEquals(bytes) } == true)
      val publish = ContentValues().apply { put(Media.IS_PENDING, 0) }
      check(resolver.update(uri, publish, null, null) == 1)
      check(identity(context, uri, name) == 0)
      return "ready"
    } catch (_: Exception) {
      return if (remove(context)) "storage" else "cleanup"
    }
  }

  // Null means absent. Never substitute a path, most recent photo or search result.
  private fun identity(context: Context, uri: Uri, name: String): Int? {
    val columns = arrayOf(Media.DISPLAY_NAME, Media.RELATIVE_PATH, Media.OWNER_PACKAGE_NAME, Media.IS_PENDING)
    return requireNotNull(context.contentResolver.query(uri, columns, null, null, null)).use {
      if (!it.moveToFirst()) null else {
        check(it.getString(0) == name && it.getString(1) == folder && it.getString(2) == context.packageName)
        it.getInt(3)
      }
    }
  }

  @Synchronized fun expire(context: Context): Boolean {
    val prefs = ledger(context)
    return !prefs.contains("uri") || (System.currentTimeMillis() >= prefs.getLong("deadline", 0) && remove(context))
  }

  @Synchronized fun remove(context: Context): Boolean {
    val prefs = ledger(context)
    val uri = Uri.parse(prefs.getString("uri", null) ?: return true)
    val name = prefs.getString("name", null) ?: return false
    return try {
      if (identity(context, uri, name) != null) {
        val where = "${Media.DISPLAY_NAME}=? AND ${Media.RELATIVE_PATH}=? AND ${Media.OWNER_PACKAGE_NAME}=?"
        check(context.contentResolver.delete(uri, where, arrayOf(name, folder, context.packageName)) == 1)
      }
      prefs.edit().clear().commit()
    } catch (_: Exception) { false }
  }
}

// Queued WorkManager jobs retain this name across app upgrades.
@androidx.annotation.Keep
class RemoveCopyWorker(context: Context, params: WorkerParameters) : Worker(context, params) {
  override fun doWork() = if (Gallery.expire(applicationContext)) Result.success() else Result.retry()
}
