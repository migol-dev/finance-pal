package app.financepal.com.widgets.ui

import android.appwidget.AppWidgetManager
import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.financepal.com.widgets.bridge.WidgetUpdateDispatcher
import app.financepal.com.widgets.glance.WidgetRegistry
import app.financepal.com.widgets.model.WidgetDomainSnapshot
import app.financepal.com.widgets.model.WidgetInstanceConfig
import app.financepal.com.widgets.storage.WidgetEncryptedStore
import java.time.Instant

/**
 * Native bottom-sheet configurator launched directly from Android's home screen
 * via APPWIDGET_CONFIGURE or long-press "Configure" (reconfigurable|configuration_optional).
 */
class WidgetConfigureActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setResult(RESULT_CANCELED)
        WidgetRegistry.install()

        val appWidgetId = intent?.extras?.getInt(
            AppWidgetManager.EXTRA_APPWIDGET_ID,
            AppWidgetManager.INVALID_APPWIDGET_ID,
        ) ?: AppWidgetManager.INVALID_APPWIDGET_ID

        if (appWidgetId == AppWidgetManager.INVALID_APPWIDGET_ID) {
            finish()
            return
        }

        val family = WidgetRegistry.detectFamilyForWidgetId(this, appWidgetId) ?: "liquidity_pulse"
        val initial = WidgetEncryptedStore.getConfig(this, appWidgetId, family)
        val snapshot = WidgetEncryptedStore.loadSnapshot(this)

        setContent {
            ConfigureSheetScreen(
                family = family,
                initial = initial,
                snapshot = snapshot,
                onDismiss = { finish() },
                onSave = { updated ->
                    WidgetEncryptedStore.saveConfig(this, updated.copy(updatedAt = Instant.now().toString()))
                    WidgetUpdateDispatcher.refreshSingleHandler?.invoke(this, appWidgetId, updated.family)
                    WidgetUpdateDispatcher.notifyConfigChanged(appWidgetId)
                    val result = Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId)
                    setResult(RESULT_OK, result)
                    finish()
                },
            )
        }
    }
}

