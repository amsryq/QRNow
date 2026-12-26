package dev.amsryq.qrnow

import android.content.Intent
import android.content.res.Configuration
import android.os.Bundle
import androidx.core.view.WindowInsetsControllerCompat
import com.margelo.nitro.app.librarystore.MaterialFactory
import com.margelo.nitro.app.librarystore.NativeBridge
import com.margelo.nitroui.runtime.NitroActivity
import org.json.JSONObject

class MainActivity : NitroActivity() {
  override val useDevServer get() = BuildConfig.DEBUG && !BuildConfig.BUNDLED
  private val shareOwner = Any()

  init {
    MaterialFactory.create = { context, callback ->
      MaterialControl(context).apply { onAction = callback }
    }
    MaterialFactory.update = { view, json ->
      (view as MaterialControl).model = JSONObject(json)
    }
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    NativeBridge.onActivityCreate(this, intent, shareOwner, savedInstanceState != null)
    super.onCreate(savedInstanceState)
    NativeBridge.preloadDatabase(this)
    updateSystemBars()
  }

  override fun onConfigurationChanged(newConfig: Configuration) {
    super.onConfigurationChanged(newConfig)
    updateSystemBars(newConfig)
  }

  private fun updateSystemBars(config: Configuration = resources.configuration) {
    val light = (config.uiMode and Configuration.UI_MODE_NIGHT_MASK) != Configuration.UI_MODE_NIGHT_YES
    val controller = WindowInsetsControllerCompat(window, window.decorView)
    controller.isAppearanceLightStatusBars = light
    controller.isAppearanceLightNavigationBars = light
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    NativeBridge.onNewIntent(intent)
  }

  override fun onDestroy() {
    if (isFinishing) {
      NativeBridge.onActivityDestroy(shareOwner)
    }
    super.onDestroy()
  }
}
