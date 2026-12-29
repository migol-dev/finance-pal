package app.financepal.com.widgets.storage

import app.financepal.com.widgets.model.PendingWidgetAction
import app.financepal.com.widgets.model.WidgetDomainSnapshot
import app.financepal.com.widgets.model.WidgetSnapshotRecentTx
import kotlin.math.min
import kotlin.math.round

/**
 * Pure Kotlin optimistic patcher that updates the local encrypted snapshot immediately
 * when the user triggers a 1-tap widget action or saves from WidgetQuickCaptureActivity.
 * Canonical reconciliation always happens inside TypeScript useFinanceData().
 */
object OptimisticSnapshotPatcher {
    fun apply(snapshot: WidgetDomainSnapshot, action: PendingWidgetAction): WidgetDomainSnapshot {
        return when (action.kind) {
            "create_transaction" -> applyTransaction(snapshot, action)
            "contribute_goal" -> applyGoalContribution(snapshot, action)
            "record_fixed_item" -> applyFixedPaid(snapshot, action)
            "credit_investment_yield" -> applyYield(snapshot, action)
            else -> snapshot
        }
    }

    private fun applyTransaction(
        snapshot: WidgetDomainSnapshot,
        action: PendingWidgetAction,
    ): WidgetDomainSnapshot {
        val p = action.payload
        val amount = p.amountCents ?: return snapshot
        if (amount <= 0L) return snapshot
        val type = p.type ?: "expense"
        val account = snapshot.accounts.find { it.id == p.accountId }
        val isLiquid = account == null || account.type == "cash" || account.type == "bank" || account.type == "other"
        val transferDest = if (type == "transfer") {
            snapshot.accounts.find { it.id == p.transferToAccountId }
        } else null
        val isLiquidOutflowTransfer = type == "transfer" && account?.type != "credit_card"
        val transferToCreditCard = isLiquidOutflowTransfer && transferDest?.type == "credit_card"
        val transferToInvestment = isLiquidOutflowTransfer && transferDest?.type == "investment"
        val deltaHero = when {
            type == "expense" && isLiquid -> -amount
            type == "income" && isLiquid -> amount
            transferToCreditCard || transferToInvestment -> -amount
            else -> 0L
        }

        val months = p.installmentMonths ?: 1
        val monthlyBudgetDelta = if (months > 1) amount / months else amount
        val updatedBudgets = if (type == "expense" && !p.category.isNullOrBlank()) {
            snapshot.budgets.map { b ->
                if (b.category.equals(p.category, ignoreCase = true)) {
                    val spent = b.spentCents + monthlyBudgetDelta
                    val rem = b.limitCents - spent
                    val pct = if (b.limitCents > 0) round((spent.toDouble() / b.limitCents) * 1000.0) / 10.0 else 0.0
                    val status = when {
                        pct >= 100.0 -> "exceeded"
                        pct >= 80.0 -> "warning"
                        else -> "ok"
                    }
                    b.copy(spentCents = spent, remainingCents = rem, pct = pct, status = status)
                } else b
            }
        } else snapshot.budgets

        val updatedCreditCards = if (transferToCreditCard) {
            snapshot.creditCards.map { card ->
                if (card.accountId == transferDest.id) {
                    card.copy(
                        paymentToAvoidInterestCents = (card.paymentToAvoidInterestCents - amount).coerceAtLeast(0L),
                    )
                } else card
            }
        } else snapshot.creditCards

        val updatedInvestments = if (transferToInvestment) {
            snapshot.investments.map { inv ->
                if (inv.accountId == transferDest.id) {
                    inv.copy(balanceCents = inv.balanceCents + amount)
                } else inv
            }
        } else snapshot.investments

        val txDateISO = p.dateISO?.take(10)?.takeIf { it.isNotBlank() } ?: action.createdAt.take(10)

        val updatedRecent = listOf(
            WidgetSnapshotRecentTx(
                id = action.actionId,
                concept = p.concept?.take(48) ?: "Movimiento rápido",
                category = p.category ?: "Otros",
                iconId = "tag",
                type = type,
                amountCents = amount,
                dateISO = txDateISO,
                accountName = account?.name ?: "General",
                msiLabel = if (months > 1) "$months MSI" else null,
            ),
        ) + snapshot.dailyPulse.recentTransactions.take(9)

        val spentToday = if (type == "expense") {
            snapshot.dailyPulse.spentTodayCents + amount
        } else snapshot.dailyPulse.spentTodayCents

        val nextAvailableMoney = (snapshot.hero.availableMoneyCents + deltaHero).coerceAtLeast(0L)
        val nextCreditDue = if (transferToCreditCard) {
            (snapshot.hero.creditDueThisCycleCents - amount).coerceAtLeast(0L)
        } else snapshot.hero.creditDueThisCycleCents
        val nextInvestmentsTotal = if (transferToInvestment) {
            snapshot.hero.investmentsTotalCents + amount
        } else snapshot.hero.investmentsTotalCents

        return snapshot.copy(
            hero = snapshot.hero.copy(
                availableMoneyCents = nextAvailableMoney,
                creditDueThisCycleCents = nextCreditDue,
                investmentsTotalCents = nextInvestmentsTotal,
            ),
            budgets = updatedBudgets,
            creditCards = updatedCreditCards,
            investments = updatedInvestments,
            dailyPulse = snapshot.dailyPulse.copy(
                spentTodayCents = spentToday,
                recentTransactions = updatedRecent,
            ),
        )
    }

