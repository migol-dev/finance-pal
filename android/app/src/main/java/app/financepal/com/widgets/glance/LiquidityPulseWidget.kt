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
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetManager
import androidx.glance.appwidget.SizeMode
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
import app.financepal.com.widgets.glance.components.FpCompactIconButton
import app.financepal.com.widgets.glance.components.FpEmptyState
import app.financepal.com.widgets.glance.components.FpFluidProgressBar
import app.financepal.com.widgets.glance.components.FpFluidVerticalDivider
import app.financepal.com.widgets.glance.components.FpHeaderRow
import app.financepal.com.widgets.glance.components.FpHorizontalDivider
import app.financepal.com.widgets.glance.components.FpPrivacyIconButton
import app.financepal.com.widgets.glance.components.FpStatusPill
import app.financepal.com.widgets.glance.components.FpWidgetSurface
import app.financepal.com.widgets.glance.components.loadWidgetContextData
import app.financepal.com.widgets.glance.components.openAppAction
import app.financepal.com.widgets.glance.components.openQuickCaptureAction
import app.financepal.com.widgets.model.WidgetDomainSnapshot
import app.financepal.com.widgets.model.WidgetInstanceConfig
import app.financepal.com.widgets.model.WidgetMoneyFormatter
import app.financepal.com.widgets.theme.FP_RESPONSIVE_WIDGET_SIZES
import app.financepal.com.widgets.theme.FpWidgetPalette
import app.financepal.com.widgets.theme.WidgetSizeClass
import app.financepal.com.widgets.theme.WidgetSizeClassResolver
import kotlin.math.abs

class LiquidityPulseWidget : GlanceAppWidget() {
    override val sizeMode: SizeMode = SizeMode.Responsive(FP_RESPONSIVE_WIDGET_SIZES)

