package app.financepal.com.widgets.theme

import android.content.Context
import android.content.res.Configuration
import android.os.Build
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import app.financepal.com.widgets.model.WidgetInstanceConfig

data class FpWidgetPalette(
    val surface: Color,
    val surfaceSubtle: Color,
    val onSurface: Color,
    val onSurfaceMuted: Color,
    val hairline: Color,
    val primary: Color,
    val primaryContainer: Color,
    val onPrimary: Color,
    val warning: Color,
    val warningContainer: Color,
    val danger: Color,
    val dangerContainer: Color,
)

object FpWidgetTheme {
    private val lightAccents = mapOf(
        "emerald" to Color(0xFF1F7A5B),
        "blue" to Color(0xFF2081E2),
        "amber" to Color(0xFFE29412),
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
            return FpWidgetPalette(
                surface = surfaceBase.copy(alpha = alpha),
                surfaceSubtle = subtleBase,
                onSurface = onSurface,
                onSurfaceMuted = muted,
                hairline = outline,
                primary = primaryColor,
                primaryContainer = primaryContainer,
                onPrimary = if (systemDark) Color(0xFF0D0D0C) else Color.White,
                warning = if (systemDark) Color(0xFFF5A518) else Color(0xFFE29412),
                warningContainer = if (systemDark) Color(0xFF332611) else Color(0xFFFBF0D9),
                danger = if (systemDark) Color(0xFFFB7188) else Color(0xFFBA4961),
                dangerContainer = if (systemDark) Color(0xFF36181E) else Color(0xFFF8E5E9),
            )
        }

        return if (style == "dark") {
            val p = darkAccents[effectiveAccent] ?: darkAccents.getValue("emerald")
            FpWidgetPalette(
                surface = Color(0xFF171716).copy(alpha = alpha),
                surfaceSubtle = Color(0xFF222220),
                onSurface = Color(0xFFEDEDEB),
                onSurfaceMuted = Color(0xFFB0ADA7),
                hairline = Color(0xFF2E2E2B),
                primary = p,
                primaryContainer = p.copy(alpha = 0.2f),
                onPrimary = Color(0xFF0D0D0C),
                warning = Color(0xFFF5A518),
                warningContainer = Color(0xFF332611),
                danger = Color(0xFFFB7188),
                dangerContainer = Color(0xFF36181E),
            )
        } else {
            val p = lightAccents[effectiveAccent] ?: lightAccents.getValue("emerald")
            FpWidgetPalette(
                surface = Color(0xFFFFFFFF).copy(alpha = alpha),
                surfaceSubtle = Color(0xFFF3EFE8),
                onSurface = Color(0xFF1A1A19),
                onSurfaceMuted = Color(0xFF45423D),
                hairline = Color(0xFFE8E3D9),
                primary = p,
                primaryContainer = p.copy(alpha = 0.14f),
                onPrimary = Color.White,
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
