package app.financepal.com.widgets.glance

import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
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
import androidx.glance.appwidget.cornerRadius
import androidx.glance.appwidget.lazy.LazyColumn
import androidx.glance.appwidget.lazy.items
import androidx.glance.appwidget.provideContent
import androidx.glance.background
import androidx.glance.layout.Alignment
import androidx.glance.layout.Box
import androidx.glance.layout.Column
import androidx.glance.layout.ContentScale
import androidx.glance.layout.Row
import androidx.glance.layout.Spacer
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.height
import androidx.glance.layout.padding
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
import app.financepal.com.widgets.model.WidgetDailyPulse
import app.financepal.com.widgets.model.WidgetInstanceConfig
import app.financepal.com.widgets.model.WidgetMoneyFormatter
import app.financepal.com.widgets.model.WidgetSnapshotRecentTx
import app.financepal.com.widgets.theme.FP_RESPONSIVE_WIDGET_SIZES
import app.financepal.com.widgets.theme.FpWidgetPalette
import app.financepal.com.widgets.theme.WidgetSizeClass
import app.financepal.com.widgets.theme.WidgetSizeClassResolver

class DailyLedgerWidget : GlanceAppWidget() {
    override val sizeMode: SizeMode = SizeMode.Responsive(FP_RESPONSIVE_WIDGET_SIZES)

    override suspend fun provideGlance(context: Context, id: GlanceId) {
        val appWidgetId = GlanceAppWidgetManager(context).getAppWidgetId(id)
        provideContent {
            val (snapshot, config, palette) = loadWidgetContextData(context, appWidgetId, "daily_ledger")
            if (snapshot == null) {
                FpEmptyState(context, "Pulso Diario", "Abre la app para ver tu actividad reciente", palette)
            } else {
                val w = LocalSize.current.width.value
                val h = LocalSize.current.height.value
                DailyLedgerContent(context, snapshot.dailyPulse, snapshot.currency, config, palette, w, h)
            }
        }
    }
}

private fun txIconRes(type: String): Int = when (type) {
    "income" -> R.drawable.ic_fp_arrow_up_right
    "transfer" -> R.drawable.ic_fp_arrow_left_right
    else -> R.drawable.ic_fp_arrow_down_left
}

private fun txColors(type: String, palette: FpWidgetPalette): Pair<Color, Color> = when (type) {
    "income" -> palette.income to palette.incomeContainer
    "transfer" -> palette.transfer to palette.transferContainer
    else -> palette.expense to palette.expenseContainer
}

private fun txAmountText(
    tx: WidgetSnapshotRecentTx,
    currency: String,
    masked: Boolean,
): String {
    val magnitude = WidgetMoneyFormatter.formatCompactCents(tx.amountCents, currency, masked)
    return when (tx.type) {
        "income" -> "+$magnitude"
        "transfer" -> magnitude
        else -> "-$magnitude"
    }
}

private fun txSubtitle(tx: WidgetSnapshotRecentTx): String {
    return if (!tx.msiLabel.isNullOrBlank()) {
        "${tx.accountName} · ${tx.msiLabel}"
    } else {
        "${tx.accountName} · ${tx.category}"
    }
}

private fun msiBadgeLabel(label: String): String {
    return if (label.contains("MSI", ignoreCase = true)) label else "MSI $label"
}

