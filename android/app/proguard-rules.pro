# Room instantiates the generated WorkManager database by reflection at startup.
-keep class androidx.work.impl.WorkDatabase_Impl { public <init>(); }

# WorkManager stores the worker class name in the job database.
-keepnames class com.margelo.nitro.app.qrtools.** extends androidx.work.ListenableWorker

# R8 full mode strips default constructors when firebase-components only keeps the class name.
# ML Kit instantiates ComponentRegistrar implementations by reflection in MlKitInitProvider.
-keep class * implements com.google.firebase.components.ComponentRegistrar {
  public <init>();
}

# ML Kit bundled barcode scanner looks up ModuleDescriptor fields and ThickBarcodeScannerCreator by reflection.
-keep class com.google.android.gms.dynamite.descriptors.com.google.mlkit.dynamite.barcode.ModuleDescriptor {
  *;
}
-keep class com.google.mlkit.vision.barcode.bundled.internal.ThickBarcodeScannerCreator {
  public <init>();
}
