package app.financepal.com.widgets

import app.financepal.com.widgets.theme.WidgetSizeClass
import app.financepal.com.widgets.theme.WidgetSizeClassResolver
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class WidgetSizeClassResolverTest {
    @Test
    fun resolvesAllAdaptiveSizeClasses() {
        assertEquals(WidgetSizeClass.MICRO_PILL, WidgetSizeClassResolver.resolve(84f, 84f))
        assertTrue(WidgetSizeClassResolver.isSingleCell(84f, 84f))
        assertEquals(WidgetSizeClass.MICRO_PILL, WidgetSizeClassResolver.resolve(180f, 84f))
        assertFalse(WidgetSizeClassResolver.isSingleCell(180f, 84f))
        assertEquals(WidgetSizeClass.RIBBON_4X1, WidgetSizeClassResolver.resolve(344f, 84f))
        assertEquals(WidgetSizeClass.SQUARE_2X2, WidgetSizeClassResolver.resolve(184f, 176f))
        assertEquals(WidgetSizeClass.SPLIT_4X2, WidgetSizeClassResolver.resolve(344f, 176f))
        assertEquals(WidgetSizeClass.TOWER_2X3, WidgetSizeClassResolver.resolve(184f, 256f))
        assertEquals(WidgetSizeClass.BOARD_4X3, WidgetSizeClassResolver.resolve(344f, 256f))
    }
}
