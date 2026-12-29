package app.financepal.com.widgets.ui

import android.appwidget.AppWidgetManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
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
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.financepal.com.widgets.bridge.WidgetUpdateDispatcher
import app.financepal.com.widgets.glance.WidgetRegistry
import app.financepal.com.widgets.model.QuickCapturePreset
import app.financepal.com.widgets.model.WidgetDomainSnapshot
import app.financepal.com.widgets.model.WidgetInstanceConfig
import app.financepal.com.widgets.model.WidgetMoneyFormatter
import app.financepal.com.widgets.storage.WidgetEncryptedStore
import app.financepal.com.widgets.theme.FpWidgetPalette
import app.financepal.com.widgets.theme.FpWidgetTheme
import java.time.Instant

private const val WIDGET_CUSTOMIZE_DEEPLINK =
    "app.financepal.com://widget/open?route=/ajustes&seccion=widgets"

private val DEFAULT_QUICK_CAPTURE_PRESETS = listOf(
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

private fun presetAmountCents(preset: QuickCapturePreset): Long {
    return (((preset.amount ?: 0.0) * 100.0).toLong()).coerceAtLeast(1L)
}

private fun openWidgetCustomizationInApp(context: Context) {
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(WIDGET_CUSTOMIZE_DEEPLINK)).apply {
        flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
    }
    context.startActivity(intent)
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
    val context = LocalContext.current
    var draft by remember { mutableStateOf(initial) }
    val palette = FpWidgetTheme.resolvePalette(
        context = context,
        config = draft,
        appTheme = snapshot?.appTheme ?: "system",
        appAccent = snapshot?.appAccent ?: "emerald",
    )
    val surface = palette.surface.copy(alpha = 1f)
    val ink = palette.onSurface
    val muted = palette.onSurfaceMuted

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
                    .background(palette.hairline)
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
                palette = palette,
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
                palette = palette,
                onSelect = { draft = draft.copy(accentColor = it) },
            )
            Spacer(Modifier.height(14.dp))

            SectionLabel("OPACIDAD DE FONDO", muted)
            ChipRow(
                options = listOf("100" to "100%", "90" to "90%", "75" to "75%", "65" to "65%"),
                selected = draft.backgroundOpacityPct.toString(),
                palette = palette,
                onSelect = { draft = draft.copy(backgroundOpacityPct = it.toIntOrNull() ?: 100) },
            )

            GoalConfigureSection(family, draft, snapshot, palette) { draft = it }
            CreditConfigureSection(family, draft, snapshot, palette) { draft = it }
            BudgetsConfigureSection(family, draft, snapshot, palette) { draft = it }
            InvestmentsConfigureSection(family, draft, snapshot, palette) { draft = it }
            QuickCaptureConfigureSection(family, draft, snapshot, palette, context)

            Spacer(Modifier.height(14.dp))
            SwitchConfigRow(
                title = "Mostrar acciones rápidas",
                subtitle = "Botones de registro, abono o pago directo dentro del widget.",
                checked = draft.showQuickActions,
                palette = palette,
                onCheckedChange = { draft = draft.copy(showQuickActions = it) },
            )
            SwitchConfigRow(
                title = "Mostrar insignias de tendencia",
                subtitle = "Píldoras de variación, rendimiento y estatus.",
                checked = draft.showTrendBadges,
                palette = palette,
                onCheckedChange = { draft = draft.copy(showTrendBadges = it) },
            )
            if (family != "quick_capture") {
                SwitchConfigRow(
                    title = "Ocultar montos (••••)",
                    subtitle = "Alternador permanente en cada widget.",
                    checked = draft.isMasked,
                    palette = palette,
                    onCheckedChange = {
                        draft = draft.copy(
                            isMasked = it,
                            privacyLevel = if (it) "masked_toggle" else "visible",
                        )
                    },
                )
            }

            Spacer(Modifier.height(20.dp))
            Button(
                onClick = { onSave(draft) },
                modifier = Modifier.fillMaxWidth().height(48.dp),
                shape = RoundedCornerShape(12.dp),
                colors = ButtonDefaults.buttonColors(
                    containerColor = palette.primary,
                    contentColor = palette.onPrimary,
                ),
            ) {
                Text("Aplicar cambios al widget", fontWeight = FontWeight.Bold)
            }
            Spacer(Modifier.height(8.dp))
        }
    }
}

