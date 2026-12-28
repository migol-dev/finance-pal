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
import app.financepal.com.widgets.glance.components.FpEmptyState
import app.financepal.com.widgets.glance.components.FpHeaderRow
import app.financepal.com.widgets.glance.components.FpPrivacyToggleChip
import app.financepal.com.widgets.glance.components.FpProgressBar
import app.financepal.com.widgets.glance.components.FpQuickGoalContributeAction
import app.financepal.com.widgets.glance.components.FpStatusPill
import app.financepal.com.widgets.glance.components.FpVerticalDivider
import app.financepal.com.widgets.glance.components.FpWidgetSurface
import app.financepal.com.widgets.glance.components.KEY_AMOUNT_CENTS
import app.financepal.com.widgets.glance.components.KEY_GOAL_ID
import app.financepal.com.widgets.glance.components.loadWidgetContextData
import app.financepal.com.widgets.glance.components.openAppAction
import app.financepal.com.widgets.glance.components.openQuickCaptureAction
import app.financepal.com.widgets.model.WidgetInstanceConfig
import app.financepal.com.widgets.model.WidgetMoneyFormatter
import app.financepal.com.widgets.model.WidgetSnapshotGoal
import app.financepal.com.widgets.theme.FpWidgetPalette
import app.financepal.com.widgets.theme.WidgetSizeClass
import app.financepal.com.widgets.theme.WidgetSizeClassResolver

