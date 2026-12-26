package com.margelo.nitro.app.librarystore

import android.Manifest
import android.animation.ValueAnimator
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.view.inputmethod.EditorInfo
import android.widget.EditText
import android.util.Size
import java.io.ByteArrayOutputStream
import android.view.View
import android.view.accessibility.AccessibilityNodeInfo
import com.margelo.nitro.renderer.NativeView
import com.margelo.nitro.renderer.HybridViewSpec
import android.annotation.SuppressLint
import android.content.ContentResolver
import android.content.ContentUris
import android.content.Context
import android.content.Intent
import android.database.Cursor
import android.location.Location
import android.location.LocationManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.CancellationSignal
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.ContactsContract.Contacts
import android.provider.MediaStore
import android.provider.Settings
import androidx.core.content.ContextCompat
import androidx.core.location.LocationManagerCompat
import com.margelo.nitro.app.qrtools.Gallery
import com.margelo.nitro.app.qrtools.Images
import com.margelo.nitro.app.qrtools.QrCodec
import com.margelo.nitro.core.ArrayBuffer
import com.margelo.nitro.core.Callback
import com.margelo.nitro.core.Promise
import com.margelo.nitro.core.callOnUI
import com.margelo.nitro.renderer.AndroidHost
import dev.amsryq.qrnow.ConnectedApps
import dev.amsryq.qrnow.LibraryKeyProvider
import dev.amsryq.qrnow.SharedPhotos
import dev.amsryq.qrnow.hasPermission
import dev.amsryq.qrnow.hasPhotoPermission
import java.util.Locale
import java.util.concurrent.Executors
import net.zetetic.database.sqlcipher.SQLiteDatabase
import org.json.JSONArray
import org.json.JSONObject

object NativeBridge {
  @Volatile private var sharedPhotosListener: Callback<() -> Unit>? = null
  private val io = Executors.newSingleThreadExecutor()

  fun onActivityCreate(context: Context, intent: Intent?, shareOwner: Any, restoring: Boolean) {
    ConnectedApps.capture(intent)
    SharedPhotos.attach(shareOwner, restoring = restoring)
    if (!restoring && intent != null) {
      SharedPhotos.capture(intent)
    }
    val app = context.applicationContext
    io.execute { Gallery.remove(app) }
  }

  fun preloadDatabase(context: Context) {
    HybridLibraryStore.preloadDatabase(context)
  }

  fun onNewIntent(intent: Intent?) {
    ConnectedApps.capture(intent)
    if (intent != null && SharedPhotos.capture(intent)) {
      sharedPhotosListener?.callOnUI()
    }
  }

  fun onActivityDestroy(shareOwner: Any) {
    SharedPhotos.detach(shareOwner)
  }

  internal fun setSharedPhotosListener(listener: Callback<() -> Unit>?) {
    sharedPhotosListener = listener
  }
}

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

internal fun ContentResolver.queryPhotos(limit: Int, offset: Int): JSONObject {
  val pageSize = limit.coerceIn(1, 200)
  val start = offset.coerceAtLeast(0)
  val projection = arrayOf(MediaStore.Images.Media._ID)
  val cursor = if (Build.VERSION.SDK_INT >= 30) {
    val args = Bundle().apply {
      putInt(ContentResolver.QUERY_ARG_LIMIT, pageSize + 1)
      putInt(ContentResolver.QUERY_ARG_OFFSET, start)
      putStringArray(
        ContentResolver.QUERY_ARG_SORT_COLUMNS,
        arrayOf(MediaStore.Images.Media.DATE_ADDED, MediaStore.Images.Media._ID),
      )
      putInt(ContentResolver.QUERY_ARG_SORT_DIRECTION, ContentResolver.QUERY_SORT_DIRECTION_DESCENDING)
    }
    query(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, projection, args, null)
  } else {
    val sort = "${MediaStore.Images.Media.DATE_ADDED} DESC, ${MediaStore.Images.Media._ID} DESC"
    query(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, projection, null, null, sort)
  }
  val items = JSONArray()
  var hasMore = false
  if (cursor != null) {
    cursor.use { c ->
      val idCol = c.getColumnIndexOrThrow(MediaStore.Images.Media._ID)
      if (Build.VERSION.SDK_INT < 30 && start > 0 && !c.moveToPosition(start - 1)) {
        return@use
      }
      var count = 0
      while (c.moveToNext()) {
        if (count >= pageSize) {
          hasMore = true
          break
        }
        val id = c.getLong(idCol)
        val uri = ContentUris.withAppendedId(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, id)
        items.put(JSONObject().put("id", id.toString()).put("uri", uri.toString()))
        count++
      }
    }
  }
  return JSONObject().apply {
    put("items", items)
    put("hasMore", hasMore)
    if (hasMore) {
      put("nextCursor", (start + pageSize).toString())
    }
  }
}

