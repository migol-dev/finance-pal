package app.financepal.com.widgets

import app.financepal.com.widgets.model.PendingWidgetAction
import app.financepal.com.widgets.model.PendingWidgetActionPayload
import app.financepal.com.widgets.model.WidgetDomainSnapshot
import app.financepal.com.widgets.model.WidgetHeroSnapshot
import app.financepal.com.widgets.model.WidgetSnapshotAccount
import app.financepal.com.widgets.model.WidgetSnapshotBudget
import app.financepal.com.widgets.model.WidgetSnapshotGoal
import app.financepal.com.widgets.storage.OptimisticSnapshotPatcher
import org.junit.Assert.assertEquals
import org.junit.Test

class OptimisticSnapshotPatcherTest {
    private val base = WidgetDomainSnapshot(
        hero = WidgetHeroSnapshot(
            availableMoneyCents = 1000000L,
            goalsSavedCents = 200000L,
        ),
        accounts = listOf(
            WidgetSnapshotAccount(id = "bank-1", name = "BBVA", type = "bank", balanceCents = 1000000L),
            WidgetSnapshotAccount(id = "cc-1", name = "Nu", type = "credit_card", balanceCents = 0L),
        ),
        goals = listOf(
            WidgetSnapshotGoal(id = "g-1", name = "Viaje", savedCents = 200000L, targetCents = 1000000L, pct = 20.0),
        ),
        budgets = listOf(
            WidgetSnapshotBudget(id = "b-1", category = "Alimentación", spentCents = 80000L, limitCents = 100000L, remainingCents = 20000L, pct = 80.0, status = "warning"),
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
}
