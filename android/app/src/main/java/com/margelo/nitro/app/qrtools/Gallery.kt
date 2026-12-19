package com.margelo.nitro.app.qrtools

import android.content.ContentValues
import android.content.Context
import android.net.Uri
import android.provider.MediaStore
import android.provider.MediaStore.Images.Media
import androidx.work.*
import java.util.UUID
import java.util.concurrent.TimeUnit

// One active copy. Failed deletions retain their own exact identities for retry.
internal object Gallery {
  private const val folder = "Pictures/QRNow/"
  private const val delay = 5 * 60_000L
  private fun ledger(context: Context) = context.getSharedPreferences("handoff", Context.MODE_PRIVATE)

  @Synchronized fun publish(context: Context, bytes: ByteArray): String {
    val prefs = ledger(context)
    remove(context)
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
      WorkManager.getInstance(context)
        .enqueueUniqueWork("remove_copy", ExistingWorkPolicy.REPLACE, request)
        .result.get(15, TimeUnit.SECONDS)
      requireNotNull(resolver.openOutputStream(uri)).use { it.write(bytes) }
      check(resolver.openInputStream(uri)?.use { it.readBytes().contentEquals(bytes) } == true)
      val publish = ContentValues().apply { put(Media.IS_PENDING, 0) }
      check(resolver.update(uri, publish, null, null) == 1)
      check(identity(context, uri, name) == Identity.PUBLISHED)
      return "ready"
    } catch (_: Exception) {
      return if (remove(context)) "storage" else "cleanup"
    }
  }

  private enum class Identity { ABSENT, UNRELATED, PENDING, PUBLISHED }

  private fun identity(context: Context, uri: Uri, name: String): Identity {
    val columns = arrayOf(Media.DISPLAY_NAME, Media.RELATIVE_PATH, Media.OWNER_PACKAGE_NAME, Media.IS_PENDING)
    return requireNotNull(context.contentResolver.query(uri, columns, null, null, null)).use {
      when {
        !it.moveToFirst() -> Identity.ABSENT
        it.getString(0) != name || it.getString(1) != folder ||
          it.getString(2) != context.packageName -> Identity.UNRELATED
        it.getInt(3) == 0 -> Identity.PUBLISHED
        else -> Identity.PENDING
      }
    }
  }

  @Synchronized fun expire(context: Context): Boolean {
    val prefs = ledger(context)
    return cleanup(context, includeActive = System.currentTimeMillis() >= prefs.getLong("deadline", 0))
  }

  @Synchronized fun remove(context: Context): Boolean = cleanup(context, includeActive = true)

  private fun cleanup(context: Context, includeActive: Boolean): Boolean {
    val prefs = ledger(context)
    val active = prefs.getString("uri", null)
    val retries = prefs.all.filterKeys { it.startsWith("retry:") }
    if (active == null && retries.isEmpty()) return true
    val edit = prefs.edit()
    var done = true
    for ((key, name) in retries) {
      if (name is String && deleteCopy(context, Uri.parse(key.removePrefix("retry:")), name)) {
        edit.remove(key)
      } else done = false
    }
    if (active != null && includeActive) {
      val name = prefs.getString("name", null)
      if (name == null) {
        done = false
      } else if (!deleteCopy(context, Uri.parse(active), name)) {
        edit.putString("retry:$active", name)
        done = false
      }
      edit.remove("uri").remove("name").remove("deadline")
    }
    return edit.commit() && done && (active == null || includeActive)
  }

  private fun deleteCopy(context: Context, uri: Uri, name: String): Boolean {
    return try {
      when (identity(context, uri, name)) {
        Identity.ABSENT, Identity.UNRELATED -> true
        Identity.PENDING, Identity.PUBLISHED -> {
          val where = "${Media.DISPLAY_NAME}=? AND ${Media.RELATIVE_PATH}=? AND ${Media.OWNER_PACKAGE_NAME}=?"
          context.contentResolver.delete(uri, where, arrayOf(name, folder, context.packageName)) == 1
        }
      }
    } catch (_: Exception) { false }
  }
}

// Queued WorkManager jobs retain this name across app upgrades.
@androidx.annotation.Keep
class RemoveCopyWorker(context: Context, params: WorkerParameters) : Worker(context, params) {
  override fun doWork() = if (Gallery.expire(applicationContext)) Result.success() else Result.retry()
}
