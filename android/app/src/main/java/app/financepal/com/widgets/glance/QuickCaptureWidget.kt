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
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.height
import androidx.glance.layout.width
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextStyle
import androidx.glance.unit.ColorProvider
import app.financepal.com.widgets.glance.components.FpActionButton
import app.financepal.com.widgets.glance.components.FpHeaderRow
import app.financepal.com.widgets.glance.components.FpQuickPresetAction
import app.financepal.com.widgets.glance.components.FpWidgetSurface
import app.financepal.com.widgets.glance.components.KEY_AMOUNT_CENTS
import app.financepal.com.widgets.glance.components.KEY_PRESET_CATEGORY
import app.financepal.com.widgets.glance.components.KEY_PRESET_CONCEPT
import app.financepal.com.widgets.glance.components.KEY_PRESET_TYPE
import app.financepal.com.widgets.glance.components.loadWidgetContextData
import app.financepal.com.widgets.glance.components.openQuickCaptureAction
import app.financepal.com.widgets.model.WidgetInstanceConfig
import app.financepal.com.widgets.theme.FpWidgetPalette
import app.financepal.com.widgets.theme.WidgetSizeClass
import app.financepal.com.widgets.theme.WidgetSizeClassResolver

class QuickCaptureWidget : GlanceAppWidget() {
    override val sizeMode: SizeMode = SizeMode.Exact

    override suspend fun provideGlance(context: Context, id: GlanceId) {
        val appWidgetId = GlanceAppWidgetManager(context).getAppWidgetId(id)
        provideContent {
            val (_, config, palette) = loadWidgetContextData(context, appWidgetId, "quick_capture")
            val w = LocalSize.current.width.value
            val h = LocalSize.current.height.value
            QuickCaptureContent(context, config, palette, w, h)
        }
    }
}

@Composable
private fun QuickCaptureContent(
    context: Context,
    config: WidgetInstanceConfig,
    palette: FpWidgetPalette,
    widthDp: Float,
    heightDp: Float,
) {
    val sizeClass = WidgetSizeClassResolver.resolve(widthDp, heightDp)
    when {
        WidgetSizeClassResolver.isSingleCell(widthDp, heightDp) -> {
            FpWidgetSurface(palette = palette, padding = 8.dp, onClick = openQuickCaptureAction(context, "expense")) {
                Column(modifier = GlanceModifier.fillMaxSize(), verticalAlignment = Alignment.CenterVertically, horizontalAlignment = Alignment.CenterHorizontally) {
                    Text("+", style = TextStyle(color = ColorProvider(palette.primary), fontSize = 24.sp, fontWeight = FontWeight.Bold))
                    Text("Gasto", style = TextStyle(color = ColorProvider(palette.onSurface), fontSize = 10.sp, fontWeight = FontWeight.Bold))
                }
            }
        }
        sizeClass == WidgetSizeClass.MICRO_PILL -> {
            FpWidgetSurface(palette = palette, padding = 10.dp) {
                Row(modifier = GlanceModifier.fillMaxSize(), verticalAlignment = Alignment.CenterVertically) {
                    FpActionButton("− Gasto", palette, openQuickCaptureAction(context, "expense"), filled = true, modifier = GlanceModifier.defaultWeight())
                    Spacer(GlanceModifier.width(6.dp))
                    FpActionButton("+ Ingreso", palette, openQuickCaptureAction(context, "income"), filled = false, modifier = GlanceModifier.defaultWeight())
                }
            }
        }
        sizeClass == WidgetSizeClass.RIBBON_4X1 -> {
            FpWidgetSurface(palette = palette, padding = 10.dp) {
                Row(modifier = GlanceModifier.fillMaxSize(), verticalAlignment = Alignment.CenterVertically) {
                    FpActionButton("− Gasto", palette, openQuickCaptureAction(context, "expense"), filled = true, modifier = GlanceModifier.defaultWeight())
                    Spacer(GlanceModifier.width(6.dp))
                    FpActionButton("+ Ingreso", palette, openQuickCaptureAction(context, "income"), filled = false, modifier = GlanceModifier.defaultWeight())
                    Spacer(GlanceModifier.width(6.dp))
                    FpActionButton("⇄ Traspaso", palette, openQuickCaptureAction(context, "transfer"), filled = false, modifier = GlanceModifier.defaultWeight())
                }
            }
        }
        else -> {
            val presets = config.presets?.take(3)
            FpWidgetSurface(palette = palette, padding = 14.dp) {
                FpHeaderRow("Registro 1-Toque · Favoritos", palette)
                Spacer(GlanceModifier.height(8.dp))
                Row(modifier = GlanceModifier.fillMaxWidth()) {
                    FpActionButton(
                        text = presets?.getOrNull(0)?.label ?: "Café · $65",
                        palette = palette,
                        action = actionRunCallback<FpQuickPresetAction>(
                            actionParametersOf(
                                KEY_PRESET_CONCEPT to (presets?.getOrNull(0)?.label ?: "Café"),
                                KEY_PRESET_CATEGORY to (presets?.getOrNull(0)?.category ?: "Alimentación"),
                                KEY_PRESET_TYPE to (presets?.getOrNull(0)?.type ?: "expense"),
                                KEY_AMOUNT_CENTS to (((presets?.getOrNull(0)?.amount ?: 65.0) * 100.0).toLong()),
                            ),
                        ),
                        filled = false,
                        modifier = GlanceModifier.defaultWeight(),
                    )
                    Spacer(GlanceModifier.width(8.dp))
                    FpActionButton(
                        text = presets?.getOrNull(1)?.label ?: "Transporte · $20",
                        palette = palette,
                        action = actionRunCallback<FpQuickPresetAction>(
                            actionParametersOf(
                                KEY_PRESET_CONCEPT to (presets?.getOrNull(1)?.label ?: "Transporte"),
                                KEY_PRESET_CATEGORY to (presets?.getOrNull(1)?.category ?: "Transporte"),
                                KEY_PRESET_TYPE to (presets?.getOrNull(1)?.type ?: "expense"),
                                KEY_AMOUNT_CENTS to (((presets?.getOrNull(1)?.amount ?: 20.0) * 100.0).toLong()),
                            ),
                        ),
                        filled = false,
                        modifier = GlanceModifier.defaultWeight(),
                    )
                }
                Spacer(GlanceModifier.height(8.dp))
                Row(modifier = GlanceModifier.fillMaxWidth()) {
                    FpActionButton("− Gasto libre", palette, openQuickCaptureAction(context, "expense"), filled = true, modifier = GlanceModifier.defaultWeight())
                    Spacer(GlanceModifier.width(8.dp))
                    FpActionButton("+ Ingreso", palette, openQuickCaptureAction(context, "income"), filled = false, modifier = GlanceModifier.defaultWeight())
                }
            }
        }
    }
}

class QuickCaptureWidgetReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget: GlanceAppWidget = QuickCaptureWidget()
}
