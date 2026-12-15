plugins {
  id("com.android.application")
  id("org.jetbrains.kotlin.android")
  id("com.facebook.react")
}

android {
  namespace = "com.example.qrnow"
  compileSdk = 37
  ndkVersion = "29.0.14206865"
  defaultConfig {
    applicationId = "com.example.qrnow"
    minSdk = 26
    targetSdk = 37
    versionCode = 2
    versionName = "1.1"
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
}

android {
  defaultConfig.testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
  sourceSets["test"].resources.srcDir(rootProject.file("../docs"))
}

dependencies {
  implementation("com.facebook.react:react-android")
  implementation("com.facebook.react:hermes-android")
  implementation("com.google.zxing:core:3.5.4")
  implementation("androidx.work:work-runtime:2.10.2")
  implementation("androidx.activity:activity-ktx:1.10.1")
  testImplementation("junit:junit:4.13.2")
  testImplementation("org.robolectric:robolectric:4.15.1")
  androidTestImplementation("androidx.test:runner:1.6.2")
  androidTestImplementation("junit:junit:4.13.2")
}
