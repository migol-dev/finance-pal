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
import androidx.glance.layout.Alignment
import androidx.glance.layout.Column
import androidx.glance.layout.Row
import androidx.glance.layout.Spacer
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.height
import androidx.glance.layout.padding
import androidx.glance.layout.width
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextStyle
import androidx.glance.unit.ColorProvider
import app.financepal.com.widgets.glance.components.FpActionButton
import app.financepal.com.widgets.glance.components.FpEmptyState
import app.financepal.com.widgets.glance.components.FpHeaderRow
import app.financepal.com.widgets.glance.components.FpPrivacyToggleChip
import app.financepal.com.widgets.glance.components.FpProgressBar
import app.financepal.com.widgets.glance.components.FpStatusPill
import app.financepal.com.widgets.glance.components.FpWidgetSurface
import app.financepal.com.widgets.glance.components.loadWidgetContextData
import app.financepal.com.widgets.glance.components.openAppAction
import app.financepal.com.widgets.glance.components.openQuickCaptureAction
import app.financepal.com.widgets.model.WidgetDailyPulse
import app.financepal.com.widgets.model.WidgetInstanceConfig
import app.financepal.com.widgets.model.WidgetMoneyFormatter
import app.financepal.com.widgets.theme.FpWidgetPalette
import app.financepal.com.widgets.theme.WidgetSizeClass
import app.financepal.com.widgets.theme.WidgetSizeClassResolver

class DailyLedgerWidget : GlanceAppWidget() {
    override val sizeMode: SizeMode = SizeMode.Exact

    override suspend fun provideGlance(context: Context, id: GlanceId) {
        val appWidgetId = GlanceAppWidgetManager(context).getAppWidgetId(id)
        provideContent {
            val (snapshot, config, palette) = loadWidgetContextData(context, appWidgetId, "daily_ledger")
            if (snapshot == null) {
                FpEmptyState(context, "Pulso Diario", "Abre la app para ver tu actividad reciente", palette)
            } else {
                val sizeClass = WidgetSizeClassResolver.resolve(LocalSize.current.width.value, LocalSize.current.height.value)
                DailyLedgerContent(context, snapshot.dailyPulse, snapshot.currency, config, palette, sizeClass)
            }
        }
    }
}

@Composable
private fun DailyLedgerContent(
    context: Context,
    pulse: WidgetDailyPulse,
    currency: String,
    config: WidgetInstanceConfig,
    palette: FpWidgetPalette,
    sizeClass: WidgetSizeClass,
) {
    val m = config.isMasked
    val allowance = pulse.safeDailyAllowanceCents
    val pct = if (allowance > 0L) (pulse.spentTodayCents.toDouble() / allowance) * 100.0 else 0.0
    val tone = when {
        allowance > 0L && pct >= 100.0 -> "danger"
        allowance > 0L && pct >= 80.0 -> "warning"
        else -> "ok"
    }

    when (sizeClass) {
        WidgetSizeClass.MICRO_PILL, WidgetSizeClass.RIBBON_4X1, WidgetSizeClass.SQUARE_2X2 -> {
            FpWidgetSurface(palette = palette, onClick = openAppAction("/movimientos")) {
                FpHeaderRow("Gastado hoy", palette) { FpStatusPill(if (allowance > 0) "${pct.toInt()}%" else "Hoy", palette, tone) }
                Spacer(GlanceModifier.defaultWeight())
                Text(WidgetMoneyFormatter.formatCents(pulse.spentTodayCents, currency, m), style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 22.sp, fontWeight = FontWeight.Bold))
                if (allowance > 0L) {
                    Text("Margen diario: ${WidgetMoneyFormatter.formatCompactCents(allowance, currency, m)}", style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 10.sp))
                    Spacer(GlanceModifier.height(6.dp))
                    FpProgressBar(pct, 150.dp, palette, tone, 6.dp)
                }
            }
        }
        else -> {
            FpWidgetSurface(palette = palette, padding = 16.dp, onClick = openAppAction("/movimientos")) {
                FpHeaderRow("Últimos movimientos", palette) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        FpPrivacyToggleChip(config, palette)
                        Spacer(GlanceModifier.width(6.dp))
                        FpActionButton("+ Nuevo", palette, openQuickCaptureAction(context, "expense"))
                    }
                }
                Spacer(GlanceModifier.height(8.dp))
                LazyColumn(modifier = GlanceModifier.fillMaxWidth().defaultWeight()) {
                    items(pulse.recentTransactions) { tx ->
                        val sign = if (tx.type == "income") "+" else if (tx.type == "transfer") "⇄ " else "-"
                        val amtColor = if (tx.type == "income") palette.primary else palette.onSurface
                        val sub = if (!tx.msiLabel.isNullOrBlank()) "${tx.accountName} · ${tx.msiLabel}" else "${tx.accountName} · ${tx.category}"
                        Row(modifier = GlanceModifier.fillMaxWidth().padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                            Column(modifier = GlanceModifier.defaultWeight()) {
                                Text(tx.concept, style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 11.sp, fontWeight = FontWeight.Bold), maxLines = 1)
                                Text(sub, style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 9.sp), maxLines = 1)
                            }
                            Spacer(GlanceModifier.width(6.dp))
                            Text(
                                text = "$sign${WidgetMoneyFormatter.formatCompactCents(tx.amountCents, currency, m)}",
                                style = TextStyle(color = ColorProvider(amtColor), fontSize = 11.sp, fontWeight = FontWeight.Bold),
                            )
                        }
                    }
                }
            }
        }
    }
}

class DailyLedgerWidgetReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget: GlanceAppWidget = DailyLedgerWidget()
}
