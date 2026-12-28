package dev.amsryq.qrnow

import android.content.Intent
import android.content.res.Configuration
import android.os.Bundle
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts.PickVisualMedia
import com.margelo.nitro.app.librarystore.PhotoPickerHost
import androidx.core.view.WindowInsetsControllerCompat
import com.margelo.nitro.app.librarystore.NativeBridge
import com.margelo.nitroui.runtime.NitroActivity

class MainActivity : NitroActivity(), PhotoPickerHost {
  private var pendingPhoto: ((String?) -> Unit)? = null
  private val photos = registerForActivityResult(PickVisualMedia()) { uri ->
    completePhoto(uri?.toString())
  }

  private fun completePhoto(uri: String?) {
    val callback = pendingPhoto
    pendingPhoto = null
    callback?.invoke(uri)
  }

  override fun pickPhoto(complete: (String?) -> Unit) {
    check(pendingPhoto == null && !isFinishing && !isDestroyed)
    pendingPhoto = complete
    try {
      photos.launch(PickVisualMediaRequest(PickVisualMedia.ImageOnly))
    } catch (error: Exception) {
      pendingPhoto = null
      throw error
    }
  }

  override val useDevServer get() = BuildConfig.DEBUG && (
    !BuildConfig.BUNDLED ||
      (BuildConfig.VERSION_NAME.endsWith("-live-maestro") &&
        intent.getStringExtra("NitroUIDevServerURL") == "http://localhost:8082")
    )
  private val shareOwner = Any()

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
    completePhoto(null)
    if (isFinishing) {
      NativeBridge.onActivityDestroy(shareOwner)
    }
    super.onDestroy()
  }
}