    private fun applyGoalContribution(
        snapshot: WidgetDomainSnapshot,
        action: PendingWidgetAction,
    ): WidgetDomainSnapshot {
        val goalId = action.payload.goalId ?: return snapshot
        val amount = action.payload.amountCents ?: return snapshot
        if (amount <= 0L) return snapshot

        val updatedGoals = snapshot.goals.map { g ->
            if (g.id == goalId) {
                val nextSaved = g.savedCents + amount
                val pct = if (g.targetCents > 0) min(100.0, (nextSaved.toDouble() / g.targetCents) * 100.0) else 0.0
                g.copy(savedCents = nextSaved, pct = pct, paceStatus = if (pct >= 100.0) "done" else g.paceStatus)
            } else g
        }
        return snapshot.copy(
            hero = snapshot.hero.copy(
                availableMoneyCents = (snapshot.hero.availableMoneyCents - amount).coerceAtLeast(0L),
                goalsSavedCents = snapshot.hero.goalsSavedCents + amount,
            ),
            goals = updatedGoals,
        )
    }

    private fun applyFixedPaid(
        snapshot: WidgetDomainSnapshot,
        action: PendingWidgetAction,
    ): WidgetDomainSnapshot {
        val fixedId = action.payload.fixedId ?: return snapshot
        val dueISO = action.payload.dueISO ?: return snapshot
        val targetId = "fixed:$fixedId:$dueISO"
        val bill = snapshot.upcomingBills.find { it.id == targetId }
        val delta = bill?.amountCents ?: 0L
        return snapshot.copy(
            hero = snapshot.hero.copy(
                availableMoneyCents = (snapshot.hero.availableMoneyCents - delta).coerceAtLeast(0L),
            ),
            upcomingBills = snapshot.upcomingBills.filterNot { it.id == targetId },
        )
    }

    private fun applyYield(
        snapshot: WidgetDomainSnapshot,
        action: PendingWidgetAction,
    ): WidgetDomainSnapshot {
        val accountId = action.payload.accountId ?: return snapshot
        val amount = action.payload.amountCents ?: return snapshot
        if (amount <= 0L) return snapshot
        val updatedInv = snapshot.investments.map { inv ->
            if (inv.accountId == accountId) {
                inv.copy(balanceCents = inv.balanceCents + amount, suggestedYieldCents = 0L)
            } else inv
        }
        return snapshot.copy(
            hero = snapshot.hero.copy(
                investmentsTotalCents = snapshot.hero.investmentsTotalCents + amount,
            ),
            investments = updatedInv,
        )
    }
}
