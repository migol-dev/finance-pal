package app.financepal.com.widgets

import app.financepal.com.widgets.model.PendingWidgetAction
import app.financepal.com.widgets.model.PendingWidgetActionPayload
import app.financepal.com.widgets.model.WidgetDomainSnapshot
import app.financepal.com.widgets.model.WidgetHeroSnapshot
import app.financepal.com.widgets.model.WidgetSnapshotAccount
import app.financepal.com.widgets.model.WidgetSnapshotBudget
import app.financepal.com.widgets.model.WidgetSnapshotCreditCard
import app.financepal.com.widgets.model.WidgetSnapshotGoal
import app.financepal.com.widgets.model.WidgetSnapshotInvestment
import app.financepal.com.widgets.storage.OptimisticSnapshotPatcher
import org.junit.Assert.assertEquals
import org.junit.Test

class OptimisticSnapshotPatcherTest {
    private val base = WidgetDomainSnapshot(
        hero = WidgetHeroSnapshot(
            availableMoneyCents = 1000000L,
            goalsSavedCents = 200000L,
            creditDueThisCycleCents = 485000L,
            investmentsTotalCents = 1000000L,
        ),
        accounts = listOf(
            WidgetSnapshotAccount(id = "bank-1", name = "BBVA", type = "bank", balanceCents = 1000000L),
            WidgetSnapshotAccount(id = "cc-1", name = "Nu", type = "credit_card", balanceCents = 0L),
            WidgetSnapshotAccount(id = "inv-1", name = "Cajita Nu", type = "investment", balanceCents = 1000000L),
        ),
        goals = listOf(
            WidgetSnapshotGoal(id = "g-1", name = "Viaje", savedCents = 200000L, targetCents = 1000000L, pct = 20.0),
        ),
        budgets = listOf(
            WidgetSnapshotBudget(id = "b-1", category = "Alimentación", spentCents = 80000L, limitCents = 100000L, remainingCents = 20000L, pct = 80.0, status = "warning"),
        ),
        creditCards = listOf(
            WidgetSnapshotCreditCard(accountId = "cc-1", name = "Nu", paymentToAvoidInterestCents = 485000L),
        ),
        investments = listOf(
            WidgetSnapshotInvestment(accountId = "inv-1", name = "Cajita Nu", balanceCents = 1000000L, annualRatePct = 12.0),
        ),
    )

    @Test
    fun expenseUpdatesHeroBudgetAndRecentList() {
        val action = PendingWidgetAction(
            actionId = "a-1",
            createdAt = "2026-12-27T12:00:00Z",
            kind = "create_transaction",
            payload = PendingWidgetActionPayload(
                type = "expense",
                amountCents = 25000L,
                concept = "Comida",
                category = "Alimentación",
                accountId = "bank-1",
            ),
        )
        val next = OptimisticSnapshotPatcher.apply(base, action)
        assertEquals(975000L, next.hero.availableMoneyCents)
        assertEquals(105000L, next.budgets.first().spentCents)
        assertEquals("exceeded", next.budgets.first().status)
        assertEquals(1, next.dailyPulse.recentTransactions.size)
    }

    @Test
    fun msiCreditExpenseDoesNotReduceAvailableLiquidMoney() {
        val action = PendingWidgetAction(
            actionId = "a-2",
            createdAt = "2026-12-27T12:00:00Z",
            kind = "create_transaction",
            payload = PendingWidgetActionPayload(
                type = "expense",
                amountCents = 600000L,
                concept = "Monitor",
                category = "Alimentación",
                accountId = "cc-1",
                installmentMonths = 6,
            ),
        )
        val next = OptimisticSnapshotPatcher.apply(base, action)
        // Liquid money stays untouched
        assertEquals(1000000L, next.hero.availableMoneyCents)
        // Only 1/6 ($1,000) hits the monthly budget
        assertEquals(180000L, next.budgets.first().spentCents)
    }

    @Test
    fun goalContributionMovesMoneyFromAvailableToGoals() {
        val action = PendingWidgetAction(
            actionId = "a-3",
            createdAt = "2026-12-27T12:00:00Z",
            kind = "contribute_goal",
            payload = PendingWidgetActionPayload(goalId = "g-1", amountCents = 50000L),
        )
        val next = OptimisticSnapshotPatcher.apply(base, action)
        assertEquals(950000L, next.hero.availableMoneyCents)
        assertEquals(250000L, next.hero.goalsSavedCents)
        assertEquals(250000L, next.goals.first().savedCents)
        assertEquals(25.0, next.goals.first().pct, 0.01)
    }

    @Test
    fun transferToCreditCardReducesLiquidAndCreditDueWithZeroClamp() {
        val partialPay = PendingWidgetAction(
            actionId = "a-4",
            createdAt = "2026-12-27T12:00:00Z",
            kind = "create_transaction",
            payload = PendingWidgetActionPayload(
                type = "transfer",
                amountCents = 200000L,
                concept = "Pago Nu",
                category = "Traspaso",
                accountId = "bank-1",
                transferToAccountId = "cc-1",
                paymentMethod = "transfer",
            ),
        )
        val afterPartial = OptimisticSnapshotPatcher.apply(base, partialPay)
        assertEquals(800000L, afterPartial.hero.availableMoneyCents)
        assertEquals(285000L, afterPartial.hero.creditDueThisCycleCents)
        assertEquals(285000L, afterPartial.creditCards.first().paymentToAvoidInterestCents)

        val overPay = partialPay.copy(
            actionId = "a-5",
            payload = partialPay.payload.copy(amountCents = 600000L),
        )
        val afterOver = OptimisticSnapshotPatcher.apply(base, overPay)
        assertEquals(400000L, afterOver.hero.availableMoneyCents)
        assertEquals(0L, afterOver.hero.creditDueThisCycleCents)
        assertEquals(0L, afterOver.creditCards.first().paymentToAvoidInterestCents)
    }

    @Test
    fun transferToInvestmentMovesLiquidIntoInvestments() {
        val action = PendingWidgetAction(
            actionId = "a-6",
            createdAt = "2026-12-27T12:00:00Z",
            kind = "create_transaction",
            payload = PendingWidgetActionPayload(
                type = "transfer",
                amountCents = 150000L,
                concept = "Aporte Cajita",
                category = "Traspaso",
                accountId = "bank-1",
                transferToAccountId = "inv-1",
                paymentMethod = "transfer",
            ),
        )
        val next = OptimisticSnapshotPatcher.apply(base, action)
        assertEquals(850000L, next.hero.availableMoneyCents)
        assertEquals(1150000L, next.hero.investmentsTotalCents)
        assertEquals(1150000L, next.investments.first().balanceCents)
    }

    @Test
    fun explicitDateIsoIsPreservedInRecentTransactions() {
        val action = PendingWidgetAction(
            actionId = "a-7",
            createdAt = "2026-12-28T18:30:00Z",
            kind = "create_transaction",
            payload = PendingWidgetActionPayload(
                type = "expense",
                amountCents = 9500L,
                concept = "Café",
                category = "Alimentación",
                accountId = "bank-1",
                dateISO = "2026-12-26",
            ),
        )
        val next = OptimisticSnapshotPatcher.apply(base, action)
        assertEquals("2026-12-26", next.dailyPulse.recentTransactions.first().dateISO)
    }
}
