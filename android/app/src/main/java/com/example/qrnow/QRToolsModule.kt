package com.example.qrnow

import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.margelo.nitro.app.qrtools.Gallery
import com.margelo.nitro.app.qrtools.Images
import com.margelo.nitro.app.qrtools.LibraryStore
import com.margelo.nitro.app.qrtools.QrCodec
import java.util.Locale
import java.util.concurrent.Executors

internal val qrIO = Executors.newSingleThreadExecutor()

class QRToolsModule(private val context: ReactApplicationContext) : NativeQRToolsSpec(context) {
  private val app = context.applicationContext
  private val main = Handler(Looper.getMainLooper())
  private val previews by lazy { PreviewCache(app.cacheDir) }
  private var readable = false

  init {
    qrIO.execute { previews.clear() }
  }

  override fun isMalay() = Locale.getDefault().language == "ms"

  override fun readLibrary(promise: Promise) {
    qrIO.execute {
      readable = false
      try {
        val json = LibraryStore.read(app)
        readable = true
        promise.resolve(json)
      } catch (_: Exception) {
        promise.reject("storage", "storage")
      }
    }
  }

  override fun writeLibrary(json: String, promise: Promise) {
    qrIO.execute {
      promise.resolve(try { readable && LibraryStore.write(app, json) } catch (_: Exception) { false })
    }
  }

  override fun renderCode(raw: String, name: String, caption: String, tinted: Boolean,
                          large: Boolean, promise: Promise) {
    qrIO.execute {
      try {
        val (id, file) = previews.create(QrCodec.checkedPng(raw, name, caption, tinted, large))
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