class HybridLibraryStore : HybridLibraryStoreSpec() {
  private val context = AndroidHost.context.applicationContext
  private val main = Handler(Looper.getMainLooper())
  private val preferences by lazy { context.getSharedPreferences("appearance", Context.MODE_PRIVATE) }

  override fun describeControl(view: HybridViewSpec, label: String, id: String, enabled: Boolean, activate: Callback<() -> Unit>) {
    val target = (view as NativeView).nativeState.view
    target.importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_YES
    target.contentDescription = label.ifEmpty { null }
    // Keep touch handling in NitroUI. Only accessibility actions call this delegate.
    target.accessibilityDelegate = object : View.AccessibilityDelegate() {
      override fun onInitializeAccessibilityNodeInfo(host: View, info: AccessibilityNodeInfo) {
        super.onInitializeAccessibilityNodeInfo(host, info)
        info.className = "android.widget.Button"
        info.isEnabled = enabled
        info.isClickable = enabled
        if (id.isNotEmpty()) info.viewIdResourceName = id
        if (enabled) info.addAction(AccessibilityNodeInfo.AccessibilityAction.ACTION_CLICK)
      }

      override fun performAccessibilityAction(host: View, action: Int, args: Bundle?): Boolean {
        if (action != AccessibilityNodeInfo.ACTION_CLICK) return super.performAccessibilityAction(host, action, args)
        if (enabled) activate.callOnUI()
        return enabled
      }
    }
  }

  override fun configureInput(view: HybridViewSpec, ink: String, hint: String, label: String, search: Boolean,
      submit: Callback<() -> Unit>, focusChanged: Callback<(Boolean) -> Unit>) {
    val editor = (view as NativeView).nativeState.view as EditText
    editor.textSize = 14f
    editor.setTextColor(Color.parseColor(ink))
    editor.setHintTextColor(Color.parseColor(hint))
    editor.contentDescription = label.ifEmpty { null }
    editor.imeOptions = if (search) EditorInfo.IME_ACTION_SEARCH else EditorInfo.IME_ACTION_DONE
    editor.setOnEditorActionListener { _, action, _ ->
      if (search && action == EditorInfo.IME_ACTION_SEARCH) {
        submit.callOnUI()
        true
      } else false
    }
    editor.onFocusChangeListener = View.OnFocusChangeListener { _, focused -> focusChanged.callOnUI(focused) }
  }

  override fun reducedMotion(): Boolean = !ValueAnimator.areAnimatorsEnabled()

  @Suppress("DEPRECATION")
  override fun photoThumbnail(uri: String): Promise<ArrayBuffer> = Promise.parallel {
    check(context.hasPhotoPermission())
    val photo = Uri.parse(uri)
    val id = ContentUris.parseId(photo)
    require(photo == ContentUris.withAppendedId(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, id))
    val resolver = context.contentResolver
    val thumbnail = if (Build.VERSION.SDK_INT >= 29) {
      resolver.loadThumbnail(photo, Size(384, 384), null)
    } else {
      requireNotNull(MediaStore.Images.Thumbnails.getThumbnail(resolver, id, MediaStore.Images.Thumbnails.MINI_KIND, null))
    }
    try {
      val bytes = ByteArrayOutputStream()
      check(thumbnail.compress(Bitmap.CompressFormat.JPEG, 88, bytes))
      ArrayBuffer.copy(bytes.toByteArray())
    } finally {
      thumbnail.recycle()
    }
  }

