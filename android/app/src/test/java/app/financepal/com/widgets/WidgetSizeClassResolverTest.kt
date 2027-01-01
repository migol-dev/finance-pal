package app.financepal.com.widgets

import app.financepal.com.widgets.theme.FP_RESPONSIVE_WIDGET_SIZES
import app.financepal.com.widgets.theme.WidgetSizeClass
import app.financepal.com.widgets.theme.WidgetSizeClassResolver
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class WidgetSizeClassResolverTest {
    @Test
    fun resolvesAllAdaptiveSizeClasses() {
        assertEquals(7, FP_RESPONSIVE_WIDGET_SIZES.size)
        assertEquals(WidgetSizeClass.MICRO_PILL, WidgetSizeClassResolver.resolve(56f, 56f))
        assertTrue(WidgetSizeClassResolver.isSingleCell(56f, 56f))
        assertTrue(WidgetSizeClassResolver.isSingleCell(84f, 84f))
        assertFalse(WidgetSizeClassResolver.isSingleCell(120f, 84f))
        assertEquals(WidgetSizeClass.MICRO_PILL, WidgetSizeClassResolver.resolve(180f, 84f))
        assertFalse(WidgetSizeClassResolver.isSingleCell(180f, 84f))
        assertEquals(WidgetSizeClass.RIBBON_4X1, WidgetSizeClassResolver.resolve(250f, 56f))
        assertEquals(WidgetSizeClass.RIBBON_4X1, WidgetSizeClassResolver.resolve(344f, 84f))
        // 2-column widgets on wide phones (220..244dp) must remain SQUARE_2X2 / TOWER_2X3, never SPLIT_4X2
        assertEquals(WidgetSizeClass.SQUARE_2X2, WidgetSizeClassResolver.resolve(184f, 176f))
        assertEquals(WidgetSizeClass.SQUARE_2X2, WidgetSizeClassResolver.resolve(230f, 180f))
        assertEquals(WidgetSizeClass.TOWER_2X3, WidgetSizeClassResolver.resolve(230f, 256f))
        assertEquals(WidgetSizeClass.SPLIT_4X2, WidgetSizeClassResolver.resolve(250f, 125f))
        assertEquals(WidgetSizeClass.SPLIT_4X2, WidgetSizeClassResolver.resolve(344f, 176f))
        assertEquals(WidgetSizeClass.TOWER_2X3, WidgetSizeClassResolver.resolve(184f, 256f))
        assertEquals(WidgetSizeClass.BOARD_4X3, WidgetSizeClassResolver.resolve(250f, 225f))
        assertEquals(WidgetSizeClass.BOARD_4X3, WidgetSizeClassResolver.resolve(344f, 256f))
    }
}