    override suspend fun provideGlance(context: Context, id: GlanceId) {
        val appWidgetId = GlanceAppWidgetManager(context).getAppWidgetId(id)
        provideContent {
            val (snapshot, config, palette) = loadWidgetContextData(context, appWidgetId, "liquidity_pulse")
            if (snapshot == null) {
                FpEmptyState(context, "Finance Pal", "Abre la app para sincronizar tu saldo", palette)
            } else {
                val w = LocalSize.current.width.value
                val h = LocalSize.current.height.value
                LiquidityContent(context, snapshot, config, palette, w, h)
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
    widthDp: Float,
    heightDp: Float,
) {
    val cur = snapshot.currency
    val hero = snapshot.hero
    val m = config.isMasked
    val heroText = WidgetMoneyFormatter.formatCents(hero.availableMoneyCents, cur, m)
    val trendTone = if (hero.trendDirection == "down") "danger" else "ok"
    val trendLabel = "${hero.trendPct}%"
    val singleCell = WidgetSizeClassResolver.isSingleCell(widthDp, heightDp)
    val sizeClass = WidgetSizeClassResolver.resolve(widthDp, heightDp)

    when {
        singleCell -> {
            FpWidgetSurface(palette = palette, padding = 8.dp, onClick = openAppAction("/")) {
                Column(
                    modifier = GlanceModifier.fillMaxSize(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Image(
                        provider = ImageProvider(R.drawable.ic_fp_wallet),
                        contentDescription = null,
                        colorFilter = ColorFilter.tint(ColorProvider(palette.primary)),
                        modifier = GlanceModifier.size(18.dp),
                    )
                    Spacer(GlanceModifier.height(2.dp))
                    Text(
                        text = heroText,
                        style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 13.sp, fontWeight = FontWeight.Bold),
                        maxLines = 1,
                    )
                }
            }
        }
        sizeClass == WidgetSizeClass.MICRO_PILL -> {
            FpWidgetSurface(palette = palette, padding = 8.dp, onClick = openAppAction("/")) {
                Row(
                    modifier = GlanceModifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = "Disponible",
                        style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 10.sp, fontWeight = FontWeight.Bold),
                        maxLines = 1,
                        modifier = GlanceModifier.defaultWeight(),
                    )
                    FpPrivacyIconButton(config, palette, size = 24.dp)
                }
                Spacer(GlanceModifier.height(2.dp))
                Row(
                    modifier = GlanceModifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = heroText,
                        style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 18.sp, fontWeight = FontWeight.Bold),
                        maxLines = 1,
                        modifier = GlanceModifier.defaultWeight(),
                    )
                    if (config.showTrendBadges) {
                        Spacer(GlanceModifier.width(4.dp))
                        FpStatusPill(trendLabel, palette, trendTone)
                    }
                }
            }
        }
        sizeClass == WidgetSizeClass.RIBBON_4X1 -> {
            FpWidgetSurface(palette = palette, padding = 10.dp, onClick = openAppAction("/")) {
                Row(
                    modifier = GlanceModifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = GlanceModifier.defaultWeight()) {
                        Text(
                            text = "Disponible para usar",
                            style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 10.sp, fontWeight = FontWeight.Medium),
                            maxLines = 1,
                        )
                        Row(
                            modifier = GlanceModifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(
                                text = heroText,
                                style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 20.sp, fontWeight = FontWeight.Bold),
                                maxLines = 1,
                                modifier = GlanceModifier.defaultWeight(),
                            )
                            if (config.showTrendBadges) {
                                Spacer(GlanceModifier.width(4.dp))
                                FpStatusPill(trendLabel, palette, trendTone)
                            }
                        }
                    }
                    Spacer(GlanceModifier.width(8.dp))
                    FpPrivacyIconButton(config, palette, size = 26.dp)
                    if (config.showQuickActions) {
                        Spacer(GlanceModifier.width(5.dp))
                        FpCompactIconButton(
                            iconRes = R.drawable.ic_fp_plus,
                            contentDescription = "Registrar movimiento",
                            fg = palette.onPrimary,
                            bg = palette.primary,
                            action = openQuickCaptureAction(context, "expense"),
                            size = 28.dp,
                        )
                    }
                }
            }
        }
        sizeClass == WidgetSizeClass.SQUARE_2X2 -> {
            FpWidgetSurface(palette = palette, padding = 12.dp, onClick = openAppAction("/")) {
                FpHeaderRow("Disponible", palette) {
                    FpPrivacyIconButton(config, palette, size = 28.dp)
                }
                Spacer(GlanceModifier.height(2.dp))
                Text(
                    text = heroText,
                    style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 22.sp, fontWeight = FontWeight.Bold),
                    maxLines = 1,
                )
                Spacer(GlanceModifier.height(3.dp))
                if (config.showTrendBadges) {
                    FpStatusPill("$trendLabel este mes", palette, trendTone)
                }
                Spacer(GlanceModifier.defaultWeight())
                FpHorizontalDivider(palette)
                Spacer(GlanceModifier.height(5.dp))
                Text(
                    text = "Efec. ${WidgetMoneyFormatter.formatCompactCents(hero.cashCents, cur, m)} · Déb. ${WidgetMoneyFormatter.formatCompactCents(hero.debitBankCents, cur, m)}",
                    style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 10.sp),
                    maxLines = 1,
                )
            }
        }
        sizeClass == WidgetSizeClass.TOWER_2X3 -> {
            FpWidgetSurface(palette = palette, padding = 12.dp, onClick = openAppAction("/")) {
                FpHeaderRow("Disponible", palette) {
                    FpPrivacyIconButton(config, palette, size = 28.dp)
                }
                Spacer(GlanceModifier.height(4.dp))
                Text(
                    text = heroText,
                    style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 24.sp, fontWeight = FontWeight.Bold),
                    maxLines = 1,
                )
                Spacer(GlanceModifier.height(6.dp))
                FpHorizontalDivider(palette)
                Spacer(GlanceModifier.height(8.dp))
                PillarInlineRow("Inversiones", WidgetMoneyFormatter.formatCompactCents(hero.investmentsTotalCents, cur, m), R.drawable.ic_fp_trending_up, palette)
                Spacer(GlanceModifier.height(7.dp))
                PillarInlineRow("En metas", WidgetMoneyFormatter.formatCompactCents(hero.goalsSavedCents, cur, m), R.drawable.ic_fp_target, palette)
                Spacer(GlanceModifier.height(7.dp))
                PillarInlineRow("Corte TDC", WidgetMoneyFormatter.formatCompactCents(hero.creditDueThisCycleCents, cur, m), R.drawable.ic_fp_credit_card, palette)
                Spacer(GlanceModifier.defaultWeight())
                if (config.showQuickActions) {
                    FpActionButton(
                        text = "+ Registrar",
                        palette = palette,
                        action = openQuickCaptureAction(context, "expense"),
                        modifier = GlanceModifier.fillMaxWidth(),
                    )
                }
            }
        }
        else -> {
            // SPLIT_4X2 and BOARD_4X3
            FpWidgetSurface(palette = palette, padding = 12.dp, onClick = openAppAction("/")) {
                LiquiditySplitRow(
                    context = context,
                    snapshot = snapshot,
                    config = config,
                    palette = palette,
                    heroText = heroText,
                    trendLabel = trendLabel,
                    trendTone = trendTone,
                )
                if (sizeClass == WidgetSizeClass.BOARD_4X3) {
                    Spacer(GlanceModifier.height(8.dp))
                    FpHorizontalDivider(palette)
                    Spacer(GlanceModifier.height(8.dp))
                    val net = hero.monthlyNetFlowCents
                    val netPct = if (hero.availableMoneyCents > 0L) {
                        (abs(net).toDouble() / hero.availableMoneyCents.toDouble()) * 100.0
                    } else 0.0
                    val netTone = if (net < 0L) "danger" else "ok"
                    val netText = "${if (net >= 0L) "+" else "-"}${WidgetMoneyFormatter.formatCompactCents(abs(net), cur, m)}"
                    Row(
                        modifier = GlanceModifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column(modifier = GlanceModifier.defaultWeight()) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Image(
                                    provider = ImageProvider(R.drawable.ic_fp_wallet),
                                    contentDescription = null,
                                    colorFilter = ColorFilter.tint(ColorProvider(palette.onSurfaceMuted)),
                                    modifier = GlanceModifier.size(12.dp),
                                )
                                Spacer(GlanceModifier.width(4.dp))
                                Text(
                                    text = "Efectivo / Débito",
                                    style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 9.sp, fontWeight = FontWeight.Medium),
                                    maxLines = 1,
                                )
                            }
                            Spacer(GlanceModifier.height(2.dp))
                            Text(
                                text = "${WidgetMoneyFormatter.formatCompactCents(hero.cashCents, cur, m)} · ${WidgetMoneyFormatter.formatCompactCents(hero.debitBankCents, cur, m)}",
                                style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 12.sp, fontWeight = FontWeight.Bold),
                                maxLines = 1,
                            )
                        }
                        Spacer(GlanceModifier.width(12.dp))
                        Column(modifier = GlanceModifier.defaultWeight()) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Image(
                                    provider = ImageProvider(R.drawable.ic_fp_trending_up),
                                    contentDescription = null,
                                    colorFilter = ColorFilter.tint(ColorProvider(palette.onSurfaceMuted)),
                                    modifier = GlanceModifier.size(12.dp),
                                )
                                Spacer(GlanceModifier.width(4.dp))
                                Text(
                                    text = "Flujo neto mensual",
                                    style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 9.sp, fontWeight = FontWeight.Medium),
                                    maxLines = 1,
                                )
                            }
                            Spacer(GlanceModifier.height(2.dp))
                            Text(
                                text = netText,
                                style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 12.sp, fontWeight = FontWeight.Bold),
                                maxLines = 1,
                            )
                            Spacer(GlanceModifier.height(3.dp))
                            FpFluidProgressBar(pct = netPct, palette = palette, tone = netTone, height = 5.dp)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun LiquiditySplitRow(
    context: Context,
    snapshot: WidgetDomainSnapshot,
    config: WidgetInstanceConfig,
    palette: FpWidgetPalette,
    heroText: String,
    trendLabel: String,
    trendTone: String,
) {
    val cur = snapshot.currency
    val hero = snapshot.hero
    val m = config.isMasked
    Row(
        modifier = GlanceModifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(modifier = GlanceModifier.defaultWeight()) {
            FpHeaderRow("Disponible para usar", palette) {
                FpPrivacyIconButton(config, palette, size = 28.dp)
            }
            Spacer(GlanceModifier.height(4.dp))
            Text(
                text = heroText,
                style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 24.sp, fontWeight = FontWeight.Bold),
                maxLines = 1,
            )
            Spacer(GlanceModifier.height(3.dp))
            if (config.showTrendBadges) {
                FpStatusPill("$trendLabel este mes", palette, trendTone)
            }
            if (config.showQuickActions) {
                Spacer(GlanceModifier.height(8.dp))
                FpActionButton(
                    text = "+ Registrar",
                    palette = palette,
                    action = openQuickCaptureAction(context, "expense"),
                )
            }
        }
        Spacer(GlanceModifier.width(10.dp))
        FpFluidVerticalDivider(palette = palette, height = 88.dp)
        Spacer(GlanceModifier.width(10.dp))
        Column(modifier = GlanceModifier.defaultWeight()) {
            PillarRow("Inversiones", WidgetMoneyFormatter.formatCompactCents(hero.investmentsTotalCents, cur, m), R.drawable.ic_fp_trending_up, palette)
            Spacer(GlanceModifier.height(10.dp))
            PillarRow("En metas", WidgetMoneyFormatter.formatCompactCents(hero.goalsSavedCents, cur, m), R.drawable.ic_fp_target, palette)
            Spacer(GlanceModifier.height(10.dp))
            PillarRow("Corte TDC", WidgetMoneyFormatter.formatCompactCents(hero.creditDueThisCycleCents, cur, m), R.drawable.ic_fp_credit_card, palette)
        }
    }
}