@Composable
private fun DailyLedgerContent(
    context: Context,
    pulse: WidgetDailyPulse,
    currency: String,
    config: WidgetInstanceConfig,
    palette: FpWidgetPalette,
    widthDp: Float,
    heightDp: Float,
) {
    val m = config.isMasked
    val allowance = pulse.safeDailyAllowanceCents
    val pct = if (allowance > 0L) (pulse.spentTodayCents.toDouble() / allowance) * 100.0 else 0.0
    val tone = when {
        allowance > 0L && pct >= 100.0 -> "danger"
        allowance > 0L && pct >= 80.0 -> "warning"
        else -> "ok"
    }
    val spentText = WidgetMoneyFormatter.formatCents(pulse.spentTodayCents, currency, m)
    val spentCompact = WidgetMoneyFormatter.formatCompactCents(pulse.spentTodayCents, currency, m)
    val marginCompact = WidgetMoneyFormatter.formatCompactCents(allowance, currency, m)
    val singleCell = WidgetSizeClassResolver.isSingleCell(widthDp, heightDp)
    val sizeClass = WidgetSizeClassResolver.resolve(widthDp, heightDp)

    when {
        singleCell -> {
            FpWidgetSurface(palette = palette, padding = 8.dp, onClick = openAppAction("/movimientos")) {
                Column(
                    modifier = GlanceModifier.fillMaxSize(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Image(
                        provider = ImageProvider(R.drawable.ic_fp_receipt),
                        contentDescription = null,
                        colorFilter = ColorFilter.tint(ColorProvider(palette.primary)),
                        modifier = GlanceModifier.size(16.dp),
                    )
                    Spacer(GlanceModifier.height(2.dp))
                    Text(
                        text = "Hoy",
                        style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 8.sp, fontWeight = FontWeight.Bold),
                        maxLines = 1,
                    )
                    Text(
                        text = spentCompact,
                        style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 11.sp, fontWeight = FontWeight.Bold),
                        maxLines = 1,
                    )
                }
            }
        }
        sizeClass == WidgetSizeClass.MICRO_PILL -> {
            FpWidgetSurface(palette = palette, padding = 8.dp, onClick = openAppAction("/movimientos")) {
                Row(modifier = GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        text = "Gastado hoy",
                        style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 9.sp, fontWeight = FontWeight.Bold),
                        maxLines = 1,
                        modifier = GlanceModifier.defaultWeight(),
                    )
                    if (allowance > 0L) {
                        Text(
                            text = "${pct.toInt()}%",
                            style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 9.sp, fontWeight = FontWeight.Bold),
                            maxLines = 1,
                        )
                    }
                }
                Spacer(GlanceModifier.height(2.dp))
                Text(
                    text = spentText,
                    style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 18.sp, fontWeight = FontWeight.Bold),
                    maxLines = 1,
                )
                Spacer(GlanceModifier.height(3.dp))
                FpFluidProgressBar(pct = pct, palette = palette, tone = tone, height = 5.dp)
            }
        }
        sizeClass == WidgetSizeClass.RIBBON_4X1 -> {
            FpWidgetSurface(palette = palette, padding = 10.dp, onClick = openAppAction("/movimientos")) {
                Row(
                    modifier = GlanceModifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = GlanceModifier.defaultWeight()) {
                        Text(
                            text = "Gastado hoy",
                            style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 10.sp, fontWeight = FontWeight.Medium),
                            maxLines = 1,
                        )
                        Text(
                            text = spentText,
                            style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 19.sp, fontWeight = FontWeight.Bold),
                            maxLines = 1,
                        )
                        Spacer(GlanceModifier.height(2.dp))
                        FpFluidProgressBar(pct = pct, palette = palette, tone = tone, height = 5.dp)
                    }
                    Spacer(GlanceModifier.width(8.dp))
                    FpPrivacyIconButton(config, palette, size = 26.dp)
                    if (config.showQuickActions) {
                        Spacer(GlanceModifier.width(5.dp))
                        FpCompactIconButton(
                            iconRes = R.drawable.ic_fp_plus,
                            contentDescription = "Nuevo movimiento",
                            fg = palette.onPrimary,
                            bg = palette.primary,
                            action = openQuickCaptureAction(context, "expense"),
                            size = 30.dp,
                        )
                    }
                }
            }
        }
        sizeClass == WidgetSizeClass.SQUARE_2X2 -> {
            FpWidgetSurface(palette = palette, padding = 12.dp, onClick = openAppAction("/movimientos")) {
                FpHeaderRow("Gastado hoy", palette) {
                    FpPrivacyIconButton(config, palette, size = 28.dp)
                }
                Spacer(GlanceModifier.height(4.dp))
                Text(
                    text = spentText,
                    style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 22.sp, fontWeight = FontWeight.Bold),
                    maxLines = 1,
                )
                if (allowance > 0L) {
                    Text(
                        text = "Margen diario: $marginCompact",
                        style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 10.sp),
                        maxLines = 1,
                    )
                    if (config.showTrendBadges) {
                        Spacer(GlanceModifier.height(4.dp))
                        FpStatusPill("${pct.toInt()}%", palette, tone)
                    }
                }
                Spacer(GlanceModifier.height(6.dp))
                FpFluidProgressBar(pct = pct, palette = palette, tone = tone, height = 7.dp)
            }
        }
        sizeClass == WidgetSizeClass.TOWER_2X3 -> {
            FpWidgetSurface(palette = palette, padding = 12.dp, onClick = openAppAction("/movimientos")) {
                FpHeaderRow("Actividad", palette) {
                    FpPrivacyIconButton(config, palette, size = 28.dp)
                }
                Spacer(GlanceModifier.height(2.dp))
                Text(
                    text = "Hoy $spentCompact",
                    style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 18.sp, fontWeight = FontWeight.Bold),
                    maxLines = 1,
                )
                Spacer(GlanceModifier.height(4.dp))
                FpHorizontalDivider(palette)
                Spacer(GlanceModifier.height(6.dp))
                for ((index, tx) in pulse.recentTransactions.take(4).withIndex()) {
                    TxCompactRow(tx, currency, m, palette)
                    if (index < pulse.recentTransactions.take(4).lastIndex) Spacer(GlanceModifier.height(6.dp))
                }
            }
        }
        sizeClass == WidgetSizeClass.SPLIT_4X2 -> {
            FpWidgetSurface(palette = palette, padding = 12.dp, onClick = openAppAction("/movimientos")) {
                DailySplitContent(
                    context = context,
                    pulse = pulse,
                    spentText = spentText,
                    marginCompact = marginCompact,
                    pct = pct,
                    tone = tone,
                    allowance = allowance,
                    currency = currency,
                    config = config,
                    palette = palette,
                )
            }
        }
        else -> {
            // BOARD_4X3
            FpWidgetSurface(palette = palette, padding = 12.dp, onClick = openAppAction("/movimientos")) {
                FpHeaderRow("Pulso Diario", palette) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        FpPrivacyIconButton(config, palette, size = 28.dp)
                        if (config.showQuickActions) {
                            Spacer(GlanceModifier.width(6.dp))
                            FpCompactIconButton(
                                iconRes = R.drawable.ic_fp_plus,
                                contentDescription = "Nuevo movimiento",
                                fg = palette.onPrimary,
                                bg = palette.primary,
                                action = openQuickCaptureAction(context, "expense"),
                                size = 28.dp,
                            )
                        }
                    }
                }
                Spacer(GlanceModifier.height(6.dp))
                Row(modifier = GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        text = "Hoy $spentCompact / $marginCompact",
                        style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 12.sp, fontWeight = FontWeight.Bold),
                        maxLines = 1,
                        modifier = GlanceModifier.defaultWeight(),
                    )
                    if (config.showTrendBadges && allowance > 0L) {
                        Spacer(GlanceModifier.width(4.dp))
                        FpStatusPill("${pct.toInt()}%", palette, tone)
                    }
                }
                Spacer(GlanceModifier.height(4.dp))
                FpFluidProgressBar(pct = pct, palette = palette, tone = tone, height = 7.dp)
                Spacer(GlanceModifier.height(8.dp))
                FpHorizontalDivider(palette)
                Spacer(GlanceModifier.height(8.dp))
                LazyColumn(modifier = GlanceModifier.fillMaxWidth().defaultWeight()) {
                    items(pulse.recentTransactions.take(10)) { tx ->
                        TxListRow(tx, currency, m, palette)
                        Spacer(GlanceModifier.height(6.dp))
                    }
                }
            }
        }
    }
}

