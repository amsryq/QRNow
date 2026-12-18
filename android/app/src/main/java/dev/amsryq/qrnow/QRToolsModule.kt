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

internal fun Context.hasPhotoPermission(): Boolean = when {
  Build.VERSION.SDK_INT >= 34 ->
    hasPermission(Manifest.permission.READ_MEDIA_IMAGES) ||
      hasPermission(Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED)
  Build.VERSION.SDK_INT == 33 ->
    hasPermission(Manifest.permission.READ_MEDIA_IMAGES)
  else ->
    hasPermission(Manifest.permission.READ_EXTERNAL_STORAGE)
}

internal fun ContentResolver.readContact(uri: Uri): Pair<String, String>? =
  query(uri, arrayOf(Contacts.LOOKUP_KEY, Contacts.DISPLAY_NAME), null, null, null)?.use { cursor ->
    if (!cursor.moveToFirst()) null
    else cursor.getString(0)?.let { key -> cursor.getString(1)?.let { name -> key to name } }
  }

internal fun ContentResolver.queryContacts(queryText: String): List<Pair<String, String>> {
  val trimmed = queryText.trim()
  val uri = if (trimmed.isEmpty()) {
    Contacts.CONTENT_URI
  } else {
    Uri.withAppendedPath(Contacts.CONTENT_FILTER_URI, Uri.encode(trimmed))
  }
  val projection = arrayOf(Contacts.LOOKUP_KEY, Contacts.DISPLAY_NAME)
  val selection = "${Contacts.DISPLAY_NAME} IS NOT NULL AND ${Contacts.LOOKUP_KEY} IS NOT NULL"
  val sort = "${Contacts.DISPLAY_NAME} COLLATE NOCASE ASC"
  val cursor = query(uri, projection, selection, null, sort) ?: return emptyList()
  return cursor.use { c ->
    val keyCol = c.getColumnIndexOrThrow(Contacts.LOOKUP_KEY)
    val nameCol = c.getColumnIndexOrThrow(Contacts.DISPLAY_NAME)
    val results = ArrayList<Pair<String, String>>(c.count.coerceAtLeast(0))
    val seenKeys = HashSet<String>()
    while (c.moveToNext()) {
      val key = c.getString(keyCol)?.trim().orEmpty()
      val name = c.getString(nameCol)?.trim().orEmpty()
      if (key.isEmpty() || name.isEmpty() || !seenKeys.add(key)) continue
      results.add(key to name)
    }
    results
  }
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

  override fun renderCode(raw: String, promise: Promise) =
    runIO(promise, "render") {
      val (id, file) = previews.create(QrCodec.checkedPng(raw, preview = true))
      Arguments.createMap().apply {
        putString("id", id)
        putString("uri", Uri.fromFile(file).toString())
      }
    }

  override fun releaseImage(id: String) {
    qrIO.execute { previews.release(id) }
  }

  override fun exportImage(id: String, tag: Double, share: Boolean, promise: Promise) {
    main.post {
      try {
        val viewTag = tag.toInt()
        val manager = com.facebook.react.uimanager.UIManagerHelper.getUIManagerForReactTag(context, viewTag)
        val view = requireNotNull(manager?.resolveView(viewTag))
        require(view.width > 0 && view.height > 0)
        val scale = 1440f / view.width
        val height = (view.height * scale).toInt()
        require(height in 1..4096)
        val card = android.graphics.Bitmap.createBitmap(1440, height, android.graphics.Bitmap.Config.ARGB_8888)
        view.draw(android.graphics.Canvas(card).apply { scale(scale, scale) })
        exportCard(id, card, share, promise)
      } catch (_: Exception) { promise.resolve(false) }
    }
  }

  private fun exportCard(id: String, card: android.graphics.Bitmap, share: Boolean, promise: Promise) {
    qrIO.execute {
      try {
        val bytes = QrCodec.checkedCard(QrCodec.readPreview(previews.read(id)), card)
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

  override fun importPhoto(uri: String, promise: Promise) {
    if (!app.hasPhotoPermission()) {
      promise.reject("photos_permission", "photos_permission")
      return
    }
    runIO(promise, "decode") {
      val values = QrCodec.importPhoto(app.contentResolver, Uri.parse(uri))
      Arguments.createArray().apply { values.forEach(::pushString) }
    }
  }

  override fun searchContacts(query: String, promise: Promise) {
    if (!app.hasPermission(Manifest.permission.READ_CONTACTS)) {
      promise.reject("contacts_permission", "contacts_permission")
      return
    }
    runIO(promise, "contacts") {
      val rows = app.contentResolver.queryContacts(query)
      Arguments.createArray().apply {
        for ((lookupKey, displayName) in rows) {
          pushMap(Arguments.createMap().apply {
            putString("lookupKey", lookupKey)
            putString("displayName", displayName)
          })
        }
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
