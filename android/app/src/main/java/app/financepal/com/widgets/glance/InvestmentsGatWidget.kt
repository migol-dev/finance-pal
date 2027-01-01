package app.financepal.com.widgets.glance

import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.glance.ColorFilter
import androidx.glance.GlanceId
import androidx.glance.GlanceModifier
import androidx.glance.Image
import androidx.glance.ImageProvider
import androidx.glance.LocalSize
import androidx.glance.action.actionParametersOf
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetManager
import androidx.glance.appwidget.SizeMode
import androidx.glance.appwidget.action.actionRunCallback
import androidx.glance.appwidget.lazy.LazyColumn
import androidx.glance.appwidget.lazy.items
import androidx.glance.appwidget.provideContent
import androidx.glance.layout.Alignment
import androidx.glance.layout.Column
import androidx.glance.layout.Row
import androidx.glance.layout.Spacer
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.height
import androidx.glance.layout.size
import androidx.glance.layout.width
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextStyle
import androidx.glance.unit.ColorProvider
import app.financepal.com.R
import app.financepal.com.widgets.glance.components.FpActionButton
import app.financepal.com.widgets.glance.components.FpBaseWidgetReceiver
import app.financepal.com.widgets.glance.components.FpCreditYieldAction
import app.financepal.com.widgets.glance.components.FpEmptyState
import app.financepal.com.widgets.glance.components.FpFluidVerticalDivider
import app.financepal.com.widgets.glance.components.FpHeaderRow
import app.financepal.com.widgets.glance.components.FpHorizontalDivider
import app.financepal.com.widgets.glance.components.FpPrivacyIconButton
import app.financepal.com.widgets.glance.components.FpStatusPill
import app.financepal.com.widgets.glance.components.FpWidgetSurface
import app.financepal.com.widgets.glance.components.KEY_ACCOUNT_ID
import app.financepal.com.widgets.glance.components.KEY_AMOUNT_CENTS
import app.financepal.com.widgets.glance.components.loadWidgetContextData
import app.financepal.com.widgets.glance.components.openAppAction
import app.financepal.com.widgets.model.WidgetInstanceConfig
import app.financepal.com.widgets.model.WidgetMoneyFormatter
import app.financepal.com.widgets.model.WidgetSnapshotInvestment
import app.financepal.com.widgets.theme.FP_RESPONSIVE_WIDGET_SIZES
import app.financepal.com.widgets.theme.FpWidgetPalette
import app.financepal.com.widgets.theme.WidgetSizeClass
import app.financepal.com.widgets.theme.WidgetSizeClassResolver

class InvestmentsGatWidget : GlanceAppWidget() {
    override val sizeMode: SizeMode = SizeMode.Responsive(FP_RESPONSIVE_WIDGET_SIZES)

    override suspend fun provideGlance(context: Context, id: GlanceId) {
        val appWidgetId = GlanceAppWidgetManager(context).getAppWidgetId(id)
        provideContent {
            val (snapshot, config, palette) = loadWidgetContextData(context, appWidgetId, "investments_gat")
            val list = snapshot?.investments ?: emptyList()
            if (snapshot == null || list.isEmpty()) {
                FpEmptyState(context, "Inversiones & Cajitas", "Registra una inversión o CETES en /cuentas", palette)
            } else {
                val w = LocalSize.current.width.value
                val h = LocalSize.current.height.value
                InvestmentsContent(list, snapshot.hero.investmentsTotalCents, snapshot.currency, config, palette, w, h)
            }
        }
    }
}

private fun liquidityLabel(inv: WidgetSnapshotInvestment): String {
    return if (inv.liquidity == "instant") "Disponible 24/7" else "Vence en ${inv.daysUntilMaturity ?: 0}d"
}

private fun liquidityShort(inv: WidgetSnapshotInvestment): String {
    return if (inv.liquidity == "instant") "24/7" else "${inv.daysUntilMaturity ?: 0}d"
}

