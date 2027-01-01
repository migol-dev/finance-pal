package app.financepal.com.widgets.ui

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.financepal.com.R
import app.financepal.com.widgets.bridge.WidgetUpdateDispatcher
import app.financepal.com.widgets.glance.WidgetRegistry
import app.financepal.com.widgets.model.PendingWidgetAction
import app.financepal.com.widgets.model.PendingWidgetActionPayload
import app.financepal.com.widgets.model.WidgetDomainSnapshot
import app.financepal.com.widgets.model.WidgetMoneyFormatter
import app.financepal.com.widgets.model.WidgetSnapshotAccount
import app.financepal.com.widgets.storage.WidgetEncryptedStore
import app.financepal.com.widgets.worker.WidgetCloudSyncWorker
import app.financepal.com.widgets.theme.FpWidgetPalette
import app.financepal.com.widgets.theme.FpWidgetTheme
import java.time.Instant
import java.time.LocalDate
import java.util.Locale
import java.util.UUID
import kotlin.math.roundToLong

private val DEFAULT_EXPENSE_CATEGORIES = listOf(
    "Alimentación",
    "Transporte",
    "Vivienda",
    "Servicios",
    "Salud",
    "Educación",
    "Entretenimiento",
    "Compras",
    "Familia y Mascotas",
    "Deudas",
    "Otros",
)

private val DEFAULT_INCOME_CATEGORIES = listOf(
    "Trabajo / Sueldo",
    "Negocio / Ventas",
    "Rendimientos",
    "Regalos",
    "Otros",
)

/**
 * Lightweight floating Jetpack Compose overlay (<120ms cold launch, no WebView startup)
 * for recording expenses (with MSI), incomes, transfers (origin -> destination), or goal
 * contributions directly from home screen widgets.
 */
class WidgetQuickCaptureActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WidgetRegistry.install()

        val initialMode = intent?.getStringExtra(EXTRA_MODE) ?: "expense"
        val initialGoalId = intent?.getStringExtra(EXTRA_GOAL_ID)
        val initialAccountId = intent?.getStringExtra(EXTRA_ACCOUNT_ID)
        val initialToAccountId = intent?.getStringExtra(EXTRA_TO_ACCOUNT_ID)
        val initialCategory = intent?.getStringExtra(EXTRA_CATEGORY)
        val initialConcept = intent?.getStringExtra(EXTRA_CONCEPT)
        val initialAmountCents = intent?.getLongExtra(EXTRA_AMOUNT_CENTS, 0L) ?: 0L
        val snapshot = WidgetEncryptedStore.loadSnapshot(this)
        val palette = FpWidgetTheme.resolvePaletteForApp(
            context = this,
            appTheme = snapshot?.appTheme ?: "system",
            appAccent = snapshot?.appAccent ?: "emerald",
        )

        setContent {
            QuickCaptureOverlay(
                initialMode = initialMode,
                initialGoalId = initialGoalId,
                initialAccountId = initialAccountId,
                initialToAccountId = initialToAccountId,
                initialCategory = initialCategory,
                initialConcept = initialConcept,
                initialAmountCents = initialAmountCents,
                snapshot = snapshot,
                palette = palette,
                onDismiss = { finish() },
                onSubmit = { action ->
                    WidgetEncryptedStore.enqueueAction(this, action)
                    WidgetCloudSyncWorker.enqueue(this)
                    WidgetUpdateDispatcher.refreshAllHandler?.invoke(this)
                    WidgetUpdateDispatcher.notifyActionQueued(WidgetEncryptedStore.loadPendingActions(this).size)
                    finish()
                },
            )
        }
    }

    companion object {
        const val EXTRA_MODE = "fp_mode"
        const val EXTRA_GOAL_ID = "fp_goal_id"
        const val EXTRA_ACCOUNT_ID = "fp_account_id"
        const val EXTRA_TO_ACCOUNT_ID = "fp_to_account_id"
        const val EXTRA_CATEGORY = "fp_category"
        const val EXTRA_CONCEPT = "fp_concept"
        const val EXTRA_AMOUNT_CENTS = "fp_amount_cents"
    }
}

