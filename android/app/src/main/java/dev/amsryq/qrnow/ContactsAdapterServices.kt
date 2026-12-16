package dev.amsryq.qrnow

import android.accounts.AbstractAccountAuthenticator
import android.content.AbstractThreadedSyncAdapter
import android.accounts.Account
import android.accounts.AccountAuthenticatorResponse
import android.accounts.AccountManager
import android.app.Service
import android.content.ContentProviderClient
import android.content.Context
import android.content.Intent
import android.content.SyncResult
import android.os.Bundle
import android.os.IBinder

class ConnectedAppsAuthenticatorService : Service() {
  private lateinit var authenticator: ConnectedAppsAuthenticator

  override fun onCreate() {
    super.onCreate()
    authenticator = ConnectedAppsAuthenticator(this)
  }

  override fun onBind(intent: Intent?): IBinder? = authenticator.iBinder
}

private class ConnectedAppsAuthenticator(context: Context) : AbstractAccountAuthenticator(context) {
  override fun editProperties(response: AccountAuthenticatorResponse?, accountType: String?) = Bundle()

  override fun addAccount(
    response: AccountAuthenticatorResponse?,
    accountType: String?,
    authTokenType: String?,
    requiredFeatures: Array<out String>?,
    options: Bundle?,
  ) = Bundle().apply {
    putString(AccountManager.KEY_ACCOUNT_NAME, ConnectedApps.ACCOUNT_NAME)
    putString(AccountManager.KEY_ACCOUNT_TYPE, ConnectedApps.ACCOUNT_TYPE)
  }

  override fun confirmCredentials(
    response: AccountAuthenticatorResponse?,
    account: Account?,
    options: Bundle?,
  ) = Bundle().apply { putBoolean(AccountManager.KEY_BOOLEAN_RESULT, true) }

  override fun getAuthToken(
    response: AccountAuthenticatorResponse?,
    account: Account?,
    authTokenType: String?,
    options: Bundle?,
  ) = Bundle().apply {
    account?.let {
      putString(AccountManager.KEY_ACCOUNT_NAME, it.name)
      putString(AccountManager.KEY_ACCOUNT_TYPE, it.type)
    }
  }

  override fun getAuthTokenLabel(authTokenType: String?) = null

  override fun updateCredentials(
    response: AccountAuthenticatorResponse?,
    account: Account?,
    authTokenType: String?,
    options: Bundle?,
  ) = Bundle()

  override fun hasFeatures(
    response: AccountAuthenticatorResponse?,
    account: Account?,
    features: Array<out String>?,
  ) = Bundle().apply { putBoolean(AccountManager.KEY_BOOLEAN_RESULT, true) }
}

class ConnectedAppsSyncService : Service() {
  private lateinit var adapter: ConnectedAppsSyncAdapter

  override fun onCreate() {
    super.onCreate()
    adapter = ConnectedAppsSyncAdapter(this)
  }

  override fun onBind(intent: Intent?): IBinder? = adapter.syncAdapterBinder
}

private class ConnectedAppsSyncAdapter(context: Context) : AbstractThreadedSyncAdapter(context, true) {
  override fun onPerformSync(
    account: Account,
    extras: Bundle,
    authority: String,
    provider: ContentProviderClient,
    syncResult: SyncResult,
  ) = Unit
}
