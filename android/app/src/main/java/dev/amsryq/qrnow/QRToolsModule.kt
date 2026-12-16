package dev.amsryq.qrnow

import android.Manifest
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

class QRToolsModule(private val context: ReactApplicationContext) : NativeQRToolsSpec(context) {
  private val app = context.applicationContext
  private val main = Handler(Looper.getMainLooper())
  private val previews by lazy { PreviewCache(app.cacheDir) }

  init {
    qrIO.execute { previews.clear() }
  }

  override fun isMalay() = Locale.getDefault().language == "ms"

  override fun getStorageKey(promise: Promise) {
    qrIO.execute {
      try {
        promise.resolve(LibraryKeyProvider.sqlCipherKey(app))
      } catch (_: Exception) {
        promise.reject("storage_key", "storage_key")
      }
    }
  }

  override fun resolveContact(lookupKey: String, promise: Promise) {
    qrIO.execute {
      if (ContextCompat.checkSelfPermission(app, Manifest.permission.READ_CONTACTS) != PackageManager.PERMISSION_GRANTED) {
        promise.resolve(null)
        return@execute
      }
      val contact = try {
        val lookupUri = Uri.withAppendedPath(Contacts.CONTENT_LOOKUP_URI, lookupKey)
        val contactUri = Contacts.lookupContact(app.contentResolver, lookupUri)
        if (contactUri == null) null else app.contentResolver.query(
          contactUri,
          arrayOf(Contacts.LOOKUP_KEY, Contacts.DISPLAY_NAME),
          null,
          null,
          null,
        )?.use { cursor ->
          if (!cursor.moveToFirst()) null else Arguments.createArray().apply {
            pushString(cursor.getString(0))
            pushString(cursor.getString(1))
          }
        }
      } catch (_: Exception) { null }
      promise.resolve(contact)
    }
  }

  override fun syncConnectedApps(linksJson: String, promise: Promise) {
    qrIO.execute {
      promise.resolve(try { ConnectedApps.sync(app, linksJson) } catch (_: Exception) { false })
    }
  }

  override fun consumeConnectedAppLink(promise: Promise) {
    qrIO.execute {
      promise.resolve(try { ConnectedApps.consume(app) } catch (_: Exception) { null })
    }
  }

  override fun renderCode(raw: String, name: String, promise: Promise) {
    qrIO.execute {
      try {
        val (id, file) = previews.create(QrCodec.checkedPng(raw, name))
        promise.resolve(Arguments.createMap().apply {
          putString("id", id)
          putString("uri", Uri.fromFile(file).toString())
        })
      } catch (_: Exception) {
        promise.reject("render", "render")
      }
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
    if (source == "contact" && ContextCompat.checkSelfPermission(
        app,
        Manifest.permission.READ_CONTACTS,
      ) != PackageManager.PERMISSION_GRANTED
    ) {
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

  override fun removeCopy(promise: Promise) {
    qrIO.execute { promise.resolve(Gallery.remove(app)) }
  }
}
