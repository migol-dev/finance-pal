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
import androidx.glance.action.Action
import androidx.glance.action.actionParametersOf
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetManager
import androidx.glance.appwidget.SizeMode
import androidx.glance.appwidget.action.actionRunCallback
import androidx.glance.appwidget.cornerRadius
import androidx.glance.appwidget.lazy.LazyColumn
import androidx.glance.appwidget.lazy.items
import androidx.glance.appwidget.provideContent
import androidx.glance.background
import androidx.glance.layout.Alignment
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
import app.financepal.com.widgets.glance.components.FpHeaderRow
import app.financepal.com.widgets.glance.components.FpMarkFixedPaidAction
import app.financepal.com.widgets.glance.components.FpPrivacyIconButton
import app.financepal.com.widgets.glance.components.FpStatusPill
import app.financepal.com.widgets.glance.components.FpWidgetSurface
import app.financepal.com.widgets.glance.components.KEY_DUE_ISO
import app.financepal.com.widgets.glance.components.KEY_FIXED_ID
import app.financepal.com.widgets.glance.components.loadWidgetContextData
import app.financepal.com.widgets.glance.components.openAppAction
import app.financepal.com.widgets.model.WidgetInstanceConfig
import app.financepal.com.widgets.model.WidgetMoneyFormatter
import app.financepal.com.widgets.model.WidgetSnapshotUpcomingBill
import app.financepal.com.widgets.theme.FP_RESPONSIVE_WIDGET_SIZES
import app.financepal.com.widgets.theme.FpWidgetPalette
import app.financepal.com.widgets.theme.WidgetSizeClass
import app.financepal.com.widgets.theme.WidgetSizeClassResolver

class UpcomingBillsWidget : GlanceAppWidget() {
    override val sizeMode: SizeMode = SizeMode.Responsive(FP_RESPONSIVE_WIDGET_SIZES)

    override suspend fun provideGlance(context: Context, id: GlanceId) {
        val appWidgetId = GlanceAppWidgetManager(context).getAppWidgetId(id)
        provideContent {
            val (snapshot, config, palette) = loadWidgetContextData(context, appWidgetId, "upcoming_bills")
            val bills = snapshot?.upcomingBills ?: emptyList()
            if (snapshot == null || bills.isEmpty()) {
                FpEmptyState(context, "Próximos Pagos", "Todo al corriente en los próximos 14 días", palette)
            } else {
                val w = LocalSize.current.width.value
                val h = LocalSize.current.height.value
                BillsContent(bills, snapshot.currency, config, palette, w, h)
            }
        }
    }
}

private fun billDaysLabel(days: Int): String = when {
    days < 0 -> "Vencido"
    days == 0 -> "Hoy"
    days == 1 -> "Mañana"
    else -> "En ${days}d"
}

private fun billDaysTone(days: Int): String = when {
    days < 0 -> "danger"
    days <= 2 -> "warning"
    else -> "ok"
}

private fun fixedParts(bill: WidgetSnapshotUpcomingBill): Pair<String, String>? {
    val parts = bill.id.split(":")
    return if (bill.kind == "fixed_item" && parts.size >= 3) parts[1] to parts[2] else null
}

private fun markPaidAction(bill: WidgetSnapshotUpcomingBill): Action? {
    val parts = fixedParts(bill) ?: return null
    return actionRunCallback<FpMarkFixedPaidAction>(
        actionParametersOf(KEY_FIXED_ID to parts.first, KEY_DUE_ISO to parts.second),
    )
}

