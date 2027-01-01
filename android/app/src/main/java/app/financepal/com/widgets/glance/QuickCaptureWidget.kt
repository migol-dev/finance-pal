package app.financepal.com.widgets.glance

import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.glance.GlanceId
import androidx.glance.GlanceModifier
import androidx.glance.Image
import androidx.glance.ImageProvider
import androidx.glance.LocalSize
import androidx.glance.action.Action
import androidx.glance.action.mutableActionParametersOf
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
import app.financepal.com.widgets.glance.components.FpBaseWidgetReceiver
import app.financepal.com.widgets.glance.components.FpFluidVerticalDivider
import app.financepal.com.widgets.glance.components.FpHorizontalDivider
import app.financepal.com.widgets.glance.components.FpIconActionTile
import app.financepal.com.widgets.glance.components.FpQuickPresetAction
import app.financepal.com.widgets.glance.components.FpWidgetSurface
import app.financepal.com.widgets.glance.components.KEY_ACCOUNT_ID
import app.financepal.com.widgets.glance.components.KEY_AMOUNT_CENTS
import app.financepal.com.widgets.glance.components.KEY_PRESET_CATEGORY
import app.financepal.com.widgets.glance.components.KEY_PRESET_CONCEPT
import app.financepal.com.widgets.glance.components.KEY_PRESET_TYPE
import app.financepal.com.widgets.glance.components.KEY_TRANSFER_TO_ACCOUNT_ID
import app.financepal.com.widgets.glance.components.loadWidgetContextData
import app.financepal.com.widgets.glance.components.openQuickCaptureAction
import app.financepal.com.widgets.model.QuickCapturePreset
import app.financepal.com.widgets.model.WidgetInstanceConfig
import app.financepal.com.widgets.model.WidgetMoneyFormatter
import app.financepal.com.widgets.theme.FP_RESPONSIVE_WIDGET_SIZES
import app.financepal.com.widgets.theme.FpWidgetPalette
import app.financepal.com.widgets.theme.WidgetSizeClass
import app.financepal.com.widgets.theme.WidgetSizeClassResolver

private val DEFAULT_PRESETS = listOf(
    QuickCapturePreset(
        id = "default_cafe",
        label = "Café",
        type = "expense",
        amount = 65.0,
        category = "Alimentación",
    ),
    QuickCapturePreset(
        id = "default_transporte",
        label = "Transporte",
        type = "expense",
        amount = 20.0,
        category = "Transporte",
    ),
)

private fun effectivePresets(config: WidgetInstanceConfig): List<QuickCapturePreset> {
    val configured = config.presets?.filter { it.label.isNotBlank() }
    return if (!configured.isNullOrEmpty()) configured else DEFAULT_PRESETS
}

private fun presetAmountCents(preset: QuickCapturePreset): Long {
    return ((preset.amount ?: 0.0) * 100.0).toLong().coerceAtLeast(1L)
}

private fun presetAction(preset: QuickCapturePreset): Action {
    val params = mutableActionParametersOf(
        KEY_PRESET_CONCEPT to preset.label,
        KEY_PRESET_CATEGORY to preset.category.ifBlank { "Otros" },
        KEY_PRESET_TYPE to preset.type.ifBlank { "expense" },
        KEY_AMOUNT_CENTS to presetAmountCents(preset),
    )
    if (!preset.accountId.isNullOrBlank()) {
        params[KEY_ACCOUNT_ID] = preset.accountId
    }
    if (!preset.transferToAccountId.isNullOrBlank()) {
        params[KEY_TRANSFER_TO_ACCOUNT_ID] = preset.transferToAccountId
    }
    return actionRunCallback<FpQuickPresetAction>(params)
}

class QuickCaptureWidget : GlanceAppWidget() {
    override val sizeMode: SizeMode = SizeMode.Responsive(FP_RESPONSIVE_WIDGET_SIZES)

