package app.financepal.com.widgets.glance

import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.glance.GlanceId
import androidx.glance.GlanceModifier
import androidx.glance.LocalSize
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetManager
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import androidx.glance.appwidget.SizeMode
import androidx.glance.appwidget.lazy.LazyColumn
import androidx.glance.appwidget.lazy.items
import androidx.glance.appwidget.provideContent
import androidx.glance.layout.Column
import androidx.glance.layout.Spacer
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.height
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextStyle
import androidx.glance.unit.ColorProvider
import app.financepal.com.widgets.glance.components.FpEmptyState
import app.financepal.com.widgets.glance.components.FpHeaderRow
import app.financepal.com.widgets.glance.components.FpPrivacyToggleChip
import app.financepal.com.widgets.glance.components.FpProgressBar
import app.financepal.com.widgets.glance.components.FpStatusPill
import app.financepal.com.widgets.glance.components.FpWidgetSurface
import app.financepal.com.widgets.glance.components.loadWidgetContextData
import app.financepal.com.widgets.glance.components.openAppAction
import app.financepal.com.widgets.model.WidgetInstanceConfig
import app.financepal.com.widgets.model.WidgetMoneyFormatter
import app.financepal.com.widgets.model.WidgetSnapshotBudget
import app.financepal.com.widgets.theme.FpWidgetPalette
import app.financepal.com.widgets.theme.WidgetSizeClass
import app.financepal.com.widgets.theme.WidgetSizeClassResolver

class BudgetsRadarWidget : GlanceAppWidget() {
    override val sizeMode: SizeMode = SizeMode.Exact

    override suspend fun provideGlance(context: Context, id: GlanceId) {
        val appWidgetId = GlanceAppWidgetManager(context).getAppWidgetId(id)
        provideContent {
            val (snapshot, config, palette) = loadWidgetContextData(context, appWidgetId, "budgets_radar")
            val list = snapshot?.budgets ?: emptyList()
            if (snapshot == null || list.isEmpty()) {
                FpEmptyState(context, "Presupuestos", "Define topes mensuales en /presupuestos", palette)
            } else {
                val filtered = if (!config.targetBudgetCategories.isNullOrEmpty()) {
                    list.filter { it.category in config.targetBudgetCategories }.ifEmpty { list }
                } else list
                val sizeClass = WidgetSizeClassResolver.resolve(LocalSize.current.width.value, LocalSize.current.height.value)
                BudgetsContent(filtered, snapshot.currency, config, palette, sizeClass)
            }
        }
    }
}

private fun statusText(status: String, pct: Int): String = when (status) {
    "exceeded" -> "Excedido $pct%"
    "warning" -> "Cerca $pct%"
    else -> "En orden $pct%"
}

@Composable
private fun BudgetRow(item: WidgetSnapshotBudget, currency: String, masked: Boolean, palette: FpWidgetPalette, barW: Int) {
    Column(modifier = GlanceModifier.fillMaxWidth()) {
        FpHeaderRow(item.category, palette) {
            Text(statusText(item.status, item.pct.toInt()), style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 10.sp, fontWeight = FontWeight.Bold))
        }
        Spacer(GlanceModifier.height(3.dp))
        FpProgressBar(item.pct, barW.dp, palette, item.status, 6.dp)
        Spacer(GlanceModifier.height(2.dp))
        Text(
            "${WidgetMoneyFormatter.formatCompactCents(item.spentCents, currency, masked)} de ${WidgetMoneyFormatter.formatCompactCents(item.limitCents, currency, masked)}",
            style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 9.sp),
        )
    }
}

@Composable
private fun BudgetsContent(
    items: List<WidgetSnapshotBudget>,
    currency: String,
    config: WidgetInstanceConfig,
    palette: FpWidgetPalette,
    sizeClass: WidgetSizeClass,
) {
    val m = config.isMasked
    val top = items.first()
    when (sizeClass) {
        WidgetSizeClass.MICRO_PILL, WidgetSizeClass.RIBBON_4X1 -> {
            FpWidgetSurface(palette = palette, padding = 12.dp, onClick = openAppAction("/presupuestos")) {
                FpHeaderRow(top.category, palette) { FpStatusPill(statusText(top.status, top.pct.toInt()), palette, top.status) }
                Spacer(GlanceModifier.height(6.dp))
                FpProgressBar(top.pct, if (sizeClass == WidgetSizeClass.RIBBON_4X1) 300.dp else 150.dp, palette, top.status, 7.dp)
            }
        }
        WidgetSizeClass.SQUARE_2X2 -> {
            FpWidgetSurface(palette = palette, onClick = openAppAction("/presupuestos")) {
                FpHeaderRow("Presupuestos", palette) { FpStatusPill(statusText(top.status, top.pct.toInt()), palette, top.status) }
                Spacer(GlanceModifier.defaultWeight())
                Text(top.category, style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 14.sp, fontWeight = FontWeight.Bold))
                Text(WidgetMoneyFormatter.formatCompactCents(top.remainingCents.coerceAtLeast(0), currency, m), style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 22.sp, fontWeight = FontWeight.Bold))
                Text("disponibles este mes", style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 10.sp))
                Spacer(GlanceModifier.height(6.dp))
                FpProgressBar(top.pct, 150.dp, palette, top.status, 7.dp)
            }
        }
        WidgetSizeClass.SPLIT_4X2, WidgetSizeClass.TOWER_2X3 -> {
            FpWidgetSurface(palette = palette, padding = 14.dp, onClick = openAppAction("/presupuestos")) {
                FpHeaderRow("Presupuestos del mes", palette) { FpPrivacyToggleChip(config, palette) }
                Spacer(GlanceModifier.height(8.dp))
                for (b in items.take(3)) {
                    BudgetRow(b, currency, m, palette, if (sizeClass == WidgetSizeClass.SPLIT_4X2) 300 else 150)
                    Spacer(GlanceModifier.height(6.dp))
                }
            }
        }
        WidgetSizeClass.BOARD_4X3 -> {
            FpWidgetSurface(palette = palette, padding = 16.dp, onClick = openAppAction("/presupuestos")) {
                FpHeaderRow("Radar de Presupuestos", palette) { FpPrivacyToggleChip(config, palette) }
                Spacer(GlanceModifier.height(8.dp))
                LazyColumn(modifier = GlanceModifier.fillMaxWidth().defaultWeight()) {
                    items(items) { b ->
                        Column(modifier = GlanceModifier.fillMaxWidth()) {
                            BudgetRow(b, currency, m, palette, 300)
                            Spacer(GlanceModifier.height(8.dp))
                        }
                    }
                }
            }
        }
    }
}

class BudgetsRadarWidgetReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget: GlanceAppWidget = BudgetsRadarWidget()
}