@Composable
private fun PillarRow(
    label: String,
    value: String,
    iconRes: Int,
    palette: FpWidgetPalette,
) {
    Row(
        modifier = GlanceModifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Image(
            provider = ImageProvider(iconRes),
            contentDescription = null,
            colorFilter = ColorFilter.tint(ColorProvider(palette.onSurfaceMuted)),
            modifier = GlanceModifier.size(13.dp),
        )
        Spacer(GlanceModifier.width(5.dp))
        Column(modifier = GlanceModifier.defaultWeight()) {
            Text(
                text = label,
                style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 9.sp),
                maxLines = 1,
            )
            Text(
                text = value,
                style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 12.sp, fontWeight = FontWeight.Bold),
                maxLines = 1,
            )
        }
    }
}

@Composable
private fun PillarInlineRow(
    label: String,
    value: String,
    iconRes: Int,
    palette: FpWidgetPalette,
) {
    Row(
        modifier = GlanceModifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Image(
            provider = ImageProvider(iconRes),
            contentDescription = null,
            colorFilter = ColorFilter.tint(ColorProvider(palette.onSurfaceMuted)),
            modifier = GlanceModifier.size(13.dp),
        )
        Spacer(GlanceModifier.width(6.dp))
        Text(
            text = label,
            style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 10.sp),
            maxLines = 1,
            modifier = GlanceModifier.defaultWeight(),
        )
        Spacer(GlanceModifier.width(4.dp))
        Text(
            text = value,
            style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 12.sp, fontWeight = FontWeight.Bold),
            maxLines = 1,
        )
    }
}

class LiquidityPulseWidgetReceiver : FpBaseWidgetReceiver() {
    override val glanceAppWidget: GlanceAppWidget = LiquidityPulseWidget()
}
