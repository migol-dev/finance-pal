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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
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
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.financepal.com.widgets.bridge.WidgetUpdateDispatcher
import app.financepal.com.widgets.glance.WidgetRegistry
import app.financepal.com.widgets.model.PendingWidgetAction
import app.financepal.com.widgets.model.PendingWidgetActionPayload
import app.financepal.com.widgets.model.WidgetDomainSnapshot
import app.financepal.com.widgets.storage.WidgetEncryptedStore
import java.time.Instant
import java.util.UUID
import kotlin.math.roundToLong

/**
 * Lightweight floating Jetpack Compose overlay (<120ms cold launch, no WebView startup)
 * for recording transactions, MSI purchases, or goal contributions directly from home screen widgets.
 */
class WidgetQuickCaptureActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WidgetRegistry.install()

        val initialMode = intent?.getStringExtra(EXTRA_MODE) ?: "expense"
        val initialGoalId = intent?.getStringExtra(EXTRA_GOAL_ID)
        val initialAccountId = intent?.getStringExtra(EXTRA_ACCOUNT_ID)
        val initialCategory = intent?.getStringExtra(EXTRA_CATEGORY) ?: "Alimentación"
        val initialAmountCents = intent?.getLongExtra(EXTRA_AMOUNT_CENTS, 0L) ?: 0L
        val snapshot = WidgetEncryptedStore.loadSnapshot(this)

        setContent {
            QuickCaptureOverlay(
                initialMode = initialMode,
                initialGoalId = initialGoalId,
                initialAccountId = initialAccountId,
                initialCategory = initialCategory,
                initialAmountCents = initialAmountCents,
                snapshot = snapshot,
                onDismiss = { finish() },
                onSubmit = { action ->
                    WidgetEncryptedStore.enqueueAction(this, action)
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

@Composable
private fun QuickCaptureOverlay(
    initialMode: String,
    initialGoalId: String?,
    initialAccountId: String?,
    initialCategory: String,
    initialAmountCents: Long,
    snapshot: WidgetDomainSnapshot?,
    onDismiss: () -> Unit,
    onSubmit: (PendingWidgetAction) -> Unit,
) {
    val isGoalMode = initialMode == "goal"
    var mode by remember { mutableStateOf(if (isGoalMode) "goal" else initialMode) }
    var amountText by remember {
        mutableStateOf(if (initialAmountCents > 0L) String.format("%.2f", initialAmountCents / 100.0) else "")
    }
    var concept by remember { mutableStateOf("") }
    var category by remember { mutableStateOf(initialCategory) }
    var selectedAccountId by remember {
        mutableStateOf(initialAccountId ?: snapshot?.accounts?.firstOrNull()?.id)
    }
    var selectedGoalId by remember {
        mutableStateOf(initialGoalId ?: snapshot?.goals?.firstOrNull()?.id)
    }
    var msiMonths by remember { mutableStateOf(1) }

    val bg = Color(0xFF171716)
    val surface = Color(0xFF222220)
    val ink = Color(0xFFEDEDEB)
    val muted = Color(0xFFB0ADA7)
    val emerald = Color(0xFF35D49A)
    val selectedAcc = snapshot?.accounts?.find { it.id == selectedAccountId }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .clickable(onClick = onDismiss)
            .padding(20.dp),
        contentAlignment = Alignment.Center,
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(24.dp))
                .background(bg)
                .border(1.dp, Color(0xFF2E2E2B), RoundedCornerShape(24.dp))
                .clickable(enabled = false) {}
                .padding(18.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text(
                    text = if (mode == "goal") "Abonar a meta" else "Registro instantáneo",
                    fontSize = 16.sp,
                    fontWeight = FontWeight.Bold,
                    color = ink,
                )
                Text(
                    text = "✕",
                    fontSize = 16.sp,
                    color = muted,
                    modifier = Modifier.clickable(onClick = onDismiss).padding(6.dp),
                )
            }

            if (mode != "goal") {
                Row(
                    modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(surface).padding(4.dp),
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    for ((k, lbl) in listOf("expense" to "− Gasto", "income" to "+ Ingreso", "transfer" to "⇄ Traspaso")) {
                        val active = mode == k
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .clip(RoundedCornerShape(9.dp))
                                .background(if (active) Color(0xFF2E2E2B) else Color.Transparent)
                                .clickable { mode = k }
                                .padding(vertical = 8.dp),
                            contentAlignment = Alignment.Center,
                        ) {
                            Text(lbl, fontSize = 11.sp, fontWeight = FontWeight.Bold, color = if (active) emerald else muted)
                        }
                    }
                }
            }

            val fieldColors = OutlinedTextFieldDefaults.colors(
                focusedTextColor = ink,
                unfocusedTextColor = ink,
                cursorColor = emerald,
                focusedBorderColor = emerald,
                unfocusedBorderColor = Color(0xFF3A3A36),
                focusedLabelColor = emerald,
                unfocusedLabelColor = muted,
            )

            OutlinedTextField(
                value = amountText,
                onValueChange = { amountText = it },
                label = { Text("Monto (MXN)") },
                singleLine = true,
                colors = fieldColors,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                modifier = Modifier.fillMaxWidth(),
            )

            if (mode != "goal") {
                OutlinedTextField(
                    value = concept,
                    onValueChange = { concept = it },
                    label = { Text("Concepto") },
                    singleLine = true,
                    colors = fieldColors,
                    modifier = Modifier.fillMaxWidth(),
                )
                Row(modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    for (cat in listOf("Alimentación", "Transporte", "Hogar", "Salud", "Ocio")) {
                        DarkChip(cat, category == cat) { category = cat }
                    }
                }
            }

            if (!snapshot?.accounts.isNullOrEmpty()) {
                Row(modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    for (acc in snapshot!!.accounts) {
                        DarkChip(acc.name, selectedAccountId == acc.id) {
                            selectedAccountId = acc.id
                            if (acc.type != "credit_card") msiMonths = 1
                        }
                    }
                }
            }

            if (mode == "expense" && selectedAcc?.type == "credit_card") {
                Row(modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    for (m in listOf(1, 3, 6, 9, 12)) {
                        DarkChip(if (m == 1) "1 pago" else "$m MSI", msiMonths == m) { msiMonths = m }
                    }
                }
            }

            Button(
                onClick = {
                    val parsed = amountText.replace(",", ".").toDoubleOrNull() ?: return@Button
                    val cents = (parsed * 100.0).roundToLong()
                    if (cents <= 0L) return@Button
                    val action = if (mode == "goal" && !selectedGoalId.isNullOrBlank()) {
                        PendingWidgetAction(
                            actionId = UUID.randomUUID().toString(),
                            createdAt = Instant.now().toString(),
                            kind = "contribute_goal",
                            payload = PendingWidgetActionPayload(
                                goalId = selectedGoalId,
                                amountCents = cents,
                                accountId = selectedAccountId,
                            ),
                        )
                    } else {
                        PendingWidgetAction(
                            actionId = UUID.randomUUID().toString(),
                            createdAt = Instant.now().toString(),
                            kind = "create_transaction",
                            payload = PendingWidgetActionPayload(
                                type = mode,
                                amountCents = cents,
                                concept = concept.trim().ifBlank { category },
                                category = if (mode == "transfer") "Traspaso" else category,
                                accountId = selectedAccountId,
                                installmentMonths = if (mode == "expense" && msiMonths > 1) msiMonths else null,
                            ),
                        )
                    }
                    onSubmit(action)
                },
                modifier = Modifier.fillMaxWidth().height(48.dp),
                shape = RoundedCornerShape(12.dp),
                colors = ButtonDefaults.buttonColors(containerColor = emerald, contentColor = Color(0xFF0D0D0C)),
            ) {
                Text("✓ Guardar al instante", fontWeight = FontWeight.Bold)
            }
        }
    }
}

@Composable
private fun DarkChip(label: String, active: Boolean, onClick: () -> Unit) {
    Box(
        modifier = Modifier
            .clip(RoundedCornerShape(10.dp))
            .background(if (active) Color(0xFF183329) else Color(0xFF222220))
            .border(1.dp, if (active) Color(0xFF35D49A) else Color(0xFF2E2E2B), RoundedCornerShape(10.dp))
            .clickable(onClick = onClick)
            .padding(horizontal = 10.dp, vertical = 7.dp),
    ) {
        Text(label, fontSize = 11.sp, fontWeight = if (active) FontWeight.Bold else FontWeight.Medium, color = if (active) Color(0xFF35D49A) else Color(0xFFEDEDEB))
    }
}
