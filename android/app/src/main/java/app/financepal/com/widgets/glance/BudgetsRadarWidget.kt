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
import app.financepal.com.widgets.glance.components.FpBaseWidgetReceiver
import app.financepal.com.widgets.glance.components.FpEmptyState
import app.financepal.com.widgets.glance.components.FpFluidProgressBar
import app.financepal.com.widgets.glance.components.FpHeaderRow
import app.financepal.com.widgets.glance.components.FpPrivacyIconButton
import app.financepal.com.widgets.glance.components.FpStatusPill
import app.financepal.com.widgets.glance.components.FpWidgetSurface
import app.financepal.com.widgets.glance.components.loadWidgetContextData
import app.financepal.com.widgets.glance.components.openAppAction
import app.financepal.com.widgets.model.WidgetInstanceConfig
import app.financepal.com.widgets.model.WidgetMoneyFormatter
import app.financepal.com.widgets.model.WidgetSnapshotBudget
import app.financepal.com.widgets.theme.FP_RESPONSIVE_WIDGET_SIZES
import app.financepal.com.widgets.theme.FpWidgetPalette
import app.financepal.com.widgets.theme.FpWidgetTheme
import app.financepal.com.widgets.theme.WidgetSizeClass
import app.financepal.com.widgets.theme.WidgetSizeClassResolver