class GoalSpotlightWidget : GlanceAppWidget() {
    override val sizeMode: SizeMode = SizeMode.Exact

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
                val sizeClass = WidgetSizeClassResolver.resolve(LocalSize.current.width.value, LocalSize.current.height.value)
                GoalContent(context, primary, goals, snapshot.currency, config, palette, sizeClass)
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
    sizeClass: WidgetSizeClass,
) {
    val m = config.isMasked
    val q1 = config.quickAmounts?.getOrNull(0) ?: 200
    val q2 = config.quickAmounts?.getOrNull(1) ?: 500
    val pctLabel = "${primary.pct.toInt()}%"

    when (sizeClass) {
        WidgetSizeClass.MICRO_PILL, WidgetSizeClass.RIBBON_4X1 -> {
            FpWidgetSurface(palette = palette, padding = 12.dp, onClick = openAppAction("/metas", "goalId=${primary.id}")) {
                FpHeaderRow(primary.name, palette) {
                    Text(pctLabel, style = TextStyle(color = ColorProvider(palette.primary), fontSize = 12.sp, fontWeight = FontWeight.Bold))
                }
                Spacer(GlanceModifier.height(6.dp))
                FpProgressBar(primary.pct, if (sizeClass == WidgetSizeClass.RIBBON_4X1) 300.dp else 150.dp, palette, primary.paceStatus, 7.dp)
                Spacer(GlanceModifier.height(4.dp))
                Text("${WidgetMoneyFormatter.formatCompactCents(primary.savedCents, currency, m)} / ${WidgetMoneyFormatter.formatCompactCents(primary.targetCents, currency, m)}", style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 10.sp))
            }
        }
        WidgetSizeClass.SQUARE_2X2 -> {
            FpWidgetSurface(palette = palette, onClick = openAppAction("/metas", "goalId=${primary.id}")) {
                FpHeaderRow(primary.name, palette) { FpStatusPill(paceLabel(primary.paceStatus), palette, primary.paceStatus) }
                Spacer(GlanceModifier.defaultWeight())
                Text(WidgetMoneyFormatter.formatCompactCents(primary.savedCents, currency, m), style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 22.sp, fontWeight = FontWeight.Bold))
                Text("Meta ${WidgetMoneyFormatter.formatCompactCents(primary.targetCents, currency, m)} · $pctLabel", style = TextStyle(color = ColorProvider(palette.onSurfaceMuted), fontSize = 10.sp))
                Spacer(GlanceModifier.height(6.dp))
                FpProgressBar(primary.pct, 150.dp, palette, primary.paceStatus, 7.dp)
                Spacer(GlanceModifier.height(8.dp))
                FpActionButton("+ Abonar", palette, openQuickCaptureAction(context, "goal", goalId = primary.id), filled = false, modifier = GlanceModifier.fillMaxWidth())
            }
        }
        WidgetSizeClass.TOWER_2X3 -> {
            FpWidgetSurface(palette = palette, onClick = openAppAction("/metas")) {
                FpHeaderRow("Mis Metas", palette) { FpPrivacyToggleChip(config, palette) }
                Spacer(GlanceModifier.height(8.dp))
                for (g in allGoals.take(3)) {
                    Column(modifier = GlanceModifier.fillMaxWidth()) {
                        FpHeaderRow(g.name, palette) {
                            Text("${g.pct.toInt()}%", style = TextStyle(color = ColorProvider(palette.primary), fontSize = 10.sp, fontWeight = FontWeight.Bold))
                        }
                        Spacer(GlanceModifier.height(3.dp))
                        FpProgressBar(g.pct, 150.dp, palette, g.paceStatus, 6.dp)
                        Spacer(GlanceModifier.height(10.dp))
                    }
                }
                Spacer(GlanceModifier.defaultWeight())
                FpActionButton("+ Abonar ahorro", palette, openQuickCaptureAction(context, "goal", goalId = primary.id), modifier = GlanceModifier.fillMaxWidth())
            }
        }
        WidgetSizeClass.SPLIT_4X2, WidgetSizeClass.BOARD_4X3 -> {
            FpWidgetSurface(palette = palette, padding = 16.dp, onClick = openAppAction("/metas", "goalId=${primary.id}")) {
                Row(modifier = GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Column(modifier = GlanceModifier.defaultWeight()) {
                        FpHeaderRow(primary.name, palette) { FpPrivacyToggleChip(config, palette) }
                        Spacer(GlanceModifier.height(6.dp))
                        Text(WidgetMoneyFormatter.formatCompactCents(primary.savedCents, currency, m), style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 24.sp, fontWeight = FontWeight.Bold))
                        Spacer(GlanceModifier.height(4.dp))
                        FpProgressBar(primary.pct, 180.dp, palette, primary.paceStatus, 7.dp)
                        Spacer(GlanceModifier.height(4.dp))
                        FpStatusPill("${paceLabel(primary.paceStatus)} · $pctLabel", palette, primary.paceStatus)
                    }
                    Spacer(GlanceModifier.width(12.dp))
                    FpVerticalDivider(palette, 120.dp)
                    Spacer(GlanceModifier.width(12.dp))
                    Column(modifier = GlanceModifier.width(110.dp)) {
                        FpActionButton(
                            "+ $$q1", palette,
                            actionRunCallback<FpQuickGoalContributeAction>(actionParametersOf(KEY_GOAL_ID to primary.id, KEY_AMOUNT_CENTS to (q1 * 100L))),
                            filled = false, modifier = GlanceModifier.fillMaxWidth(),
                        )
                        Spacer(GlanceModifier.height(6.dp))
                        FpActionButton(
                            "+ $$q2", palette,
                            actionRunCallback<FpQuickGoalContributeAction>(actionParametersOf(KEY_GOAL_ID to primary.id, KEY_AMOUNT_CENTS to (q2 * 100L))),
                            filled = false, modifier = GlanceModifier.fillMaxWidth(),
                        )
                        Spacer(GlanceModifier.height(6.dp))
                        FpActionButton("Otro…", palette, openQuickCaptureAction(context, "goal", goalId = primary.id), filled = true, modifier = GlanceModifier.fillMaxWidth())
                    }
                }
            }
        }
    }
}

class GoalSpotlightWidgetReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget: GlanceAppWidget = GoalSpotlightWidget()
}
