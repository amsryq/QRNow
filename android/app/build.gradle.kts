plugins {
  id("com.android.application")
  id("org.jetbrains.kotlin.android")
  id("com.facebook.react")
  id("org.jetbrains.kotlin.plugin.compose")
}

android {
  namespace = "dev.amsryq.qrnow"
  compileSdk = 37
  buildFeatures.compose = true
  ndkVersion = "29.0.14206865"
  defaultConfig {
    applicationId = "dev.amsryq.qrnow"
    minSdk = 26
    targetSdk = 37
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

react {
  autolinkLibrariesWithApp()
  if (providers.gradleProperty("qrnow.bundleDebug").orNull?.toBoolean() == true) {
    debuggableVariants.set(listOf("debugOptimized"))
  }
}

android {
  defaultConfig.testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
  sourceSets["test"].resources.srcDir(rootProject.file("../tests/fixtures"))
}

dependencies {
  implementation("androidx.compose.material3:material3:1.5.0-beta01")
  implementation("androidx.core:core-splashscreen:1.2.0")
  implementation("com.facebook.react:react-android")
  implementation("com.facebook.react:hermes-android")
  implementation("com.google.zxing:core:3.5.4")
  implementation("androidx.work:work-runtime:2.10.2")
  testImplementation("junit:junit:4.13.2")
  testImplementation("org.robolectric:robolectric:4.15.1")
  androidTestImplementation("androidx.test:runner:1.6.2")
  androidTestImplementation("junit:junit:4.13.2")
}

// AGP 9 incremental DEX caching can restore a partial dex archive missing MainApplication
// across branch/worktree switches. Local dexing takes <0.5s, so bypass build-cache only here
// instead of passing --no-build-cache globally.
tasks.matching { it.name == "dexBuilderDebug" || it.name == "mergeProjectDexDebug" }.configureEach {
  outputs.cacheIf { false }
}
