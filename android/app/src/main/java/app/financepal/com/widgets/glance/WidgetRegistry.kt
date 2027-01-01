package app.financepal.com.widgets.glance

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProviderInfo
import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.widget.RemoteViews
import androidx.annotation.LayoutRes
import androidx.datastore.preferences.core.longPreferencesKey
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetManager
import androidx.glance.appwidget.state.updateAppWidgetState
import androidx.glance.appwidget.updateAll
import androidx.glance.state.PreferencesGlanceStateDefinition
import app.financepal.com.R
import app.financepal.com.widgets.bridge.WidgetUpdateDispatcher
import app.financepal.com.widgets.model.WidgetInstanceConfig
import app.financepal.com.widgets.storage.WidgetEncryptedStore
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

/**
 * Central registry binding all 8 adaptive Glance families to WidgetUpdateDispatcher.
 */
object WidgetRegistry {
    private const val PREFS_NAME = "fp_widget_registry_meta"
    private const val KEY_PREVIEW_SYNC_VERSION = "synced_preview_version_code"

    private val scope = CoroutineScope(Dispatchers.IO)
    val KEY_REFRESH_NONCE = longPreferencesKey("fp_refresh_nonce")

    private data class WidgetFamilySpec(
        val receiverClass: Class<*>,
        val factory: () -> GlanceAppWidget,
        @LayoutRes val previewLayoutRes: Int,
    )

    private val families: Map<String, WidgetFamilySpec> = mapOf(
        "liquidity_pulse" to WidgetFamilySpec(
            LiquidityPulseWidgetReceiver::class.java,
            ::LiquidityPulseWidget,
            R.layout.widget_preview_liquidity_pulse,
        ),
        "quick_capture" to WidgetFamilySpec(
            QuickCaptureWidgetReceiver::class.java,
            ::QuickCaptureWidget,
            R.layout.widget_preview_quick_capture,
        ),
        "goal_spotlight" to WidgetFamilySpec(
            GoalSpotlightWidgetReceiver::class.java,
            ::GoalSpotlightWidget,
            R.layout.widget_preview_goal_spotlight,
        ),
        "budgets_radar" to WidgetFamilySpec(
            BudgetsRadarWidgetReceiver::class.java,
            ::BudgetsRadarWidget,
            R.layout.widget_preview_budgets_radar,
        ),
        "credit_radar" to WidgetFamilySpec(
            CreditRadarWidgetReceiver::class.java,
            ::CreditRadarWidget,
            R.layout.widget_preview_credit_radar,
        ),
        "upcoming_bills" to WidgetFamilySpec(
            UpcomingBillsWidgetReceiver::class.java,
            ::UpcomingBillsWidget,
            R.layout.widget_preview_upcoming_bills,
        ),
        "investments_gat" to WidgetFamilySpec(
            InvestmentsGatWidgetReceiver::class.java,
            ::InvestmentsGatWidget,
            R.layout.widget_preview_investments_gat,
        ),
        "daily_ledger" to WidgetFamilySpec(
            DailyLedgerWidgetReceiver::class.java,
            ::DailyLedgerWidget,
            R.layout.widget_preview_daily_ledger,
        ),
    )

