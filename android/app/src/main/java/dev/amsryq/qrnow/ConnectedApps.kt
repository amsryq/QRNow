package dev.amsryq.qrnow

import android.Manifest
import android.accounts.Account
import android.accounts.AccountManager
import android.content.ContentUris
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.ContactsContract
import android.provider.ContactsContract.AggregationExceptions
import android.provider.ContactsContract.Contacts
import android.provider.ContactsContract.Data
import android.provider.ContactsContract.RawContacts
import android.provider.ContactsContract.Settings
import androidx.core.content.ContextCompat
import org.json.JSONArray

internal object ConnectedApps {
  const val ACCOUNT_TYPE = "dev.amsryq.qrnow.contacts"
  const val ACCOUNT_NAME = "QRNow"
  const val PAYEE_MIME = "vnd.android.cursor.item/vnd.dev.amsryq.qrnow.payee"
  private const val ACTION_LABEL = "Open in QRNow"

  @Volatile private var pendingUri: String? = null

  private data class Link(val payeeId: String, val lookupKey: String, val displayName: String)
  private data class Target(val contactId: Long, val rawContactId: Long)
  private data class OwnedRaw(val id: Long, val contactId: Long?, val aggregationMode: Int)
  private data class PayeeData(
    val id: Long,
    val payeeId: String?,
    val displayName: String?,
    val actionLabel: String?,
    val lookupKey: String?,
  )

  fun sync(context: Context, linksJson: String): Boolean {
    val app = context.applicationContext
    if (!hasContactPermissions(app)) return false
    return try {
      val links = parseLinks(linksJson) ?: return false
      val targets = HashMap<String, Target>()
      var allLinked = true
      for (link in links) {
        val target = try { findTarget(app, link.lookupKey) } catch (_: Exception) { null }
        if (target == null) {
          allLinked = false
        } else {
          targets[link.payeeId] = target
        }
      }
      if (targets.isNotEmpty()) ensureAccount(app)
      for (link in links) {
        val target = targets[link.payeeId] ?: continue
        try {
          upsert(app, link, target)
        } catch (_: Exception) {
          allLinked = false
        }
      }
      removeStale(app, links.map { it.payeeId }.toSet())
      allLinked
    } catch (_: Exception) {
      false
    }
  }

  fun capture(intent: Intent?) {
    val data = intent?.data ?: return
    if (intent.action != Intent.ACTION_VIEW) return
    if (!isDataUri(data)) return
    pendingUri = data.toString()
  }

  fun consume(context: Context): String? {
    val app = context.applicationContext
    if (ContextCompat.checkSelfPermission(app, Manifest.permission.READ_CONTACTS) != PackageManager.PERMISSION_GRANTED) {
      return null
    }
    val rawUri = pendingUri ?: return null
    val uri = try { Uri.parse(rawUri) } catch (_: Exception) { null }
    if (uri == null || !isDataUri(uri)) {
      clearPending(rawUri)
      return null
    }

    return try {
      val cursor = app.contentResolver.query(
        uri,
        arrayOf(Data.MIMETYPE, Data.DATA1, Data.RAW_CONTACT_ID),
        null,
        null,
        null,
      ) ?: return null
      val payeeId = cursor.use {
        if (!cursor.moveToFirst() || cursor.getString(0) != PAYEE_MIME) return@use null
        val id = cursor.getString(2)?.toLongOrNull() ?: return@use null
        val value = cursor.getString(1)?.takeIf { it.isNotBlank() && it.length <= 128 } ?: return@use null
        val ownerCursor = app.contentResolver.query(
          RawContacts.CONTENT_URI,
          arrayOf(RawContacts._ID),
          "${RawContacts._ID}=? AND ${RawContacts.ACCOUNT_TYPE}=? AND ${RawContacts.ACCOUNT_NAME}=? AND ${RawContacts.DELETED}=0",
          arrayOf(id.toString(), ACCOUNT_TYPE, ACCOUNT_NAME),
          null,
        ) ?: return null
        val owned = ownerCursor.use { rows -> rows.moveToFirst() }
        if (owned) value else null
      }
      clearPending(rawUri)
      payeeId
    } catch (_: SecurityException) {
      null
    } catch (_: Exception) {
      clearPending(rawUri)
      null
    }
  }