private fun allowedMethodsFor(account: WidgetSnapshotAccount?): List<String> = when (account?.type) {
    "cash" -> listOf("cash")
    "credit_card" -> listOf("card")
    "investment" -> listOf("transfer")
    "bank" -> listOf("card", "transfer")
    null -> listOf("cash", "card", "transfer")
    else -> listOf("card", "transfer", "other")
}

private fun resolveMethodFor(account: WidgetSnapshotAccount?, current: String): String {
    val allowed = allowedMethodsFor(account)
    return if (current in allowed) current else allowed.first()
}

private fun resolveTransferMethod(
    from: WidgetSnapshotAccount?,
    to: WidgetSnapshotAccount?,
): String = if (from?.type == "cash" || to?.type == "cash") "cash" else "transfer"

private fun methodDisplayName(method: String): String = when (method) {
    "cash" -> "Efectivo"
    "card" -> "Tarjeta"
    "transfer" -> "Transferencia"
    else -> "Otro"
}

@Composable
private fun QuickCaptureOverlay(
    initialMode: String,
    initialGoalId: String?,
    initialAccountId: String?,
    initialToAccountId: String?,
    initialCategory: String?,
    initialConcept: String?,
    initialAmountCents: Long,
    snapshot: WidgetDomainSnapshot?,
    palette: FpWidgetPalette,
    onDismiss: () -> Unit,
    onSubmit: (PendingWidgetAction) -> Unit,
) {
    val accounts = snapshot?.accounts ?: emptyList()
    val nonCreditAccounts = remember(accounts) { accounts.filter { it.type != "credit_card" } }
    val goals = snapshot?.goals ?: emptyList()
    val currency = snapshot?.currency ?: "MXN"

    val expenseCategories = remember(snapshot) {
        snapshot?.expenseCategories?.takeIf { it.isNotEmpty() } ?: DEFAULT_EXPENSE_CATEGORIES
    }
    val incomeCategories = remember(snapshot) {
        snapshot?.incomeCategories?.takeIf { it.isNotEmpty() } ?: DEFAULT_INCOME_CATEGORIES
    }

    val normalizedInitialMode = when (initialMode) {
        "income", "transfer", "goal" -> initialMode
        else -> "expense"
    }

    var mode by remember { mutableStateOf(normalizedInitialMode) }
    var amountText by remember {
        mutableStateOf(
            if (initialAmountCents > 0L) String.format(Locale.US, "%.2f", initialAmountCents / 100.0) else "",
        )
    }
    var concept by remember { mutableStateOf(initialConcept.orEmpty()) }
    var category by remember {
        mutableStateOf(
            when (normalizedInitialMode) {
                "income" -> initialCategory?.takeIf { it in incomeCategories } ?: incomeCategories.first()
                "transfer" -> "Traspaso"
                else -> initialCategory?.takeIf { it in expenseCategories } ?: expenseCategories.first()
            },
        )
    }

    // Account resolution honoring transfer invariants (from != credit_card, to != from)
    val initialFromId = remember(accounts, initialAccountId, initialToAccountId, normalizedInitialMode) {
        when (normalizedInitialMode) {
            "transfer" -> {
                val explicit = nonCreditAccounts.find { it.id == initialAccountId && it.id != initialToAccountId }
                explicit?.id ?: nonCreditAccounts.firstOrNull { it.id != initialToAccountId }?.id
                    ?: nonCreditAccounts.firstOrNull()?.id
            }
            "income", "goal" -> {
                nonCreditAccounts.find { it.id == initialAccountId }?.id
                    ?: nonCreditAccounts.firstOrNull()?.id
                    ?: accounts.firstOrNull()?.id
            }
            else -> initialAccountId?.takeIf { id -> accounts.any { it.id == id } } ?: accounts.firstOrNull()?.id
        }
    }
    val initialToId = remember(accounts, initialFromId, initialToAccountId) {
        when {
            !initialToAccountId.isNullOrBlank() &&
                initialToAccountId != initialFromId &&
                accounts.any { it.id == initialToAccountId } -> initialToAccountId
            else -> accounts.firstOrNull { it.id != initialFromId }?.id
        }
    }

    var selectedAccountId by remember { mutableStateOf(initialFromId) }
    var transferToAccountId by remember { mutableStateOf(initialToId) }
    var selectedGoalId by remember {
        mutableStateOf(initialGoalId?.takeIf { id -> goals.any { it.id == id } } ?: goals.firstOrNull()?.id)
    }
    var paymentMethod by remember {
        mutableStateOf(resolveMethodFor(accounts.find { it.id == initialFromId }, "card"))
    }
    var msiMonths by remember { mutableIntStateOf(1) }
    var detailsExpanded by remember { mutableStateOf(false) }
    var dateOffsetDays by remember { mutableIntStateOf(0) }
    var note by remember { mutableStateOf("") }
    var errorMessage by remember { mutableStateOf<String?>(null) }

    val selectedAcc = accounts.find { it.id == selectedAccountId }
    val destAcc = accounts.find { it.id == transferToAccountId }
    val effectiveAccent = when (mode) {
        "expense" -> palette.expense
        "income" -> palette.income
        "transfer" -> palette.transfer
        else -> palette.primary
    }
    val effectiveContainer = when (mode) {
        "expense" -> palette.expenseContainer
        "income" -> palette.incomeContainer
        "transfer" -> palette.transferContainer
        else -> palette.primaryContainer
    }
    val ctaTextColor = if (mode == "expense" || mode == "transfer") {
        if (palette.isDark) Color(0xFF0D0D0C) else Color.White
    } else {
        palette.onPrimary
    }

    val selectedDateISO = remember(dateOffsetDays) {
        LocalDate.now().minusDays(dateOffsetDays.toLong()).toString()
    }
    val dateSummaryLabel = when (dateOffsetDays) {
        0 -> "Hoy"
        1 -> "Ayer"
        else -> "Hace $dateOffsetDays días"
    }

    fun switchMode(next: String) {
        mode = next
        errorMessage = null
        when (next) {
            "expense" -> {
                category = expenseCategories.firstOrNull() ?: "Alimentación"
                if (selectedAccountId == null && accounts.isNotEmpty()) {
                    selectedAccountId = accounts.first().id
                }
                val acc = accounts.find { it.id == selectedAccountId }
                paymentMethod = resolveMethodFor(acc, paymentMethod)
            }
            "income" -> {
                category = incomeCategories.firstOrNull() ?: "Trabajo / Sueldo"
                if (selectedAcc?.type == "credit_card" || selectedAccountId == null) {
                    selectedAccountId = nonCreditAccounts.firstOrNull()?.id ?: accounts.firstOrNull()?.id
                }
                val acc = accounts.find { it.id == selectedAccountId }
                paymentMethod = resolveMethodFor(acc, if (acc?.type == "bank") "transfer" else paymentMethod)
                msiMonths = 1
            }
            "transfer" -> {
                category = "Traspaso"
                msiMonths = 1
                val validFrom = if (selectedAcc != null && selectedAcc.type != "credit_card") {
                    selectedAcc.id
                } else {
                    nonCreditAccounts.firstOrNull()?.id
                }
                selectedAccountId = validFrom
                if (transferToAccountId == null || transferToAccountId == validFrom) {
                    transferToAccountId = accounts.firstOrNull { it.id != validFrom }?.id
                }
            }
        }
    }

    val fieldColors = OutlinedTextFieldDefaults.colors(
        focusedTextColor = palette.onSurface,
        unfocusedTextColor = palette.onSurface,
        cursorColor = effectiveAccent,
        focusedBorderColor = effectiveAccent,
        unfocusedBorderColor = palette.hairline,
        focusedLabelColor = effectiveAccent,
        unfocusedLabelColor = palette.onSurfaceMuted,
        focusedContainerColor = if (palette.isDark) Color(0xFF1B1B19) else Color.White,
        unfocusedContainerColor = if (palette.isDark) Color(0xFF1B1B19) else Color.White,
    )

    Box(
        modifier = Modifier
            .fillMaxSize()
            .clickable(onClick = onDismiss)
            .padding(horizontal = 16.dp, vertical = 20.dp),
        contentAlignment = Alignment.Center,
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(26.dp))
                .background(palette.surface)
                .border(1.dp, palette.hairline, RoundedCornerShape(26.dp))
                .clickable(enabled = false) {}
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 18.dp, vertical = 18.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            // Header
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = if (mode == "goal") "Abonar a meta" else "Registro instantáneo",
                    fontSize = 19.sp,
                    fontWeight = FontWeight.Bold,
                    color = palette.onSurface,
                )
                Box(
                    modifier = Modifier
                        .size(32.dp)
                        .clip(CircleShape)
                        .background(palette.surfaceSubtle)
                        .clickable(onClick = onDismiss),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(
                        painter = painterResource(R.drawable.ic_fp_close),
                        contentDescription = "Cerrar",
                        tint = palette.onSurfaceMuted,
                        modifier = Modifier.size(16.dp),
                    )
                }
            }

            // 3-Mode Segmented Control
            if (mode != "goal") {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(13.dp))
                        .background(palette.surfaceSubtle)
                        .padding(4.dp),
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    val modes = listOf(
                        Triple("expense", "Gasto", R.drawable.ic_fp_arrow_down_left),
                        Triple("income", "Ingreso", R.drawable.ic_fp_arrow_up_right),
                        Triple("transfer", "Traspaso", R.drawable.ic_fp_arrow_left_right),
                    )
                    for ((key, label, iconRes) in modes) {
                        val active = mode == key
                        val tabFg = when (key) {
                            "expense" -> palette.expense
                            "income" -> palette.income
                            else -> palette.transfer
                        }
                        val tabBg = when (key) {
                            "expense" -> palette.expenseContainer
                            "income" -> palette.incomeContainer
                            else -> palette.transferContainer
                        }
                        Row(
                            modifier = Modifier
                                .weight(1f)
                                .clip(RoundedCornerShape(10.dp))
                                .background(if (active) tabBg else Color.Transparent)
                                .then(
                                    if (active) Modifier.border(1.dp, tabFg, RoundedCornerShape(10.dp))
                                    else Modifier,
                                )
                                .clickable { switchMode(key) }
                                .padding(vertical = 9.dp, horizontal = 4.dp),
                            horizontalArrangement = Arrangement.Center,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Icon(
                                painter = painterResource(iconRes),
                                contentDescription = null,
                                tint = if (active) tabFg else palette.onSurfaceMuted,
                                modifier = Modifier.size(13.dp),
                            )
                            Spacer(Modifier.width(4.dp))
                            Text(
                                text = label,
                                fontSize = 11.sp,
                                fontWeight = if (active) FontWeight.Bold else FontWeight.Medium,
                                color = if (active) tabFg else palette.onSurfaceMuted,
                                maxLines = 1,
                            )
                        }
                    }
                }
            }

            // Hero Amount Input
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                SectionMicroLabel("MONTO ($currency)", palette.onSurfaceMuted)
                OutlinedTextField(
                    value = amountText,
                    onValueChange = {
                        amountText = it
                        errorMessage = null
                    },
                    placeholder = {
                        Text(
                            "0.00",
                            fontFamily = FontFamily.Monospace,
                            fontSize = 22.sp,
                            color = palette.onSurfaceMuted.copy(alpha = 0.5f),
                        )
                    },
                    prefix = {
                        Text(
                            "$ ",
                            fontFamily = FontFamily.Monospace,
                            fontSize = 22.sp,
                            fontWeight = FontWeight.Bold,
                            color = palette.onSurfaceMuted,
                        )
                    },
                    singleLine = true,
                    textStyle = TextStyle(
                        fontFamily = FontFamily.Monospace,
                        fontSize = 22.sp,
                        fontWeight = FontWeight.Bold,
                        color = palette.onSurface,
                    ),
                    shape = RoundedCornerShape(12.dp),
                    colors = fieldColors,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    modifier = Modifier.fillMaxWidth(),
                )
            }

            // Mode-specific body
            when (mode) {
                "goal" -> {
                    if (goals.isNotEmpty()) {
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            SectionMicroLabel("META DESTINO", palette.onSurfaceMuted)
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .horizontalScroll(rememberScrollState()),
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                for (g in goals) {
                                    SelectableChip(
                                        label = "${g.name} · ${g.pct.toInt()}%",
                                        active = selectedGoalId == g.id,
                                        accent = palette.primary,
                                        activeBg = palette.primaryContainer,
                                        palette = palette,
                                    ) {
                                        selectedGoalId = g.id
                                        errorMessage = null
                                    }
                                }
                            }
                        }
                    }

                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        SectionMicroLabel("ABONO RÁPIDO", palette.onSurfaceMuted)
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            for (preset in listOf(200, 500, 1000)) {
                                SelectableChip(
                                    label = "+$$preset",
                                    active = amountText.trim() == preset.toString(),
                                    accent = palette.primary,
                                    activeBg = palette.primaryContainer,
                                    palette = palette,
                                ) {
                                    amountText = preset.toString()
                                    errorMessage = null
                                }
                            }
                        }
                    }

                    if (nonCreditAccounts.isNotEmpty()) {
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            SectionMicroLabel("CUENTA ORIGEN (EXCLUYE TDC)", palette.onSurfaceMuted)
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .horizontalScroll(rememberScrollState()),
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                for (acc in nonCreditAccounts) {
                                    val bal = WidgetMoneyFormatter.formatCompactCents(acc.balanceCents, currency)
                                    SelectableChip(
                                        label = "${acc.name} · $bal",
                                        active = selectedAccountId == acc.id,
                                        accent = palette.primary,
                                        activeBg = palette.primaryContainer,
                                        palette = palette,
                                    ) {
                                        selectedAccountId = acc.id
                                    }
                                }
                            }
                        }
                    }
                }

                "transfer" -> {
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        SectionMicroLabel("CONCEPTO", palette.onSurfaceMuted)
                        OutlinedTextField(
                            value = concept,
                            onValueChange = { concept = it },
                            placeholder = { Text("Traspaso entre cuentas", color = palette.onSurfaceMuted.copy(alpha = 0.65f)) },
                            singleLine = true,
                            shape = RoundedCornerShape(12.dp),
                            colors = fieldColors,
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }

                    if (accounts.size < 2 || nonCreditAccounts.isEmpty()) {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .background(palette.warningContainer)
                                .padding(horizontal = 12.dp, vertical = 10.dp),
                        ) {
                            Text(
                                text = "Necesitas al menos 2 cuentas (una de origen que no sea TDC) en Finance Pal para registrar traspasos.",
                                fontSize = 11.5.sp,
                                color = palette.warning,
                                fontWeight = FontWeight.Medium,
                            )
                        }
                    } else {
                        val inferredMethod = resolveTransferMethod(selectedAcc, destAcc)
                        val methodText = if (inferredMethod == "cash") "Efectivo automático" else "Transferencia automática"
                        val contextLabel = when (destAcc?.type) {
                            "credit_card" -> "Pago a tarjeta de crédito · $methodText"
                            "investment" -> "Aporte a inversión · $methodText"
                            else -> "Traspaso entre cuentas · $methodText"
                        }

                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .background(palette.transferContainer)
                                .padding(horizontal = 10.dp, vertical = 7.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Icon(
                                painter = painterResource(R.drawable.ic_fp_arrow_left_right),
                                contentDescription = null,
                                tint = palette.transfer,
                                modifier = Modifier.size(13.dp),
                            )
                            Spacer(Modifier.width(6.dp))
                            Text(
                                text = contextLabel,
                                fontSize = 10.5.sp,
                                fontWeight = FontWeight.Bold,
                                color = palette.transfer,
                            )
                        }

                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                SectionMicroLabel("CUENTA ORIGEN (EXCLUYE TDC)", palette.onSurfaceMuted)
                                val canSwap = destAcc != null && destAcc.type != "credit_card" && selectedAcc != null
                                if (canSwap) {
                                    Row(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(8.dp))
                                            .background(palette.transferContainer)
                                            .clickable {
                                                val prevFrom = selectedAccountId
                                                selectedAccountId = transferToAccountId
                                                transferToAccountId = prevFrom
                                                errorMessage = null
                                            }
                                            .padding(horizontal = 8.dp, vertical = 4.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                    ) {
                                        Icon(
                                            painter = painterResource(R.drawable.ic_fp_arrow_left_right),
                                            contentDescription = "Intercambiar cuentas",
                                            tint = palette.transfer,
                                            modifier = Modifier.size(11.dp),
                                        )
                                        Spacer(Modifier.width(4.dp))
                                        Text(
                                            text = "Intercambiar",
                                            fontSize = 10.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = palette.transfer,
                                        )
                                    }
                                }
                            }
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .horizontalScroll(rememberScrollState()),
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                for (acc in nonCreditAccounts) {
                                    val bal = WidgetMoneyFormatter.formatCompactCents(acc.balanceCents, currency)
                                    SelectableChip(
                                        label = "${acc.name} · $bal",
                                        active = selectedAccountId == acc.id,
                                        accent = palette.transfer,
                                        activeBg = palette.transferContainer,
                                        palette = palette,
                                    ) {
                                        selectedAccountId = acc.id
                                        if (transferToAccountId == acc.id) {
                                            transferToAccountId = accounts.firstOrNull { it.id != acc.id }?.id
                                        }
                                        errorMessage = null
                                    }
                                }
                            }
                        }

                        val destinationOptions = accounts.filter { it.id != selectedAccountId }
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            SectionMicroLabel("CUENTA DESTINO", palette.transfer)
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .horizontalScroll(rememberScrollState()),
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                for (acc in destinationOptions) {
                                    val suffix = when (acc.type) {
                                        "credit_card" -> " (TDC)"
                                        "investment" -> " · Inversión"
                                        else -> ""
                                    }
                                    SelectableChip(
                                        label = "${acc.name}$suffix",
                                        active = transferToAccountId == acc.id,
                                        accent = palette.transfer,
                                        activeBg = palette.transferContainer,
                                        palette = palette,
                                    ) {
                                        transferToAccountId = acc.id
                                        errorMessage = null
                                    }
                                }
                            }
                        }
                    }
                }

                else -> {
                    // expense or income
                    val isIncome = mode == "income"
                    val categories = if (isIncome) incomeCategories else expenseCategories
                    val accountOptions = if (isIncome && nonCreditAccounts.isNotEmpty()) nonCreditAccounts else accounts
                    val placeholderText = if (isIncome) "Ej. Nómina, Venta, Freelance" else "Ej. Supermercado, Café, Gasolina"

                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        SectionMicroLabel("CONCEPTO", palette.onSurfaceMuted)
                        OutlinedTextField(
                            value = concept,
                            onValueChange = { concept = it },
                            placeholder = { Text(placeholderText, color = palette.onSurfaceMuted.copy(alpha = 0.65f)) },
                            singleLine = true,
                            shape = RoundedCornerShape(12.dp),
                            colors = fieldColors,
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }

                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        SectionMicroLabel(
                            if (isIncome) "CATEGORÍA DE INGRESO" else "CATEGORÍA DE GASTO",
                            if (isIncome) palette.income else palette.onSurfaceMuted,
                        )
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            for (cat in categories) {
                                SelectableChip(
                                    label = cat,
                                    active = category == cat,
                                    accent = effectiveAccent,
                                    activeBg = effectiveContainer,
                                    palette = palette,
                                ) {
                                    category = cat
                                }
                            }
                        }
                    }

                    if (accountOptions.isNotEmpty()) {
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            SectionMicroLabel(
                                if (isIncome) "CUENTA DESTINO (EXCLUYE TDC)" else "CUENTA",
                                palette.onSurfaceMuted,
                            )
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .horizontalScroll(rememberScrollState()),
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                for (acc in accountOptions) {
                                    val bal = WidgetMoneyFormatter.formatCompactCents(acc.balanceCents, currency)
                                    SelectableChip(
                                        label = "${acc.name} · $bal",
                                        active = selectedAccountId == acc.id,
                                        accent = effectiveAccent,
                                        activeBg = effectiveContainer,
                                        palette = palette,
                                    ) {
                                        selectedAccountId = acc.id
                                        paymentMethod = resolveMethodFor(acc, paymentMethod)
                                        if (acc.type != "credit_card") msiMonths = 1
                                    }
                                }
                            }
                        }
                    }

                    // Smart payment method selector mirroring payment-method-rules.ts
                    val allowedMethods = allowedMethodsFor(selectedAcc)
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        SectionMicroLabel("MÉTODO DE PAGO", palette.onSurfaceMuted)
                        if (allowedMethods.size == 1) {
                            val single = allowedMethods.first()
                            val label = when {
                                selectedAcc?.type == "cash" -> "Efectivo · Automático"
                                selectedAcc?.type == "credit_card" -> "Tarjeta de crédito"
                                else -> methodDisplayName(single)
                            }
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(effectiveContainer)
                                    .border(1.dp, effectiveAccent.copy(alpha = 0.35f), RoundedCornerShape(10.dp))
                                    .padding(horizontal = 12.dp, vertical = 7.dp),
                            ) {
                                Text(
                                    text = label,
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = effectiveAccent,
                                )
                            }
                        } else {
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                for (m in allowedMethods) {
                                    SelectableChip(
                                        label = methodDisplayName(m),
                                        active = paymentMethod == m,
                                        accent = effectiveAccent,
                                        activeBg = effectiveContainer,
                                        palette = palette,
                                    ) {
                                        paymentMethod = m
                                    }
                                }
                            }
                        }
                    }

                    // MSI selector for credit card expenses
                    if (!isIncome && selectedAcc?.type == "credit_card") {
                        val parsedPreview = amountText.replace(",", ".").toDoubleOrNull() ?: 0.0
                        val msiHint = if (msiMonths > 1 && parsedPreview > 0.0) {
                            val perMonth = parsedPreview / msiMonths
                            " (${String.format(Locale.US, "$%.2f/mes", perMonth)})"
                        } else ""
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            SectionMicroLabel("MESES SIN INTERESES$msiHint", palette.primary)
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .horizontalScroll(rememberScrollState()),
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                for (m in listOf(1, 3, 6, 9, 12)) {
                                    SelectableChip(
                                        label = if (m == 1) "1 pago" else "$m MSI",
                                        active = msiMonths == m,
                                        accent = palette.primary,
                                        activeBg = palette.primaryContainer,
                                        palette = palette,
                                    ) {
                                        msiMonths = m
                                    }
                                }
                            }
                        }
                    }
                }
            }

            // Progressive Disclosure Accordion ("Más detalles": Fecha + Nota)
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(palette.surfaceSubtle)
                    .border(1.dp, palette.hairline, RoundedCornerShape(12.dp)),
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { detailsExpanded = !detailsExpanded }
                        .padding(horizontal = 12.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(
                            painter = painterResource(R.drawable.ic_fp_calendar),
                            contentDescription = null,
                            tint = effectiveAccent,
                            modifier = Modifier.size(14.dp),
                        )
                        Spacer(Modifier.width(8.dp))
                        val noteSuffix = if (note.isNotBlank()) " · Con nota" else ""
                        Text(
                            text = "Más detalles (Fecha: $dateSummaryLabel$noteSuffix)",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = palette.onSurfaceMuted,
                        )
                    }
                    Text(
                        text = if (detailsExpanded) "−" else "+",
                        fontSize = 14.sp,
                        fontWeight = FontWeight.Bold,
                        color = palette.onSurfaceMuted,
                    )
                }

                if (detailsExpanded) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(start = 12.dp, end = 12.dp, bottom = 12.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            for ((offset, label) in listOf(0 to "Hoy", 1 to "Ayer", 2 to "Hace 2 días")) {
                                SelectableChip(
                                    label = label,
                                    active = dateOffsetDays == offset,
                                    accent = effectiveAccent,
                                    activeBg = effectiveContainer,
                                    palette = palette,
                                ) {
                                    dateOffsetDays = offset
                                }
                            }
                        }
                        OutlinedTextField(
                            value = note,
                            onValueChange = { if (it.length <= 160) note = it },
                            label = { Text("Nota opcional") },
                            singleLine = true,
                            shape = RoundedCornerShape(10.dp),
                            colors = fieldColors,
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                }
            }

            // Inline error feedback
            if (!errorMessage.isNullOrBlank()) {
                Text(
                    text = errorMessage!!,
                    fontSize = 11.5.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = palette.danger,
                )
            }

            // Primary Submit CTA
            val ctaLabel = when (mode) {
                "goal" -> "Abonar a meta"
                "transfer" -> "Registrar traspaso"
                "income" -> "Guardar ingreso"
                else -> "Guardar gasto"
            }

            Button(
                onClick = {
                    val parsed = amountText.replace(",", ".").toDoubleOrNull()
                    val cents = if (parsed != null && parsed.isFinite()) (parsed * 100.0).roundToLong() else 0L
                    if (cents <= 0L) {
                        errorMessage = "Ingresa un monto mayor a 0"
                        return@Button
                    }

                    val trimmedNote = note.trim().ifBlank { null }

                    when (mode) {
                        "goal" -> {
                            val gId = selectedGoalId
                            if (gId.isNullOrBlank()) {
                                errorMessage = "Selecciona una meta para abonar"
                                return@Button
                            }
                            onSubmit(
                                PendingWidgetAction(
                                    actionId = UUID.randomUUID().toString(),
                                    createdAt = Instant.now().toString(),
                                    kind = "contribute_goal",
                                    payload = PendingWidgetActionPayload(
                                        goalId = gId,
                                        amountCents = cents,
                                        accountId = selectedAccountId,
                                        note = trimmedNote,
                                        dateISO = selectedDateISO,
                                    ),
                                ),
                            )
                        }

                        "transfer" -> {
                            val from = selectedAcc
                            val to = destAcc
                            if (from == null || to == null || from.id == to.id) {
                                errorMessage = "Selecciona cuenta origen y cuenta destino distintas"
                                return@Button
                            }
                            if (from.type == "credit_card") {
                                errorMessage = "No puedes transferir desde una tarjeta de crédito"
                                return@Button
                            }
                            onSubmit(
                                PendingWidgetAction(
                                    actionId = UUID.randomUUID().toString(),
                                    createdAt = Instant.now().toString(),
                                    kind = "create_transaction",
                                    payload = PendingWidgetActionPayload(
                                        type = "transfer",
                                        amountCents = cents,
                                        concept = concept.trim().ifBlank { "Traspaso a ${to.name}" },
                                        category = "Traspaso",
                                        accountId = from.id,
                                        transferToAccountId = to.id,
                                        paymentMethod = resolveTransferMethod(from, to),
                                        note = trimmedNote,
                                        dateISO = selectedDateISO,
                                    ),
                                ),
                            )
                        }

                        else -> {
                            val resolvedMethod = resolveMethodFor(selectedAcc, paymentMethod)
                            onSubmit(
                                PendingWidgetAction(
                                    actionId = UUID.randomUUID().toString(),
                                    createdAt = Instant.now().toString(),
                                    kind = "create_transaction",
                                    payload = PendingWidgetActionPayload(
                                        type = mode,
                                        amountCents = cents,
                                        concept = concept.trim().ifBlank { category },
                                        category = category,
                                        accountId = selectedAccountId,
                                        installmentMonths = if (mode == "expense" && selectedAcc?.type == "credit_card" && msiMonths > 1) msiMonths else null,
                                        paymentMethod = resolvedMethod,
                                        note = trimmedNote,
                                        dateISO = selectedDateISO,
                                    ),
                                ),
                            )
                        }
                    }
                },
                modifier = Modifier
                    .fillMaxWidth()
                    .height(48.dp),
                shape = RoundedCornerShape(13.dp),
                colors = ButtonDefaults.buttonColors(
                    containerColor = effectiveAccent,
                    contentColor = ctaTextColor,
                ),
            ) {
                Icon(
                    painter = painterResource(R.drawable.ic_fp_check),
                    contentDescription = null,
                    modifier = Modifier.size(16.dp),
                )
                Spacer(Modifier.width(6.dp))
                Text(ctaLabel, fontWeight = FontWeight.Bold, fontSize = 13.5.sp)
            }
        }
    }
}

@Composable
private fun SectionMicroLabel(text: String, color: Color) {
    Text(
        text = text,
        fontSize = 10.sp,
        fontWeight = FontWeight.Bold,
        fontFamily = FontFamily.Monospace,
        letterSpacing = 0.6.sp,
        color = color,
    )
}

@Composable
private fun SelectableChip(
    label: String,
    active: Boolean,
    accent: Color,
    activeBg: Color,
    palette: FpWidgetPalette,
    onClick: () -> Unit,
) {
    Box(
        modifier = Modifier
            .clip(RoundedCornerShape(10.dp))
            .background(if (active) activeBg else palette.surfaceSubtle)
            .border(
                width = 1.dp,
                color = if (active) accent else palette.hairline,
                shape = RoundedCornerShape(10.dp),
            )
            .clickable(onClick = onClick)
            .padding(horizontal = 10.dp, vertical = 7.dp),
    ) {
        Text(
            text = label,
            fontSize = 11.sp,
            fontWeight = if (active) FontWeight.Bold else FontWeight.Medium,
            color = if (active) accent else palette.onSurface,
            maxLines = 1,
        )
    }
}
