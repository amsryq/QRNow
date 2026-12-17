package dev.amsryq.qrnow

import android.Manifest
import android.content.ContentResolver
import android.content.Context
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.ContactsContract.Contacts
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.margelo.nitro.app.qrtools.Gallery
import com.margelo.nitro.app.qrtools.Images
import com.margelo.nitro.app.qrtools.QrCodec
import java.util.Locale
import java.util.concurrent.Executors

internal val qrIO = Executors.newSingleThreadExecutor()

internal fun Context.hasPermission(permission: String): Boolean =
  ContextCompat.checkSelfPermission(this, permission) == PackageManager.PERMISSION_GRANTED

internal fun ContentResolver.readContact(uri: Uri): Pair<String, String>? =
  query(uri, arrayOf(Contacts.LOOKUP_KEY, Contacts.DISPLAY_NAME), null, null, null)?.use { cursor ->
    if (!cursor.moveToFirst()) null
    else cursor.getString(0)?.let { key -> cursor.getString(1)?.let { name -> key to name } }
  }

class QRToolsModule(private val context: ReactApplicationContext) : NativeQRToolsSpec(context) {
  private val app = context.applicationContext
  private val main = Handler(Looper.getMainLooper())
  private val previews by lazy { PreviewCache(app.cacheDir) }

  init {
    qrIO.execute { previews.clear() }
  }

  private fun runIO(
    promise: Promise,
    error: String? = null,
    fallback: Any? = null,
    block: () -> Any?,
  ) {
    qrIO.execute {
      try {
        promise.resolve(block())
      } catch (_: Exception) {
        if (error != null) promise.reject(error, error) else promise.resolve(fallback)
      }
    }
  }

  private val preferences by lazy { app.getSharedPreferences("appearance", 0) }

  override fun isMalay() = preferences.getBoolean("malay", Locale.getDefault().language == "ms")

  override fun setMalay(enabled: Boolean) {
    preferences.edit().putBoolean("malay", enabled).apply()
  }

  override fun getStorageKey(promise: Promise) =
    runIO(promise, "storage_key") { LibraryKeyProvider.sqlCipherKey(app) }

  override fun resolveContact(lookupKey: String, promise: Promise) =
    runIO(promise) {
      if (!app.hasPermission(Manifest.permission.READ_CONTACTS)) return@runIO null
      val lookupUri = Uri.withAppendedPath(Contacts.CONTENT_LOOKUP_URI, lookupKey)
      val contactUri = Contacts.lookupContact(app.contentResolver, lookupUri) ?: return@runIO null
      app.contentResolver.readContact(contactUri)?.let { (key, name) ->
        Arguments.createArray().apply {
          pushString(key)
          pushString(name)
        }
      }
    }

  override fun syncConnectedApps(linksJson: String, promise: Promise) =
    runIO(promise, fallback = false) { ConnectedApps.sync(app, linksJson) }

  override fun consumeConnectedAppLink(promise: Promise) =
    runIO(promise) { ConnectedApps.consume(app) }

  override fun renderCode(raw: String, name: String, promise: Promise) =
    runIO(promise, "render") {
      val (id, file) = previews.create(QrCodec.checkedPng(raw, name))
      Arguments.createMap().apply {
        putString("id", id)
        putString("uri", Uri.fromFile(file).toString())
      }
    }

  override fun releaseImage(id: String) {
    qrIO.execute { previews.release(id) }
  }

  override fun exportImage(id: String, share: Boolean, promise: Promise) {
    qrIO.execute {
      try {
        val bytes = previews.read(id)
        if (!share) promise.resolve(Images.save(app, bytes))
        else {
          val chooser = Images.share(app, bytes)
          main.post {
            try {
              requireNotNull(context.currentActivity).startActivity(chooser)
              promise.resolve(true)
            } catch (_: Exception) { promise.resolve(false) }
          }
        }
      } catch (_: Exception) { promise.resolve(false) }
    }
  }

  override fun pick(source: String, promise: Promise) {
    if (source == "contact" && !app.hasPermission(Manifest.permission.READ_CONTACTS)) {
      promise.reject("contacts_permission", "contacts_permission")
      return
    }
    qrIO.execute {
      val capture = try {
        if (source == "camera") Images.file(app) else null
      } catch (_: Exception) {
        promise.reject("picker", "picker")
        return@execute
      }
      main.post {
        val activity = context.currentActivity as? MainActivity
        if (activity == null) promise.reject("unavailable", "unavailable")
        else activity.picker.launch(activity, source, promise, capture)
      }
    }
  }

  override fun openMAE(raw: String, promise: Promise) {
    val activity = context.currentActivity
    if (activity == null || Build.VERSION.SDK_INT < 29) {
      promise.resolve("unavailable")
      return
    }
    qrIO.execute {
      val launch = try {
        app.packageManager.getLaunchIntentForPackage("com.maybank2u.life")
      } catch (_: Exception) {
        promise.resolve("unavailable")
        return@execute
      }
      if (launch == null) {
        promise.resolve("missing")
        return@execute
      }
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
          check(activity === context.currentActivity && activity.hasWindowFocus())
          activity.startActivity(launch)
          promise.resolve("opened")
        } catch (_: Exception) {
          qrIO.execute { promise.resolve(if (Gallery.remove(app)) "launch" else "cleanup") }
        }
      }
    }
  }

  override fun removeCopy(promise: Promise) =
    runIO(promise, fallback = false) { Gallery.remove(app) }
}