  override fun sdkVersion(): Double = Build.VERSION.SDK_INT.toDouble()

  override fun isMalay(): Boolean =
    preferences.getBoolean("malay", Locale.getDefault().language == "ms")

  override fun setMalay(enabled: Boolean) {
    preferences.edit().putBoolean("malay", enabled).apply()
  }

  override fun hasPermission(permission: String): Promise<Boolean> =
    Promise.resolved(context.hasPermission(permission))

  override fun requestPermissions(permissions: Array<String>): Promise<String> {
    if (permissions.isEmpty()) {
      return Promise.resolved("{}")
    }
    val result = Promise<String>()
    main.post {
      try {
        val activity = AndroidHost.activity
        check(!activity.isFinishing && !activity.isDestroyed) { "activity_unavailable" }
        val manager = activity.supportFragmentManager
        val existing = manager.findFragmentByTag("qrnow.perm") as? PermissionFragment
        val fragment = existing ?: PermissionFragment().also {
          manager.beginTransaction().add(it, "qrnow.perm").commitNowAllowingStateLoss()
        }
        fragment.request(permissions, result)
      } catch (error: Exception) {
        result.reject(error)
      }
    }
    return result
  }

  override fun openAppSettings() {
    main.post {
      runCatching {
        val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
          data = Uri.fromParts("package", context.packageName, null)
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
      }
    }
  }

  override fun shareText(text: String): Promise<Unit> {
    val result = Promise<Unit>()
    main.post {
      try {
        val activity = AndroidHost.activity
        check(!activity.isFinishing && !activity.isDestroyed) { "activity_unavailable" }
        val send = Intent(Intent.ACTION_SEND).apply {
          type = "text/plain"
          putExtra(Intent.EXTRA_TEXT, text)
        }
        activity.startActivity(Intent.createChooser(send, null))
        result.resolve(Unit)
      } catch (error: Exception) {
        result.reject(error)
      }
    }
    return result
  }

  // Snapshot on Android's UI thread, then compress and verify the exact payload off-thread.
  private fun exportBytes(payload: String, name: String, card: HybridViewSpec?): Promise<ByteArray> {
    if (card == null) return Promise.parallel { QrCodec.checkedPng(payload, handoffName = name) }
    val result = Promise<ByteArray>()
    main.post {
      try {
        val view = (card as NativeView).nativeState.view
        check(view.isAttachedToWindow && view.width > 0 && view.height > 0)
        val bitmap = Bitmap.createBitmap(view.width, view.height, Bitmap.Config.ARGB_8888)
        view.draw(Canvas(bitmap))
        Promise.parallel { QrCodec.checkedCard(payload, bitmap) }
          .then { result.resolve(it) }.catch { result.reject(it) }
      } catch (error: Exception) {
        result.reject(error)
      }
    }
    return result
  }

  override fun shareQr(payload: String, name: String, card: HybridViewSpec?): Promise<Boolean> {
    val result = Promise<Boolean>()
    exportBytes(payload, name, card).then { bytes ->
      Promise.parallel { Images.share(context, bytes) }.then { chooser ->
        main.post {
          try {
            val activity = AndroidHost.activity
            check(!activity.isFinishing && !activity.isDestroyed) { "activity_unavailable" }
            activity.startActivity(chooser)
            result.resolve(true)
          } catch (_: Exception) {
            result.resolve(false)
          }
        }
      }.catch { result.resolve(false) }
    }.catch { result.resolve(false) }
    return result
  }

