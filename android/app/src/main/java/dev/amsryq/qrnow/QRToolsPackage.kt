package dev.amsryq.qrnow

import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider

class QRToolsPackage : BaseReactPackage() {
  override fun createViewManagers(reactContext: ReactApplicationContext) = listOf(MaterialControlManager())

  override fun getModule(name: String, reactContext: ReactApplicationContext) =
    if (name == NativeQRToolsSpec.NAME) QRToolsModule(reactContext) else null

  override fun getReactModuleInfoProvider() = ReactModuleInfoProvider {
    val name = NativeQRToolsSpec.NAME
    mapOf(name to ReactModuleInfo(name, QRToolsModule::class.java.name, false, false, false, true))
  }
}