  private fun parseLinks(json: String): List<Link>? {
    val input = JSONArray(json)
    if (input.length() > 2000) return null
    val seen = HashSet<String>()
    val result = ArrayList<Link>(input.length())
    for (index in 0 until input.length()) {
      val item = input.optJSONObject(index) ?: return null
      val payeeId = item.optString("payeeId", "")
      val lookupKey = item.optString("lookupKey", "")
      val displayName = item.optString("displayName", "")
      if (payeeId.isBlank() || payeeId.length > 128 || !seen.add(payeeId)) return null
      if (lookupKey.isBlank() || lookupKey.length > 1024) return null
      if (displayName.isBlank() || displayName.length > 256) return null
      result += Link(payeeId, lookupKey, displayName)
    }
    return result
  }

  private fun hasContactPermissions(context: Context): Boolean =
    ContextCompat.checkSelfPermission(context, Manifest.permission.READ_CONTACTS) == PackageManager.PERMISSION_GRANTED &&
      ContextCompat.checkSelfPermission(context, Manifest.permission.WRITE_CONTACTS) == PackageManager.PERMISSION_GRANTED

  private fun ensureAccount(context: Context) {
    val manager = AccountManager.get(context)
    val account = Account(ACCOUNT_NAME, ACCOUNT_TYPE)
    if (!manager.addAccountExplicitly(account, null, null) &&
      manager.getAccountsByType(ACCOUNT_TYPE).none { it.name == ACCOUNT_NAME }
    ) throw SecurityException("contacts_account")

    val resolver = context.contentResolver
    val selection = "${Settings.ACCOUNT_NAME}=? AND ${Settings.ACCOUNT_TYPE}=?"
    val args = arrayOf(ACCOUNT_NAME, ACCOUNT_TYPE)
    val settingsCursor = resolver.query(
      syncUri(Settings.CONTENT_URI),
      arrayOf(Settings.UNGROUPED_VISIBLE),
      selection,
      args,
      null,
    ) ?: throw IllegalStateException("contacts_settings")
    val setting = settingsCursor.use { cursor ->
      if (cursor.moveToFirst()) cursor.getInt(0) else null
    }
    if (setting == null) {
      val values = ContentValues().apply {
        put(Settings.ACCOUNT_NAME, ACCOUNT_NAME)
        put(Settings.ACCOUNT_TYPE, ACCOUNT_TYPE)
        put(Settings.UNGROUPED_VISIBLE, 1)
      }
      if (resolver.insert(syncUri(Settings.CONTENT_URI), values) == null) {
        throw IllegalStateException("contacts_settings")
      }
    } else if (setting != 1) {
      val visible = ContentValues().apply { put(Settings.UNGROUPED_VISIBLE, 1) }
      if (resolver.update(syncUri(Settings.CONTENT_URI), visible, selection, args) == 0) {
        throw IllegalStateException("contacts_settings")
      }
    }
  }

  private fun findTarget(context: Context, lookupKey: String): Target? {
    val lookupUri = Uri.withAppendedPath(Contacts.CONTENT_LOOKUP_URI, lookupKey)
    val contactUri = Contacts.lookupContact(context.contentResolver, lookupUri) ?: return null
    val contactId = ContentUris.parseId(contactUri)
    val rawContactId = context.contentResolver.query(
      RawContacts.CONTENT_URI,
      arrayOf(RawContacts._ID),
      "${RawContacts.CONTACT_ID}=? AND ${RawContacts.DELETED}=0 AND (${RawContacts.ACCOUNT_TYPE} IS NULL OR ${RawContacts.ACCOUNT_TYPE}!=?)",
      arrayOf(contactId.toString(), ACCOUNT_TYPE),
      "${RawContacts._ID} ASC",
    )?.use { cursor -> if (cursor.moveToFirst()) cursor.getLong(0) else null } ?: return null
    return Target(contactId, rawContactId)
  }

