package dev.amsryq.qrnow

import android.os.Bundle
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultReactActivityDelegate
import com.margelo.nitro.app.qrtools.Gallery
import com.swmansion.rnscreens.fragment.restoration.RNScreensFragmentFactory

class MainActivity : ReactActivity() {
  private val shareOwner = Any()

  override fun onCreate(savedInstanceState: Bundle?) {
    installSplashScreen()
    ConnectedApps.capture(intent)
    SharedPhotos.attach(shareOwner, restoring = savedInstanceState != null)
    if (savedInstanceState == null) SharedPhotos.capture(intent)
    supportFragmentManager.fragmentFactory = RNScreensFragmentFactory()
    super.onCreate(savedInstanceState)
    val app = applicationContext
    qrIO.execute { Gallery.remove(app) }
  }

  override fun onNewIntent(intent: android.content.Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    ConnectedApps.capture(intent)
    if (SharedPhotos.capture(intent)) {
      (application as? MainApplication)?.reactHost?.currentReactContext
        ?.emitDeviceEvent("QRNowSharedPhotos", null)
    }
  }

  override fun onDestroy() {
    if (isFinishing) SharedPhotos.detach(shareOwner)
    super.onDestroy()
  }

  override fun getMainComponentName() = "QRNow"

  override fun createReactActivityDelegate(): ReactActivityDelegate =
    DefaultReactActivityDelegate(this, mainComponentName)
}