    override suspend fun provideGlance(context: Context, id: GlanceId) {
        val appWidgetId = GlanceAppWidgetManager(context).getAppWidgetId(id)
        provideContent {
            val (snapshot, config, palette) = loadWidgetContextData(context, appWidgetId, "quick_capture")
            val w = LocalSize.current.width.value
            val h = LocalSize.current.height.value
            QuickCaptureContent(context, config, palette, snapshot?.currency ?: "MXN", w, h)
        }
    }
}

@Composable
private fun QuickCaptureContent(
    context: Context,
    config: WidgetInstanceConfig,
    palette: FpWidgetPalette,
    currency: String,
    widthDp: Float,
    heightDp: Float,
) {
    val sizeClass = WidgetSizeClassResolver.resolve(widthDp, heightDp)

    when {
        WidgetSizeClassResolver.isSingleCell(widthDp, heightDp) -> {
            FpWidgetSurface(
                palette = palette,
                padding = 8.dp,
                backgroundColor = palette.primary,
                onClick = openQuickCaptureAction(context, "expense"),
            ) {
                Column(
                    modifier = GlanceModifier.fillMaxSize(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Image(
                        provider = ImageProvider(R.drawable.ic_fp_plus),
                        contentDescription = "Nuevo movimiento",
                        colorFilter = androidx.glance.ColorFilter.tint(ColorProvider(palette.onPrimary)),
                        modifier = GlanceModifier.size(22.dp),
                    )
                    Spacer(GlanceModifier.height(3.dp))
                    Text(
                        text = "Nuevo",
                        style = TextStyle(
                            color = ColorProvider(palette.onPrimary),
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                        ),
                        maxLines = 1,
                    )
                }
            }
        }
        sizeClass == WidgetSizeClass.MICRO_PILL -> {
            FpWidgetSurface(palette = palette, padding = 8.dp) {
                Row(
                    modifier = GlanceModifier.fillMaxSize(),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    FpIconActionTile(
                        label = "Gasto",
                        iconRes = R.drawable.ic_fp_arrow_down_left,
                        fg = palette.expense,
                        bg = palette.expenseContainer,
                        action = openQuickCaptureAction(context, "expense"),
                        compact = true,
                        modifier = GlanceModifier.defaultWeight(),
                    )
                    Spacer(GlanceModifier.width(4.dp))
                    FpIconActionTile(
                        label = "Ingreso",
                        iconRes = R.drawable.ic_fp_arrow_up_right,
                        fg = palette.income,
                        bg = palette.incomeContainer,
                        action = openQuickCaptureAction(context, "income"),
                        compact = true,
                        modifier = GlanceModifier.defaultWeight(),
                    )
                    Spacer(GlanceModifier.width(4.dp))
                    FpIconActionTile(
                        label = "Trasp.",
                        iconRes = R.drawable.ic_fp_arrow_left_right,
                        fg = palette.transfer,
                        bg = palette.transferContainer,
                        action = openQuickCaptureAction(context, "transfer"),
                        compact = true,
                        modifier = GlanceModifier.defaultWeight(),
                    )
                }
            }
        }
        sizeClass == WidgetSizeClass.RIBBON_4X1 -> {
            FpWidgetSurface(palette = palette, padding = 10.dp) {
                Row(
                    modifier = GlanceModifier.fillMaxSize(),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    FpIconActionTile(
                        label = "Gasto",
                        iconRes = R.drawable.ic_fp_arrow_down_left,
                        fg = palette.expense,
                        bg = palette.expenseContainer,
                        action = openQuickCaptureAction(context, "expense"),
                        horizontal = true,
                        modifier = GlanceModifier.defaultWeight(),
                    )
                    Spacer(GlanceModifier.width(6.dp))
                    FpIconActionTile(
                        label = "Ingreso",
                        iconRes = R.drawable.ic_fp_arrow_up_right,
                        fg = palette.income,
                        bg = palette.incomeContainer,
                        action = openQuickCaptureAction(context, "income"),
                        horizontal = true,
                        modifier = GlanceModifier.defaultWeight(),
                    )
                    Spacer(GlanceModifier.width(6.dp))
                    FpIconActionTile(
                        label = "Traspaso",
                        iconRes = R.drawable.ic_fp_arrow_left_right,
                        fg = palette.transfer,
                        bg = palette.transferContainer,
                        action = openQuickCaptureAction(context, "transfer"),
                        horizontal = true,
                        modifier = GlanceModifier.defaultWeight(),
                    )
                }
            }
        }
        sizeClass == WidgetSizeClass.SQUARE_2X2 -> {
            FpWidgetSurface(palette = palette, padding = 12.dp) {
                Text(
                    text = "Registro rápido",
                    style = TextStyle(
                        color = ColorProvider(palette.onSurfaceMuted),
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                    ),
                    maxLines = 1,
                )
                Spacer(GlanceModifier.height(6.dp))
                QuickBento2Plus1(context = context, palette = palette)
            }
        }
        sizeClass == WidgetSizeClass.SPLIT_4X2 -> {
            FpWidgetSurface(palette = palette, padding = 12.dp) {
                Row(
                    modifier = GlanceModifier.fillMaxSize(),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = GlanceModifier.defaultWeight()) {
                        QuickBento2Plus1(context = context, palette = palette)
                    }
                    Spacer(GlanceModifier.width(10.dp))
                    FpFluidVerticalDivider(palette = palette, height = 88.dp)
                    Spacer(GlanceModifier.width(10.dp))
                    Column(modifier = GlanceModifier.defaultWeight()) {
                        Text(
                            text = "1-Toque",
                            style = TextStyle(
                                color = ColorProvider(palette.onSurfaceMuted),
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                            ),
                            maxLines = 1,
                        )
                        Spacer(GlanceModifier.height(6.dp))
                        val presets = effectivePresets(config).take(2)
                        presets.forEachIndexed { index, preset ->
                            QuickPresetTile(
                                preset = preset,
                                currency = currency,
                                palette = palette,
                                horizontal = true,
                                modifier = GlanceModifier.fillMaxWidth(),
                            )
                            if (index < presets.lastIndex) Spacer(GlanceModifier.height(6.dp))
                        }
                    }
                }
            }
        }
        sizeClass == WidgetSizeClass.TOWER_2X3 -> {
            FpWidgetSurface(palette = palette, padding = 12.dp) {
                QuickBento2Plus1(context = context, palette = palette)
                Spacer(GlanceModifier.height(8.dp))
                FpHorizontalDivider(palette)
                Spacer(GlanceModifier.height(8.dp))
                val presets = effectivePresets(config).take(2)
                presets.forEachIndexed { index, preset ->
                    QuickPresetTile(
                        preset = preset,
                        currency = currency,
                        palette = palette,
                        horizontal = true,
                        modifier = GlanceModifier.fillMaxWidth(),
                    )
                    if (index < presets.lastIndex) Spacer(GlanceModifier.height(6.dp))
                }
            }
        }
        else -> {
            // BOARD_4X3
            FpWidgetSurface(palette = palette, padding = 12.dp) {
                Row(
                    modifier = GlanceModifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    FpIconActionTile(
                        label = "Gasto",
                        iconRes = R.drawable.ic_fp_arrow_down_left,
                        fg = palette.expense,
                        bg = palette.expenseContainer,
                        action = openQuickCaptureAction(context, "expense"),
                        horizontal = true,
                        modifier = GlanceModifier.defaultWeight(),
                    )
                    Spacer(GlanceModifier.width(6.dp))
                    FpIconActionTile(
                        label = "Ingreso",
                        iconRes = R.drawable.ic_fp_arrow_up_right,
                        fg = palette.income,
                        bg = palette.incomeContainer,
                        action = openQuickCaptureAction(context, "income"),
                        horizontal = true,
                        modifier = GlanceModifier.defaultWeight(),
                    )
                    Spacer(GlanceModifier.width(6.dp))
                    FpIconActionTile(
                        label = "Traspaso",
                        iconRes = R.drawable.ic_fp_arrow_left_right,
                        fg = palette.transfer,
                        bg = palette.transferContainer,
                        action = openQuickCaptureAction(context, "transfer"),
                        horizontal = true,
                        modifier = GlanceModifier.defaultWeight(),
                    )
                }
                Spacer(GlanceModifier.height(8.dp))
                FpHorizontalDivider(palette)
                Spacer(GlanceModifier.height(8.dp))
                val presets = effectivePresets(config).take(4)
                val rows = presets.chunked(2)
                rows.forEachIndexed { rowIndex, rowPresets ->
                    Row(modifier = GlanceModifier.fillMaxWidth()) {
                        rowPresets.forEachIndexed { index, preset ->
                            QuickPresetTile(
                                preset = preset,
                                currency = currency,
                                palette = palette,
                                horizontal = false,
                                modifier = GlanceModifier.defaultWeight(),
                            )
                            if (index == 0) Spacer(GlanceModifier.width(6.dp))
                        }
                        if (rowPresets.size == 1) {
                            Spacer(GlanceModifier.width(6.dp))
                            Spacer(GlanceModifier.defaultWeight())
                        }
                    }
                    if (rowIndex < rows.lastIndex) Spacer(GlanceModifier.height(6.dp))
                }
            }
        }
    }
}