private fun familyDisplayName(family: String): String = when (family) {
    "liquidity_pulse" -> "Disponible & Patrimonio"
    "quick_capture" -> "Registro Rápido 1-Toque"
    "goal_spotlight" -> "Meta de Ahorro"
    "budgets_radar" -> "Presupuestos del Mes"
    "credit_radar" -> "Tarjeta & Corte Totalero"
    "upcoming_bills" -> "Próximos Pagos & Fijos"
    "investments_gat" -> "Inversiones & Cajitas GAT"
    "daily_ledger" -> "Pulso Diario & Bitácora"
    else -> "Widget Finance Pal"
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ConfigureSheetScreen(
    family: String,
    initial: WidgetInstanceConfig,
    snapshot: WidgetDomainSnapshot?,
    onDismiss: () -> Unit,
    onSave: (WidgetInstanceConfig) -> Unit,
) {
    var draft by remember { mutableStateOf(initial) }
    val systemDark = isSystemInDarkTheme()
    val isDark = when (draft.themeStyle) {
        "obsidian_dark" -> true
        "editorial_light" -> false
        else -> systemDark
    }
    val surface = if (isDark) Color(0xFF141413) else Color(0xFFFAF8F5)
    val chipBg = if (isDark) Color(0xFF1F1F1D) else Color(0xFFF3EFE8)
    val chipBorder = if (isDark) Color(0xFF2E2E2B) else Color(0xFFE5DFD3)
    val handle = if (isDark) Color(0xFF3E3E3A) else Color(0xFFD5CFC4)
    val emerald = if (isDark) Color(0xFF35D49A) else Color(0xFF1F7A5B)
    val onEmerald = if (isDark) Color(0xFF0D0D0C) else Color.White
    val activeChipBg = if (isDark) Color(0xFF162C24) else Color(0xFFE4F4EE)
    val ink = if (isDark) Color(0xFFEDEDEB) else Color(0xFF1A1A19)
    val muted = if (isDark) Color(0xFFB0ADA7) else Color(0xFF45423D)

    Box(
        modifier = Modifier
            .fillMaxSize()
            .clickable(onClick = onDismiss),
        contentAlignment = Alignment.BottomCenter,
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp))
                .background(surface)
                .clickable(enabled = false) {}
                .padding(horizontal = 20.dp, vertical = 16.dp)
                .verticalScroll(rememberScrollState()),
        ) {
            Box(
                modifier = Modifier
                    .align(Alignment.CenterHorizontally)
                    .padding(bottom = 12.dp)
                    .clip(RoundedCornerShape(99.dp))
                    .background(handle)
                    .height(4.dp)
                    .fillMaxWidth(0.12f),
            )
            Text(
                text = "Personalizar · ${familyDisplayName(family)}",
                fontSize = 18.sp,
                fontWeight = FontWeight.Bold,
                color = ink,
            )
            Text(
                text = "Los cambios se guardan cifrados y se aplican al instante.",
                fontSize = 12.sp,
                color = muted,
            )
            Spacer(Modifier.height(16.dp))

            SectionLabel("TEMA DEL WIDGET", muted)
            ChipRow(
                options = listOf(
                    "follow_app" to "App",
                    "editorial_light" to "Claro",
                    "obsidian_dark" to "Oscuro",
                    "material_you" to "Material You",
                ),
                selected = draft.themeStyle,
                accent = emerald,
                activeBg = activeChipBg,
                idleBg = chipBg,
                idleBorder = chipBorder,
                ink = ink,
                onSelect = { draft = draft.copy(themeStyle = it) },
            )
            Spacer(Modifier.height(14.dp))

            SectionLabel("COLOR DE ACENTO", muted)
            ChipRow(
                options = listOf(
                    "emerald" to "Esmeralda",
                    "blue" to "Azul",
                    "amber" to "Ámbar",
                    "rose" to "Rosa",
                    "violet" to "Violeta",
                ),
                selected = draft.accentColor,
                accent = emerald,
                activeBg = activeChipBg,
                idleBg = chipBg,
                idleBorder = chipBorder,
                ink = ink,
                onSelect = { draft = draft.copy(accentColor = it) },
            )
            Spacer(Modifier.height(14.dp))

            SectionLabel("OPACIDAD DE FONDO", muted)
            ChipRow(
                options = listOf("100" to "100%", "90" to "90%", "75" to "75%", "65" to "65%"),
                selected = draft.backgroundOpacityPct.toString(),
                accent = emerald,
                activeBg = activeChipBg,
                idleBg = chipBg,
                idleBorder = chipBorder,
                ink = ink,
                onSelect = { draft = draft.copy(backgroundOpacityPct = it.toIntOrNull() ?: 100) },
            )

            if (family == "goal_spotlight" && !snapshot?.goals.isNullOrEmpty()) {
                Spacer(Modifier.height(14.dp))
                SectionLabel("META VINCULADA", muted)
                ChipRow(
                    options = snapshot!!.goals.map { it.id to it.name },
                    selected = draft.targetGoalIds?.firstOrNull() ?: snapshot.goals.first().id,
                    accent = emerald,
                    activeBg = activeChipBg,
                    idleBg = chipBg,
                    idleBorder = chipBorder,
                    ink = ink,
                    onSelect = { draft = draft.copy(targetGoalIds = listOf(it)) },
                )
            }

            if (family == "credit_radar" && !snapshot?.creditCards.isNullOrEmpty()) {
                Spacer(Modifier.height(14.dp))
                SectionLabel("TARJETA VINCULADA", muted)
                ChipRow(
                    options = snapshot!!.creditCards.map { it.accountId to it.name },
                    selected = draft.targetAccountIds?.firstOrNull() ?: snapshot.creditCards.first().accountId,
                    accent = emerald,
                    activeBg = activeChipBg,
                    idleBg = chipBg,
                    idleBorder = chipBorder,
                    ink = ink,
                    onSelect = { draft = draft.copy(targetAccountIds = listOf(it)) },
                )
            }

            if (family != "quick_capture") {
                Spacer(Modifier.height(14.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Ocultar montos (••••)", fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = ink)
                        Text("Alternador permanente en cada widget.", fontSize = 11.sp, color = muted)
                    }
                    Switch(
                        checked = draft.isMasked,
                        onCheckedChange = { draft = draft.copy(isMasked = it, privacyLevel = if (it) "masked_toggle" else "visible") },
                    )
                }
            }

            Spacer(Modifier.height(20.dp))
            Button(
                onClick = { onSave(draft) },
                modifier = Modifier.fillMaxWidth().height(48.dp),
                shape = RoundedCornerShape(12.dp),
                colors = ButtonDefaults.buttonColors(containerColor = emerald, contentColor = onEmerald),
            ) {
                Text("Aplicar cambios al widget", fontWeight = FontWeight.Bold)
            }
            Spacer(Modifier.height(8.dp))
        }
    }
}

@Composable
private fun SectionLabel(text: String, color: Color) {
    Text(
        text = text,
        fontSize = 10.sp,
        fontWeight = FontWeight.Bold,
        color = color,
        modifier = Modifier.padding(bottom = 6.dp),
    )
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ChipRow(
    options: List<Pair<String, String>>,
    selected: String,
    accent: Color,
    activeBg: Color,
    idleBg: Color,
    idleBorder: Color,
    ink: Color,
    onSelect: (String) -> Unit,
) {
    FlowRow(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        for ((key, label) in options) {
            val active = key == selected
            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(10.dp))
                    .background(if (active) activeBg else idleBg)
                    .border(
                        width = 1.dp,
                        color = if (active) accent else idleBorder,
                        shape = RoundedCornerShape(10.dp),
                    )
                    .clickable { onSelect(key) }
                    .padding(horizontal = 12.dp, vertical = 10.dp),
            ) {
                Text(
                    text = label,
                    fontSize = 12.sp,
                    fontWeight = if (active) FontWeight.Bold else FontWeight.Medium,
                    color = if (active) accent else ink,
                )
            }
        }
    }
}