class BudgetsRadarWidget : GlanceAppWidget() {
    override val sizeMode: SizeMode = SizeMode.Responsive(FP_RESPONSIVE_WIDGET_SIZES)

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
                val w = LocalSize.current.width.value
                val h = LocalSize.current.height.value
                BudgetsContent(filtered, snapshot.currency, config, palette, w, h)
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
private fun BudgetsContent(
    items: List<WidgetSnapshotBudget>,
    currency: String,
    config: WidgetInstanceConfig,
    palette: FpWidgetPalette,
    widthDp: Float,
    heightDp: Float,
) {
    val m = config.isMasked
    val top = items.first()
    val singleCell = WidgetSizeClassResolver.isSingleCell(widthDp, heightDp)
    val sizeClass = WidgetSizeClassResolver.resolve(widthDp, heightDp)
    val topRemaining = WidgetMoneyFormatter.formatCompactCents(top.remainingCents.coerceAtLeast(0), currency, m)

    when {
        singleCell -> {
            FpWidgetSurface(palette = palette, padding = 8.dp, onClick = openAppAction("/presupuestos")) {
                Column(
                    modifier = GlanceModifier.fillMaxSize(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Image(
                        provider = ImageProvider(R.drawable.ic_fp_pie_chart),
                        contentDescription = null,
                        colorFilter = ColorFilter.tint(ColorProvider(palette.primary)),
                        modifier = GlanceModifier.size(16.dp),
                    )
                    Spacer(GlanceModifier.height(2.dp))
                    Text(
                        text = top.category,
                        style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 8.sp, fontWeight = FontWeight.Bold),
                        maxLines = 1,
                    )
                    Text(
                        text = "${top.pct.toInt()}%",
                        style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 13.sp, fontWeight = FontWeight.Bold),
                        maxLines = 1,
                    )
                }
            }
        }
        sizeClass == WidgetSizeClass.MICRO_PILL -> {
            FpWidgetSurface(palette = palette, padding = 8.dp, onClick = openAppAction("/presupuestos")) {
                Row(modifier = GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        text = top.category,
                        style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 11.sp, fontWeight = FontWeight.Bold),
                        maxLines = 1,
                        modifier = GlanceModifier.defaultWeight(),
                    )
                    Spacer(GlanceModifier.width(4.dp))
                    Text(
                        text = "${top.pct.toInt()}%",
                        style = TextStyle(color = ColorProvider(palette.primary), fontSize = 11.sp, fontWeight = FontWeight.Bold),
                        maxLines = 1,
                    )
                }
                Spacer(GlanceModifier.height(3.dp))
                FpFluidProgressBar(pct = top.pct, palette = palette, tone = top.status, height = 6.dp)
                Spacer(GlanceModifier.height(3.dp))
                Text(
                    text = "Restan $topRemaining",
                    style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 9.sp),
                    maxLines = 1,
                )
            }
        }
        sizeClass == WidgetSizeClass.RIBBON_4X1 -> {
            FpWidgetSurface(palette = palette, padding = 10.dp, onClick = openAppAction("/presupuestos")) {
                Row(modifier = GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        text = top.category,
                        style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 12.sp, fontWeight = FontWeight.Bold),
                        maxLines = 1,
                        modifier = GlanceModifier.defaultWeight(),
                    )
                    Spacer(GlanceModifier.width(6.dp))
                    FpStatusPill(statusText(top.status, top.pct.toInt()), palette, top.status)
                }
                Spacer(GlanceModifier.height(2.dp))
                Text(
                    text = "${WidgetMoneyFormatter.formatCompactCents(top.spentCents, currency, m)} de ${WidgetMoneyFormatter.formatCompactCents(top.limitCents, currency, m)}",
                    style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 10.sp),
                    maxLines = 1,
                )
                Spacer(GlanceModifier.height(4.dp))
                FpFluidProgressBar(pct = top.pct, palette = palette, tone = top.status, height = 6.dp)
            }
        }
        sizeClass == WidgetSizeClass.SQUARE_2X2 -> {
            FpWidgetSurface(palette = palette, padding = 12.dp, onClick = openAppAction("/presupuestos")) {
                FpHeaderRow("Presupuestos", palette) {
                    FpPrivacyIconButton(config, palette, size = 28.dp)
                }
                Spacer(GlanceModifier.height(2.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Image(
                        provider = ImageProvider(R.drawable.ic_fp_pie_chart),
                        contentDescription = null,
                        colorFilter = ColorFilter.tint(ColorProvider(palette.primary)),
                        modifier = GlanceModifier.size(13.dp),
                    )
                    Spacer(GlanceModifier.width(4.dp))
                    Text(
                        text = top.category,
                        style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 14.sp, fontWeight = FontWeight.Bold),
                        maxLines = 1,
                    )
                }
                Spacer(GlanceModifier.height(2.dp))
                Text(
                    text = topRemaining,
                    style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 21.sp, fontWeight = FontWeight.Bold),
                    maxLines = 1,
                )
                Text(
                    text = "disponibles este mes",
                    style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 10.sp),
                    maxLines = 1,
                )
                Spacer(GlanceModifier.height(4.dp))
                FpStatusPill(statusText(top.status, top.pct.toInt()), palette, top.status)
                Spacer(GlanceModifier.height(6.dp))
                FpFluidProgressBar(pct = top.pct, palette = palette, tone = top.status, height = 7.dp)
            }
        }
        sizeClass == WidgetSizeClass.SPLIT_4X2 -> {
            FpWidgetSurface(palette = palette, padding = 12.dp, onClick = openAppAction("/presupuestos")) {
                FpHeaderRow("Presupuestos del mes", palette) {
                    FpPrivacyIconButton(config, palette, size = 26.dp)
                }
                Spacer(GlanceModifier.height(5.dp))
                for ((index, item) in items.take(2).withIndex()) {
                    val (statusColor, _) = FpWidgetTheme.statusColors(palette, item.status)
                    Column(modifier = GlanceModifier.fillMaxWidth()) {
                        Row(modifier = GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                text = item.category,
                                style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 11.sp, fontWeight = FontWeight.Bold),
                                maxLines = 1,
                                modifier = GlanceModifier.defaultWeight(),
                            )
                            Spacer(GlanceModifier.width(6.dp))
                            Text(
                                text = statusText(item.status, item.pct.toInt()),
                                style = TextStyle(color = ColorProvider(statusColor), fontSize = 9.sp, fontWeight = FontWeight.Bold),
                                maxLines = 1,
                            )
                        }
                        Spacer(GlanceModifier.height(3.dp))
                        FpFluidProgressBar(pct = item.pct, palette = palette, tone = item.status, height = 6.dp)
                        Spacer(GlanceModifier.height(2.dp))
                        Text(
                            text = "${WidgetMoneyFormatter.formatCompactCents(item.spentCents, currency, m)} de ${WidgetMoneyFormatter.formatCompactCents(item.limitCents, currency, m)}",
                            style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 9.sp),
                            maxLines = 1,
                        )
                    }
                    if (index < items.take(2).lastIndex) Spacer(GlanceModifier.height(8.dp))
                }
                if (items.size > 2) {
                    Spacer(GlanceModifier.defaultWeight())
                    Text(
                        text = "+${items.size - 2} categorías más",
                        style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 9.sp, fontWeight = FontWeight.Medium),
                        maxLines = 1,
                    )
                }
            }
        }
        sizeClass == WidgetSizeClass.TOWER_2X3 -> {
            FpWidgetSurface(palette = palette, padding = 12.dp, onClick = openAppAction("/presupuestos")) {
                FpHeaderRow("Presupuestos", palette) {
                    FpPrivacyIconButton(config, palette, size = 26.dp)
                }
                Spacer(GlanceModifier.height(6.dp))
                for ((index, item) in items.take(3).withIndex()) {
                    val (statusColor, _) = FpWidgetTheme.statusColors(palette, item.status)
                    Column(modifier = GlanceModifier.fillMaxWidth()) {
                        Row(modifier = GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                text = item.category,
                                style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 11.sp, fontWeight = FontWeight.Bold),
                                maxLines = 1,
                                modifier = GlanceModifier.defaultWeight(),
                            )
                            Spacer(GlanceModifier.width(6.dp))
                            Text(
                                text = statusText(item.status, item.pct.toInt()),
                                style = TextStyle(color = ColorProvider(statusColor), fontSize = 9.sp, fontWeight = FontWeight.Bold),
                                maxLines = 1,
                            )
                        }
                        Spacer(GlanceModifier.height(2.dp))
                        FpFluidProgressBar(pct = item.pct, palette = palette, tone = item.status, height = 5.dp)
                        Spacer(GlanceModifier.height(2.dp))
                        Text(
                            text = "${WidgetMoneyFormatter.formatCompactCents(item.spentCents, currency, m)} de ${WidgetMoneyFormatter.formatCompactCents(item.limitCents, currency, m)}",
                            style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 8.sp),
                            maxLines = 1,
                        )
                    }
                    if (index < items.take(3).lastIndex) Spacer(GlanceModifier.height(8.dp))
                }
            }
        }
        else -> {
            // BOARD_4X3
            FpWidgetSurface(palette = palette, padding = 12.dp, onClick = openAppAction("/presupuestos")) {
                FpHeaderRow("Radar de Presupuestos", palette) {
                    FpPrivacyIconButton(config, palette, size = 28.dp)
                }
                Spacer(GlanceModifier.height(8.dp))
                LazyColumn(modifier = GlanceModifier.fillMaxWidth().defaultWeight()) {
                    items(items) { b ->
                        Column(modifier = GlanceModifier.fillMaxWidth()) {
                            Row(modifier = GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                                Text(
                                    text = b.category,
                                    style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 12.sp, fontWeight = FontWeight.Bold),
                                    maxLines = 1,
                                    modifier = GlanceModifier.defaultWeight(),
                                )
                                Spacer(GlanceModifier.width(6.dp))
                                FpStatusPill(statusText(b.status, b.pct.toInt()), palette, b.status)
                            }
                            Spacer(GlanceModifier.height(3.dp))
                            FpFluidProgressBar(pct = b.pct, palette = palette, tone = b.status, height = 6.dp)
                            Spacer(GlanceModifier.height(2.dp))
                            Text(
                                text = "${WidgetMoneyFormatter.formatCompactCents(b.spentCents, currency, m)} de ${WidgetMoneyFormatter.formatCompactCents(b.limitCents, currency, m)}",
                                style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 9.sp),
                                maxLines = 1,
                            )
                            Spacer(GlanceModifier.height(10.dp))
                        }
                    }
                }
            }
        }
    }
}

class BudgetsRadarWidgetReceiver : FpBaseWidgetReceiver() {
    override val glanceAppWidget: GlanceAppWidget = BudgetsRadarWidget()
}