    /**
     * Replaces cached Android 15+ (API 35) system widget picker previews with static,
     * PII-free, rounded-drawable RemoteViews layouts once per app versionCode.
     */
    fun syncSystemWidgetPreviews(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) return
        val appContext = context.applicationContext
        scope.launch {
            try {
                val pkgInfo = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    appContext.packageManager.getPackageInfo(
                        appContext.packageName,
                        PackageManager.PackageInfoFlags.of(0),
                    )
                } else {
                    @Suppress("DEPRECATION")
                    appContext.packageManager.getPackageInfo(appContext.packageName, 0)
                }
                val versionCode = pkgInfo.longVersionCode
                val prefs = appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                if (prefs.getLong(KEY_PREVIEW_SYNC_VERSION, -1L) == versionCode) return@launch

                val manager = AppWidgetManager.getInstance(appContext)
                for ((_, spec) in families) {
                    val provider = ComponentName(appContext, spec.receiverClass)
                    val previewViews = RemoteViews(appContext.packageName, spec.previewLayoutRes)
                    manager.setWidgetPreview(
                        provider,
                        AppWidgetProviderInfo.WIDGET_CATEGORY_HOME_SCREEN,
                        previewViews,
                    )
                }
                prefs.edit().putLong(KEY_PREVIEW_SYNC_VERSION, versionCode).apply()
            } catch (_: Exception) {
                // OEM launchers may throttle setWidgetPreview; safe to retry on next launch.
            }
        }
    }

    fun install() {
        WidgetUpdateDispatcher.receiverClassResolver = { family -> families[family]?.receiverClass }
        WidgetUpdateDispatcher.activeWidgetListingHandler = ::listAllPlacedWidgets
        WidgetUpdateDispatcher.refreshSingleHandler = { context, appWidgetId, family ->
            scope.launch {
                val widget = families[family]?.factory?.invoke() ?: return@launch
                try {
                    val glanceId = GlanceAppWidgetManager(context).getGlanceIdBy(appWidgetId)
                    updateAppWidgetState(context, PreferencesGlanceStateDefinition, glanceId) { prefs ->
                        prefs.toMutablePreferences().apply {
                            this[KEY_REFRESH_NONCE] = System.nanoTime()
                        }
                    }
                    widget.update(context, glanceId)
                } catch (_: Exception) {
                    val ids = GlanceAppWidgetManager(context).getGlanceIds(widget.javaClass)
                    for (gid in ids) {
                        updateAppWidgetState(context, PreferencesGlanceStateDefinition, gid) { prefs ->
                            prefs.toMutablePreferences().apply {
                                this[KEY_REFRESH_NONCE] = System.nanoTime()
                            }
                        }
                    }
                    widget.updateAll(context)
                }
            }
        }
        WidgetUpdateDispatcher.refreshAllHandler = { context ->
            val manager = AppWidgetManager.getInstance(context)
            var count = 0
            for ((_, spec) in families) {
                val ids = manager.getAppWidgetIds(ComponentName(context, spec.receiverClass))
                if (ids.isNotEmpty()) {
                    count += ids.size
                    val widget = spec.factory()
                    scope.launch {
                        val glanceIds = GlanceAppWidgetManager(context).getGlanceIds(widget.javaClass)
                        val nonce = System.nanoTime()
                        for (gid in glanceIds) {
                            updateAppWidgetState(context, PreferencesGlanceStateDefinition, gid) { prefs ->
                                prefs.toMutablePreferences().apply {
                                    this[KEY_REFRESH_NONCE] = nonce
                                }
                            }
                        }
                        widget.updateAll(context)
                    }
                }
            }
            count
        }
    }

    fun detectFamilyForWidgetId(context: Context, appWidgetId: Int): String? {
        val manager = AppWidgetManager.getInstance(context)
        for ((family, spec) in families) {
            val ids = manager.getAppWidgetIds(ComponentName(context, spec.receiverClass))
            if (appWidgetId in ids) return family
        }
        return null
    }

    fun listAllPlacedWidgets(context: Context): List<WidgetInstanceConfig> {
        val manager = AppWidgetManager.getInstance(context)
        val result = mutableListOf<WidgetInstanceConfig>()
        for ((family, spec) in families) {
            val ids = manager.getAppWidgetIds(ComponentName(context, spec.receiverClass))
            for (id in ids) {
                val opts = manager.getAppWidgetOptions(id)
                val wDp = opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 184).coerceAtLeast(56)
                val hDp = opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 176).coerceAtLeast(56)
                val saved = WidgetEncryptedStore.getConfig(context, id, family)
                result.add(saved.copy(family = family, widthDp = wDp, heightDp = hDp))
            }
        }
        return result
    }
}