@Composable
private fun GoalConfigureSection(
    family: String,
    draft: WidgetInstanceConfig,
    snapshot: WidgetDomainSnapshot?,
    palette: FpWidgetPalette,
    onDraftChange: (WidgetInstanceConfig) -> Unit,
) {
    if (family != "goal_spotlight") return
    if (snapshot != null && snapshot.goals.isNotEmpty()) {
        Spacer(Modifier.height(14.dp))
        SectionLabel("META VINCULADA", palette.onSurfaceMuted)
        ChipRow(
            options = snapshot.goals.map { it.id to it.name },
            selected = draft.targetGoalIds?.firstOrNull() ?: snapshot.goals.first().id,
            palette = palette,
            onSelect = { onDraftChange(draft.copy(targetGoalIds = listOf(it))) },
        )
    }
    Spacer(Modifier.height(14.dp))
    SectionLabel("ABONOS RÁPIDOS", palette.onSurfaceMuted)
    val currentQuick = draft.quickAmounts?.takeIf { it.size == 2 }?.joinToString("/") ?: "200/500"
    ChipRow(
        options = listOf(
            "100/250" to "100 / 250",
            "200/500" to "200 / 500",
            "500/1000" to "500 / 1000",
        ),
        selected = currentQuick,
        palette = palette,
        onSelect = { key ->
            val first = key.substringBefore("/").toIntOrNull()
            val second = key.substringAfter("/").toIntOrNull()
            if (first != null && second != null) {
                onDraftChange(draft.copy(quickAmounts = listOf(first, second)))
            }
        },
    )
}

@Composable
private fun CreditConfigureSection(
    family: String,
    draft: WidgetInstanceConfig,
    snapshot: WidgetDomainSnapshot?,
    palette: FpWidgetPalette,
    onDraftChange: (WidgetInstanceConfig) -> Unit,
) {
    if (family != "credit_radar") return
    val snap = snapshot ?: return
    if (snap.creditCards.isEmpty()) return
    Spacer(Modifier.height(14.dp))
    SectionLabel("TARJETA VINCULADA", palette.onSurfaceMuted)
    ChipRow(
        options = snap.creditCards.map { card ->
            card.accountId to (card.last4?.let { last4 -> "${card.name} ••$last4" } ?: card.name)
        },
        selected = draft.targetAccountIds?.firstOrNull() ?: snap.creditCards.first().accountId,
        palette = palette,
        onSelect = { onDraftChange(draft.copy(targetAccountIds = listOf(it))) },
    )
}

@Composable
private fun BudgetsConfigureSection(
    family: String,
    draft: WidgetInstanceConfig,
    snapshot: WidgetDomainSnapshot?,
    palette: FpWidgetPalette,
    onDraftChange: (WidgetInstanceConfig) -> Unit,
) {
    if (family != "budgets_radar") return
    val snap = snapshot ?: return
    val categories = snap.budgets
        .map { it.category }
        .filter { it.isNotBlank() }
        .distinct()
    if (categories.isEmpty()) return
    Spacer(Modifier.height(14.dp))
    SectionLabel("CATEGORÍAS VINCULADAS", palette.onSurfaceMuted)
    MultiChipRow(
        options = categories,
        selected = draft.targetBudgetCategories ?: emptyList(),
        palette = palette,
        onToggle = { category ->
            val active = draft.targetBudgetCategories ?: emptyList()
            val next = if (category in active) {
                active.filter { it != category }
            } else {
                active + category
            }
            onDraftChange(draft.copy(targetBudgetCategories = next.ifEmpty { null }))
        },
    )
    Text(
        text = "Sin selección = todos los presupuestos.",
        fontSize = 11.sp,
        color = palette.onSurfaceMuted,
        modifier = Modifier.padding(top = 6.dp),
    )
}

@Composable
private fun InvestmentsConfigureSection(
    family: String,
    draft: WidgetInstanceConfig,
    snapshot: WidgetDomainSnapshot?,
    palette: FpWidgetPalette,
    onDraftChange: (WidgetInstanceConfig) -> Unit,
) {
    if (family != "investments_gat") return
    val snap = snapshot ?: return
    if (snap.investments.isEmpty()) return
    Spacer(Modifier.height(14.dp))
    SectionLabel("INVERSIÓN VINCULADA", palette.onSurfaceMuted)
    ChipRow(
        options = snap.investments.map {
            it.accountId to "${it.name} · ${it.annualRatePct}% GAT"
        },
        selected = draft.targetAccountIds?.firstOrNull() ?: snap.investments.first().accountId,
        palette = palette,
        onSelect = { onDraftChange(draft.copy(targetAccountIds = listOf(it))) },
    )
}

