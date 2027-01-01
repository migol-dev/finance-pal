package app.financepal.com.widgets

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.w3c.dom.Element
import org.w3c.dom.Node
import java.io.File
import javax.xml.parsers.DocumentBuilderFactory

/**
 * Permanent regression guard ensuring all 8 Android widget preview XML layouts
 * contain only @RemoteView-legal tags (zero <View>) and all 8 provider XMLs declare
 * both android:previewLayout and android:previewImage.
 */
class WidgetPreviewXmlComplianceTest {
    private val expectedFamilies = listOf(
        "liquidity_pulse",
        "quick_capture",
        "goal_spotlight",
        "budgets_radar",
        "credit_radar",
        "upcoming_bills",
        "investments_gat",
        "daily_ledger",
    )

    private val allowedRemoteViewTags = setOf(
        "LinearLayout",
        "FrameLayout",
        "RelativeLayout",
        "GridLayout",
        "TextView",
        "ImageView",
        "ProgressBar",
        "Button",
        "ImageButton",
        "CheckBox",
        "Switch",
        "Chronometer",
    )

    private fun resolveResDir(): File {
        val userDir = File(System.getProperty("user.dir") ?: ".")
        val candidates = listOf(
            File(userDir, "src/main/res"),
            File(userDir, "app/src/main/res"),
            File(userDir, "android/app/src/main/res"),
        )
        return candidates.firstOrNull { it.isDirectory }
            ?: error("Could not locate android/app/src/main/res from user.dir=${userDir.absolutePath}")
    }

    private fun collectTags(node: Node, out: MutableList<String>) {
        if (node is Element) {
            out.add(node.tagName)
        }
        val children = node.childNodes
        for (i in 0 until children.length) {
            collectTags(children.item(i), out)
        }
    }

    @Test
    fun allEightPreviewLayoutsContainOnlyLegalRemoteViewTags() {
        val layoutDir = File(resolveResDir(), "layout")
        val previewFiles = layoutDir.listFiles { file ->
            file.isFile && file.name.startsWith("widget_preview_") && file.name.endsWith(".xml")
        }?.sortedBy { it.name } ?: emptyList()

        val expectedNames = expectedFamilies.map { "widget_preview_$it.xml" }.sorted()
        assertEquals(
            "Expected exactly 8 widget preview layout XML files",
            expectedNames,
            previewFiles.map { it.name },
        )

        val factory = DocumentBuilderFactory.newInstance().apply {
            isNamespaceAware = true
        }
        for (file in previewFiles) {
            val doc = factory.newDocumentBuilder().parse(file)
            val tags = mutableListOf<String>()
            collectTags(doc.documentElement, tags)

            assertFalse("${file.name} must not contain <View>", tags.contains("View"))
            val illegal = tags.filterNot { it in allowedRemoteViewTags }.distinct()
            assertTrue(
                "${file.name} contains illegal RemoteViews tags: $illegal",
                illegal.isEmpty(),
            )

            // Guard against legacy emoji or visible "Mostrar"/"Ocultar" text inside preview layouts
            val rawXml = file.readText()
            assertFalse("${file.name} must not contain eye emoji", rawXml.contains("\uD83D\uDC41"))
            val textValues = mutableListOf<String>()
            fun collectVisibleText(node: Node) {
                if (node is Element) {
                    val textAttr = node.getAttributeNS("http://schemas.android.com/apk/res/android", "text")
                    if (textAttr.isNotBlank()) textValues.add(textAttr)
                }
                val children = node.childNodes
                for (i in 0 until children.length) {
                    collectVisibleText(children.item(i))
                }
            }
            collectVisibleText(doc.documentElement)
            for (text in textValues) {
                assertFalse(
                    "${file.name} must not display visible privacy toggle text: '$text'",
                    text.contains("Ocultar", ignoreCase = true) || text.contains("Mostrar", ignoreCase = true),
                )
            }
        }
    }

    @Test
    fun roundedGlanceShapeDrawablesExist() {
        val drawableDir = File(resolveResDir(), "drawable")
        val required = listOf(
            "fp_glance_surface_r24.xml",
            "fp_glance_tile_r14.xml",
            "fp_glance_btn_r12.xml",
            "fp_glance_icon_r10.xml",
            "fp_glance_badge_r7.xml",
            "fp_glance_pill_full.xml",
            "widget_preview_tile_expense.xml",
            "widget_preview_tile_ok.xml",
            "widget_preview_tile_transfer.xml",
        )
        for (name in required) {
            assertTrue("Missing rounded drawable: $name", File(drawableDir, name).isFile)
        }
    }

    @Test
    fun allEightProviderInfoXmlsDeclarePreviewLayoutAndPreviewImage() {
        val resDir = resolveResDir()
        val xmlDir = File(resDir, "xml")
        val layoutDir = File(resDir, "layout")
        val drawableDir = File(resDir, "drawable")

        val factory = DocumentBuilderFactory.newInstance().apply {
            isNamespaceAware = true
        }
        val androidNs = "http://schemas.android.com/apk/res/android"

        for (family in expectedFamilies) {
            val infoFile = File(xmlDir, "widget_${family}_info.xml")
            assertTrue("Missing provider info XML: ${infoFile.name}", infoFile.isFile)

            val doc = factory.newDocumentBuilder().parse(infoFile)
            val root = doc.documentElement
            assertNotNull("${infoFile.name} root element must exist", root)

            val previewLayout = root.getAttributeNS(androidNs, "previewLayout")
            val previewImage = root.getAttributeNS(androidNs, "previewImage")

            assertTrue(
                "${infoFile.name} must declare android:previewLayout",
                previewLayout.startsWith("@layout/widget_preview_"),
            )
            assertTrue(
                "${infoFile.name} must declare android:previewImage",
                previewImage.startsWith("@drawable/widget_preview_img_"),
            )

            val layoutName = previewLayout.removePrefix("@layout/") + ".xml"
            val drawableName = previewImage.removePrefix("@drawable/") + ".xml"
            assertTrue("Referenced layout missing: $layoutName", File(layoutDir, layoutName).isFile)
            assertTrue("Referenced previewImage missing: $drawableName", File(drawableDir, drawableName).isFile)
        }
    }
}
