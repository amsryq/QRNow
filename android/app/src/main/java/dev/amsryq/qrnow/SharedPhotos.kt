package dev.amsryq.qrnow

import android.content.Intent
import android.net.Uri
import androidx.core.content.IntentCompat
import java.util.Locale

// Keep temporary grants on Android. A remounted review can reread the current
// batch, and a late read or cancellation can never consume the next share.
internal object SharedPhotos {
  private val supportedMimeTypes = setOf(
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.oasis.opendocument.text",
    "application/vnd.oasis.opendocument.presentation",
    "application/vnd.oasis.opendocument.spreadsheet",
    "application/zip",
    "application/x-zip-compressed",
  )

  private fun isSupportedShare(action: String?, mimeType: String?): Boolean {
    val normalized = mimeType?.substringBefore(';')?.trim()?.lowercase(Locale.ROOT) ?: return false
    if (normalized.startsWith("image/")) return true
    if (normalized in supportedMimeTypes) return true
    return action == Intent.ACTION_SEND_MULTIPLE && normalized == "*/*"
  }

  data class Batch(val id: String, val photos: List<Uri?>)
  private val batches = ArrayDeque<Batch>()
  private var nextId = 0L
  private var owner: Any? = null

  @Synchronized fun attach(token: Any, restoring: Boolean) {
    if (!restoring) batches.clear()
    owner = token
  }

  @Synchronized fun detach(token: Any) {
    if (owner === token) {
      owner = null
      batches.clear()
    }
  }

  @Synchronized fun capture(intent: Intent): Boolean {
    if (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0 ||
      (intent.action != Intent.ACTION_SEND && intent.action != Intent.ACTION_SEND_MULTIPLE) ||
      !isSupportedShare(intent.action, intent.type)
    ) return false

    val streams: List<*> = try {
      if (intent.action == Intent.ACTION_SEND) {
        listOfNotNull(IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri::class.java))
      } else {
        IntentCompat.getParcelableArrayListExtra(intent, Intent.EXTRA_STREAM, Uri::class.java).orEmpty()
      }
    } catch (_: RuntimeException) {
      emptyList<Uri>()
    }
    val clip = intent.clipData
    val sources = if (streams.isEmpty() && clip != null) {
      List(clip.itemCount) { clip.getItemAt(it).uri }
    } else streams
    val batch = mutableListOf<Uri?>()
    for (source in sources) {
      batch.add((source as? Uri)?.takeIf { it.scheme == "content" && !it.authority.isNullOrBlank() })
    }
    if (batch.isEmpty()) batch.add(null)
    batches.add(Batch((++nextId).toString(), batch))
    return true
  }

  @Synchronized fun current(): Batch? = batches.firstOrNull()

  @Synchronized fun finish(id: String) {
    if (current()?.id == id) batches.removeFirst()
  }

  @Synchronized fun clear() = batches.clear()
}
