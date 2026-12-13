import type { NotificationPreferences } from "../finance";
import { sanitizeNotificationPrefs } from "../sanitizers";
import { parseTimeHHMM } from "./types";

const DELIVERY_LOG_KEY = "finance-pal-notif-delivery-log-v1";
const DELIVERY_LOG_TTL_MS = 45 * 24 * 60 * 60 * 1000; // 45 dias

function readDeliveryLog(): Record<string, number> {
  if (typeof window === "undefined" || typeof localStorage === "undefined") return {};
  try {
    const raw = localStorage.getItem(DELIVERY_LOG_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return parsed as Record<string, number>;
  } catch {
    return {};
  }
}

function writeDeliveryLog(log: Record<string, number>, nowMs: number = Date.now()): void {
  if (typeof window === "undefined" || typeof localStorage === "undefined") return;
  try {
    const pruned: Record<string, number> = {};
    for (const [k, ts] of Object.entries(log)) {
      if (typeof ts === "number" && Number.isFinite(ts) && nowMs - ts <= DELIVERY_LOG_TTL_MS) {
        pruned[k] = ts;
      }
    }
    localStorage.setItem(DELIVERY_LOG_KEY, JSON.stringify(pruned));
  } catch {
    // Ignore storage quota errors
  }
}

export function hasNotificationBeenDelivered(dedupeKey: string): boolean {
  if (!dedupeKey) return false;
  const log = readDeliveryLog();
  const ts = log[dedupeKey];
  if (typeof ts !== "number" || !Number.isFinite(ts)) return false;
  return Date.now() - ts <= DELIVERY_LOG_TTL_MS;
}

export function markNotificationDelivered(
  dedupeKey: string,
  deliveredAt: Date = new Date(),
): void {
  if (!dedupeKey) return;
  const log = readDeliveryLog();
  log[dedupeKey] = deliveredAt.getTime();
  writeDeliveryLog(log, deliveredAt.getTime());
}

export function clearDeliveredNotificationsLog(): void {
  if (typeof window === "undefined" || typeof localStorage === "undefined") return;
  try {
    localStorage.removeItem(DELIVERY_LOG_KEY);
  } catch {
    // Ignore
  }
}

export function isDateInQuietHours(
  date: Date,
  rawPrefs: Partial<NotificationPreferences>,
): boolean {
  const prefs = sanitizeNotificationPrefs(rawPrefs);
  if (!prefs.quietHoursEnabled) return false;

  const [startH, startM] = parseTimeHHMM(prefs.quietHours.start, 22, 0);
  const [endH, endM] = parseTimeHHMM(prefs.quietHours.end, 8, 0);

  const startMins = startH * 60 + startM;
  const endMins = endH * 60 + endM;
  if (startMins === endMins) return false;

  const currentMins = date.getHours() * 60 + date.getMinutes();

  if (startMins < endMins) {
    return currentMins >= startMins && currentMins < endMins;
  }
  return currentMins >= startMins || currentMins < endMins;
}

export function applyPreferredTimeAndQuietHours(
  targetDate: Date,
  rawPrefs: Partial<NotificationPreferences>,
  preserveTargetTime: boolean = false,
): Date {
  const prefs = sanitizeNotificationPrefs(rawPrefs);
  const result = new Date(targetDate);

  if (!preserveTargetTime) {
    const [prefH, prefM] = parseTimeHHMM(prefs.preferredTime, 9, 0);
    result.setHours(prefH, prefM, 0, 0);
  }

  if (!isDateInQuietHours(result, prefs)) {
    return result;
  }

  const [startH, startM] = parseTimeHHMM(prefs.quietHours.start, 22, 0);
  const [endH, endM] = parseTimeHHMM(prefs.quietHours.end, 8, 0);
  const startMins = startH * 60 + startM;
  const endMins = endH * 60 + endM;
  const currentMins = result.getHours() * 60 + result.getMinutes();

  if (startMins > endMins && currentMins >= startMins) {
    result.setDate(result.getDate() + 1);
  }
  result.setHours(endH, endM, 0, 0);
  return result;
}
