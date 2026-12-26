package dev.amsryq.qrnow

import android.accounts.AbstractAccountAuthenticator
import android.accounts.Account
import android.accounts.AccountAuthenticatorResponse
import android.accounts.AccountManager
import android.app.Service
import android.content.AbstractThreadedSyncAdapter
import android.content.ContentProviderClient
import android.content.Context
import android.content.Intent
import android.content.SyncResult
import android.os.Bundle
import android.os.IBinder
import androidx.core.os.bundleOf

class ConnectedAppsAuthenticatorService : Service() {
  private val authenticator by lazy { ConnectedAppsAuthenticator(this) }
  override fun onBind(intent: Intent?): IBinder? = authenticator.iBinder
}

private class ConnectedAppsAuthenticator(context: Context) : AbstractAccountAuthenticator(context) {
  override fun editProperties(r: AccountAuthenticatorResponse?, t: String?) = Bundle()

  override fun addAccount(
    r: AccountAuthenticatorResponse?, t: String?, a: String?, f: Array<out String>?, o: Bundle?,
  ) = bundleOf(
    AccountManager.KEY_ACCOUNT_NAME to ConnectedApps.ACCOUNT_NAME,
    AccountManager.KEY_ACCOUNT_TYPE to ConnectedApps.ACCOUNT_TYPE,
  )

  override fun confirmCredentials(r: AccountAuthenticatorResponse?, a: Account?, o: Bundle?) =
    bundleOf(AccountManager.KEY_BOOLEAN_RESULT to true)

  override fun getAuthToken(r: AccountAuthenticatorResponse?, a: Account?, t: String?, o: Bundle?) =
    a?.let { bundleOf(AccountManager.KEY_ACCOUNT_NAME to it.name, AccountManager.KEY_ACCOUNT_TYPE to it.type) } ?: Bundle()

  override fun getAuthTokenLabel(t: String?) = null

  override fun updateCredentials(r: AccountAuthenticatorResponse?, a: Account?, t: String?, o: Bundle?) = Bundle()

  override fun hasFeatures(r: AccountAuthenticatorResponse?, a: Account?, f: Array<out String>?) =
    bundleOf(AccountManager.KEY_BOOLEAN_RESULT to true)
}

class ConnectedAppsSyncService : Service() {
  private val adapter by lazy { ConnectedAppsSyncAdapter(this) }
  override fun onBind(intent: Intent?): IBinder? = adapter.syncAdapterBinder
}

private class ConnectedAppsSyncAdapter(context: Context) : AbstractThreadedSyncAdapter(context, true) {
  override fun onPerformSync(
    a: Account, e: Bundle, auth: String, p: ContentProviderClient, r: SyncResult,
  ) = Unit
}
