plugins {
  id("com.android.application")
  id("org.jetbrains.kotlin.android")
  id("com.margelo.nitroui")
  id("org.jetbrains.kotlin.plugin.compose")
}

val fixture = providers.environmentVariable("QRNOW_MAESTRO").orNull == "1"
val skipNative = providers.gradleProperty("qrnow.skipNative").orNull == "true"

android {
  namespace = "dev.amsryq.qrnow"
  compileSdk = 37
  buildFeatures.compose = true
  buildFeatures.buildConfig = true
  if (!skipNative) ndkVersion = "29.0.14206865"
  defaultConfig {
    applicationId = "dev.amsryq.qrnow"
    minSdk = 26
    targetSdk = 37
    val bundled = fixture || providers.gradleProperty("qrnow.bundled").orNull == "true"
    buildConfigField("boolean", "BUNDLED", bundled.toString())
    versionCode = 3
    versionName = "0.1.0"
  }
  signingConfigs {
    getByName("debug") {
      storeFile = file("debug.keystore")
      storePassword = "android"
      keyAlias = "androiddebugkey"
      keyPassword = "android"
    }
  }
  buildTypes {
    getByName("debug") {
      if (fixture) applicationIdSuffix = ".maestro"
      signingConfig = signingConfigs.getByName("debug")
    }
    getByName("release") {
      isMinifyEnabled = true
      isShrinkResources = true
      proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
      // Caution! In production, you need to generate your own keystore file.
      // See https://developer.android.com/studio/publish/app-signing.
      signingConfig = signingConfigs.getByName("debug")
    }
  }
}


android {
  defaultConfig.testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
}

dependencies {
  implementation("androidx.compose.material3:material3:1.5.0-beta01")
  implementation("androidx.core:core-splashscreen:1.2.0")
  implementation(project(":runtime"))
  implementation("com.google.zxing:core:3.5.4")
  implementation("androidx.work:work-runtime:2.10.2")
  androidTestImplementation("androidx.test:runner:1.6.2")
  androidTestImplementation("junit:junit:4.13.2")
}

project(":runtime").tasks.matching { it.name == "bundleDebugJavaScript" }.configureEach {
  inputs.property("maestro", fixture)
  if (fixture) inputs.dir(rootProject.file("../tests"))
}