  override fun saveQrToGallery(payload: String, name: String, card: HybridViewSpec?): Promise<Boolean> {
    val result = Promise<Boolean>()
    exportBytes(payload, name, card).then { bytes ->
      Promise.parallel { Images.save(context, bytes) }
        .then { result.resolve(it) }.catch { result.resolve(false) }
    }.catch { result.resolve(false) }
    return result
  }

  override fun renderQr(payload: String): Promise<ArrayBuffer> = Promise.parallel {
    ArrayBuffer.copy(QrCodec.checkedPng(payload, preview = payload.startsWith("0002")))
  }

  override fun listPhotos(limit: Double, after: String): Promise<String> = Promise.parallel {
    if (!context.hasPhotoPermission()) {
      throw SecurityException("photos_permission")
    }
    val pageSize = if (limit.isFinite()) limit.toInt() else 60
    val offset = after.trim().toIntOrNull()?.coerceAtLeast(0) ?: 0
    context.contentResolver.queryPhotos(pageSize, offset).toString()
  }

  override fun importPhoto(uri: String): Promise<Array<String>> = Promise.parallel {
    if (!context.hasPhotoPermission()) {
      throw SecurityException("photos_permission")
    }
    QrCodec.importPhoto(context.contentResolver, Uri.parse(uri))
  }

  override fun importQr(camera: Boolean): Promise<Array<String>?> {
    val result = Promise<Array<String>?>()
    main.post {
      try {
        val activity = AndroidHost.activity
        check(!activity.isFinishing && !activity.isDestroyed) { "activity_unavailable" }
        val manager = activity.supportFragmentManager
        check(manager.findFragmentByTag("qrnow.import") == null) { "import_in_progress" }
        val picker = QrImportFragment()
        manager.beginTransaction().add(picker, "qrnow.import").commitNowAllowingStateLoss()
        picker.launch(camera, result)
      } catch (error: Exception) {
        result.reject(error)
      }
    }
    return result
  }

  private fun bankLaunch(packageName: String): Intent? =
    if (packageName in bankPackages) context.packageManager.getLaunchIntentForPackage(packageName)
    else null

  override fun availableBankPackages(): Promise<Array<String>> = Promise.parallel {
    availableBanks { name -> bankLaunch(name) != null }.toTypedArray()
  }

  override fun openBank(packageName: String, raw: String, qrName: String): Promise<String> {
    val result = Promise<String>()
    val activity = runCatching { AndroidHost.activity }.getOrNull()
    if (activity == null || activity.isFinishing || activity.isDestroyed || Build.VERSION.SDK_INT < 29) {
      result.resolve("unavailable")
      return result
    }
    Promise.parallel {
      val launch = try { bankLaunch(packageName) } catch (_: Exception) { null }
      if (launch == null) {
        return@parallel "missing" to null
      }
      val bytes = try { QrCodec.checkedPng(raw, handoffName = qrName) } catch (_: Exception) {
        return@parallel "mismatch" to null
      }
      val published = try { Gallery.publish(context, bytes) } catch (_: Exception) { "storage" }
      published to launch
    }.then { (status, launch) ->
      if (status != "ready" || launch == null) {
        result.resolve(status)
        return@then
      }
      main.post {
        try {
          val current = runCatching { AndroidHost.activity }.getOrNull()
          check(current === activity && !activity.isFinishing && !activity.isDestroyed && activity.hasWindowFocus())
          activity.startActivity(launch)
          result.resolve("opened")
        } catch (_: Exception) {
          Promise.parallel {
            if (Gallery.remove(context)) "launch" else "cleanup"
          }.then { result.resolve(it) }.catch { result.resolve("cleanup") }
        }
      }
    }.catch { result.resolve("unavailable") }
    return result
  }

  override fun removeCopy(): Promise<Boolean> = Promise.parallel {
    Gallery.remove(context)
  }

