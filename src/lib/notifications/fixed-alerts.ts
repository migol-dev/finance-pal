import {
  FixedItem,
  Transaction,
  NotificationPreferences,
  startOfDay,
  getUpcomingOccurrencesForFixedItem,
} from "../finance";
import { sanitizeNotificationPrefs } from "../sanitizers";
import { applyPreferredTimeAndQuietHours } from "./delivery-log";
import {
  formatCurrency,
  generateNotificationId,
  type ScheduledNotification,
} from "./types";

export function computeFixedItemNotifications(
  item: FixedItem,
  rawPrefs: Partial<NotificationPreferences>,
  transactions: Transaction[] = [],
  now: Date = new Date(),
): ScheduledNotification[] {
  const prefs = sanitizeNotificationPrefs(rawPrefs);
  if (!prefs.enabled || (!prefs.localEnabled && !prefs.inAppToastEnabled) || !prefs.fixedItemReminders) {
    return [];
  }
  if (!item || !item.active) return [];

  if (
    (item.type === "expense_fixed" || item.type === "expense_variable") &&
    !prefs.notifyFixedExpenses
  ) {
    return [];
  }
  if (item.type === "income_fixed" && !prefs.notifyFixedIncomes) {
    return [];
  }
  if (item.type === "saving_fixed" && !prefs.notifyFixedSavings) {
    return [];
  }

  const today = startOfDay(now);
  const maxDaysBefore =
    prefs.fixedUpcomingDays.length > 0 ? Math.max(0, ...prefs.fixedUpcomingDays) : 0;
  const minOccurrences =
    item.frequency === "weekly"
      ? Math.max(2, Math.ceil(maxDaysBefore / 7) + 2)
      : item.frequency === "biweekly"
        ? Math.max(2, Math.ceil(maxDaysBefore / 14) + 2)
        : Math.max(2, Math.ceil(maxDaysBefore / 28) + 2);

  const occurrences = getUpcomingOccurrencesForFixedItem(
    item,
    transactions,
    now,
    minOccurrences,
  );
  if (occurrences.length === 0) return [];

  const fmtAmt = (n: number) => (prefs.hideAmountsInNotifications ? "$•••" : formatCurrency(n));
  const kindLabel =
    item.type === "income_fixed"
      ? "Ingreso"
      : item.type === "saving_fixed"
        ? "Ahorro"
        : "Gasto";

  const titlePrefix =
    item.type === "income_fixed"
      ? "Ingreso próximo"
      : item.type === "saving_fixed"
        ? "Ahorro programado"
        : "Pago próximo";

  const notifications: ScheduledNotification[] = [];

  for (const occ of occurrences) {
    if (occ.alreadyRecorded && prefs.skipIfAlreadyRecorded && !occ.autoRecordedToday) {
      continue;
    }

    for (const daysBefore of prefs.fixedUpcomingDays) {
      const triggerDay = new Date(
        occ.dueDate.getFullYear(),
        occ.dueDate.getMonth(),
        occ.dueDate.getDate() - daysBefore,
        12,
        0,
        0,
      );
      if (startOfDay(triggerDay) < today) {
        continue;
      }

      const scheduledAt = applyPreferredTimeAndQuietHours(triggerDay, prefs);
      const id = generateNotificationId("fixed_item_due", item.id, `${occ.dueISO}_${daysBefore}d`);
      const dedupeKey = id;
      const whenLabel =
        daysBefore === 0
          ? "hoy"
          : daysBefore === 1
            ? "mañana"
            : `en ${daysBefore} días`;

      notifications.push({
        id,
        dedupeKey,
        type: "fixed_item_due",
        entityId: item.id,
        title: `${titlePrefix}: ${item.concept}`,
        body: `${kindLabel} de ${fmtAmt(item.amount)} ${whenLabel}.`,
        scheduledAt,
        url: "/ajustes?seccion=fijos",
        payload: {
          fixedItemId: item.id,
          dueISO: occ.dueISO,
          daysBefore,
          frequency: item.frequency,
        },
      });
    }
  }

  return notifications;
}
