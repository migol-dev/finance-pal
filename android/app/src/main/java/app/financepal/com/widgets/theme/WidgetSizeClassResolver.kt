package app.financepal.com.widgets.theme

import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp

val FP_RESPONSIVE_WIDGET_SIZES: Set<DpSize> = setOf(
    DpSize(56.dp, 56.dp),
    DpSize(140.dp, 56.dp),
    DpSize(250.dp, 56.dp),
    DpSize(140.dp, 125.dp),
    DpSize(250.dp, 125.dp),
    DpSize(140.dp, 225.dp),
    DpSize(250.dp, 225.dp),
)

enum class WidgetSizeClass {
    MICRO_PILL,   // 1x1 or 2x1 (< 245dp wide, < 110dp tall)
    RIBBON_4X1,   // 3x1 or 4x1 (>= 245dp wide, < 110dp tall)
    SQUARE_2X2,   // 2x2 (< 245dp wide, 110..219dp tall)
    SPLIT_4X2,    // 3x2 or 4x2 (>= 245dp wide, 110..219dp tall)
    TOWER_2X3,    // 2x3 (< 245dp wide, >= 220dp tall)
    BOARD_4X3,    // 4x3+ (>= 245dp wide, >= 220dp tall)
}

object WidgetSizeClassResolver {
    fun resolve(widthDp: Float, heightDp: Float): WidgetSizeClass {
        val wide = widthDp >= 245f
        return when {
            heightDp < 110f && !wide -> WidgetSizeClass.MICRO_PILL
            heightDp < 110f && wide -> WidgetSizeClass.RIBBON_4X1
            heightDp < 220f && !wide -> WidgetSizeClass.SQUARE_2X2
            heightDp < 220f && wide -> WidgetSizeClass.SPLIT_4X2
            heightDp >= 220f && !wide -> WidgetSizeClass.TOWER_2X3
            else -> WidgetSizeClass.BOARD_4X3
        }
    }

    fun isSingleCell(widthDp: Float, heightDp: Float): Boolean {
        return widthDp < 115f && heightDp < 105f
    }
}
