package app.financepal.com.widgets.theme

enum class WidgetSizeClass {
    MICRO_PILL,   // 1x1 or 2x1 (< 220dp wide, < 110dp tall)
    RIBBON_4X1,   // 3x1 or 4x1 (>= 220dp wide, < 110dp tall)
    SQUARE_2X2,   // 2x2 (< 220dp wide, 110..219dp tall)
    SPLIT_4X2,    // 3x2 or 4x2 (>= 220dp wide, 110..219dp tall)
    TOWER_2X3,    // 2x3 (< 220dp wide, >= 220dp tall)
    BOARD_4X3,    // 4x3+ (>= 220dp wide, >= 220dp tall)
}

object WidgetSizeClassResolver {
    fun resolve(widthDp: Float, heightDp: Float): WidgetSizeClass {
        val wide = widthDp >= 220f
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
        return widthDp < 130f && heightDp < 110f
    }
}
