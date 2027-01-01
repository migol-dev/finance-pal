package app.financepal.com.widgets.model

import java.text.NumberFormat
import java.util.Currency
import java.util.Locale

data class QuickCapturePreset(
    val id: String = "",
    val label: String = "",
    val type: String = "expense",
    val amount: Double? = null,
    val category: String = "Alimentación",
    val accountId: String? = null,
    val transferToAccountId: String? = null,
    val paymentMethod: String? = null,
    val iconId: String? = null,
)

data class WidgetInstanceConfig(
    val appWidgetId: Int = -1,
    val family: String = "liquidity_pulse",
    val widthDp: Int = 344,
    val heightDp: Int = 176,
    val themeStyle: String = "follow_app",
    val accentColor: String = "emerald",
    val backgroundOpacityPct: Int = 100,
    val privacyLevel: String = "visible",
    val isMasked: Boolean = false,
    val showQuickActions: Boolean = true,
    val showTrendBadges: Boolean = true,
    val targetGoalIds: List<String>? = null,
    val targetGoalFolderId: String? = null,
    val targetBudgetCategories: List<String>? = null,
    val targetAccountIds: List<String>? = null,
    val quickAmounts: List<Int>? = listOf(200, 500),
    val presets: List<QuickCapturePreset>? = null,
    val updatedAt: String = "",
)

data class WidgetHeroSnapshot(
    val availableMoneyCents: Long = 0,
    val cashCents: Long = 0,
    val debitBankCents: Long = 0,
    val investmentsTotalCents: Long = 0,
    val goalsSavedCents: Long = 0,
    val creditDueThisCycleCents: Long = 0,
    val monthlyNetFlowCents: Long = 0,
    val trendPct: String = "0",
    val trendDirection: String = "flat",
)

data class WidgetSnapshotAccount(
    val id: String = "",
    val name: String = "",
    val type: String = "bank",
    val balanceCents: Long = 0,
    val last4: String? = null,
)

data class WidgetSnapshotGoal(
    val id: String = "",
    val folderId: String? = null,
    val name: String = "",
    val iconId: String = "target",
    val color: String = "#1F7A5B",
    val savedCents: Long = 0,
    val targetCents: Long = 0,
    val pct: Double = 0.0,
    val paceStatus: String = "ontrack",
    val suggestedMonthlyCents: Long = 0,
    val deadline: String? = null,
)

data class WidgetSnapshotBudget(
    val id: String = "",
    val category: String = "",
    val iconId: String = "tag",
    val spentCents: Long = 0,
    val limitCents: Long = 0,
    val remainingCents: Long = 0,
    val pct: Double = 0.0,
    val status: String = "ok",
    val projectedEomCents: Long? = null,
)

data class WidgetSnapshotCreditCard(
    val accountId: String = "",
    val name: String = "",
    val last4: String? = null,
    val paymentToAvoidInterestCents: Long = 0,
    val nextStatementCents: Long = 0,
    val deferredMsiCents: Long = 0,
    val availableCreditCents: Long = 0,
    val creditLimitCents: Long = 0,
    val utilizationPct: Double = 0.0,
    val utilizationTone: String = "healthy",
    val dueDateISO: String = "",
    val daysUntilDue: Int = 0,
    val activePlansCount: Int = 0,
)

data class WidgetSnapshotUpcomingBill(
    val id: String = "",
    val kind: String = "fixed_item",
    val title: String = "",
    val subtitle: String = "",
    val amountCents: Long = 0,
    val dueISO: String = "",
    val daysUntil: Int = 0,
    val accountId: String? = null,
)

data class WidgetSnapshotInvestment(
    val accountId: String = "",
    val name: String = "",
    val balanceCents: Long = 0,
    val annualRatePct: Double = 0.0,
    val liquidity: String = "instant",
    val dailyYieldCents: Long = 0,
    val monthlyYieldCents: Long = 0,
    val suggestedYieldCents: Long = 0,
    val daysUntilMaturity: Int? = null,
)

data class WidgetSnapshotRecentTx(
    val id: String = "",
    val concept: String = "",
    val category: String = "",
    val iconId: String = "tag",
    val type: String = "expense",
    val amountCents: Long = 0,
    val dateISO: String = "",
    val accountName: String = "",
    val msiLabel: String? = null,
)

data class WidgetDailyPulse(
    val spentTodayCents: Long = 0,
    val safeDailyAllowanceCents: Long = 0,
    val recentTransactions: List<WidgetSnapshotRecentTx> = emptyList(),
)

data class WidgetDomainSnapshot(
    val schemaVersion: Int = 1,
    val generatedAt: String = "",
    val currency: String = "MXN",
    val appTheme: String = "light",
    val appAccent: String = "emerald",
    val hero: WidgetHeroSnapshot = WidgetHeroSnapshot(),
    val accounts: List<WidgetSnapshotAccount> = emptyList(),
    val goals: List<WidgetSnapshotGoal> = emptyList(),
    val budgets: List<WidgetSnapshotBudget> = emptyList(),
    val creditCards: List<WidgetSnapshotCreditCard> = emptyList(),
    val upcomingBills: List<WidgetSnapshotUpcomingBill> = emptyList(),
    val investments: List<WidgetSnapshotInvestment> = emptyList(),
    val dailyPulse: WidgetDailyPulse = WidgetDailyPulse(),
    val expenseCategories: List<String>? = null,
    val incomeCategories: List<String>? = null,
)

data class WidgetCloudAuth(
    val supabaseUrl: String = "",
    val anonKey: String = "",
    val userId: String = "",
    val accessToken: String = "",
    val expiresAtEpochSec: Long = 0L,
)

data class PendingWidgetActionPayload(
    val txId: String? = null,
    val type: String? = null,
    val amountCents: Long? = null,
    val concept: String? = null,
    val category: String? = null,
    val accountId: String? = null,
    val transferToAccountId: String? = null,
    val installmentMonths: Int? = null,
    val goalId: String? = null,
    val fixedId: String? = null,
    val dueISO: String? = null,
    val paymentMethod: String? = null,
    val note: String? = null,
    val dateISO: String? = null,
)

data class PendingWidgetAction(
    val actionId: String = "",
    val createdAt: String = "",
    val kind: String = "",
    val syncedToCloud: Boolean = false,
    val payload: PendingWidgetActionPayload = PendingWidgetActionPayload(),
)

object WidgetMoneyFormatter {
    fun formatCents(cents: Long, currencyCode: String = "MXN", masked: Boolean = false): String {
        if (masked) return "$••••"
        val nf = NumberFormat.getCurrencyInstance(Locale.forLanguageTag("es-MX"))
        try {
            nf.currency = Currency.getInstance(currencyCode.uppercase(Locale.ROOT))
        } catch (_: IllegalArgumentException) {
            nf.currency = Currency.getInstance("MXN")
        }
        return nf.format(cents / 100.0)
    }

    fun formatCompactCents(cents: Long, currencyCode: String = "MXN", masked: Boolean = false): String {
        if (masked) return "$••••"
        val amount = cents / 100.0
        val abs = kotlin.math.abs(amount)
        if (abs >= 1_000_000.0) {
            return String.format(Locale.US, "$%.1fM", amount / 1_000_000.0)
        }
        if (abs >= 10_000.0) {
            return String.format(Locale.US, "$%.1fk", amount / 1_000.0)
        }
        return formatCents(cents, currencyCode, false)
    }
}