@Composable
private fun QuickBento2Plus1(
    context: Context,
    palette: FpWidgetPalette,
) {
    Column(modifier = GlanceModifier.fillMaxWidth()) {
        Row(modifier = GlanceModifier.fillMaxWidth()) {
            FpIconActionTile(
                label = "Gasto",
                iconRes = R.drawable.ic_fp_arrow_down_left,
                fg = palette.expense,
                bg = palette.expenseContainer,
                action = openQuickCaptureAction(context, "expense"),
                modifier = GlanceModifier.defaultWeight(),
            )
            Spacer(GlanceModifier.width(6.dp))
            FpIconActionTile(
                label = "Ingreso",
                iconRes = R.drawable.ic_fp_arrow_up_right,
                fg = palette.income,
                bg = palette.incomeContainer,
                action = openQuickCaptureAction(context, "income"),
                modifier = GlanceModifier.defaultWeight(),
            )
        }
        Spacer(GlanceModifier.height(6.dp))
        FpIconActionTile(
            label = "Traspaso",
            subtitle = "Entre cuentas",
            iconRes = R.drawable.ic_fp_arrow_left_right,
            fg = palette.transfer,
            bg = palette.transferContainer,
            action = openQuickCaptureAction(context, "transfer"),
            horizontal = true,
            modifier = GlanceModifier.fillMaxWidth(),
        )
    }
}

