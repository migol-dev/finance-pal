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
import androidx.glance.appwidget.provideContent
import androidx.glance.layout.Alignment
import androidx.glance.layout.Column
import androidx.glance.layout.Row
import androidx.glance.layout.Spacer
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.height
import androidx.glance.layout.width
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextStyle
import androidx.glance.unit.ColorProvider
import app.financepal.com.widgets.glance.components.FpActionButton
import app.financepal.com.widgets.glance.components.FpEmptyState
import app.financepal.com.widgets.glance.components.FpHeaderRow
import app.financepal.com.widgets.glance.components.FpPrivacyToggleChip
import app.financepal.com.widgets.glance.components.FpStatusPill
import app.financepal.com.widgets.glance.components.FpVerticalDivider
import app.financepal.com.widgets.glance.components.FpWidgetSurface
import app.financepal.com.widgets.glance.components.loadWidgetContextData
import app.financepal.com.widgets.glance.components.openAppAction
import app.financepal.com.widgets.glance.components.openQuickCaptureAction
import app.financepal.com.widgets.model.WidgetDomainSnapshot
import app.financepal.com.widgets.model.WidgetInstanceConfig
import app.financepal.com.widgets.model.WidgetMoneyFormatter
import app.financepal.com.widgets.theme.FpWidgetPalette
import app.financepal.com.widgets.theme.WidgetSizeClass
import app.financepal.com.widgets.theme.WidgetSizeClassResolver

class LiquidityPulseWidget : GlanceAppWidget() {
    override val sizeMode: SizeMode = SizeMode.Exact

    override suspend fun provideGlance(context: Context, id: GlanceId) {
        val appWidgetId = GlanceAppWidgetManager(context).getAppWidgetId(id)
        provideContent {
            val (snapshot, config, palette) = loadWidgetContextData(context, appWidgetId, "liquidity_pulse")
            if (snapshot == null) {
                FpEmptyState(context, "Finance Pal", "Abre la app para sincronizar tu saldo", palette)
            } else {
                val sizeClass = WidgetSizeClassResolver.resolve(LocalSize.current.width.value, LocalSize.current.height.value)
                LiquidityContent(context, snapshot, config, palette, sizeClass)
            }
        }
    }
}

@Composable
private fun LiquidityContent(
    context: Context,
    snapshot: WidgetDomainSnapshot,
    config: WidgetInstanceConfig,
    palette: FpWidgetPalette,
    sizeClass: WidgetSizeClass,
) {
    val cur = snapshot.currency
    val m = config.isMasked
    val heroText = WidgetMoneyFormatter.formatCents(snapshot.hero.availableMoneyCents, cur, m)
    val trendTone = if (snapshot.hero.trendDirection == "down") "danger" else "ok"

    when (sizeClass) {
        WidgetSizeClass.MICRO_PILL -> {
            FpWidgetSurface(palette = palette, padding = 12.dp, onClick = openAppAction("/")) {
                Text("Disponible", style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 11.sp, fontWeight = FontWeight.Medium))
                Spacer(GlanceModifier.height(2.dp))
                Text(heroText, style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 18.sp, fontWeight = FontWeight.Bold), maxLines = 1)
            }
        }
        WidgetSizeClass.RIBBON_4X1 -> {
            FpWidgetSurface(palette = palette, padding = 12.dp, onClick = openAppAction("/")) {
                Row(modifier = GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Column(modifier = GlanceModifier.defaultWeight()) {
                        Text("Disponible para usar", style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 10.sp, fontWeight = FontWeight.Medium))
                        Text(heroText, style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 20.sp, fontWeight = FontWeight.Bold), maxLines = 1)
                    }
                    FpPrivacyToggleChip(config, palette)
                    Spacer(GlanceModifier.width(6.dp))
                    FpActionButton("+ Gasto", palette, openQuickCaptureAction(context, "expense"))
                }
            }
        }
        WidgetSizeClass.SQUARE_2X2, WidgetSizeClass.TOWER_2X3 -> {
            FpWidgetSurface(palette = palette, onClick = openAppAction("/")) {
                FpHeaderRow("Disponible", palette) { FpPrivacyToggleChip(config, palette) }
                Spacer(GlanceModifier.defaultWeight())
                Text(heroText, style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 22.sp, fontWeight = FontWeight.Bold), maxLines = 1)
                Spacer(GlanceModifier.height(4.dp))
                FpStatusPill("${snapshot.hero.trendPct}% este mes", palette, trendTone)
                Spacer(GlanceModifier.defaultWeight())
                Text(
                    "Efectivo ${WidgetMoneyFormatter.formatCompactCents(snapshot.hero.cashCents, cur, m)} · Débito ${WidgetMoneyFormatter.formatCompactCents(snapshot.hero.debitBankCents, cur, m)}",
                    style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 10.sp),
                    maxLines = 1,
                )
            }
        }
        WidgetSizeClass.SPLIT_4X2, WidgetSizeClass.BOARD_4X3 -> {
            FpWidgetSurface(palette = palette, padding = 16.dp, onClick = openAppAction("/")) {
                Row(modifier = GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Column(modifier = GlanceModifier.defaultWeight()) {
                        FpHeaderRow("Disponible para usar", palette) { FpPrivacyToggleChip(config, palette) }
                        Spacer(GlanceModifier.height(6.dp))
                        Text(heroText, style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 24.sp, fontWeight = FontWeight.Bold), maxLines = 1)
                        Spacer(GlanceModifier.height(4.dp))
                        FpStatusPill("${snapshot.hero.trendPct}% flujo mensual", palette, trendTone)
                        Spacer(GlanceModifier.height(10.dp))
                        FpActionButton("+ Registrar", palette, openQuickCaptureAction(context, "expense"))
                    }
                    Spacer(GlanceModifier.width(12.dp))
                    FpVerticalDivider(palette, 128.dp)
                    Spacer(GlanceModifier.width(12.dp))
                    Column(modifier = GlanceModifier.width(116.dp)) {
                        PillarStat("En inversiones", WidgetMoneyFormatter.formatCompactCents(snapshot.hero.investmentsTotalCents, cur, m), palette)
                        Spacer(GlanceModifier.height(8.dp))
                        PillarStat("En metas", WidgetMoneyFormatter.formatCompactCents(snapshot.hero.goalsSavedCents, cur, m), palette)
                        Spacer(GlanceModifier.height(8.dp))
                        PillarStat("Corte tarjetas", WidgetMoneyFormatter.formatCompactCents(snapshot.hero.creditDueThisCycleCents, cur, m), palette)
                    }
                }
            }
        }
    }
}

@Composable
private fun PillarStat(label: String, value: String, palette: FpWidgetPalette) {
    Column {
        Text(label, style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 10.sp))
        Text(value, style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 13.sp, fontWeight = FontWeight.Bold), maxLines = 1)
    }
}

class LiquidityPulseWidgetReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget: GlanceAppWidget = LiquidityPulseWidget()
}