@Composable
private fun QuickCaptureConfigureSection(
    family: String,
    draft: WidgetInstanceConfig,
    snapshot: WidgetDomainSnapshot?,
    palette: FpWidgetPalette,
    context: Context,
) {
    if (family != "quick_capture") return
    val activePresets = draft.presets
        ?.filter { it.label.isNotBlank() }
        ?.takeIf { it.isNotEmpty() }
        ?: DEFAULT_QUICK_CAPTURE_PRESETS
    val currency = snapshot?.currency ?: "MXN"
    Spacer(Modifier.height(14.dp))
    SectionLabel("BOTONES 1-TOQUE ACTIVOS", palette.onSurfaceMuted)
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        for (preset in activePresets) {
            PresetSummaryRow(preset = preset, currency = currency, palette = palette)
        }
    }
    Text(
        text = "Personaliza nombres, montos, categorías y cuentas de hasta 4 botones desde la app.",
        fontSize = 11.sp,
        color = palette.onSurfaceMuted,
        modifier = Modifier.padding(top = 6.dp),
    )
    Spacer(Modifier.height(8.dp))
    OutlinedButton(
        onClick = { openWidgetCustomizationInApp(context) },
        modifier = Modifier.fillMaxWidth().height(44.dp),
        shape = RoundedCornerShape(12.dp),
        border = BorderStroke(1.dp, palette.hairline),
        colors = ButtonDefaults.outlinedButtonColors(contentColor = palette.primary),
    ) {
        Text("Personalizar botones 1-toque en la app", fontWeight = FontWeight.SemiBold, fontSize = 12.sp)
    }
}

@Composable
private fun PresetSummaryRow(
    preset: QuickCapturePreset,
    currency: String,
    palette: FpWidgetPalette,
) {
    val typeLabel = when (preset.type) {
        "income" -> "Ingreso"
        "transfer" -> "Traspaso"
        else -> "Gasto"
    }
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(10.dp))
            .background(palette.surfaceSubtle)
            .padding(horizontal = 12.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = preset.label,
                fontSize = 12.sp,
                fontWeight = FontWeight.SemiBold,
                color = palette.onSurface,
            )
            Text(
                text = "$typeLabel · ${preset.category.ifBlank { "Sin categoría" }}",
                fontSize = 10.sp,
                color = palette.onSurfaceMuted,
            )
        }
        Text(
            text = WidgetMoneyFormatter.formatCents(presetAmountCents(preset), currency),
            fontSize = 12.sp,
            fontWeight = FontWeight.Bold,
            color = palette.onSurface,
        )
    }
}

@Composable
private fun SwitchConfigRow(
    title: String,
    subtitle: String,
    checked: Boolean,
    palette: FpWidgetPalette,
    onCheckedChange: (Boolean) -> Unit,
) {
    Row(
        modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Column(modifier = Modifier.weight(1f).padding(end = 12.dp)) {
            Text(title, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = palette.onSurface)
            Text(subtitle, fontSize = 11.sp, color = palette.onSurfaceMuted)
        }
        Switch(
            checked = checked,
            onCheckedChange = onCheckedChange,
            colors = SwitchDefaults.colors(
                checkedThumbColor = palette.onPrimary,
                checkedTrackColor = palette.primary,
                checkedBorderColor = palette.primary,
                uncheckedThumbColor = palette.onSurfaceMuted,
                uncheckedTrackColor = palette.surfaceSubtle,
                uncheckedBorderColor = palette.hairline,
            ),
        )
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

@Composable
private fun SelectableChip(
    label: String,
    active: Boolean,
    palette: FpWidgetPalette,
    onClick: () -> Unit,
) {
    Box(
        modifier = Modifier
            .clip(RoundedCornerShape(10.dp))
            .background(if (active) palette.primaryContainer else palette.surfaceSubtle)
            .border(
                width = 1.dp,
                color = if (active) palette.primary else palette.hairline,
                shape = RoundedCornerShape(10.dp),
            )
            .clickable(onClick = onClick)
            .padding(horizontal = 12.dp, vertical = 10.dp),
    ) {
        Text(
            text = label,
            fontSize = 12.sp,
            fontWeight = if (active) FontWeight.Bold else FontWeight.Medium,
            color = if (active) palette.primary else palette.onSurface,
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ChipRow(
    options: List<Pair<String, String>>,
    selected: String,
    palette: FpWidgetPalette,
    onSelect: (String) -> Unit,
) {
    FlowRow(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        for ((key, label) in options) {
            SelectableChip(
                label = label,
                active = key == selected,
                palette = palette,
                onClick = { onSelect(key) },
            )
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun MultiChipRow(
    options: List<String>,
    selected: List<String>,
    palette: FpWidgetPalette,
    onToggle: (String) -> Unit,
) {
    FlowRow(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        for (option in options) {
            SelectableChip(
                label = option,
                active = option in selected,
                palette = palette,
                onClick = { onToggle(option) },
            )
        }
    }
}
