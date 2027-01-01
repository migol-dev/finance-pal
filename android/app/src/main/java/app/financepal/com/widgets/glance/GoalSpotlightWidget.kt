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
import app.financepal.com.widgets.glance.components.FpQuickGoalContributeAction
import app.financepal.com.widgets.glance.components.FpStatusPill
import app.financepal.com.widgets.glance.components.FpWidgetSurface
import app.financepal.com.widgets.glance.components.KEY_AMOUNT_CENTS
import app.financepal.com.widgets.glance.components.KEY_GOAL_ID
import app.financepal.com.widgets.glance.components.loadWidgetContextData
import app.financepal.com.widgets.glance.components.openAppAction
import app.financepal.com.widgets.glance.components.openQuickCaptureAction
import app.financepal.com.widgets.model.WidgetInstanceConfig
import app.financepal.com.widgets.model.WidgetMoneyFormatter
import app.financepal.com.widgets.model.WidgetSnapshotGoal
import app.financepal.com.widgets.theme.FP_RESPONSIVE_WIDGET_SIZES
import app.financepal.com.widgets.theme.FpWidgetPalette
import app.financepal.com.widgets.theme.WidgetSizeClass
import app.financepal.com.widgets.theme.WidgetSizeClassResolver

class GoalSpotlightWidget : GlanceAppWidget() {
    override val sizeMode: SizeMode = SizeMode.Responsive(FP_RESPONSIVE_WIDGET_SIZES)

    override suspend fun provideGlance(context: Context, id: GlanceId) {
        val appWidgetId = GlanceAppWidgetManager(context).getAppWidgetId(id)
        provideContent {
            val (snapshot, config, palette) = loadWidgetContextData(context, appWidgetId, "goal_spotlight")
            val goals = snapshot?.goals ?: emptyList()
            if (snapshot == null || goals.isEmpty()) {
                FpEmptyState(context, "Metas de Ahorro", "Crea una meta en la app para seguir su avance", palette)
            } else {
                val targetId = config.targetGoalIds?.firstOrNull()
                val primary = goals.find { it.id == targetId } ?: goals.first()
                val w = LocalSize.current.width.value
                val h = LocalSize.current.height.value
                GoalContent(context, primary, goals, snapshot.currency, config, palette, w, h)
            }
        }
    }
}

private fun paceLabel(status: String): String = when (status) {
    "ahead" -> "Adelantado"
    "behind" -> "Atrasado"
    "done" -> "Completada"
    else -> "En ritmo"
}