@Composable
private fun BillsContent(
    bills: List<WidgetSnapshotUpcomingBill>,
    currency: String,
    config: WidgetInstanceConfig,
    palette: FpWidgetPalette,
    widthDp: Float,
    heightDp: Float,
) {
    val m = config.isMasked
    val first = bills.first()
    val singleCell = WidgetSizeClassResolver.isSingleCell(widthDp, heightDp)
    val sizeClass = WidgetSizeClassResolver.resolve(widthDp, heightDp)
    val firstPayAction = markPaidAction(first)

    when {
        singleCell -> {
            FpWidgetSurface(palette = palette, padding = 8.dp, onClick = openAppAction("/fijos")) {
                Column(
                    modifier = GlanceModifier.fillMaxSize(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Image(
                        provider = ImageProvider(R.drawable.ic_fp_calendar),
                        contentDescription = null,
                        colorFilter = ColorFilter.tint(ColorProvider(palette.primary)),
                        modifier = GlanceModifier.size(16.dp),
                    )
                    Spacer(GlanceModifier.height(2.dp))
                    Text(
                        text = billDaysLabel(first.daysUntil),
                        style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 9.sp, fontWeight = FontWeight.Bold),
                        maxLines = 1,
                    )
                    Text(
                        text = WidgetMoneyFormatter.formatCompactCents(first.amountCents, currency, m),
                        style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 12.sp, fontWeight = FontWeight.Bold),
                        maxLines = 1,
                    )
                }
            }
        }
        sizeClass == WidgetSizeClass.MICRO_PILL -> {
            FpWidgetSurface(palette = palette, padding = 8.dp, onClick = openAppAction("/fijos")) {
                Row(modifier = GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        text = "Próximo",
                        style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 9.sp, fontWeight = FontWeight.Bold),
                        maxLines = 1,
                        modifier = GlanceModifier.defaultWeight(),
                    )
                    FpStatusPill(billDaysLabel(first.daysUntil), palette, billDaysTone(first.daysUntil))
                }
                Spacer(GlanceModifier.height(2.dp))
                Row(modifier = GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        text = first.title,
                        style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 11.sp, fontWeight = FontWeight.Bold),
                        maxLines = 1,
                        modifier = GlanceModifier.defaultWeight(),
                    )
                    Spacer(GlanceModifier.width(4.dp))
                    Text(
                        text = WidgetMoneyFormatter.formatCompactCents(first.amountCents, currency, m),
                        style = TextStyle(color = ColorProvider(palette.primary), fontSize = 14.sp, fontWeight = FontWeight.Bold),
                        maxLines = 1,
                    )
                }
            }
        }
        sizeClass == WidgetSizeClass.RIBBON_4X1 -> {
            FpWidgetSurface(palette = palette, padding = 10.dp, onClick = openAppAction("/fijos")) {
                Row(
                    modifier = GlanceModifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = GlanceModifier.defaultWeight()) {
                        Text(
                            text = first.title,
                            style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 12.sp, fontWeight = FontWeight.Bold),
                            maxLines = 1,
                        )
                        Text(
                            text = "${billDaysLabel(first.daysUntil)} · ${first.subtitle}",
                            style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 9.sp),
                            maxLines = 1,
                        )
                    }
                    Spacer(GlanceModifier.width(8.dp))
                    Text(
                        text = WidgetMoneyFormatter.formatCompactCents(first.amountCents, currency, m),
                        style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 15.sp, fontWeight = FontWeight.Bold),
                        maxLines = 1,
                    )
                    if (firstPayAction != null && config.showQuickActions) {
                        Spacer(GlanceModifier.width(6.dp))
                        FpCompactIconButton(
                            iconRes = R.drawable.ic_fp_check,
                            contentDescription = "Marcar ${first.title} pagado",
                            fg = palette.primary,
                            bg = palette.primaryContainer,
                            action = firstPayAction,
                            size = 28.dp,
                        )
                    }
                }
            }
        }
        sizeClass == WidgetSizeClass.SQUARE_2X2 -> {
            FpWidgetSurface(palette = palette, padding = 12.dp, onClick = openAppAction("/fijos")) {
                FpHeaderRow("Próximo pago", palette) {
                    FpStatusPill(billDaysLabel(first.daysUntil), palette, billDaysTone(first.daysUntil))
                }
                Spacer(GlanceModifier.height(6.dp))
                Text(
                    text = first.title,
                    style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 14.sp, fontWeight = FontWeight.Bold),
                    maxLines = 1,
                )
                Text(
                    text = WidgetMoneyFormatter.formatCompactCents(first.amountCents, currency, m),
                    style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 21.sp, fontWeight = FontWeight.Bold),
                    maxLines = 1,
                )
                if (bills.size > 1) {
                    Text(
                        text = "+${bills.size - 1} en 14d",
                        style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 10.sp),
                        maxLines = 1,
                    )
                }
                Spacer(GlanceModifier.defaultWeight())
                if (firstPayAction != null && config.showQuickActions) {
                    FpActionButton(
                        text = "Marcar pagado",
                        palette = palette,
                        action = firstPayAction,
                        filled = false,
                        bgColor = palette.primaryContainer,
                        fgColor = palette.primary,
                        iconRes = R.drawable.ic_fp_check,
                        modifier = GlanceModifier.fillMaxWidth(),
                    )
                }
            }
        }
        sizeClass == WidgetSizeClass.SPLIT_4X2 -> {
            FpWidgetSurface(palette = palette, padding = 12.dp, onClick = openAppAction("/fijos")) {
                FpHeaderRow("Próximos 14 días (${bills.size})", palette) {
                    FpPrivacyIconButton(config, palette, size = 28.dp)
                }
                Spacer(GlanceModifier.height(6.dp))
                for ((index, bill) in bills.take(2).withIndex()) {
                    BillLooseRow(
                        bill = bill,
                        currency = currency,
                        masked = m,
                        palette = palette,
                        showCheck = config.showQuickActions,
                    )
                    if (index < bills.take(2).lastIndex) Spacer(GlanceModifier.height(6.dp))
                }
            }
        }
        sizeClass == WidgetSizeClass.TOWER_2X3 -> {
            FpWidgetSurface(palette = palette, padding = 12.dp, onClick = openAppAction("/fijos")) {
                FpHeaderRow("Agenda 14d", palette) {
                    FpPrivacyIconButton(config, palette, size = 28.dp)
                }
                Spacer(GlanceModifier.height(8.dp))
                for ((index, bill) in bills.take(3).withIndex()) {
                    Column(modifier = GlanceModifier.fillMaxWidth()) {
                        Row(modifier = GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                text = bill.title,
                                style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 11.sp, fontWeight = FontWeight.Bold),
                                maxLines = 1,
                                modifier = GlanceModifier.defaultWeight(),
                            )
                            Spacer(GlanceModifier.width(6.dp))
                            FpStatusPill(billDaysLabel(bill.daysUntil), palette, billDaysTone(bill.daysUntil))
                        }
                        Spacer(GlanceModifier.height(2.dp))
                        Row(modifier = GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                text = bill.subtitle,
                                style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 9.sp),
                                maxLines = 1,
                                modifier = GlanceModifier.defaultWeight(),
                            )
                            Spacer(GlanceModifier.width(6.dp))
                            Text(
                                text = WidgetMoneyFormatter.formatCompactCents(bill.amountCents, currency, m),
                                style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 12.sp, fontWeight = FontWeight.Bold),
                                maxLines = 1,
                            )
                        }
                    }
                    if (index < bills.take(3).lastIndex) Spacer(GlanceModifier.height(8.dp))
                }
            }
        }
        else -> {
            // BOARD_4X3
            FpWidgetSurface(palette = palette, padding = 12.dp, onClick = openAppAction("/fijos")) {
                FpHeaderRow("Agenda 14 días (${bills.size})", palette) {
                    FpPrivacyIconButton(config, palette, size = 28.dp)
                }
                Spacer(GlanceModifier.height(8.dp))
                LazyColumn(modifier = GlanceModifier.fillMaxWidth().defaultWeight()) {
                    items(bills) { b ->
                        BillLooseRow(
                            bill = b,
                            currency = currency,
                            masked = m,
                            palette = palette,
                            showCheck = config.showQuickActions,
                        )
                        Spacer(GlanceModifier.height(6.dp))
                    }
                }
            }
        }
    }
}

