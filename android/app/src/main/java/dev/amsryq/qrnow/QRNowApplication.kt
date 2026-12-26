package dev.amsryq.qrnow

import android.app.Application
import androidx.work.Configuration
import com.margelo.nitro.app.librarystore.NativeBridge
import com.margelo.nitroui.runtime.NitroRuntimeLibrary

class QRNowApplication : Application(), Configuration.Provider {
  override fun onCreate() {
    super.onCreate()
    NitroRuntimeLibrary.preload()
    NativeBridge.preloadDatabase(this)
  }

  override val workManagerConfiguration: Configuration
    get() = Configuration.Builder().build()
}