@Composable
private fun InvestmentsContent(
    items: List<WidgetSnapshotInvestment>,
    totalCents: Long,
    currency: String,
    config: WidgetInstanceConfig,
    palette: FpWidgetPalette,
    widthDp: Float,
    heightDp: Float,
) {
    val m = config.isMasked
    val primary = items.first()
    val monthlyTotalCents = items.sumOf { it.monthlyYieldCents }
    val suggestedItem = items.firstOrNull { it.suggestedYieldCents > 0L }
    val singleCell = WidgetSizeClassResolver.isSingleCell(widthDp, heightDp)
    val sizeClass = WidgetSizeClassResolver.resolve(widthDp, heightDp)

    when {
        singleCell -> {
            FpWidgetSurface(palette = palette, padding = 8.dp, onClick = openAppAction("/cuentas", "grupo=investment")) {
                Column(
                    modifier = GlanceModifier.fillMaxSize(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Image(
                        provider = ImageProvider(R.drawable.ic_fp_trending_up),
                        contentDescription = null,
                        colorFilter = ColorFilter.tint(ColorProvider(palette.primary)),
                        modifier = GlanceModifier.size(16.dp),
                    )
                    Spacer(GlanceModifier.height(2.dp))
                    Text(
                        text = primary.name,
                        style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 8.sp, fontWeight = FontWeight.Bold),
                        maxLines = 1,
                    )
                    Text(
                        text = WidgetMoneyFormatter.formatCompactCents(primary.balanceCents, currency, m),
                        style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 11.sp, fontWeight = FontWeight.Bold),
                        maxLines = 1,
                    )
                }
            }
        }
        sizeClass == WidgetSizeClass.MICRO_PILL -> {
            FpWidgetSurface(palette = palette, padding = 8.dp, onClick = openAppAction("/cuentas", "grupo=investment")) {
                Row(modifier = GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        text = primary.name,
                        style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 10.sp, fontWeight = FontWeight.Bold),
                        maxLines = 1,
                        modifier = GlanceModifier.defaultWeight(),
                    )
                    Spacer(GlanceModifier.width(4.dp))
                    FpStatusPill("${primary.annualRatePct}%", palette, "ok")
                }
                Spacer(GlanceModifier.height(2.dp))
                Row(modifier = GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        text = WidgetMoneyFormatter.formatCompactCents(primary.balanceCents, currency, m),
                        style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 16.sp, fontWeight = FontWeight.Bold),
                        maxLines = 1,
                        modifier = GlanceModifier.defaultWeight(),
                    )
                    if (config.showTrendBadges) {
                        Spacer(GlanceModifier.width(4.dp))
                        Text(
                            text = "+${WidgetMoneyFormatter.formatCompactCents(primary.dailyYieldCents, currency, m)}/d",
                            style = TextStyle(color = ColorProvider(palette.primary), fontSize = 9.sp, fontWeight = FontWeight.Bold),
                            maxLines = 1,
                        )
                    }
                }
            }
        }
        sizeClass == WidgetSizeClass.RIBBON_4X1 -> {
            FpWidgetSurface(palette = palette, padding = 10.dp, onClick = openAppAction("/cuentas", "grupo=investment")) {
                Row(
                    modifier = GlanceModifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = GlanceModifier.defaultWeight()) {
                        Text(
                            text = "En inversiones",
                            style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 10.sp, fontWeight = FontWeight.Medium),
                            maxLines = 1,
                        )
                        Text(
                            text = WidgetMoneyFormatter.formatCompactCents(totalCents, currency, m),
                            style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 19.sp, fontWeight = FontWeight.Bold),
                            maxLines = 1,
                        )
                    }
                    if (config.showTrendBadges) {
                        FpStatusPill("+${WidgetMoneyFormatter.formatCompactCents(monthlyTotalCents, currency, m)}/mes", palette, "ok")
                        Spacer(GlanceModifier.width(6.dp))
                    }
                    FpPrivacyIconButton(config, palette, size = 26.dp)
                }
            }
        }
        sizeClass == WidgetSizeClass.SQUARE_2X2 -> {
            FpWidgetSurface(palette = palette, padding = 12.dp, onClick = openAppAction("/cuentas", "grupo=investment")) {
                FpHeaderRow(primary.name, palette) {
                    FpStatusPill("${primary.annualRatePct}% GAT", palette, "ok")
                }
                Spacer(GlanceModifier.height(4.dp))
                Text(
                    text = WidgetMoneyFormatter.formatCompactCents(primary.balanceCents, currency, m),
                    style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 21.sp, fontWeight = FontWeight.Bold),
                    maxLines = 1,
                )
                if (config.showTrendBadges) {
                    Spacer(GlanceModifier.height(2.dp))
                    Text(
                        text = "+${WidgetMoneyFormatter.formatCompactCents(primary.dailyYieldCents, currency, m)}/día · +${WidgetMoneyFormatter.formatCompactCents(primary.monthlyYieldCents, currency, m)}/mes",
                        style = TextStyle(color = ColorProvider(palette.primary), fontSize = 10.sp, fontWeight = FontWeight.Medium),
                        maxLines = 1,
                    )
                }
                Spacer(GlanceModifier.defaultWeight())
                Row(modifier = GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        text = liquidityLabel(primary),
                        style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 10.sp),
                        maxLines = 1,
                        modifier = GlanceModifier.defaultWeight(),
                    )
                    FpPrivacyIconButton(config, palette, size = 26.dp)
                }
            }
        }
        sizeClass == WidgetSizeClass.TOWER_2X3 -> {
            FpWidgetSurface(palette = palette, padding = 12.dp, onClick = openAppAction("/cuentas", "grupo=investment")) {
                FpHeaderRow("Inversiones", palette) {
                    FpPrivacyIconButton(config, palette, size = 28.dp)
                }
                Spacer(GlanceModifier.height(4.dp))
                Row(modifier = GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        text = WidgetMoneyFormatter.formatCompactCents(totalCents, currency, m),
                        style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 22.sp, fontWeight = FontWeight.Bold),
                        maxLines = 1,
                        modifier = GlanceModifier.defaultWeight(),
                    )
                    if (config.showTrendBadges) {
                        Spacer(GlanceModifier.width(4.dp))
                        FpStatusPill("+${WidgetMoneyFormatter.formatCompactCents(monthlyTotalCents, currency, m)}/mes", palette, "ok")
                    }
                }
                Spacer(GlanceModifier.height(6.dp))
                FpHorizontalDivider(palette)
                Spacer(GlanceModifier.height(8.dp))
                for ((index, inv) in items.take(3).withIndex()) {
                    InvestmentRow(inv, currency, m, palette, showDailyYield = false)
                    if (index < items.take(3).lastIndex) Spacer(GlanceModifier.height(10.dp))
                }
            }
        }
        else -> {
            // SPLIT_4X2 and BOARD_4X3
            FpWidgetSurface(palette = palette, padding = 12.dp, onClick = openAppAction("/cuentas", "grupo=investment")) {
                InvestmentsSplitContent(
                    items = items,
                    totalCents = totalCents,
                    monthlyTotalCents = monthlyTotalCents,
                    suggestedItem = suggestedItem,
                    currency = currency,
                    config = config,
                    palette = palette,
                )
                if (sizeClass == WidgetSizeClass.BOARD_4X3) {
                    Spacer(GlanceModifier.height(8.dp))
                    FpHorizontalDivider(palette)
                    Spacer(GlanceModifier.height(8.dp))
                    LazyColumn(modifier = GlanceModifier.fillMaxWidth().defaultWeight()) {
                        items(items) { inv ->
                            InvestmentRow(inv, currency, m, palette, showDailyYield = true)
                            Spacer(GlanceModifier.height(8.dp))
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun InvestmentsSplitContent(
    items: List<WidgetSnapshotInvestment>,
    totalCents: Long,
    monthlyTotalCents: Long,
    suggestedItem: WidgetSnapshotInvestment?,
    currency: String,
    config: WidgetInstanceConfig,
    palette: FpWidgetPalette,
) {
    val m = config.isMasked
    Row(
        modifier = GlanceModifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(modifier = GlanceModifier.defaultWeight()) {
            FpHeaderRow("En inversiones (${items.size})", palette) {
                FpPrivacyIconButton(config, palette, size = 28.dp)
            }
            Spacer(GlanceModifier.height(3.dp))
            Text(
                text = WidgetMoneyFormatter.formatCompactCents(totalCents, currency, m),
                style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 22.sp, fontWeight = FontWeight.Bold),
                maxLines = 1,
            )
            if (config.showTrendBadges) {
                Spacer(GlanceModifier.height(3.dp))
                FpStatusPill("+${WidgetMoneyFormatter.formatCompactCents(monthlyTotalCents, currency, m)}/mes est.", palette, "ok")
            }
            if (config.showQuickActions && suggestedItem != null) {
                Spacer(GlanceModifier.height(6.dp))
                FpActionButton(
                    text = "+ Abonar ${WidgetMoneyFormatter.formatCompactCents(suggestedItem.suggestedYieldCents, currency, m)}",
                    palette = palette,
                    action = actionRunCallback<FpCreditYieldAction>(
                        actionParametersOf(
                            KEY_ACCOUNT_ID to suggestedItem.accountId,
                            KEY_AMOUNT_CENTS to suggestedItem.suggestedYieldCents,
                        ),
                    ),
                    modifier = GlanceModifier.fillMaxWidth(),
                )
            }
        }
        Spacer(GlanceModifier.width(10.dp))
        FpFluidVerticalDivider(palette = palette, height = 88.dp)
        Spacer(GlanceModifier.width(10.dp))
        Column(modifier = GlanceModifier.defaultWeight()) {
            for ((index, inv) in items.take(3).withIndex()) {
                InvestmentCompactRow(inv, currency, m, palette)
                if (index < items.take(3).lastIndex) Spacer(GlanceModifier.height(8.dp))
            }
        }
    }
}

@Composable
private fun InvestmentCompactRow(
    inv: WidgetSnapshotInvestment,
    currency: String,
    masked: Boolean,
    palette: FpWidgetPalette,
) {
    Row(
        modifier = GlanceModifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Image(
            provider = ImageProvider(R.drawable.ic_fp_trending_up),
            contentDescription = null,
            colorFilter = ColorFilter.tint(ColorProvider(palette.primary)),
            modifier = GlanceModifier.size(11.dp),
        )
        Spacer(GlanceModifier.width(4.dp))
        Column(modifier = GlanceModifier.defaultWeight()) {
            Text(
                text = inv.name,
                style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 10.sp, fontWeight = FontWeight.Bold),
                maxLines = 1,
            )
            Text(
                text = "${inv.annualRatePct}% · ${liquidityShort(inv)}",
                style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 8.sp),
                maxLines = 1,
            )
        }
        Spacer(GlanceModifier.width(4.dp))
        Text(
            text = WidgetMoneyFormatter.formatCompactCents(inv.balanceCents, currency, masked),
            style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 10.sp, fontWeight = FontWeight.Bold),
            maxLines = 1,
        )
    }
}

@Composable
private fun InvestmentRow(
    inv: WidgetSnapshotInvestment,
    currency: String,
    masked: Boolean,
    palette: FpWidgetPalette,
    showDailyYield: Boolean,
) {
    Row(
        modifier = GlanceModifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Image(
            provider = ImageProvider(R.drawable.ic_fp_trending_up),
            contentDescription = null,
            colorFilter = ColorFilter.tint(ColorProvider(palette.primary)),
            modifier = GlanceModifier.size(13.dp),
        )
        Spacer(GlanceModifier.width(6.dp))
        Column(modifier = GlanceModifier.defaultWeight()) {
            Text(
                text = inv.name,
                style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 11.sp, fontWeight = FontWeight.Bold),
                maxLines = 1,
            )
            Text(
                text = "${inv.annualRatePct}% GAT · ${liquidityLabel(inv)}",
                style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 9.sp),
                maxLines = 1,
            )
        }
        Spacer(GlanceModifier.width(6.dp))
        Column(horizontalAlignment = Alignment.End) {
            Text(
                text = WidgetMoneyFormatter.formatCompactCents(inv.balanceCents, currency, masked),
                style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 12.sp, fontWeight = FontWeight.Bold),
                maxLines = 1,
            )
            if (showDailyYield) {
                Text(
                    text = "+${WidgetMoneyFormatter.formatCompactCents(inv.dailyYieldCents, currency, masked)}/d",
                    style = TextStyle(color = ColorProvider(palette.primary), fontSize = 8.sp, fontWeight = FontWeight.Medium),
                    maxLines = 1,
                )
            }
        }
    }
}

class InvestmentsGatWidgetReceiver : FpBaseWidgetReceiver() {
    override val glanceAppWidget: GlanceAppWidget = InvestmentsGatWidget()
}
