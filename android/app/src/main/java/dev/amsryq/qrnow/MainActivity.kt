package dev.amsryq.qrnow

import android.app.Activity
import android.os.Bundle
import androidx.activity.result.contract.ActivityResultContracts.StartActivityForResult
import androidx.activity.viewModels
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultReactActivityDelegate
import com.margelo.nitro.app.qrtools.Gallery
import com.swmansion.rnscreens.fragment.restoration.RNScreensFragmentFactory

class MainActivity : ReactActivity() {
  internal val picker by viewModels<Picker>()
  internal val pickResult = registerForActivityResult(StartActivityForResult()) {
    picker.receive(applicationContext, it.resultCode == Activity.RESULT_OK, it.data?.data)
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    installSplashScreen()
    ConnectedApps.capture(intent)
    supportFragmentManager.fragmentFactory = RNScreensFragmentFactory()
    super.onCreate(savedInstanceState)
    val app = applicationContext
    qrIO.execute { Gallery.expire(app) }
  }

  override fun onNewIntent(intent: android.content.Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    ConnectedApps.capture(intent)
  }

  override fun getMainComponentName() = "QRNow"

  override fun createReactActivityDelegate(): ReactActivityDelegate =
    DefaultReactActivityDelegate(this, mainComponentName)
}
