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
import app.financepal.com.widgets.model.WidgetInstanceConfig
import app.financepal.com.widgets.model.WidgetMoneyFormatter
import app.financepal.com.widgets.model.WidgetSnapshotCreditCard
import app.financepal.com.widgets.theme.FP_RESPONSIVE_WIDGET_SIZES
import app.financepal.com.widgets.theme.FpWidgetPalette
import app.financepal.com.widgets.theme.WidgetSizeClass
import app.financepal.com.widgets.theme.WidgetSizeClassResolver

class CreditRadarWidget : GlanceAppWidget() {
    override val sizeMode: SizeMode = SizeMode.Responsive(FP_RESPONSIVE_WIDGET_SIZES)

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
                val w = LocalSize.current.width.value
                val h = LocalSize.current.height.value
                CreditContent(context, primary, cards, snapshot.currency, config, palette, w, h)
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

private fun usageTone(card: WidgetSnapshotCreditCard): String = when (card.utilizationTone) {
    "high" -> "danger"
    "moderate" -> "warning"
    else -> "ok"
}

private fun payCardAction(context: Context, card: WidgetSnapshotCreditCard): Action {
    // The credit card is the DESTINATION of the transfer (never the source account).
    return openQuickCaptureAction(
        context = context,
        mode = "transfer",
        toAccountId = card.accountId,
        concept = "Pago ${card.name}",
        amountCents = card.paymentToAvoidInterestCents,
    )
}

@Composable
private fun CreditContent(
    context: Context,
    card: WidgetSnapshotCreditCard,
    allCards: List<WidgetSnapshotCreditCard>,
    currency: String,
    config: WidgetInstanceConfig,
    palette: FpWidgetPalette,
    widthDp: Float,
    heightDp: Float,
) {
    val m = config.isMasked
    val dueTone = if (card.daysUntilDue <= 3 && card.paymentToAvoidInterestCents > 0L) "warning" else "ok"
    val singleCell = WidgetSizeClassResolver.isSingleCell(widthDp, heightDp)
    val sizeClass = WidgetSizeClassResolver.resolve(widthDp, heightDp)
    val paymentText = WidgetMoneyFormatter.formatCents(card.paymentToAvoidInterestCents, currency, m)

    when {
        singleCell -> {
            FpWidgetSurface(palette = palette, padding = 8.dp, onClick = openAppAction("/cuentas", "grupo=credit")) {
                Column(
                    modifier = GlanceModifier.fillMaxSize(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Image(
                        provider = ImageProvider(R.drawable.ic_fp_credit_card),
                        contentDescription = null,
                        colorFilter = ColorFilter.tint(ColorProvider(palette.primary)),
                        modifier = GlanceModifier.size(16.dp),
                    )
                    Spacer(GlanceModifier.height(2.dp))
                    Text(
                        text = card.name,
                        style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 8.sp, fontWeight = FontWeight.Bold),
                        maxLines = 1,
                    )
                    Text(
                        text = paymentText,
                        style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 11.sp, fontWeight = FontWeight.Bold),
                        maxLines = 1,
                    )
                }
            }
        }
        sizeClass == WidgetSizeClass.MICRO_PILL -> {
            FpWidgetSurface(palette = palette, padding = 8.dp, onClick = openAppAction("/cuentas", "grupo=credit")) {
                Row(modifier = GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        text = cardTitle(card),
                        style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 10.sp, fontWeight = FontWeight.Bold),
                        maxLines = 1,
                        modifier = GlanceModifier.defaultWeight(),
                    )
                    Spacer(GlanceModifier.width(4.dp))
                    FpStatusPill(dueText(card.daysUntilDue), palette, dueTone)
                }
                Spacer(GlanceModifier.height(1.dp))
                Text(
                    text = "Pago sin intereses",
                    style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 8.sp),
                    maxLines = 1,
                )
                Text(
                    text = paymentText,
                    style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 17.sp, fontWeight = FontWeight.Bold),
                    maxLines = 1,
                )
            }
        }
        sizeClass == WidgetSizeClass.RIBBON_4X1 -> {
            FpWidgetSurface(palette = palette, padding = 10.dp, onClick = openAppAction("/cuentas", "grupo=credit")) {
                Row(
                    modifier = GlanceModifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = GlanceModifier.defaultWeight()) {
                        Text(
                            text = cardTitle(card),
                            style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 10.sp, fontWeight = FontWeight.Bold),
                            maxLines = 1,
                        )
                        Text(
                            text = paymentText,
                            style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 19.sp, fontWeight = FontWeight.Bold),
                            maxLines = 1,
                        )
                    }
                    Spacer(GlanceModifier.width(8.dp))
                    Column(modifier = GlanceModifier.defaultWeight()) {
                        Text(
                            text = "Uso ${card.utilizationPct.toInt()}%",
                            style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 9.sp, fontWeight = FontWeight.Medium),
                            maxLines = 1,
                        )
                        Spacer(GlanceModifier.height(3.dp))
                        FpFluidProgressBar(pct = card.utilizationPct, palette = palette, tone = usageTone(card), height = 6.dp)
                    }
                    Spacer(GlanceModifier.width(8.dp))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        FpStatusPill(dueText(card.daysUntilDue), palette, dueTone)
                        Spacer(GlanceModifier.width(4.dp))
                        FpPrivacyIconButton(config, palette, size = 26.dp)
                    }
                }
            }
        }
        sizeClass == WidgetSizeClass.SQUARE_2X2 -> {
            FpWidgetSurface(palette = palette, padding = 12.dp, onClick = openAppAction("/cuentas", "grupo=credit")) {
                FpHeaderRow(cardTitle(card), palette) {
                    FpPrivacyIconButton(config, palette, size = 28.dp)
                }
                Spacer(GlanceModifier.height(4.dp))
                Text(
                    text = "Pago sin intereses",
                    style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 10.sp),
                    maxLines = 1,
                )
                Row(modifier = GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        text = WidgetMoneyFormatter.formatCents(card.paymentToAvoidInterestCents, currency, m),
                        style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 21.sp, fontWeight = FontWeight.Bold),
                        maxLines = 1,
                        modifier = GlanceModifier.defaultWeight(),
                    )
                    Spacer(GlanceModifier.width(4.dp))
                    FpStatusPill(dueText(card.daysUntilDue), palette, dueTone)
                }
                Spacer(GlanceModifier.height(2.dp))
                Row(modifier = GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        text = "${card.activePlansCount} MSI",
                        style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 10.sp),
                        maxLines = 1,
                        modifier = GlanceModifier.defaultWeight(),
                    )
                    Text(
                        text = "Uso ${card.utilizationPct.toInt()}%",
                        style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 9.sp),
                        maxLines = 1,
                    )
                }
                Spacer(GlanceModifier.height(6.dp))
                FpFluidProgressBar(pct = card.utilizationPct, palette = palette, tone = usageTone(card), height = 7.dp)
            }
        }
        sizeClass == WidgetSizeClass.TOWER_2X3 -> {
            FpWidgetSurface(palette = palette, padding = 12.dp, onClick = openAppAction("/cuentas", "grupo=credit")) {
                FpHeaderRow("Mis Tarjetas", palette) {
                    FpPrivacyIconButton(config, palette, size = 28.dp)
                }
                Spacer(GlanceModifier.height(8.dp))
                for ((index, c) in allCards.take(3).withIndex()) {
                    Column(modifier = GlanceModifier.fillMaxWidth()) {
                        Row(modifier = GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                text = cardTitle(c),
                                style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 11.sp, fontWeight = FontWeight.Bold),
                                maxLines = 1,
                                modifier = GlanceModifier.defaultWeight(),
                            )
                            Spacer(GlanceModifier.width(6.dp))
                            Text(
                                text = WidgetMoneyFormatter.formatCompactCents(c.paymentToAvoidInterestCents, currency, m),
                                style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 12.sp, fontWeight = FontWeight.Bold),
                                maxLines = 1,
                            )
                        }
                        Spacer(GlanceModifier.height(2.dp))
                        Row(modifier = GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                text = "Uso ${c.utilizationPct.toInt()}% · ${c.activePlansCount} MSI",
                                style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 9.sp),
                                maxLines = 1,
                                modifier = GlanceModifier.defaultWeight(),
                            )
                            Text(
                                text = dueText(c.daysUntilDue),
                                style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 9.sp),
                                maxLines = 1,
                            )
                        }
                        Spacer(GlanceModifier.height(3.dp))
                        FpFluidProgressBar(pct = c.utilizationPct, palette = palette, tone = usageTone(c), height = 5.dp)
                    }
                    if (index < allCards.take(3).lastIndex) Spacer(GlanceModifier.height(10.dp))
                }
            }
        }
        else -> {
            // SPLIT_4X2 and BOARD_4X3
            FpWidgetSurface(
                palette = palette,
                padding = if (sizeClass == WidgetSizeClass.BOARD_4X3) 10.dp else 12.dp,
                onClick = openAppAction("/cuentas", "grupo=credit"),
            ) {
                CreditSplitContent(context, card, currency, config, palette)
                if (sizeClass == WidgetSizeClass.BOARD_4X3) {
                    val secondary = allCards.filter { it.accountId != card.accountId }.take(2)
                    if (secondary.isNotEmpty()) {
                        Spacer(GlanceModifier.height(6.dp))
                        FpHorizontalDivider(palette)
                        Spacer(GlanceModifier.height(6.dp))
                        for ((index, c) in secondary.withIndex()) {
                            CreditSecondaryRow(c, currency, m, palette)
                            if (index < secondary.lastIndex) Spacer(GlanceModifier.height(6.dp))
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun CreditSplitContent(
    context: Context,
    card: WidgetSnapshotCreditCard,
    currency: String,
    config: WidgetInstanceConfig,
    palette: FpWidgetPalette,
) {
    val m = config.isMasked
    val dueTone = if (card.daysUntilDue <= 3 && card.paymentToAvoidInterestCents > 0L) "warning" else "ok"
    Row(
        modifier = GlanceModifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(modifier = GlanceModifier.defaultWeight()) {
            FpHeaderRow(cardTitle(card), palette) {
                FpPrivacyIconButton(config, palette, size = 28.dp)
            }
            Spacer(GlanceModifier.height(4.dp))
            Text(
                text = WidgetMoneyFormatter.formatCents(card.paymentToAvoidInterestCents, currency, m),
                style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 22.sp, fontWeight = FontWeight.Bold),
                maxLines = 1,
            )
            Spacer(GlanceModifier.height(3.dp))
            FpStatusPill(dueText(card.daysUntilDue), palette, dueTone)
            if (config.showQuickActions) {
                Spacer(GlanceModifier.height(8.dp))
                FpActionButton(
                    text = "Pagar tarjeta",
                    palette = palette,
                    action = payCardAction(context, card),
                    filled = true,
                    bgColor = palette.transferContainer,
                    fgColor = palette.transfer,
                    iconRes = R.drawable.ic_fp_credit_card,
                    modifier = GlanceModifier.fillMaxWidth(),
                )
            }
        }
        Spacer(GlanceModifier.width(10.dp))
        FpFluidVerticalDivider(palette = palette, height = 88.dp)
        Spacer(GlanceModifier.width(10.dp))
        Column(modifier = GlanceModifier.defaultWeight()) {
            Text(
                text = "Uso ${card.utilizationPct.toInt()}%",
                style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 11.sp, fontWeight = FontWeight.Bold),
                maxLines = 1,
            )
            Spacer(GlanceModifier.height(3.dp))
            FpFluidProgressBar(pct = card.utilizationPct, palette = palette, tone = usageTone(card), height = 6.dp)
            Spacer(GlanceModifier.height(10.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Image(
                    provider = ImageProvider(R.drawable.ic_fp_calendar),
                    contentDescription = null,
                    colorFilter = ColorFilter.tint(ColorProvider(palette.onSurfaceMuted)),
                    modifier = GlanceModifier.size(11.dp),
                )
                Spacer(GlanceModifier.width(4.dp))
                Text(
                    text = "Próximo corte",
                    style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 9.sp),
                    maxLines = 1,
                )
            }
            Text(
                text = WidgetMoneyFormatter.formatCompactCents(card.nextStatementCents, currency, m),
                style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 13.sp, fontWeight = FontWeight.Bold),
                maxLines = 1,
            )
            Spacer(GlanceModifier.height(6.dp))
            Text(
                text = "MSI diferido: ${WidgetMoneyFormatter.formatCompactCents(card.deferredMsiCents, currency, m)}",
                style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 9.sp),
                maxLines = 1,
            )
        }
    }
}

@Composable
private fun CreditSecondaryRow(
    card: WidgetSnapshotCreditCard,
    currency: String,
    masked: Boolean,
    palette: FpWidgetPalette,
) {
    Row(
        modifier = GlanceModifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Image(
            provider = ImageProvider(R.drawable.ic_fp_credit_card),
            contentDescription = null,
            colorFilter = ColorFilter.tint(ColorProvider(palette.primary)),
            modifier = GlanceModifier.size(14.dp),
        )
        Spacer(GlanceModifier.width(6.dp))
        Column(modifier = GlanceModifier.defaultWeight()) {
            Row(modifier = GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Text(
                    text = cardTitle(card),
                    style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 11.sp, fontWeight = FontWeight.Bold),
                    maxLines = 1,
                    modifier = GlanceModifier.defaultWeight(),
                )
                Spacer(GlanceModifier.width(6.dp))
                Text(
                    text = WidgetMoneyFormatter.formatCompactCents(card.paymentToAvoidInterestCents, currency, masked),
                    style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 11.sp, fontWeight = FontWeight.Bold),
                    maxLines = 1,
                )
            }
            Spacer(GlanceModifier.height(2.dp))
            Row(modifier = GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Text(
                    text = "Uso ${card.utilizationPct.toInt()}% · ${card.activePlansCount} MSI",
                    style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 9.sp),
                    maxLines = 1,
                    modifier = GlanceModifier.defaultWeight(),
                )
                Text(
                    text = dueText(card.daysUntilDue),
                    style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 9.sp),
                    maxLines = 1,
                )
            }
        }
    }
}

class CreditRadarWidgetReceiver : FpBaseWidgetReceiver() {
    override val glanceAppWidget: GlanceAppWidget = CreditRadarWidget()
}
