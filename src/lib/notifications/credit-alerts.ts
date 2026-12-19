import {
  computeCreditCardStatement,
  startOfDay,
  type Account,
  type Debt,
  type NotificationPreferences,
  type Transaction,
} from "../finance";
import { sanitizeNotificationPrefs } from "../sanitizers";
import { applyPreferredTimeAndQuietHours } from "./delivery-log";
import {
  formatNotificationAmount,
  generateNotificationId,
  toYMD,
  type ScheduledNotification,
} from "./types";

function dueBody(amountText: string, daysBefore: number): string {
  if (daysBefore === 0) {
    return `Tu pago para no generar intereses de ${amountText} vence hoy.`;
  }
  if (daysBefore === 1) {
    return `Tu pago para no generar intereses de ${amountText} vence mañana.`;
  }
  return `Tu pago para no generar intereses de ${amountText} vence en ${daysBefore} días.`;
}

function buildDueNotification(
  account: Account,
  statementYearMonth: string,
  paymentToAvoidInterest: number,
  daysBefore: number,
  scheduledAt: Date,
  prefs: NotificationPreferences,
): ScheduledNotification {
  const dedupeKey = `credit_card_due_${account.id}_${statementYearMonth}_${daysBefore}`;
  const amountText = formatNotificationAmount(paymentToAvoidInterest, prefs);
  return {
    id: generateNotificationId(
      "credit_card_due",
      `${account.id}_${statementYearMonth}_${daysBefore}`,
    ),
    dedupeKey,
    type: "credit_card_due",
    entityId: account.id,
    title: `Pago de tarjeta: ${account.name}`,
    body: dueBody(amountText, daysBefore),
    scheduledAt,
    url: "/cuentas?grupo=credit",
    payload: {
      accountId: account.id,
      statementYearMonth,
      daysBefore,
      ...(prefs.hideAmountsInNotifications
        ? {}
        : { paymentToAvoidInterest }),
    },
  };
}

function buildOverdueNotification(
  account: Account,
  statementYearMonth: string,
  paymentToAvoidInterest: number,
  daysUntilDue: number,
  today: Date,
  prefs: NotificationPreferences,
): ScheduledNotification {
  const daysOverdue = Math.abs(daysUntilDue);
  const amountText = formatNotificationAmount(paymentToAvoidInterest, prefs);
  const dayKey = toYMD(today);
  return {
    id: generateNotificationId(
      "credit_card_due",
      `${account.id}_${statementYearMonth}_overdue_${dayKey}`,
    ),
    // Daily dedupe: the user gets one reminder per day while the payment remains overdue.
    dedupeKey: `credit_card_due_${account.id}_${statementYearMonth}_0_${dayKey}`,
    type: "credit_card_due",
    entityId: account.id,
    title: `Pago de tarjeta vencido: ${account.name}`,
    body: `Tu pago para no generar intereses de ${amountText} venció hace ${daysOverdue} ${
      daysOverdue === 1 ? "día" : "días"
    }.`,
    scheduledAt: applyPreferredTimeAndQuietHours(today, prefs),
    url: "/cuentas?grupo=credit",
    payload: {
      accountId: account.id,
      statementYearMonth,
      daysUntilDue,
      daysBefore: 0,
      ...(prefs.hideAmountsInNotifications
        ? {}
        : { paymentToAvoidInterest }),
    },
  };
}

/**
 * Local credit-card due reminders. Computed entirely on-device from the
 * billing-cycle engine; no card network or external API is involved.
 */
export function computeCreditCardNotifications(
  accounts: Account[],
  transactions: Transaction[] = [],
  debts: Debt[] = [],
  rawPrefs: Partial<NotificationPreferences> = {},
  now: Date = new Date(),
): ScheduledNotification[] {
  const prefs = sanitizeNotificationPrefs(rawPrefs);
  if (!prefs.enabled || prefs.creditCardReminders === false) return [];
  if (!prefs.localEnabled && !prefs.inAppToastEnabled) return [];

  const daysBeforeList = prefs.creditCardUpcomingDays ?? [5, 2, 0];
  const today = startOfDay(now);
  const notifications: ScheduledNotification[] = [];

  for (const account of accounts) {
    if (account.type !== "credit_card" || !account.creditCard) continue;
    const statement = computeCreditCardStatement(account, transactions, debts, now);
    if (statement.paymentToAvoidInterest <= 0) continue;

    const daysUntilDue = statement.window.daysUntilDue;
    const statementYearMonth = statement.window.statementYearMonth;

    if (daysUntilDue < 0) {
      notifications.push(
        buildOverdueNotification(
          account,
          statementYearMonth,
          statement.paymentToAvoidInterest,
          daysUntilDue,
          today,
          prefs,
        ),
      );
      continue;
    }

    for (const daysBefore of daysBeforeList) {
      if (daysUntilDue !== daysBefore) continue;
      const triggerDay = new Date(statement.window.paymentDueDate);
      triggerDay.setDate(triggerDay.getDate() - daysBefore);
      notifications.push(
        buildDueNotification(
          account,
          statementYearMonth,
          statement.paymentToAvoidInterest,
          daysBefore,
          applyPreferredTimeAndQuietHours(triggerDay, prefs),
          prefs,
        ),
      );
    }
  }

  return notifications;
}