@Composable
private fun QuickPresetTile(
    preset: QuickCapturePreset,
    currency: String,
    palette: FpWidgetPalette,
    horizontal: Boolean,
    modifier: GlanceModifier,
) {
    val type = preset.type.ifBlank { "expense" }
    val iconRes = when (type) {
        "income" -> R.drawable.ic_fp_arrow_up_right
        "transfer" -> R.drawable.ic_fp_arrow_left_right
        else -> R.drawable.ic_fp_arrow_down_left
    }
    val fg = when (type) {
        "income" -> palette.income
        "transfer" -> palette.transfer
        else -> palette.expense
    }
    val bg = when (type) {
        "income" -> palette.incomeContainer
        "transfer" -> palette.transferContainer
        else -> palette.expenseContainer
    }
    val amountCents = presetAmountCents(preset)
    FpIconActionTile(
        label = preset.label,
        subtitle = WidgetMoneyFormatter.formatCompactCents(amountCents, currency),
        iconRes = iconRes,
        fg = fg,
        bg = bg,
        action = presetAction(preset),
        horizontal = horizontal,
        modifier = modifier,
    )
}

class QuickCaptureWidgetReceiver : FpBaseWidgetReceiver() {
    override val glanceAppWidget: GlanceAppWidget = QuickCaptureWidget()
}
