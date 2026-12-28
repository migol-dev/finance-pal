package app.financepal.com.widgets.glance

import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.glance.GlanceId
import androidx.glance.GlanceModifier
import androidx.glance.LocalSize
import androidx.glance.action.actionParametersOf
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetManager
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import androidx.glance.appwidget.SizeMode
import androidx.glance.appwidget.action.actionRunCallback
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
import app.financepal.com.widgets.glance.components.FpCreditYieldAction
import app.financepal.com.widgets.glance.components.FpEmptyState
import app.financepal.com.widgets.glance.components.FpHeaderRow
import app.financepal.com.widgets.glance.components.FpPrivacyToggleChip
import app.financepal.com.widgets.glance.components.FpStatusPill
import app.financepal.com.widgets.glance.components.FpVerticalDivider
import app.financepal.com.widgets.glance.components.FpWidgetSurface
import app.financepal.com.widgets.glance.components.KEY_ACCOUNT_ID
import app.financepal.com.widgets.glance.components.KEY_AMOUNT_CENTS
import app.financepal.com.widgets.glance.components.loadWidgetContextData
import app.financepal.com.widgets.glance.components.openAppAction
import app.financepal.com.widgets.model.WidgetInstanceConfig
import app.financepal.com.widgets.model.WidgetMoneyFormatter
import app.financepal.com.widgets.model.WidgetSnapshotInvestment
import app.financepal.com.widgets.theme.FpWidgetPalette
import app.financepal.com.widgets.theme.WidgetSizeClass
import app.financepal.com.widgets.theme.WidgetSizeClassResolver

class InvestmentsGatWidget : GlanceAppWidget() {
    override val sizeMode: SizeMode = SizeMode.Exact

    override suspend fun provideGlance(context: Context, id: GlanceId) {
        val appWidgetId = GlanceAppWidgetManager(context).getAppWidgetId(id)
        provideContent {
            val (snapshot, config, palette) = loadWidgetContextData(context, appWidgetId, "investments_gat")
            val list = snapshot?.investments ?: emptyList()
            if (snapshot == null || list.isEmpty()) {
                FpEmptyState(context, "Inversiones & Cajitas", "Registra una inversión o CETES en /cuentas", palette)
            } else {
                val sizeClass = WidgetSizeClassResolver.resolve(LocalSize.current.width.value, LocalSize.current.height.value)
                InvestmentsContent(list, snapshot.hero.investmentsTotalCents, snapshot.currency, config, palette, sizeClass)
            }
        }
    }
}

@Composable
private fun InvestmentsContent(
    items: List<WidgetSnapshotInvestment>,
    totalCents: Long,
    currency: String,
    config: WidgetInstanceConfig,
    palette: FpWidgetPalette,
    sizeClass: WidgetSizeClass,
) {
    val m = config.isMasked
    val primary = items.first()
    val monthlyTotalCents = items.sumOf { it.monthlyYieldCents }

    when (sizeClass) {
        WidgetSizeClass.MICRO_PILL, WidgetSizeClass.RIBBON_4X1, WidgetSizeClass.SQUARE_2X2, WidgetSizeClass.TOWER_2X3 -> {
            FpWidgetSurface(palette = palette, onClick = openAppAction("/cuentas", "grupo=investment")) {
                FpHeaderRow(primary.name, palette) { FpStatusPill("${primary.annualRatePct}% GAT", palette, "ok") }
                Spacer(GlanceModifier.defaultWeight())
                Text(WidgetMoneyFormatter.formatCompactCents(primary.balanceCents, currency, m), style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 22.sp, fontWeight = FontWeight.Bold))
                Text(
                    "+${WidgetMoneyFormatter.formatCents(primary.dailyYieldCents, currency, m)}/día · +${WidgetMoneyFormatter.formatCompactCents(primary.monthlyYieldCents, currency, m)}/mes",
                    style = TextStyle(color = ColorProvider(palette.primary), fontSize = 10.sp, fontWeight = FontWeight.Medium),
                )
                Spacer(GlanceModifier.height(4.dp))
                Text(
                    if (primary.liquidity == "instant") "Disponible 24/7" else "Vence en ${primary.daysUntilMaturity ?: 0}d",
                    style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 10.sp),
                )
            }
        }
        WidgetSizeClass.SPLIT_4X2, WidgetSizeClass.BOARD_4X3 -> {
            FpWidgetSurface(palette = palette, padding = 16.dp, onClick = openAppAction("/cuentas", "grupo=investment")) {
                Row(modifier = GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Column(modifier = GlanceModifier.defaultWeight()) {
                        FpHeaderRow("En inversiones (${items.size})", palette) { FpPrivacyToggleChip(config, palette) }
                        Spacer(GlanceModifier.height(6.dp))
                        Text(WidgetMoneyFormatter.formatCents(totalCents, currency, m), style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 22.sp, fontWeight = FontWeight.Bold), maxLines = 1)
                        Spacer(GlanceModifier.height(4.dp))
                        FpStatusPill("+${WidgetMoneyFormatter.formatCompactCents(monthlyTotalCents, currency, m)} / mes est.", palette, "ok")
                        if (primary.suggestedYieldCents > 0L) {
                            Spacer(GlanceModifier.height(8.dp))
                            FpActionButton(
                                text = "+ Abonar ${WidgetMoneyFormatter.formatCompactCents(primary.suggestedYieldCents, currency, m)}",
                                palette = palette,
                                action = actionRunCallback<FpCreditYieldAction>(
                                    actionParametersOf(
                                        KEY_ACCOUNT_ID to primary.accountId,
                                        KEY_AMOUNT_CENTS to primary.suggestedYieldCents,
                                    ),
                                ),
                            )
                        }
                    }
                    Spacer(GlanceModifier.width(12.dp))
                    FpVerticalDivider(palette, 120.dp)
                    Spacer(GlanceModifier.width(12.dp))
                    Column(modifier = GlanceModifier.width(118.dp)) {
                        for (inv in items.take(3)) {
                            Column {
                                Text("${inv.name} · ${inv.annualRatePct}%", style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 10.sp, fontWeight = FontWeight.Bold), maxLines = 1)
                                Text(
                                    "${WidgetMoneyFormatter.formatCompactCents(inv.balanceCents, currency, m)} · ${if (inv.liquidity == "instant") "24/7" else "${inv.daysUntilMaturity ?: 0}d"}",
                                    style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 9.sp),
                                    maxLines = 1,
                                )
                            }
                            Spacer(GlanceModifier.height(8.dp))
                        }
                    }
                }
            }
        }
    }
}

class InvestmentsGatWidgetReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget: GlanceAppWidget = InvestmentsGatWidget()
}
