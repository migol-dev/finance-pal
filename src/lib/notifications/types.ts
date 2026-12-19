import type { NotificationPreferences } from "../finance";

export type NotificationType =
  | "goal_deadline_upcoming"
  | "goal_overdue"
  | "goal_behind_pace"
  | "fixed_item_due"
  | "budget_threshold_warning"
  | "budget_threshold_exceeded"
  | "credit_card_due"
  | "new_login";

export interface ScheduledNotification {
  id: string;
  dedupeKey?: string;
  type: NotificationType;
  entityId: string;
  title: string;
  body: string;
  scheduledAt: Date;
  url?: string;
  payload?: Record<string, unknown>;
}

export const ANDROID_CHANNEL_ID = "finance_pal_reminders";

export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function toYMD(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function parseTimeHHMM(
  value: string | undefined,
  fallbackH: number,
  fallbackM: number,
): [number, number] {
  if (!value || typeof value !== "string") return [fallbackH, fallbackM];
  const m = value.match(/^([01]\d|2[0-3]):([0-5]\d)$/);
  if (!m) return [fallbackH, fallbackM];
  return [Number(m[1]), Number(m[2])];
}

export function hashCode(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0;
  }
  return (hash & 0x7fffffff) || 1;
}

export function generateNotificationId(
  type: NotificationType,
  entityId: string,
  extra?: string,
): string {
  const base = `${type}_${entityId}`;
  return extra ? `${base}_${extra}` : base;
}

export function formatCurrency(n: number): string {
  return n.toLocaleString("es-MX", {
    style: "currency",
    currency: "MXN",
    maximumFractionDigits: 0,
  });
}

export function formatNotificationAmount(
  n: number,
  prefs: Pick<NotificationPreferences, "hideAmountsInNotifications">,
): string {
  return prefs.hideAmountsInNotifications ? "$***" : formatCurrency(n);
}
