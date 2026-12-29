package app.financepal.com.widgets.theme

import android.content.Context
import android.content.res.Configuration
import android.os.Build
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import app.financepal.com.widgets.model.WidgetInstanceConfig

data class FpWidgetPalette(
    val isDark: Boolean,
    val surface: Color,
    val surfaceSubtle: Color,
    val onSurface: Color,
    val onSurfaceMuted: Color,
    val hairline: Color,
    val primary: Color,
    val primaryContainer: Color,
    val onPrimary: Color,
    val income: Color,
    val incomeContainer: Color,
    val expense: Color,
    val expenseContainer: Color,
    val transfer: Color,
    val transferContainer: Color,
    val warning: Color,
    val warningContainer: Color,
    val danger: Color,
    val dangerContainer: Color,
)

object FpWidgetTheme {
    private val lightAccents = mapOf(
        "emerald" to Color(0xFF1F7A5B),
        "blue" to Color(0xFF2081E2),
        "amber" to Color(0xFFC97A00),
        "rose" to Color(0xFFBA4961),
        "violet" to Color(0xFF6247E6),
    )

    private val darkAccents = mapOf(
        "emerald" to Color(0xFF35D49A),
        "blue" to Color(0xFF61A6FA),
        "amber" to Color(0xFFF5A518),
        "rose" to Color(0xFFFB7188),
        "violet" to Color(0xFF9E88FA),
    )

    fun resolvePaletteForApp(
        context: Context,
        appTheme: String,
        appAccent: String,
    ): FpWidgetPalette {
        val defaultCfg = WidgetInstanceConfig(
            appWidgetId = -1,
            family = "liquidity_pulse",
            themeStyle = "follow_app",
            accentColor = appAccent,
            backgroundOpacityPct = 100,
        )
        return resolvePalette(
            context = context,
            config = defaultCfg,
            appTheme = appTheme,
            appAccent = appAccent,
        )
    }

    fun resolvePalette(
        context: Context,
        config: WidgetInstanceConfig,
        appTheme: String,
        appAccent: String,
    ): FpWidgetPalette {
        val alpha = (config.backgroundOpacityPct.coerceIn(65, 100) / 100f)
        val effectiveAccent = config.accentColor.ifBlank { appAccent }
        val systemDark = (context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES
        val style = when (config.themeStyle) {
            "editorial_light" -> "light"
            "obsidian_dark" -> "dark"
            "material_you" -> "material_you"
            else -> when (appTheme) {
                "dark" -> "dark"
                "light" -> "light"
                else -> if (systemDark) "dark" else "light"
            }
        }

        if (style == "material_you" && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val surfaceBase = Color(context.getColor(if (systemDark) android.R.color.system_neutral1_900 else android.R.color.system_neutral1_50))
            val subtleBase = Color(context.getColor(if (systemDark) android.R.color.system_neutral2_800 else android.R.color.system_neutral2_100))
            val primaryColor = Color(context.getColor(if (systemDark) android.R.color.system_accent1_300 else android.R.color.system_accent1_600))
            val primaryContainer = Color(context.getColor(if (systemDark) android.R.color.system_accent1_800 else android.R.color.system_accent1_100))
            val onSurface = Color(context.getColor(if (systemDark) android.R.color.system_neutral1_50 else android.R.color.system_neutral1_900))
            val muted = Color(context.getColor(if (systemDark) android.R.color.system_neutral2_300 else android.R.color.system_neutral2_700))
            val outline = Color(context.getColor(if (systemDark) android.R.color.system_neutral2_700 else android.R.color.system_neutral2_300))
            val income = if (systemDark) Color(0xFF35D49A) else Color(0xFF1F7A5B)
            val incomeBg = if (systemDark) Color(0xFF143026) else Color(0xFFE4F4EE)
            val expense = if (systemDark) Color(0xFFFB7188) else Color(0xFFBA4961)
            val expenseBg = if (systemDark) Color(0xFF36181E) else Color(0xFFF8E5E9)
            val transfer = if (systemDark) Color(0xFF61A6FA) else Color(0xFF2081E2)
            val transferBg = if (systemDark) Color(0xFF16263A) else Color(0xFFE6F1FC)
            return FpWidgetPalette(
                isDark = systemDark,
                surface = surfaceBase.copy(alpha = alpha),
                surfaceSubtle = subtleBase,
                onSurface = onSurface,
                onSurfaceMuted = muted,
                hairline = outline,
                primary = primaryColor,
                primaryContainer = primaryContainer,
                onPrimary = if (systemDark) Color(0xFF0D0D0C) else Color.White,
                income = income,
                incomeContainer = incomeBg,
                expense = expense,
                expenseContainer = expenseBg,
                transfer = transfer,
                transferContainer = transferBg,
                warning = if (systemDark) Color(0xFFF5A518) else Color(0xFFB87000),
                warningContainer = if (systemDark) Color(0xFF332611) else Color(0xFFFBF0D9),
                danger = expense,
                dangerContainer = expenseBg,
            )
        }

        return if (style == "dark") {
            val p = darkAccents[effectiveAccent] ?: darkAccents.getValue("emerald")
            FpWidgetPalette(
                isDark = true,
                surface = Color(0xFF141413).copy(alpha = alpha),
                surfaceSubtle = Color(0xFF20201E),
                onSurface = Color(0xFFEDEDEB),
                onSurfaceMuted = Color(0xFFB0ADA7),
                hairline = Color(0xFF2A2A28),
                primary = p,
                primaryContainer = p.copy(alpha = 0.2f),
                onPrimary = Color(0xFF0D0D0C),
                income = Color(0xFF35D49A),
                incomeContainer = Color(0xFF143026),
                expense = Color(0xFFFB7188),
                expenseContainer = Color(0xFF36181E),
                transfer = Color(0xFF61A6FA),
                transferContainer = Color(0xFF16263A),
                warning = Color(0xFFF5A518),
                warningContainer = Color(0xFF332611),
                danger = Color(0xFFFB7188),
                dangerContainer = Color(0xFF36181E),
            )
        } else {
            val p = lightAccents[effectiveAccent] ?: lightAccents.getValue("emerald")
            FpWidgetPalette(
                isDark = false,
                surface = Color(0xFFFAF8F5).copy(alpha = alpha),
                surfaceSubtle = Color(0xFFF2EDE5),
                onSurface = Color(0xFF1A1A19),
                onSurfaceMuted = Color(0xFF45423D),
                hairline = Color(0xFFE3DDD3),
                primary = p,
                primaryContainer = p.copy(alpha = 0.14f),
                onPrimary = Color.White,
                income = Color(0xFF1F7A5B),
                incomeContainer = Color(0xFFE4F4EE),
                expense = Color(0xFFBA4961),
                expenseContainer = Color(0xFFF8E5E9),
                transfer = Color(0xFF2081E2),
                transferContainer = Color(0xFFE6F1FC),
                warning = Color(0xFFB87000),
                warningContainer = Color(0xFFFBF0D9),
                danger = Color(0xFFBA4961),
                dangerContainer = Color(0xFFF8E5E9),
            )
        }
    }

    @Composable
    fun statusColors(palette: FpWidgetPalette, tone: String): Pair<Color, Color> {
        return when (tone) {
            "exceeded", "danger", "high", "behind" -> palette.danger to palette.dangerContainer
            "warning", "moderate" -> palette.warning to palette.warningContainer
            else -> palette.primary to palette.primaryContainer
        }
    }
}
