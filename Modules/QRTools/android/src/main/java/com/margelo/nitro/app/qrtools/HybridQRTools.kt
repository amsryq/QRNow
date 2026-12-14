package com.margelo.nitro.app.qrtools

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts.PickVisualMedia
import com.margelo.nitro.core.*
import android.provider.ContactsContract.Contacts
import android.provider.MediaStore
import java.io.File
import java.lang.ref.WeakReference
import java.util.Locale
import java.util.concurrent.Executors

class HybridQRTools : HybridQRToolsSpec() {
  override fun isMalay() = Locale.getDefault().language == "ms"

  override fun readLibrary() = Promise.parallel {
    try { LibraryStore.read(app) } catch (_: Exception) { throw Exception("storage") }
  }

  override fun writeLibrary(json: String) = Promise.parallel {
    try { LibraryStore.write(app, json) } catch (_: Exception) { false }
  }

  override fun renderCode(raw: String, name: String, caption: String, tinted: Boolean, large: Boolean) =
    Promise.parallel { ArrayBuffer.copy(QrCodec.checkedPng(raw, name, caption, tinted, large)) }

  override fun exportImage(image: ArrayBuffer, share: Boolean): Promise<Boolean> {
    val result = Promise<Boolean>()
    val bytes = image.toByteArray()
    io.execute {
      try {
        if (!share) result.resolve(Images.save(app, bytes))
        else {
          val chooser = Images.share(app, bytes)
          main.post {
            try { requireNotNull(host.get()).startActivity(chooser); result.resolve(true) }
            catch (_: Exception) { result.resolve(false) }
          }
        }
      } catch (_: Exception) { result.resolve(false) }
    }
    return result
  }

  override fun setSheetBack(active: Boolean): Promise<Boolean> {
    val result = Promise<Boolean>()
    main.post {
      dismiss?.resolve(false)
      dismiss = if (active) result else null
      if (!active) result.resolve(false)
      backEnabled?.invoke(active)
    }
    return result
  }

  override fun pick(source: String): Promise<Array<String>> {
    val promise = Promise<Array<String>>()
    main.post {
      val activity = host.get()
      if (activity == null || pending != null) {
        promise.reject(Exception("unavailable"))
        return@post
      }
      pending = promise
      try {
        purpose = source
        val intent = when (source) {
          "contact" -> Intent(Intent.ACTION_PICK, Contacts.CONTENT_URI)
          "camera" -> Intent(MediaStore.ACTION_IMAGE_CAPTURE).apply {
            val file = Images.file(app)
            capture = file
            putExtra(MediaStore.EXTRA_OUTPUT, Images.uri(app, file))
            addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
          }
          else -> PickVisualMedia().createIntent(activity, PickVisualMediaRequest(PickVisualMedia.ImageOnly))
        }
        @Suppress("DEPRECATION")
        activity.startActivityForResult(intent, PICK)
      } catch (_: Exception) {
        pending = null
        capture?.delete(); capture = null
        promise.reject(Exception("picker"))
      }
    }
    return promise
  }

  override fun openMAE(raw: String): Promise<String> {
    val promise = Promise<String>()
    main.post {
      val activity = host.get()
      if (activity == null || Build.VERSION.SDK_INT < 29) {
        promise.resolve("unavailable")
        return@post
      }
      val app = activity.applicationContext
      val launch = app.packageManager.getLaunchIntentForPackage("com.maybank2u.life")
      if (launch == null) {
        promise.resolve("missing")
        return@post
      }
      io.execute {
        val bytes = try { QrCodec.checkedPng(raw) } catch (_: Exception) {
          promise.resolve("mismatch")
          return@execute
        }
        val result = try { Gallery.publish(app, bytes) } catch (_: Exception) { "storage" }
        if (result != "ready") {
          promise.resolve(result)
          return@execute
        }
        main.post {
          try {
            check(activity === host.get() && activity.hasWindowFocus())
            activity.startActivity(launch)
            promise.resolve("opened")
          } catch (_: Exception) {
            io.execute { promise.resolve(if (Gallery.remove(app)) "launch" else "cleanup") }
          }
        }
      }
    }
    return promise
  }

  override fun removeCopy(): Promise<Boolean> {
    val app = host.get()?.applicationContext ?: return Promise.resolved(false)
    return Promise.parallel { Gallery.remove(app) }
  }

  companion object : HybridQRToolsSpec.Companion {
    override fun constructor() = HybridQRTools()
    const val PICK = 7314
    private val main = Handler(Looper.getMainLooper())
    private val io = Executors.newSingleThreadExecutor()
    private var host = WeakReference<Activity>(null)
    private var pending: Promise<Array<String>>? = null

    private lateinit var app: android.content.Context
    private var capture: File? = null
    private var purpose = ""
    private var dismiss: Promise<Boolean>? = null
    var backEnabled: ((Boolean) -> Unit)? = null
      set(value) { field = value; value?.invoke(dismiss != null) }
    fun dismissSheet() { dismiss?.resolve(true); dismiss = null; backEnabled?.invoke(false) }

    fun attach(activity: Activity) {
      app = activity.applicationContext
      host = WeakReference(activity)
      io.execute { Gallery.expire(app) }
    }

    fun detach(activity: Activity) {
      if (host.get() !== activity) return
      host.clear()
      backEnabled = null
      if (!activity.isChangingConfigurations) {
        dismiss = null
        capture?.delete(); capture = null
        pending?.resolve(emptyArray())
        pending = null
      }
    }

    fun receive(activity: Activity, success: Boolean, uri: Uri?) {
      val promise = pending ?: return
      pending = null
      val photo = capture
      capture = null
      val contact = purpose == "contact"
      val resolver = activity.contentResolver
      io.execute {
        try {
          val selected = photo?.let { Images.uri(app, it) } ?: uri
          if (!success || selected == null) promise.resolve(emptyArray())
          else if (contact) {
            require(selected.authority == Contacts.CONTENT_URI.authority)
            val result = resolver.query(selected, arrayOf(Contacts.LOOKUP_KEY, Contacts.DISPLAY_NAME), null, null, null)?.use {
              check(it.moveToFirst())
              arrayOf(requireNotNull(it.getString(0)), requireNotNull(it.getString(1)))
            }
            promise.resolve(requireNotNull(result))
          } else promise.resolve(QrCodec.importPhoto(resolver, selected))
        } catch (_: Exception) { promise.reject(Exception("decode")) }
        finally { photo?.delete() }
      }
    }
  }
}
