package dev.amsryq.qrnow

import android.Manifest
import android.content.ContentResolver
import android.content.Context
import android.content.pm.PackageManager
import android.location.LocationManager
import android.net.Uri
import android.os.CancellationSignal
import androidx.core.location.LocationManagerCompat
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

// Generated from BANK_OPTIONS by bun scripts/sync-bank-apps.mjs
private val bankPackages = setOf(
  "com.maybank2u.life",
  "com.cimb.cimbocto",
  "com.rhbgroup.rhbmobilebanking",
  "com.pbb.mypb",
  "my.com.hongleongconnect.mobileconnect",
  "com.bankislam.bimbmobile",
  "com.ambank.ambankonline",
  "com.uob.mightymy",
  "my.com.gxbank.app",
  "co.myboostbank.boostberhad",
  "com.affin.mobilebanking",
  "com.aop2023",
  "com.bsn.mybsn",
  "com.irakyatmob.bkrm",
  "my.com.muamalat.atlas",
  "com.cedarplus.agro",
  "com.ocbc.mobilemy",
  "my.com.hsbc.hsbcmalaysia",
  "air.app.scb.breeze.android.main.my.prod",
  "com.MBSB.Bank.Mobile.Banking",
  "com.personal.adb",
  "my.rytbank.app",
  "com.kdb.kafdigitalbanking",
  "my.com.alrajhibank.wick",
  "com.cbp.helocbp",
  "com.boc.bocsoft.bocmbovsa.buss",
  "com.icbc.mobile.abroadbank",
  "my.com.tngdigital.ewallet",
  "my.com.myboost",
  "com.grabtaxi.passenger",
  "com.shopeepay.my",
  "com.tpaay.bigpay",
  "com.setel.mobile",
  "my.gov.sarawak.paybills",
  "com.mtradeasia.mmp",
  "com.transferwise.android",
  "com.fasspay.biz.wallet.fp",
  "com.kayaakuwallet",
  "com.instapaytech.instapay",
  "com.scanpay.wannatalk",
  "my.com.muamalat.mobile.rib",
  "com.shopee.my",
  "app.mcash.my",
)

internal fun availableBanks(canLaunch: (String) -> Boolean): List<String> {
  if (Build.VERSION.SDK_INT < 29) return emptyList()
  return bankPackages.filter { name ->
    try { canLaunch(name) } catch (_: Exception) { false }
  }
}

internal val qrIO = Executors.newSingleThreadExecutor()
private val shareIO = Executors.newSingleThreadExecutor()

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

  @android.annotation.SuppressLint("MissingPermission")
  override fun currentLocation(promise: Promise) {
    if (!app.hasPermission(Manifest.permission.ACCESS_COARSE_LOCATION)) {
      promise.resolve(null)
      return
    }
    val manager = app.getSystemService(LocationManager::class.java)
    val signal = CancellationSignal()
    fun complete(location: android.location.Location?) {
      promise.resolve(location?.let {
        Arguments.createMap().apply {
          putDouble("latitude", it.latitude)
          putDouble("longitude", it.longitude)
        }
      })
    }
    val timeout = Runnable {
      signal.cancel()
      promise.resolve(null)
    }
    try {
      val recent = manager.getProviders(true).mapNotNull { provider ->
        runCatching { manager.getLastKnownLocation(provider) }.getOrNull()
      }.maxByOrNull { it.elapsedRealtimeNanos }
      if (recent != null && android.os.SystemClock.elapsedRealtimeNanos() - recent.elapsedRealtimeNanos in 0..300_000_000_000L) {
        complete(recent)
        return
      }
      val providers = buildList {
        if (Build.VERSION.SDK_INT >= 31) {
          add(LocationManager.FUSED_PROVIDER)
          add(LocationManager.GPS_PROVIDER)
        } else {
          add(LocationManager.NETWORK_PROVIDER)
        }
      }.filter { manager.isProviderEnabled(it) }
      if (providers.isEmpty()) {
        complete(null)
        return
      }
      main.postDelayed(timeout, 10000)
      val requests = providers.map { CancellationSignal() }
      signal.setOnCancelListener { requests.forEach { it.cancel() } }
      var pending = requests.size
      providers.forEachIndexed { index, provider ->
        LocationManagerCompat.getCurrentLocation(
          manager, provider, requests[index], ContextCompat.getMainExecutor(app),
        ) { location ->
          pending--
          if (!signal.isCanceled && (location != null || pending == 0)) {
            main.removeCallbacks(timeout)
            signal.cancel()
            complete(location)
          }
        }
      }
    } catch (_: RuntimeException) {
      main.removeCallbacks(timeout)
      promise.resolve(null)
    }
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
      // Reserve the pink preview ink for DuitNow. Wallet cards supply their own brand frame.
      val (id, file) = previews.create(QrCodec.checkedPng(raw, preview = raw.startsWith("0002")))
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

  override fun sharedPhotoBatch(promise: Promise) {
    promise.resolve(SharedPhotos.current()?.let { batch ->
      Arguments.createMap().apply {
        putString("id", batch.id)
        putInt("total", batch.photos.size)
      }
    })
  }

  override fun finishSharedPhotos(id: String) = SharedPhotos.finish(id)

  override fun scanSharedPhoto(id: String, index: Double, promise: Promise) {
    shareIO.execute {
      try {
        val batch = requireNotNull(SharedPhotos.current()?.takeIf { it.id == id })
        val uri = requireNotNull(batch.photos[index.toInt()])
        val values = QrCodec.importSharedFile(app.contentResolver, uri, app.cacheDir)
        promise.resolve(Arguments.createArray().apply { values.forEach(::pushString) })
      } catch (_: Exception) {
        promise.reject("decode", "decode")
      }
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

  private fun bankLaunch(packageName: String) =
    if (packageName in bankPackages) app.packageManager.getLaunchIntentForPackage(packageName)
    else null

  override fun availableBankPackages(promise: Promise) =
    runIO(promise, "banks") {
      Arguments.createArray().apply {
        for (name in availableBanks { bankLaunch(it) != null }) pushString(name)
      }
    }

  override fun openBank(packageName: String, raw: String, qrName: String, promise: Promise) {
    val activity = context.currentActivity
    if (activity == null || Build.VERSION.SDK_INT < 29) {
      promise.resolve("unavailable")
      return
    }
    qrIO.execute {
      val launch = try {
        bankLaunch(packageName)
      } catch (_: Exception) {
        promise.resolve("unavailable")
        return@execute
      }
      if (launch == null) {
        promise.resolve("missing")
        return@execute
      }
      val bytes = try { QrCodec.checkedPng(raw, handoffName = qrName) } catch (_: Exception) {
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
