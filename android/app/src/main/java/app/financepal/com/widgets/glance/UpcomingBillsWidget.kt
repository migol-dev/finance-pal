package app.financepal.com.widgets.glance

import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.glance.GlanceId
import androidx.glance.GlanceModifier
import androidx.glance.LocalSize
import androidx.glance.action.actionParametersOf
import androidx.glance.action.clickable
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetManager
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import androidx.glance.appwidget.SizeMode
import androidx.glance.appwidget.action.actionRunCallback
import androidx.glance.appwidget.cornerRadius
import androidx.glance.appwidget.lazy.LazyColumn
import androidx.glance.appwidget.lazy.items
import androidx.glance.appwidget.provideContent
import androidx.glance.background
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
import app.financepal.com.widgets.glance.components.FpMarkFixedPaidAction
import app.financepal.com.widgets.glance.components.FpPrivacyToggleChip
import app.financepal.com.widgets.glance.components.FpStatusPill
import app.financepal.com.widgets.glance.components.FpWidgetSurface
import app.financepal.com.widgets.glance.components.KEY_DUE_ISO
import app.financepal.com.widgets.glance.components.KEY_FIXED_ID
import app.financepal.com.widgets.glance.components.loadWidgetContextData
import app.financepal.com.widgets.glance.components.openAppAction
import app.financepal.com.widgets.model.WidgetInstanceConfig
import app.financepal.com.widgets.model.WidgetMoneyFormatter
import app.financepal.com.widgets.model.WidgetSnapshotUpcomingBill
import app.financepal.com.widgets.theme.FpWidgetPalette
import app.financepal.com.widgets.theme.WidgetSizeClass
import app.financepal.com.widgets.theme.WidgetSizeClassResolver

class UpcomingBillsWidget : GlanceAppWidget() {
    override val sizeMode: SizeMode = SizeMode.Exact

    override suspend fun provideGlance(context: Context, id: GlanceId) {
        val appWidgetId = GlanceAppWidgetManager(context).getAppWidgetId(id)
        provideContent {
            val (snapshot, config, palette) = loadWidgetContextData(context, appWidgetId, "upcoming_bills")
            val bills = snapshot?.upcomingBills ?: emptyList()
            if (snapshot == null || bills.isEmpty()) {
                FpEmptyState(context, "Próximos Pagos", "Todo al corriente en los próximos 14 días", palette)
            } else {
                val sizeClass = WidgetSizeClassResolver.resolve(LocalSize.current.width.value, LocalSize.current.height.value)
                BillsContent(bills, snapshot.currency, config, palette, sizeClass)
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

@Composable
private fun BillRow(bill: WidgetSnapshotUpcomingBill, currency: String, masked: Boolean, palette: FpWidgetPalette) {
    val parts = bill.id.split(":")
    val isFixed = bill.kind == "fixed_item" && parts.size >= 3
    val rowMod = GlanceModifier
        .fillMaxWidth()
        .cornerRadius(10.dp)
        .background(palette.surfaceSubtle)
        .padding(horizontal = 10.dp, vertical = 7.dp)

    Row(modifier = rowMod, verticalAlignment = Alignment.CenterVertically) {
        Column(modifier = GlanceModifier.defaultWeight()) {
            Text(bill.title, style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 11.sp, fontWeight = FontWeight.Bold), maxLines = 1)
            Text("${billDaysLabel(bill.daysUntil)} · ${bill.subtitle}", style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 9.sp), maxLines = 1)
        }
        Spacer(GlanceModifier.width(6.dp))
        val amtMod = if (isFixed) {
            GlanceModifier.clickable(
                actionRunCallback<FpMarkFixedPaidAction>(
                    actionParametersOf(KEY_FIXED_ID to parts[1], KEY_DUE_ISO to parts[2]),
                ),
            )
        } else GlanceModifier
        Text(
            text = "${WidgetMoneyFormatter.formatCompactCents(bill.amountCents, currency, masked)}${if (isFixed) " ✓" else ""}",
            style = TextStyle(color = ColorProvider(palette.primary), fontSize = 11.sp, fontWeight = FontWeight.Bold),
            modifier = amtMod,
        )
    }
}

@Composable
private fun BillsContent(
    bills: List<WidgetSnapshotUpcomingBill>,
    currency: String,
    config: WidgetInstanceConfig,
    palette: FpWidgetPalette,
    sizeClass: WidgetSizeClass,
) {
    val m = config.isMasked
    val first = bills.first()
    when (sizeClass) {
        WidgetSizeClass.MICRO_PILL, WidgetSizeClass.RIBBON_4X1, WidgetSizeClass.SQUARE_2X2 -> {
            val parts = first.id.split(":")
            val isFixed = first.kind == "fixed_item" && parts.size >= 3
            FpWidgetSurface(palette = palette, onClick = openAppAction("/fijos")) {
                FpHeaderRow("Próximo pago", palette) {
                    FpStatusPill(billDaysLabel(first.daysUntil), palette, if (first.daysUntil <= 2) "warning" else "ok")
                }
                Spacer(GlanceModifier.defaultWeight())
                Text(first.title, style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 14.sp, fontWeight = FontWeight.Bold), maxLines = 1)
                Text(WidgetMoneyFormatter.formatCompactCents(first.amountCents, currency, m), style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 22.sp, fontWeight = FontWeight.Bold))
                if (bills.size > 1) {
                    Text("+ ${bills.size - 1} más en 14 días", style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 10.sp))
                }
                if (isFixed) {
                    Spacer(GlanceModifier.height(6.dp))
                    FpActionButton(
                        "✓ Marcar pagado", palette,
                        actionRunCallback<FpMarkFixedPaidAction>(actionParametersOf(KEY_FIXED_ID to parts[1], KEY_DUE_ISO to parts[2])),
                        filled = false, modifier = GlanceModifier.fillMaxWidth(),
                    )
                }
            }
        }
        WidgetSizeClass.SPLIT_4X2, WidgetSizeClass.TOWER_2X3 -> {
            FpWidgetSurface(palette = palette, padding = 14.dp, onClick = openAppAction("/fijos")) {
                FpHeaderRow("Próximos 14 días (${bills.size})", palette) { FpPrivacyToggleChip(config, palette) }
                Spacer(GlanceModifier.height(8.dp))
                for (b in bills.take(3)) {
                    BillRow(b, currency, m, palette)
                    Spacer(GlanceModifier.height(6.dp))
                }
            }
        }
        WidgetSizeClass.BOARD_4X3 -> {
            FpWidgetSurface(palette = palette, padding = 16.dp, onClick = openAppAction("/fijos")) {
                FpHeaderRow("Agenda 14 días (${bills.size})", palette) { FpPrivacyToggleChip(config, palette) }
                Spacer(GlanceModifier.height(8.dp))
                LazyColumn(modifier = GlanceModifier.fillMaxWidth().defaultWeight()) {
                    items(bills) { b ->
                        Column(modifier = GlanceModifier.fillMaxWidth()) {
                            BillRow(b, currency, m, palette)
                            Spacer(GlanceModifier.height(6.dp))
                        }
                    }
                }
            }
        }
    }
}

class UpcomingBillsWidgetReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget: GlanceAppWidget = UpcomingBillsWidget()
}