@Composable
private fun DailySplitContent(
    context: Context,
    pulse: WidgetDailyPulse,
    spentText: String,
    marginCompact: String,
    pct: Double,
    tone: String,
    allowance: Long,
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
            Text(
                text = "Gastado hoy",
                style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 10.sp, fontWeight = FontWeight.Medium),
                maxLines = 1,
            )
            Spacer(GlanceModifier.height(2.dp))
            Text(
                text = spentText,
                style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 20.sp, fontWeight = FontWeight.Bold),
                maxLines = 1,
            )
            Spacer(GlanceModifier.height(4.dp))
            FpFluidProgressBar(pct = pct, palette = palette, tone = tone, height = 6.dp)
            Spacer(GlanceModifier.height(3.dp))
            Text(
                text = "Margen $marginCompact",
                style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 9.sp),
                maxLines = 1,
            )
            if (config.showQuickActions) {
                Spacer(GlanceModifier.height(6.dp))
                FpActionButton(
                    text = "+ Nuevo",
                    palette = palette,
                    action = openQuickCaptureAction(context, "expense"),
                    modifier = GlanceModifier.fillMaxWidth(),
                )
            }
        }
        Spacer(GlanceModifier.width(10.dp))
        FpFluidVerticalDivider(palette = palette, height = 88.dp)
        Spacer(GlanceModifier.width(10.dp))
        Column(modifier = GlanceModifier.defaultWeight()) {
            FpHeaderRow("Recientes", palette) {
                FpPrivacyIconButton(config, palette, size = 26.dp)
            }
            Spacer(GlanceModifier.height(4.dp))
            val recent = pulse.recentTransactions.take(3)
            if (recent.isEmpty()) {
                Text(
                    text = "Sin movimientos",
                    style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 9.sp),
                    maxLines = 1,
                )
            } else {
                for ((index, tx) in recent.withIndex()) {
                    TxCompactRow(tx, currency, m, palette)
                    if (index < recent.lastIndex) Spacer(GlanceModifier.height(5.dp))
                }
            }
        }
    }
}

