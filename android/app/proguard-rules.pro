# Room instantiates the generated WorkManager database by reflection at startup.
-keep class androidx.work.impl.WorkDatabase_Impl { public <init>(); }

# ML Kit discovers registrars from manifest metadata and constructs them by reflection.
-keep class com.google.mlkit.** implements com.google.firebase.components.ComponentRegistrar {
    public <init>();
}