@Composable
private fun GoalContent(
    context: Context,
    primary: WidgetSnapshotGoal,
    allGoals: List<WidgetSnapshotGoal>,
    currency: String,
    config: WidgetInstanceConfig,
    palette: FpWidgetPalette,
    widthDp: Float,
    heightDp: Float,
) {
    val m = config.isMasked
    val singleCell = WidgetSizeClassResolver.isSingleCell(widthDp, heightDp)
    val sizeClass = WidgetSizeClassResolver.resolve(widthDp, heightDp)
    val pctLabel = "${primary.pct.toInt()}%"
    val savedText = WidgetMoneyFormatter.formatCompactCents(primary.savedCents, currency, m)
    val targetText = WidgetMoneyFormatter.formatCompactCents(primary.targetCents, currency, m)

    when {
        singleCell -> {
            FpWidgetSurface(palette = palette, padding = 8.dp, onClick = openAppAction("/metas", "goalId=${primary.id}")) {
                Column(
                    modifier = GlanceModifier.fillMaxSize(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Image(
                        provider = ImageProvider(R.drawable.ic_fp_target),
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
                        text = pctLabel,
                        style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 13.sp, fontWeight = FontWeight.Bold),
                        maxLines = 1,
                    )
                }
            }
        }
        sizeClass == WidgetSizeClass.MICRO_PILL -> {
            FpWidgetSurface(palette = palette, padding = 8.dp, onClick = openAppAction("/metas", "goalId=${primary.id}")) {
                Row(modifier = GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        text = primary.name,
                        style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 10.sp, fontWeight = FontWeight.Bold),
                        maxLines = 1,
                        modifier = GlanceModifier.defaultWeight(),
                    )
                    Spacer(GlanceModifier.width(4.dp))
                    Text(
                        text = pctLabel,
                        style = TextStyle(color = ColorProvider(palette.primary), fontSize = 11.sp, fontWeight = FontWeight.Bold),
                        maxLines = 1,
                    )
                }
                Spacer(GlanceModifier.height(3.dp))
                FpFluidProgressBar(pct = primary.pct, palette = palette, tone = primary.paceStatus, height = 6.dp)
                Spacer(GlanceModifier.height(3.dp))
                Text(
                    text = "$savedText / $targetText",
                    style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 9.sp),
                    maxLines = 1,
                )
            }
        }
        sizeClass == WidgetSizeClass.RIBBON_4X1 -> {
            FpWidgetSurface(palette = palette, padding = 10.dp, onClick = openAppAction("/metas", "goalId=${primary.id}")) {
                Row(
                    modifier = GlanceModifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = GlanceModifier.defaultWeight()) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                text = primary.name,
                                style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 11.sp, fontWeight = FontWeight.Bold),
                                maxLines = 1,
                                modifier = GlanceModifier.defaultWeight(),
                            )
                            Spacer(GlanceModifier.width(6.dp))
                            Text(
                                text = "$savedText / $targetText",
                                style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 9.sp),
                                maxLines = 1,
                            )
                        }
                        Spacer(GlanceModifier.height(3.dp))
                        FpFluidProgressBar(pct = primary.pct, palette = palette, tone = primary.paceStatus, height = 6.dp)
                    }
                    Spacer(GlanceModifier.width(8.dp))
                    Text(
                        text = pctLabel,
                        style = TextStyle(color = ColorProvider(palette.primary), fontSize = 15.sp, fontWeight = FontWeight.Bold),
                        maxLines = 1,
                    )
                    if (config.showQuickActions) {
                        Spacer(GlanceModifier.width(6.dp))
                        FpCompactIconButton(
                            iconRes = R.drawable.ic_fp_plus,
                            contentDescription = "Abonar a ${primary.name}",
                            fg = palette.primary,
                            bg = palette.primaryContainer,
                            action = openQuickCaptureAction(context, "goal", goalId = primary.id),
                            size = 28.dp,
                        )
                    }
                }
            }
        }
        sizeClass == WidgetSizeClass.SQUARE_2X2 -> {
            FpWidgetSurface(palette = palette, padding = 12.dp, onClick = openAppAction("/metas", "goalId=${primary.id}")) {
                FpHeaderRow(primary.name, palette) {
                    FpPrivacyIconButton(config, palette, size = 28.dp)
                }
                Spacer(GlanceModifier.height(4.dp))
                Text(
                    text = savedText,
                    style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 21.sp, fontWeight = FontWeight.Bold),
                    maxLines = 1,
                )
                Text(
                    text = "Meta $targetText · $pctLabel",
                    style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 10.sp),
                    maxLines = 1,
                )
                Spacer(GlanceModifier.height(6.dp))
                FpFluidProgressBar(pct = primary.pct, palette = palette, tone = primary.paceStatus, height = 7.dp)
                Spacer(GlanceModifier.defaultWeight())
                if (config.showQuickActions) {
                    FpActionButton(
                        text = "+ Abonar",
                        palette = palette,
                        action = openQuickCaptureAction(context, "goal", goalId = primary.id),
                        filled = false,
                        modifier = GlanceModifier.fillMaxWidth(),
                    )
                }
            }
        }
        sizeClass == WidgetSizeClass.TOWER_2X3 -> {
            FpWidgetSurface(palette = palette, padding = 12.dp, onClick = openAppAction("/metas")) {
                FpHeaderRow("Mis Metas", palette) {
                    FpPrivacyIconButton(config, palette, size = 28.dp)
                }
                Spacer(GlanceModifier.height(6.dp))
                for (g in allGoals.take(3)) {
                    Column(modifier = GlanceModifier.fillMaxWidth()) {
                        Row(modifier = GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                text = g.name,
                                style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 11.sp, fontWeight = FontWeight.Bold),
                                maxLines = 1,
                                modifier = GlanceModifier.defaultWeight(),
                            )
                            Spacer(GlanceModifier.width(6.dp))
                            Text(
                                text = "${g.pct.toInt()}%",
                                style = TextStyle(color = ColorProvider(palette.primary), fontSize = 10.sp, fontWeight = FontWeight.Bold),
                                maxLines = 1,
                            )
                        }
                        Spacer(GlanceModifier.height(2.dp))
                        FpFluidProgressBar(pct = g.pct, palette = palette, tone = g.paceStatus, height = 5.dp)
                        Spacer(GlanceModifier.height(2.dp))
                        Text(
                            text = "${WidgetMoneyFormatter.formatCompactCents(g.savedCents, currency, m)} / ${WidgetMoneyFormatter.formatCompactCents(g.targetCents, currency, m)}",
                            style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 8.sp),
                            maxLines = 1,
                        )
                        Spacer(GlanceModifier.height(7.dp))
                    }
                }
                Spacer(GlanceModifier.defaultWeight())
                if (config.showQuickActions) {
                    FpActionButton(
                        text = "+ Abonar ahorro",
                        palette = palette,
                        action = openQuickCaptureAction(context, "goal", goalId = primary.id),
                        modifier = GlanceModifier.fillMaxWidth(),
                    )
                }
            }
        }
        else -> {
            // SPLIT_4X2 and BOARD_4X3
            FpWidgetSurface(palette = palette, padding = 12.dp, onClick = openAppAction("/metas", "goalId=${primary.id}")) {
                GoalSplitContent(
                    context = context,
                    primary = primary,
                    currency = currency,
                    config = config,
                    palette = palette,
                )
                if (sizeClass == WidgetSizeClass.BOARD_4X3) {
                    val secondary = allGoals.filter { it.id != primary.id }.take(2)
                    if (secondary.isNotEmpty()) {
                        Spacer(GlanceModifier.height(8.dp))
                        FpHorizontalDivider(palette)
                        Spacer(GlanceModifier.height(8.dp))
                        for ((index, g) in secondary.withIndex()) {
                            Row(
                                modifier = GlanceModifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Image(
                                    provider = ImageProvider(R.drawable.ic_fp_target),
                                    contentDescription = null,
                                    colorFilter = ColorFilter.tint(ColorProvider(palette.primary)),
                                    modifier = GlanceModifier.size(14.dp),
                                )
                                Spacer(GlanceModifier.width(6.dp))
                                Column(modifier = GlanceModifier.defaultWeight()) {
                                    Row(modifier = GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                                        Text(
                                            text = g.name,
                                            style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 10.sp, fontWeight = FontWeight.Bold),
                                            maxLines = 1,
                                            modifier = GlanceModifier.defaultWeight(),
                                        )
                                        Text(
                                            text = "${g.pct.toInt()}%",
                                            style = TextStyle(color = ColorProvider(palette.primary), fontSize = 9.sp, fontWeight = FontWeight.Bold),
                                            maxLines = 1,
                                        )
                                    }
                                    Spacer(GlanceModifier.height(2.dp))
                                    FpFluidProgressBar(pct = g.pct, palette = palette, tone = g.paceStatus, height = 5.dp)
                                }
                            }
                            if (index < secondary.lastIndex) Spacer(GlanceModifier.height(7.dp))
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun GoalSplitContent(
    context: Context,
    primary: WidgetSnapshotGoal,
    currency: String,
    config: WidgetInstanceConfig,
    palette: FpWidgetPalette,
) {
    val m = config.isMasked
    val q1 = config.quickAmounts?.getOrNull(0) ?: 200
    val q2 = config.quickAmounts?.getOrNull(1) ?: 500
    val pctLabel = "${primary.pct.toInt()}%"
    val savedText = WidgetMoneyFormatter.formatCompactCents(primary.savedCents, currency, m)
    val targetText = WidgetMoneyFormatter.formatCompactCents(primary.targetCents, currency, m)

    if (!config.showQuickActions) {
        Row(modifier = GlanceModifier.fillMaxWidth()) {
            GoalPrimaryColumn(
                primary = primary,
                config = config,
                palette = palette,
                savedText = savedText,
                targetText = targetText,
                pctLabel = pctLabel,
                modifier = GlanceModifier.defaultWeight(),
            )
        }
    } else {
        Row(
            modifier = GlanceModifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            GoalPrimaryColumn(
                primary = primary,
                config = config,
                palette = palette,
                savedText = savedText,
                targetText = targetText,
                pctLabel = pctLabel,
                modifier = GlanceModifier.defaultWeight(),
            )
            Spacer(GlanceModifier.width(10.dp))
            FpFluidVerticalDivider(palette = palette, height = 88.dp)
            Spacer(GlanceModifier.width(10.dp))
            Column(modifier = GlanceModifier.defaultWeight()) {
                FpActionButton(
                    text = "+ \$$q1",
                    palette = palette,
                    action = actionRunCallback<FpQuickGoalContributeAction>(
                        actionParametersOf(KEY_GOAL_ID to primary.id, KEY_AMOUNT_CENTS to (q1 * 100L)),
                    ),
                    filled = false,
                    modifier = GlanceModifier.fillMaxWidth(),
                )
                Spacer(GlanceModifier.height(6.dp))
                FpActionButton(
                    text = "+ \$$q2",
                    palette = palette,
                    action = actionRunCallback<FpQuickGoalContributeAction>(
                        actionParametersOf(KEY_GOAL_ID to primary.id, KEY_AMOUNT_CENTS to (q2 * 100L)),
                    ),
                    filled = false,
                    modifier = GlanceModifier.fillMaxWidth(),
                )
                Spacer(GlanceModifier.height(6.dp))
                FpActionButton(
                    text = "Otro…",
                    palette = palette,
                    action = openQuickCaptureAction(context, "goal", goalId = primary.id),
                    filled = true,
                    modifier = GlanceModifier.fillMaxWidth(),
                )
            }
        }
    }
}

@Composable
private fun GoalPrimaryColumn(
    primary: WidgetSnapshotGoal,
    config: WidgetInstanceConfig,
    palette: FpWidgetPalette,
    savedText: String,
    targetText: String,
    pctLabel: String,
    modifier: GlanceModifier = GlanceModifier,
) {
    Column(modifier = modifier) {
        FpHeaderRow(primary.name, palette) {
            FpPrivacyIconButton(config, palette, size = 28.dp)
        }
        Spacer(GlanceModifier.height(3.dp))
        Text(
            text = savedText,
            style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 23.sp, fontWeight = FontWeight.Bold),
            maxLines = 1,
        )
        Spacer(GlanceModifier.height(4.dp))
        FpFluidProgressBar(pct = primary.pct, palette = palette, tone = primary.paceStatus, height = 7.dp)
        Spacer(GlanceModifier.height(3.dp))
        Text(
            text = "Meta $targetText · $pctLabel",
            style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 9.sp),
            maxLines = 1,
        )
        if (config.showTrendBadges) {
            Spacer(GlanceModifier.height(5.dp))
            FpStatusPill("${paceLabel(primary.paceStatus)} · $pctLabel", palette, primary.paceStatus)
        }
    }
}

class GoalSpotlightWidgetReceiver : FpBaseWidgetReceiver() {
    override val glanceAppWidget: GlanceAppWidget = GoalSpotlightWidget()
}
