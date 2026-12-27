import {
  Goal,
  NotificationPreferences,
  NotificationRepeatFrequency,
  startOfDay,
  parseDateLocal,
  parseGoalDeadline,
  paceForGoal,
  statusForGoal,
} from "../finance";
import { sanitizeNotificationPrefs } from "../sanitizers";
import {
  applyPreferredTimeAndQuietHours,
  hasNotificationBeenDelivered,
} from "./delivery-log";
import {
  formatNotificationAmount,
  generateNotificationId,
  toYMD,
  type ScheduledNotification,
} from "./types";

function buildRepeatWindowKey(repeat: NotificationRepeatFrequency, today: Date): string {
  const dayMs = startOfDay(today).getTime();
  switch (repeat) {
    case "once":
      return "once";
    case "daily":
      return toYMD(today);
    case "every_3_days":
      return `d3_${Math.floor(dayMs / (86400000 * 3))}`;
    case "weekly":
    default:
      return `w_${Math.floor(dayMs / (86400000 * 7))}`;
  }
}

export function computeGoalNotifications(
  goal: Goal,
  rawPrefs: Partial<NotificationPreferences>,
  now: Date = new Date(),
): ScheduledNotification[] {
  const prefs = sanitizeNotificationPrefs(rawPrefs);
  if (!prefs.enabled || (!prefs.localEnabled && !prefs.inAppToastEnabled)) return [];
  if (!goal || !goal.deadline) return [];
  if (goal.saved >= goal.target || Boolean(goal.achievedAt) || Boolean(goal.finalizedAt)) return [];

  const deadline = parseGoalDeadline(goal.deadline) ?? parseDateLocal(goal.deadline);
  if (!deadline || isNaN(deadline.getTime())) return [];

  const notifications: ScheduledNotification[] = [];
  const today = startOfDay(now);
  const dlDay = startOfDay(deadline);
  const pace = paceForGoal(goal, now);
  const status = statusForGoal(goal, prefs.behindPaceTolerancePct, now);
  const remaining = Math.max(0, goal.target - goal.saved);
  const fmtAmt = (n: number) => formatNotificationAmount(n, prefs);

  if (prefs.goalDeadlineReminders && prefs.upcomingDays.length > 0 && !pace?.overdue) {
    for (const daysBefore of prefs.upcomingDays) {
      const targetDay = new Date(
        dlDay.getFullYear(),
        dlDay.getMonth(),
        dlDay.getDate() - daysBefore,
        12,
        0,
        0,
      );
      if (startOfDay(targetDay) >= today) {
        const scheduledAt = applyPreferredTimeAndQuietHours(targetDay, prefs);
        const id = generateNotificationId("goal_deadline_upcoming", goal.id, `${daysBefore}d`);
        const dedupeKey = `${id}_${toYMD(targetDay)}`;
        const whenLabel =
          daysBefore === 0
            ? "vence hoy"
            : daysBefore === 1
              ? "vence mañana"
              : `Faltan ${daysBefore} días para tu meta`;

        const body =
          daysBefore <= 1
            ? `Tu meta "${goal.name}" ${whenLabel}. Te faltan ${fmtAmt(remaining)} para completarla.`
            : `${whenLabel}. Te faltan ${fmtAmt(remaining)} para completar "${goal.name}".`;

        notifications.push({
          id,
          dedupeKey,
          type: "goal_deadline_upcoming",
          entityId: goal.id,
          title: `Meta: ${goal.name}`,
          body,
          scheduledAt,
          url: "/metas",
          payload: { goalId: goal.id, daysBefore },
        });
      }
    }
  }

  if (prefs.overdueAlert && pace?.overdue && goal.saved < goal.target) {
    const winKey = buildRepeatWindowKey(prefs.overdueRepeat, today);
    const id = generateNotificationId("goal_overdue", goal.id);
    const dedupeKey = `${id}_${winKey}`;
    if (!hasNotificationBeenDelivered(dedupeKey)) {
      const scheduledAt = applyPreferredTimeAndQuietHours(today, prefs);
      notifications.push({
        id,
        dedupeKey,
        type: "goal_overdue",
        entityId: goal.id,
        title: `Meta vencida: ${goal.name}`,
        body: `La fecha límite pasó. Te faltan ${fmtAmt(remaining)} para completar la meta.`,
        scheduledAt,
        url: "/metas",
        payload: { goalId: goal.id, repeat: prefs.overdueRepeat },
      });
    }
  }

  if (prefs.behindPaceAlert && !pace?.overdue && status?.kind === "behind" && pace) {
    const winKey = buildRepeatWindowKey(prefs.behindPaceRepeat, today);
    const id = generateNotificationId("goal_behind_pace", goal.id);
    const dedupeKey = `${id}_${winKey}`;
    if (!hasNotificationBeenDelivered(dedupeKey)) {
      const scheduledAt = applyPreferredTimeAndQuietHours(today, prefs);
      const deficit = Math.max(0, Math.round(status.ideal - status.actual));
      const perDayAmt = fmtAmt(Math.ceil(pace.perDay));
      notifications.push({
        id,
        dedupeKey,
        type: "goal_behind_pace",
        entityId: goal.id,
        title: `Te estás atrasando: ${goal.name}`,
        body: `Vas ${fmtAmt(deficit)} por debajo del plan. Necesitas ahorrar ${perDayAmt}/día para llegar a tiempo.`,
        scheduledAt,
        url: "/metas",
        payload: {
          goalId: goal.id,
          ...(prefs.hideAmountsInNotifications
            ? {}
            : { deficit, perDay: pace.perDay }),
          repeat: prefs.behindPaceRepeat,
        },
      });
    }
  }

  return notifications;
}