  override fun searchContacts(query: String): Promise<String> = Promise.parallel {
    if (!context.hasPermission(Manifest.permission.READ_CONTACTS)) {
      throw SecurityException("contacts_permission")
    }
    val arr = JSONArray()
    for ((lookupKey, displayName) in context.contentResolver.queryContacts(query)) {
      arr.put(JSONObject().put("lookupKey", lookupKey).put("displayName", displayName))
    }
    arr.toString()
  }

  override fun resolveContact(lookupKey: String): Promise<Array<String>?> = Promise.parallel {
    if (lookupKey.isBlank() || !context.hasPermission(Manifest.permission.READ_CONTACTS)) {
      return@parallel null
    }
    val lookupUri = Uri.withAppendedPath(Contacts.CONTENT_LOOKUP_URI, lookupKey)
    val contactUri = Contacts.lookupContact(context.contentResolver, lookupUri) ?: return@parallel null
    context.contentResolver.readContact(contactUri)?.let { (key, name) -> arrayOf(key, name) }
  }

  override fun syncConnectedApps(linksJson: String): Promise<Boolean> = Promise.parallel {
    try { ConnectedApps.sync(context, linksJson) } catch (_: Exception) { false }
  }

  override fun consumeConnectedAppLink(): Promise<String?> = Promise.parallel {
    try { ConnectedApps.consume(context) } catch (_: Exception) { null }
  }

  override fun sharedPhotoBatch(): Promise<String?> {
    val batch = SharedPhotos.current() ?: return Promise.resolved(null)
    val json = JSONObject().put("id", batch.id).put("total", batch.photos.size).toString()
    return Promise.resolved(json)
  }

  override fun scanSharedPhoto(id: String, index: Double): Promise<Array<String>> = Promise.parallel {
    val batch = requireNotNull(SharedPhotos.current()?.takeIf { it.id == id })
    require(index.isFinite() && index >= 0 && index % 1.0 == 0.0)
    val idx = index.toInt()
    require(idx in batch.photos.indices)
    val uri = requireNotNull(batch.photos[idx])
    QrCodec.importSharedFile(context.contentResolver, uri, context.cacheDir)
  }

  override fun finishSharedPhotos(id: String) {
    SharedPhotos.finish(id)
  }

  override fun setSharedPhotosListener(listener: Callback<() -> Unit>) {
    NativeBridge.setSharedPhotosListener(listener)
  }

  override fun clearSharedPhotosListener() {
    NativeBridge.setSharedPhotosListener(null)
  }