  private fun upsert(context: Context, link: Link, target: Target) {
    val resolver = context.contentResolver
    val rawCursor = resolver.query(
      RawContacts.CONTENT_URI,
      arrayOf(RawContacts._ID, RawContacts.CONTACT_ID, RawContacts.AGGREGATION_MODE),
      "${RawContacts.ACCOUNT_TYPE}=? AND ${RawContacts.ACCOUNT_NAME}=? AND ${RawContacts.SOURCE_ID}=? AND ${RawContacts.DELETED}=0",
      arrayOf(ACCOUNT_TYPE, ACCOUNT_NAME, link.payeeId),
      null,
    ) ?: throw IllegalStateException("contacts_query")
    val raw = rawCursor.use { cursor ->
      if (cursor.moveToFirst()) OwnedRaw(
        cursor.getLong(0),
        if (cursor.isNull(1)) null else cursor.getLong(1),
        cursor.getInt(2),
      ) else null
    }

    val rawId = raw?.id ?: createRaw(context, link)
    val oldData = findPayeeData(context, rawId)
    if (raw != null && oldData != null && raw.contactId == target.contactId &&
      raw.aggregationMode == RawContacts.AGGREGATION_MODE_DEFAULT &&
      oldData.payeeId == link.payeeId &&
      oldData.displayName == link.displayName &&
      oldData.actionLabel == ACTION_LABEL &&
      oldData.lookupKey == link.lookupKey
    ) return

    if (resolver.update(rawUri(rawId), ContentValues().apply {
      put(RawContacts.AGGREGATION_MODE, RawContacts.AGGREGATION_MODE_SUSPENDED)
    }, null, null) == 0) throw IllegalStateException("contacts_raw_contact")

    val previousLookupKey = oldData?.lookupKey
    val dataId = oldData?.id
    val values = payeeValues(link)
    if (dataId == null) {
      resolver.insert(syncUri(Data.CONTENT_URI), values.apply { put(Data.RAW_CONTACT_ID, rawId) })
        ?: throw IllegalStateException("contacts_payee_data")
    } else {
      if (resolver.update(syncUri(ContentUris.withAppendedId(Data.CONTENT_URI, dataId)), values, null, null) == 0) {
        throw IllegalStateException("contacts_payee_data")
      }
    }

    if (raw != null && !previousLookupKey.isNullOrBlank() && previousLookupKey != link.lookupKey) {
      val previousTarget = findTarget(context, previousLookupKey)
      if (previousTarget != null && previousTarget.contactId != target.contactId) {
        setAggregationException(context, AggregationExceptions.TYPE_KEEP_SEPARATE, rawId, previousTarget.rawContactId)
      }
    }
    setAggregationException(context, AggregationExceptions.TYPE_KEEP_TOGETHER, rawId, target.rawContactId)
    if (resolver.update(rawUri(rawId), ContentValues().apply {
      put(RawContacts.AGGREGATION_MODE, RawContacts.AGGREGATION_MODE_DEFAULT)
    }, null, null) == 0) throw IllegalStateException("contacts_raw_contact")
    val refreshId = findPayeeData(context, rawId)?.id
      ?: throw IllegalStateException("contacts_payee_data")
    val refreshUri = syncUri(ContentUris.withAppendedId(Data.CONTENT_URI, refreshId))
    // Switching a raw contact back to default aggregation does not itself run aggregation.
    // Change then restore this private lookup-key field so the provider processes the exception.
    if (resolver.update(refreshUri, ContentValues().apply { putNull(Data.DATA4) }, null, null) == 0 ||
      resolver.update(refreshUri, ContentValues().apply { put(Data.DATA4, link.lookupKey) }, null, null) == 0
    ) throw IllegalStateException("contacts_payee_data")
  }

