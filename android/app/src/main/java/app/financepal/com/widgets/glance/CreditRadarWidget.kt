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
import app.financepal.com.widgets.glance.components.FpProgressBar
import app.financepal.com.widgets.glance.components.FpStatusPill
import app.financepal.com.widgets.glance.components.FpVerticalDivider
import app.financepal.com.widgets.glance.components.FpWidgetSurface
import app.financepal.com.widgets.glance.components.loadWidgetContextData
import app.financepal.com.widgets.glance.components.openAppAction
import app.financepal.com.widgets.glance.components.openQuickCaptureAction
import app.financepal.com.widgets.model.WidgetInstanceConfig
import app.financepal.com.widgets.model.WidgetMoneyFormatter
import app.financepal.com.widgets.model.WidgetSnapshotCreditCard
import app.financepal.com.widgets.theme.FpWidgetPalette
import app.financepal.com.widgets.theme.WidgetSizeClass
import app.financepal.com.widgets.theme.WidgetSizeClassResolver

class CreditRadarWidget : GlanceAppWidget() {
    override val sizeMode: SizeMode = SizeMode.Exact

    override suspend fun provideGlance(context: Context, id: GlanceId) {
        val appWidgetId = GlanceAppWidgetManager(context).getAppWidgetId(id)
        provideContent {
            val (snapshot, config, palette) = loadWidgetContextData(context, appWidgetId, "credit_radar")
            val cards = snapshot?.creditCards ?: emptyList()
            if (snapshot == null || cards.isEmpty()) {
                FpEmptyState(context, "Tarjetas de Crédito", "Agrega tu tarjeta en /cuentas para ver su corte", palette)
            } else {
                val targetId = config.targetAccountIds?.firstOrNull()
                val primary = cards.find { it.accountId == targetId } ?: cards.first()
                val sizeClass = WidgetSizeClassResolver.resolve(LocalSize.current.width.value, LocalSize.current.height.value)
                CreditContent(context, primary, cards, snapshot.currency, config, palette, sizeClass)
            }
        }
    }
}

private fun dueText(days: Int): String = when {
    days < 0 -> "Venció ${-days}d"
    days == 0 -> "Vence hoy"
    days == 1 -> "Vence mañana"
    else -> "Vence en ${days}d"
}

private fun cardTitle(card: WidgetSnapshotCreditCard): String {
    return if (!card.last4.isNullOrBlank()) "${card.name} ••${card.last4}" else card.name
}