@Composable
private fun TxIconBadge(tx: WidgetSnapshotRecentTx, palette: FpWidgetPalette, sizeDp: Int = 20) {
    val (fg, bg) = txColors(tx.type, palette)
    Box(
        modifier = GlanceModifier
            .size(sizeDp.dp)
            .cornerRadius(7.dp)
            .background(
                imageProvider = ImageProvider(R.drawable.fp_glance_badge_r7),
                contentScale = ContentScale.FillBounds,
                colorFilter = ColorFilter.tint(ColorProvider(bg)),
            ),
        contentAlignment = Alignment.Center,
    ) {
        Image(
            provider = ImageProvider(txIconRes(tx.type)),
            contentDescription = null,
            colorFilter = ColorFilter.tint(ColorProvider(fg)),
            modifier = GlanceModifier.size((sizeDp - 8).dp),
        )
    }
}

@Composable
private fun TxCompactRow(
    tx: WidgetSnapshotRecentTx,
    currency: String,
    masked: Boolean,
    palette: FpWidgetPalette,
) {
    Row(
        modifier = GlanceModifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        TxIconBadge(tx, palette, sizeDp = 20)
        Spacer(GlanceModifier.width(5.dp))
        Column(modifier = GlanceModifier.defaultWeight()) {
            Text(
                text = tx.concept,
                style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 10.sp, fontWeight = FontWeight.Bold),
                maxLines = 1,
            )
            Text(
                text = txSubtitle(tx),
                style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 8.sp),
                maxLines = 1,
            )
        }
        Spacer(GlanceModifier.width(4.dp))
        Text(
            text = txAmountText(tx, currency, masked),
            style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 10.sp, fontWeight = FontWeight.Bold),
            maxLines = 1,
        )
    }
}

@Composable
private fun TxListRow(
    tx: WidgetSnapshotRecentTx,
    currency: String,
    masked: Boolean,
    palette: FpWidgetPalette,
) {
    Row(
        modifier = GlanceModifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        TxIconBadge(tx, palette, sizeDp = 24)
        Spacer(GlanceModifier.width(6.dp))
        Column(modifier = GlanceModifier.defaultWeight()) {
            Text(
                text = tx.concept,
                style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 11.sp, fontWeight = FontWeight.Bold),
                maxLines = 1,
            )
            Text(
                text = txSubtitle(tx),
                style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 9.sp),
                maxLines = 1,
            )
        }
        Spacer(GlanceModifier.width(6.dp))
        Column(horizontalAlignment = Alignment.End) {
            Text(
                text = txAmountText(tx, currency, masked),
                style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 11.sp, fontWeight = FontWeight.Bold),
                maxLines = 1,
            )
            if (!tx.msiLabel.isNullOrBlank()) {
                Spacer(GlanceModifier.height(2.dp))
                Box(
                    modifier = GlanceModifier
                        .cornerRadius(7.dp)
                        .background(
                            imageProvider = ImageProvider(R.drawable.fp_glance_badge_r7),
                            contentScale = ContentScale.FillBounds,
                            colorFilter = ColorFilter.tint(ColorProvider(palette.primaryContainer)),
                        )
                        .padding(horizontal = 5.dp, vertical = 1.dp),
                ) {
                    Text(
                        text = msiBadgeLabel(tx.msiLabel),
                        style = TextStyle(color = ColorProvider(palette.primary), fontSize = 8.sp, fontWeight = FontWeight.Bold),
                        maxLines = 1,
                    )
                }
            }
        }
    }
}

class DailyLedgerWidgetReceiver : FpBaseWidgetReceiver() {
    override val glanceAppWidget: GlanceAppWidget = DailyLedgerWidget()
}