  @SuppressLint("MissingPermission")
  override fun currentLocation(): Promise<String?> {
    val result = Promise<String?>()
    if (!context.hasPermission(Manifest.permission.ACCESS_COARSE_LOCATION)) {
      result.resolve(null)
      return result
    }
    val manager = context.getSystemService(LocationManager::class.java)
    if (manager == null) {
      result.resolve(null)
      return result
    }
    val signal = CancellationSignal()
    var resolved = false
    fun complete(location: Location?) {
      if (resolved) return
      resolved = true
      result.resolve(location?.let {
        JSONObject().put("latitude", it.latitude).put("longitude", it.longitude).toString()
      })
    }
    val timeout = Runnable {
      signal.cancel()
      complete(null)
    }
    try {
      val recent = manager.getProviders(true).mapNotNull { provider ->
        runCatching { manager.getLastKnownLocation(provider) }.getOrNull()
      }.maxByOrNull { it.elapsedRealtimeNanos }
      if (recent != null && SystemClock.elapsedRealtimeNanos() - recent.elapsedRealtimeNanos in 0..300_000_000_000L) {
        complete(recent)
        return result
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
        return result
      }
      main.postDelayed(timeout, 10000)
      val requests = providers.map { CancellationSignal() }
      signal.setOnCancelListener { requests.forEach { it.cancel() } }
      var pending = requests.size
      providers.forEachIndexed { index, provider ->
        LocationManagerCompat.getCurrentLocation(
          manager, provider, requests[index], ContextCompat.getMainExecutor(context),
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
      complete(null)
    }
    return result
  }

  override fun takeInitialSnapshot(): String? = consumeInitialSnapshot()

  // Android SQLite sessions are thread-local, including across awaited statements.
  override fun execute(sql: String, bindings: String): Promise<String> = Promise.parallel(worker) {
    val db = getDatabase(context)
    val values = JSONArray(bindings)
    val args = Array(values.length()) { i -> if (values.isNull(i)) null else values.get(i) }
    val rows = JSONArray()
    val result = JSONObject().put("rows", rows)
    val trimmed = sql.trimStart()
    val isRead = trimmed.startsWith("SELECT", ignoreCase = true) ||
      trimmed.equals("PRAGMA foreign_keys", ignoreCase = true) ||
      trimmed.equals("PRAGMA user_version", ignoreCase = true)
    if (!isRead && sql != "BEGIN" && sql != "COMMIT" && sql != "ROLLBACK" && sql != "PRAGMA foreign_keys = ON") {
      preloadedSnapshot = null
    }
    when {
      sql == "BEGIN" -> db.beginTransaction()
      sql == "COMMIT" -> {
        try {
          db.setTransactionSuccessful()
        } finally {
          db.endTransaction()
        }
      }
      sql == "ROLLBACK" -> if (db.inTransaction()) db.endTransaction()
      sql == "PRAGMA foreign_keys = ON" -> db.setForeignKeyConstraintsEnabled(true)
      isRead ->
        db.rawQuery(sql, *args).use { cursor ->
          val names = cursor.columnNames
          while (cursor.moveToNext()) {
            val row = JSONObject()
            names.forEachIndexed { index, name ->
              row.put(name, when (cursor.getType(index)) {
                Cursor.FIELD_TYPE_NULL -> JSONObject.NULL
                Cursor.FIELD_TYPE_INTEGER -> cursor.getLong(index)
                Cursor.FIELD_TYPE_FLOAT -> cursor.getDouble(index)
                else -> cursor.getString(index)
              })
            }
            rows.put(row)
          }
        }
      trimmed.startsWith("CREATE ", ignoreCase = true) ||
        trimmed.startsWith("PRAGMA ", ignoreCase = true) -> {
        if (args.isEmpty()) db.execSQL(sql) else db.execSQL(sql, args)
      }
      else -> {
        if (args.isEmpty()) db.execSQL(sql) else db.execSQL(sql, args)
        db.rawQuery("SELECT changes(), last_insert_rowid()", emptyArray<String>()).use {
          check(it.moveToFirst())
          result.put("rowsAffected", it.getLong(0)).put("insertId", it.getLong(1))
        }
      }
    }
    result.toString()
  }

  companion object : HybridLibraryStoreSpec.Companion {
    private val worker = Executors.newSingleThreadExecutor()
    @Volatile private var database: SQLiteDatabase? = null
    @Volatile private var preloadedSnapshot: String? = null
    @Volatile private var preloadStarted = false
    @Volatile private var snapshotConsumed = false

    private const val SCHEMA_VERSION = 1L
    private const val ITEM_SELECT =
      "SELECT id, payee_id, payload, name, tags, fav, used, kind, url, city, position, provider_id, display_name " +
      "FROM qr_entries " +
      "LEFT JOIN qr_provider_overrides ON qr_provider_overrides.qr_id = qr_entries.id " +
      "LEFT JOIN qr_name_overrides ON qr_name_overrides.qr_id = qr_entries.id"

    internal fun preloadDatabase(context: Context) {
      if (preloadStarted) return
      preloadStarted = true
      val app = context.applicationContext
      worker.execute {
        runCatching {
          val db = getDatabase(app)
          if (!snapshotConsumed) {
            val snapshot = readInitialSnapshot(db)
            synchronized(this) {
              if (!snapshotConsumed) preloadedSnapshot = snapshot
            }
          }
        }
      }
    }

    @Synchronized private fun consumeInitialSnapshot(): String? {
      snapshotConsumed = true
      val snapshot = preloadedSnapshot
      preloadedSnapshot = null
      return snapshot
    }

    private fun queryRows(db: SQLiteDatabase, sql: String, vararg args: Any?): JSONArray {
      val rows = JSONArray()
      db.rawQuery(sql, *args).use { cursor ->
        val names = cursor.columnNames
        while (cursor.moveToNext()) {
          val row = JSONObject()
          names.forEachIndexed { index, name ->
            row.put(name, when (cursor.getType(index)) {
              Cursor.FIELD_TYPE_NULL -> JSONObject.NULL
              Cursor.FIELD_TYPE_INTEGER -> cursor.getLong(index)
              Cursor.FIELD_TYPE_FLOAT -> cursor.getDouble(index)
              else -> cursor.getString(index)
            })
          }
          rows.put(row)
        }
      }
      return rows
    }

    private fun readInitialSnapshot(db: SQLiteDatabase): String? {
      val version = db.rawQuery("PRAGMA user_version", emptyArray<String>()).use {
        if (it.moveToFirst()) it.getLong(0) else 0L
      }
      if (version != SCHEMA_VERSION) return null

      var unhandled = db.rawQuery(
        "SELECT COUNT(DISTINCT payload) FROM scan_history WHERE status = 'UNHANDLED'",
        emptyArray<String>(),
      ).use { if (it.moveToFirst()) it.getLong(0) else 0L }

      if (unhandled > 0L) {
        db.beginTransaction()
        try {
          db.execSQL(
            "UPDATE scan_history SET status = 'SAVED', " +
            "payee_id = (SELECT payee_id FROM qr_entries WHERE payload = scan_history.payload AND url IS NULL LIMIT 1) " +
            "WHERE status = 'UNHANDLED' " +
            "AND EXISTS (SELECT 1 FROM qr_entries WHERE payload = scan_history.payload AND url IS NULL)",
          )
          db.setTransactionSuccessful()
        } finally {
          db.endTransaction()
        }
        unhandled = db.rawQuery(
          "SELECT COUNT(DISTINCT payload) FROM scan_history WHERE status = 'UNHANDLED'",
          emptyArray<String>(),
        ).use { if (it.moveToFirst()) it.getLong(0) else 0L }
      }

      val theme = db.rawQuery(
        "SELECT value FROM library_settings WHERE key = 'theme' LIMIT 1",
        emptyArray<String>(),
      ).use { if (it.moveToFirst()) it.getString(0) else "System" }

      val payees = queryRows(
        db,
        "SELECT id, manual_name, lookup_key, cached_name FROM payees " +
        "WHERE EXISTS (SELECT 1 FROM qr_entries q WHERE q.payee_id = payees.id AND q.url IS NULL) " +
        "ORDER BY manual_name COLLATE NOCASE, id",
      )
      val items = queryRows(db, "$ITEM_SELECT ORDER BY position, id")
      val history = queryRows(
        db,
        "SELECT id, payload, timestamp, payee_id, status FROM scan_history " +
        "ORDER BY (status = 'UNHANDLED') DESC, timestamp DESC, id DESC LIMIT 100 OFFSET 0",
      )

      return JSONObject()
        .put("theme", theme)
        .put("payees", payees)
        .put("items", items)
        .put("unhandledScanCount", unhandled)
        .put("history", history)
        .toString()
    }

    private fun getDatabase(context: Context): SQLiteDatabase {
      database?.let { return it }
      System.loadLibrary("sqlcipher")
      val key = LibraryKeyProvider.sqlCipherKey(context)
      return SQLiteDatabase.openOrCreateDatabase(
        context.getDatabasePath("qrnow-library-v2.sqlite"),
        key,
        null,
      ) { _, error ->
        throw error // Never delete an unreadable library.
      }.also {
        it.setForeignKeyConstraintsEnabled(true)
        database = it
      }
    }

    override fun constructor() = HybridLibraryStore()
  }
}
