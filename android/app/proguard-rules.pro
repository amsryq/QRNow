# Room instantiates the generated WorkManager database by reflection at startup.
-keep class androidx.work.impl.WorkDatabase_Impl { public <init>(); }

# WorkManager stores the worker class name in the job database.
-keepnames class com.margelo.nitro.app.qrtools.** extends androidx.work.ListenableWorker
