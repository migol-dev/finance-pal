# Add project specific ProGuard rules here.
# You can control the set of applied configuration files using the
# proguardFiles setting in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# If your project uses WebView with JS, uncomment the following
# and specify the fully qualified class name to the JavaScript interface
# class:
#-keepclassmembers class fqcn.of.javascript.interface.for.webview {
#   public *;
#}

# AGP 9 R8 strict full mode: Room 2.6.x consumer rule omits {<init>();}, causing
# WorkManager's WorkDatabase_Impl.<init>() to be stripped in minified release builds.
-keep class * extends androidx.room.RoomDatabase {
    <init>();
}
-keep class androidx.work.impl.WorkDatabase_Impl {
    <init>();
}

# Preserve reflective initializers and Glance widget classes under R8 strict mode
-keep class * implements androidx.startup.Initializer {
    <init>();
}
-keep class * extends androidx.glance.appwidget.GlanceAppWidget {
    <init>();
}

# Preserve Gson-serialized widget models, anonymous TypeToken signatures, and Glance receivers/actions
-keepattributes Signature,InnerClasses,EnclosingMethod
-keep class app.financepal.com.widgets.model.** { *; }
-keep class app.financepal.com.widgets.bridge.FinanceWidgetsPlugin { *; }
-keep class * extends androidx.glance.appwidget.GlanceAppWidgetReceiver { *; }
-keep class * implements androidx.glance.appwidget.action.ActionCallback { *; }

# Uncomment this to preserve the line number information for
# debugging stack traces.
#-keepattributes SourceFile,LineNumberTable

# If you keep the line number information, uncomment this to
# hide the original source file name.
#-renamesourcefileattribute SourceFile