@Composable
private fun BillLooseRow(
    bill: WidgetSnapshotUpcomingBill,
    currency: String,
    masked: Boolean,
    palette: FpWidgetPalette,
    showCheck: Boolean,
) {
    val payAction = markPaidAction(bill)
    Row(
        modifier = GlanceModifier
            .fillMaxWidth()
            .cornerRadius(12.dp)
            .background(
                imageProvider = ImageProvider(R.drawable.fp_glance_btn_r12),
                contentScale = ContentScale.FillBounds,
                colorFilter = ColorFilter.tint(ColorProvider(palette.surfaceSubtle)),
            )
            .padding(horizontal = 8.dp, vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(modifier = GlanceModifier.defaultWeight()) {
            Text(
                text = bill.title,
                style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 11.sp, fontWeight = FontWeight.Bold),
                maxLines = 1,
            )
            Text(
                text = "${billDaysLabel(bill.daysUntil)} · ${bill.subtitle}",
                style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 9.sp),
                maxLines = 1,
            )
        }
        Spacer(GlanceModifier.width(6.dp))
        Text(
            text = WidgetMoneyFormatter.formatCompactCents(bill.amountCents, currency, masked),
            style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 12.sp, fontWeight = FontWeight.Bold),
            maxLines = 1,
        )
        if (payAction != null && showCheck) {
            Spacer(GlanceModifier.width(6.dp))
            FpCompactIconButton(
                iconRes = R.drawable.ic_fp_check,
                contentDescription = "Marcar ${bill.title} pagado",
                fg = palette.primary,
                bg = palette.primaryContainer,
                action = payAction,
                size = 28.dp,
            )
        }
    }
}

class UpcomingBillsWidgetReceiver : FpBaseWidgetReceiver() {
    override val glanceAppWidget: GlanceAppWidget = UpcomingBillsWidget()
}
