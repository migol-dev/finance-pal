package app.financepal.com.widgets.glance

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetManager
import androidx.glance.appwidget.updateAll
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
    private val scope = CoroutineScope(Dispatchers.IO)

    private val entries: Map<String, Pair<Class<*>, () -> GlanceAppWidget>> = mapOf(
        "liquidity_pulse" to (LiquidityPulseWidgetReceiver::class.java to ::LiquidityPulseWidget),
        "quick_capture" to (QuickCaptureWidgetReceiver::class.java to ::QuickCaptureWidget),
        "goal_spotlight" to (GoalSpotlightWidgetReceiver::class.java to ::GoalSpotlightWidget),
        "budgets_radar" to (BudgetsRadarWidgetReceiver::class.java to ::BudgetsRadarWidget),
        "credit_radar" to (CreditRadarWidgetReceiver::class.java to ::CreditRadarWidget),
        "upcoming_bills" to (UpcomingBillsWidgetReceiver::class.java to ::UpcomingBillsWidget),
        "investments_gat" to (InvestmentsGatWidgetReceiver::class.java to ::InvestmentsGatWidget),
        "daily_ledger" to (DailyLedgerWidgetReceiver::class.java to ::DailyLedgerWidget),
    )

    fun install() {
        WidgetUpdateDispatcher.receiverClassResolver = { family -> entries[family]?.first }
        WidgetUpdateDispatcher.activeWidgetListingHandler = ::listAllPlacedWidgets
        WidgetUpdateDispatcher.refreshSingleHandler = { context, appWidgetId, family ->
            scope.launch {
                val widget = entries[family]?.second?.invoke() ?: return@launch
                try {
                    val glanceId = GlanceAppWidgetManager(context).getGlanceIdBy(appWidgetId)
                    widget.update(context, glanceId)
                } catch (_: Exception) {
                    widget.updateAll(context)
                }
            }
        }
        WidgetUpdateDispatcher.refreshAllHandler = { context ->
            val manager = AppWidgetManager.getInstance(context)
            var count = 0
            for ((_, pair) in entries) {
                val ids = manager.getAppWidgetIds(ComponentName(context, pair.first))
                if (ids.isNotEmpty()) {
                    count += ids.size
                    val widget = pair.second()
                    scope.launch { widget.updateAll(context) }
                }
            }
            count
        }
    }

    fun detectFamilyForWidgetId(context: Context, appWidgetId: Int): String? {
        val manager = AppWidgetManager.getInstance(context)
        for ((family, pair) in entries) {
            val ids = manager.getAppWidgetIds(ComponentName(context, pair.first))
            if (appWidgetId in ids) return family
        }
        return null
    }

    fun listAllPlacedWidgets(context: Context): List<WidgetInstanceConfig> {
        val manager = AppWidgetManager.getInstance(context)
        val result = mutableListOf<WidgetInstanceConfig>()
        for ((family, pair) in entries) {
            val ids = manager.getAppWidgetIds(ComponentName(context, pair.first))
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
