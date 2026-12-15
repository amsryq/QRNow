package com.example.qrnow

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.ContactsContract.Contacts
import android.provider.MediaStore
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts.PickVisualMedia
import androidx.lifecycle.ViewModel
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.margelo.nitro.app.qrtools.Images
import com.margelo.nitro.app.qrtools.QrCodec
import java.io.File

// The registry restores delivery after rotation. Keep the request without retaining the Activity.
class Picker : ViewModel() {
  private data class Request(val promise: Promise, val source: String, val capture: File?)
  private var pending: Request? = null

  fun launch(activity: MainActivity, source: String, promise: Promise, capture: File?) {
    if (pending != null || activity.isFinishing || activity.isDestroyed) {
      qrIO.execute { capture?.delete() }
      promise.reject("unavailable", "unavailable")
      return
    }
    pending = Request(promise, source, capture)
    try {
      val intent = when (source) {
        "contact" -> Intent(Intent.ACTION_PICK, Contacts.CONTENT_URI)
        "camera" -> Intent(MediaStore.ACTION_IMAGE_CAPTURE).apply {
          putExtra(MediaStore.EXTRA_OUTPUT, Images.uri(activity, requireNotNull(capture)))
          addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        "photo" -> PickVisualMedia().createIntent(activity, PickVisualMediaRequest(PickVisualMedia.ImageOnly))
        else -> error("picker")
      }
      activity.pickResult.launch(intent)
    } catch (_: Exception) {
      pending = null
      qrIO.execute { capture?.delete() }
      promise.reject("picker", "picker")
    }
  }

  fun receive(app: Context, success: Boolean, uri: Uri?) {
    val (promise, source, capture) = pending ?: return
    pending = null
    qrIO.execute {
      try {
        val selected = capture?.let { Images.uri(app, it) } ?: uri
        val resolver = app.contentResolver
        val values = when {
          !success || selected == null -> emptyArray()
          source == "contact" -> {
            require(selected.authority == Contacts.CONTENT_URI.authority)
            requireNotNull(resolver.query(selected, arrayOf(Contacts.LOOKUP_KEY, Contacts.DISPLAY_NAME),
              null, null, null)).use {
              check(it.moveToFirst())
              arrayOf(requireNotNull(it.getString(0)), requireNotNull(it.getString(1)))
            }
          }
          else -> QrCodec.importPhoto(resolver, selected)
        }
        promise.resolve(Arguments.createArray().apply { values.forEach { pushString(it) } })
      } catch (_: Exception) {
        promise.reject("decode", "decode")
      } finally {
        capture?.delete()
      }
    }
  }

  override fun onCleared() {
    val request = pending ?: return
    pending = null
    request.promise.resolve(Arguments.createArray())
    qrIO.execute { request.capture?.delete() }
  }
}
