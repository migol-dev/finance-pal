import type { NotificationPreferences, Transaction } from "@/lib/finance/types";
import { computeBudgetProgress } from "./calc";
import { normalizeAlertThresholds } from "./status";
import type { Budget } from "./types";

export type BudgetNotificationType =
  | "budget_threshold_warning"
  | "budget_threshold_exceeded";

export interface BudgetScheduledNotification {
  id: string;
  dedupeKey: string;
  type: BudgetNotificationType;
  entityId: string;
  title: string;
  body: string;
  scheduledAt: Date;
  url: string;
  /** Strictly amount-free payload to uphold lockscreen/push privacy (NEW-09). */
  payload: {
    budgetId: string;
    category: string;
    threshold: number;
    pct: number;
    monthKey: string;
  };
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function resolveNotificationScheduleDate(now: Date): Date {
  const scheduled = new Date(now.getTime());
  if (scheduled.getTime() <= now.getTime()) {
    return now;
  }
  return scheduled;
}

function buildBudgetThresholdAlert(
  budget: Budget,
  pct: number,
  threshold: number,
  monthKey: string,
  now: Date,
): BudgetScheduledNotification {
  const isExceeded = threshold >= 100 || pct >= 100;
  const roundedPct = Math.round(pct);
  const type: BudgetNotificationType = isExceeded
    ? "budget_threshold_exceeded"
    : "budget_threshold_warning";

  const title = isExceeded
    ? `Presupuesto excedido: ${budget.category}`
    : `Alerta de presupuesto: ${budget.category}`;
  const body = isExceeded
    ? `Alcanzaste ${roundedPct}% de tu presupuesto mensual en ${budget.category}.`
    : `Has utilizado ${roundedPct}% de tu presupuesto mensual en ${budget.category} (umbral ${threshold}%).`;

  const dedupeKey = `budget:${budget.id}:${monthKey}:${threshold}`;
  return {
    id: dedupeKey,
    dedupeKey,
    type,
    entityId: budget.id,
    title,
    body,
    scheduledAt: resolveNotificationScheduleDate(now),
    url: "/presupuestos",
    payload: {
      budgetId: budget.id,
      category: budget.category,
      threshold,
      pct: roundedPct,
      monthKey,
    },
  };
}

/**
 * Generates private monthly threshold alerts (default 80% & 100%) without amounts.
 */
export function computeBudgetNotifications(
  budgets: Budget[],
  transactions: Transaction[],
  prefs: Partial<NotificationPreferences>,
  now: Date = new Date(),
  accountIds?: ReadonlySet<string> | string[],
): BudgetScheduledNotification[] {
  if (prefs.enabled === false || prefs.budgetAlertsEnabled === false) {
    return [];
  }

  const year = now.getFullYear();
  const month = now.getMonth();
  const monthKey = `${year}-${pad2(month + 1)}`;
  const notifications: BudgetScheduledNotification[] = [];

  for (const budget of budgets) {
    if (budget.archived) continue;
    const progress = computeBudgetProgress(budget, transactions, {
      year,
      month,
      now,
      accountIds,
    });
    const thresholds = normalizeAlertThresholds(budget.alertThresholds);
    const crossed = thresholds.filter((t) => progress.pct >= t);
    if (crossed.length === 0) continue;

    // Emit notification for the highest crossed threshold to avoid noisy duplicate bursts.
    const highestThreshold = crossed[crossed.length - 1];
    notifications.push(
      buildBudgetThresholdAlert(budget, progress.pct, highestThreshold, monthKey, now),
    );
  }

  return notifications;
}