  private fun createRaw(context: Context, link: Link): Long {
    val values = ContentValues().apply {
      put(RawContacts.ACCOUNT_TYPE, ACCOUNT_TYPE)
      put(RawContacts.ACCOUNT_NAME, ACCOUNT_NAME)
      put(RawContacts.SOURCE_ID, link.payeeId)
      put(RawContacts.AGGREGATION_MODE, RawContacts.AGGREGATION_MODE_SUSPENDED)
    }
    val uri = context.contentResolver.insert(syncUri(RawContacts.CONTENT_URI), values)
      ?: throw IllegalStateException("contacts_raw_contact")
    val rawId = ContentUris.parseId(uri)
    try {
      context.contentResolver.insert(
        syncUri(Data.CONTENT_URI),
        payeeValues(link).apply { put(Data.RAW_CONTACT_ID, rawId) },
      ) ?: throw IllegalStateException("contacts_payee_data")
      return rawId
    } catch (error: Exception) {
      context.contentResolver.delete(rawUri(rawId), null, null)
      throw error
    }
  }

  private fun findPayeeData(context: Context, rawId: Long): PayeeData? {
    val cursor = context.contentResolver.query(
      Data.CONTENT_URI,
      arrayOf(Data._ID, Data.DATA1, Data.DATA2, Data.DATA3, Data.DATA4),
      "${Data.RAW_CONTACT_ID}=? AND ${Data.MIMETYPE}=?",
      arrayOf(rawId.toString(), PAYEE_MIME),
      "${Data._ID} ASC",
    ) ?: throw IllegalStateException("contacts_query")
    return cursor.use {
      if (!cursor.moveToFirst()) null else PayeeData(
        cursor.getLong(0), cursor.getString(1), cursor.getString(2), cursor.getString(3), cursor.getString(4),
      )
    }
  }

  private fun payeeValues(link: Link) = ContentValues().apply {
    put(Data.MIMETYPE, PAYEE_MIME)
    put(Data.DATA1, link.payeeId)
    put(Data.DATA2, link.displayName)
    put(Data.DATA3, ACTION_LABEL)
    put(Data.DATA4, link.lookupKey)
  }

  private fun setAggregationException(context: Context, type: Int, rawId: Long, targetRawId: Long) {
    if (rawId == targetRawId) return
    val values = ContentValues().apply {
      put(AggregationExceptions.TYPE, type)
      put(AggregationExceptions.RAW_CONTACT_ID1, rawId)
      put(AggregationExceptions.RAW_CONTACT_ID2, targetRawId)
    }
    if (context.contentResolver.update(syncUri(AggregationExceptions.CONTENT_URI), values, null, null) != 1) {
      throw IllegalStateException("contacts_aggregation")
    }
  }

  private fun removeStale(context: Context, currentPayeeIds: Set<String>) {
    val staleIds = ArrayList<Long>()
    val cursor = context.contentResolver.query(
      RawContacts.CONTENT_URI,
      arrayOf(RawContacts._ID, RawContacts.SOURCE_ID),
      "${RawContacts.ACCOUNT_TYPE}=? AND ${RawContacts.ACCOUNT_NAME}=? AND ${RawContacts.DELETED}=0",
      arrayOf(ACCOUNT_TYPE, ACCOUNT_NAME),
      null,
    ) ?: throw IllegalStateException("contacts_query")
    cursor.use {
      while (cursor.moveToNext()) {
        val rawId = cursor.getLong(0)
        val payeeId = cursor.getString(1)
        if (payeeId == null || payeeId !in currentPayeeIds) staleIds += rawId
      }
    }
    for (id in staleIds) {
      if (context.contentResolver.delete(rawUri(id), null, null) == 0) {
        throw IllegalStateException("contacts_unlink")
      }
    }
  }

  private fun isDataUri(uri: Uri): Boolean =
    uri.scheme == "content" && uri.authority == ContactsContract.AUTHORITY &&
      uri.pathSegments.size == 2 && uri.pathSegments[0] == "data" &&
      uri.pathSegments[1].toLongOrNull() != null && uri.query == null

  private fun rawUri(id: Long): Uri = syncUri(ContentUris.withAppendedId(RawContacts.CONTENT_URI, id))

  private fun syncUri(uri: Uri): Uri = uri.buildUpon()
    .appendQueryParameter(ContactsContract.CALLER_IS_SYNCADAPTER, "true")
    .build()

  private fun clearPending(uri: String) {
    if (pendingUri == uri) pendingUri = null
  }
}