@Composable
private fun CreditContent(
    context: Context,
    card: WidgetSnapshotCreditCard,
    allCards: List<WidgetSnapshotCreditCard>,
    currency: String,
    config: WidgetInstanceConfig,
    palette: FpWidgetPalette,
    sizeClass: WidgetSizeClass,
) {
    val m = config.isMasked
    val dueTone = if (card.daysUntilDue <= 3 && card.paymentToAvoidInterestCents > 0L) "warning" else "ok"
    val usageTone = when (card.utilizationTone) {
        "high" -> "danger"
        "moderate" -> "warning"
        else -> "ok"
    }

    when (sizeClass) {
        WidgetSizeClass.MICRO_PILL, WidgetSizeClass.RIBBON_4X1 -> {
            FpWidgetSurface(palette = palette, padding = 12.dp, onClick = openAppAction("/cuentas", "grupo=credit")) {
                Row(modifier = GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Column(modifier = GlanceModifier.defaultWeight()) {
                        Text(cardTitle(card), style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 10.sp, fontWeight = FontWeight.Bold), maxLines = 1)
                        Text(WidgetMoneyFormatter.formatCents(card.paymentToAvoidInterestCents, currency, m), style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 17.sp, fontWeight = FontWeight.Bold), maxLines = 1)
                    }
                    FpStatusPill(dueText(card.daysUntilDue), palette, dueTone)
                }
            }
        }
        WidgetSizeClass.SQUARE_2X2 -> {
            FpWidgetSurface(palette = palette, onClick = openAppAction("/cuentas", "grupo=credit")) {
                FpHeaderRow(cardTitle(card), palette) { FpStatusPill("Uso ${card.utilizationPct.toInt()}%", palette, usageTone) }
                Spacer(GlanceModifier.defaultWeight())
                Text("Pago sin intereses", style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 10.sp))
                Text(WidgetMoneyFormatter.formatCompactCents(card.paymentToAvoidInterestCents, currency, m), style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 22.sp, fontWeight = FontWeight.Bold))
                Text("${dueText(card.daysUntilDue)} · ${card.activePlansCount} MSI", style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 10.sp))
                Spacer(GlanceModifier.height(6.dp))
                FpProgressBar(card.utilizationPct, 150.dp, palette, usageTone, 6.dp)
            }
        }
        WidgetSizeClass.TOWER_2X3 -> {
            FpWidgetSurface(palette = palette, onClick = openAppAction("/cuentas", "grupo=credit")) {
                FpHeaderRow("Mis Tarjetas", palette) { FpPrivacyToggleChip(config, palette) }
                Spacer(GlanceModifier.height(8.dp))
                for (c in allCards.take(3)) {
                    val cardTone = when (c.utilizationTone) {
                        "high" -> "danger"
                        "moderate" -> "warning"
                        else -> "ok"
                    }
                    Column(modifier = GlanceModifier.fillMaxWidth()) {
                        FpHeaderRow(cardTitle(c), palette) { Text(dueText(c.daysUntilDue), style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 9.sp)) }
                        Text(WidgetMoneyFormatter.formatCompactCents(c.paymentToAvoidInterestCents, currency, m), style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 15.sp, fontWeight = FontWeight.Bold))
                        Spacer(GlanceModifier.height(3.dp))
                        FpProgressBar(c.utilizationPct, 150.dp, palette, cardTone, 5.dp)
                        Spacer(GlanceModifier.height(10.dp))
                    }
                }
            }
        }
        WidgetSizeClass.SPLIT_4X2, WidgetSizeClass.BOARD_4X3 -> {
            FpWidgetSurface(palette = palette, padding = 16.dp, onClick = openAppAction("/cuentas", "grupo=credit")) {
                Row(modifier = GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Column(modifier = GlanceModifier.defaultWeight()) {
                        FpHeaderRow(cardTitle(card), palette) { FpPrivacyToggleChip(config, palette) }
                        Spacer(GlanceModifier.height(4.dp))
                        Text("Pago sin intereses", style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 10.sp))
                        Text(WidgetMoneyFormatter.formatCents(card.paymentToAvoidInterestCents, currency, m), style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 22.sp, fontWeight = FontWeight.Bold), maxLines = 1)
                        Spacer(GlanceModifier.height(4.dp))
                        FpStatusPill(dueText(card.daysUntilDue), palette, dueTone)
                        Spacer(GlanceModifier.height(8.dp))
                        FpActionButton(
                            "Pagar tarjeta", palette,
                            openQuickCaptureAction(context, "transfer", accountId = card.accountId, amountCents = card.paymentToAvoidInterestCents),
                            filled = true,
                        )
                    }
                    Spacer(GlanceModifier.width(12.dp))
                    FpVerticalDivider(palette, 124.dp)
                    Spacer(GlanceModifier.width(12.dp))
                    Column(modifier = GlanceModifier.width(114.dp)) {
                        Text("Uso ${card.utilizationPct.toInt()}%", style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 11.sp, fontWeight = FontWeight.Bold))
                        Spacer(GlanceModifier.height(3.dp))
                        FpProgressBar(card.utilizationPct, 114.dp, palette, usageTone, 6.dp)
                        Spacer(GlanceModifier.height(10.dp))
                        Text("Próximo corte", style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 10.sp))
                        Text(WidgetMoneyFormatter.formatCompactCents(card.nextStatementCents, currency, m), style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 13.sp, fontWeight = FontWeight.Bold))
                        Spacer(GlanceModifier.height(6.dp))
                        Text("MSI diferido: ${WidgetMoneyFormatter.formatCompactCents(card.deferredMsiCents, currency, m)}", style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 9.sp))
                    }
                }
            }
        }
    }
}

class CreditRadarWidgetReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget: GlanceAppWidget = CreditRadarWidget()
}
