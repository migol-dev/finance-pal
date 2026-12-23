import { LocalNotifications, PermissionStatus } from "@capacitor/local-notifications";
import { PushNotifications, PushNotificationSchema, Token } from "@capacitor/push-notifications";
import { Capacitor } from "@capacitor/core";
import {
  Account,
  Debt,
  Goal,
  FixedItem,
  Transaction,
  NotificationPreferences,
  NotificationPermissionState,
} from "./finance";
import { sanitizeNotificationPrefs } from "./sanitizers";
import { logger } from "./app-error";
import { computeBudgetNotifications, type Budget } from "./budgets";
import {
  ANDROID_CHANNEL_ID,
  hashCode,
  type ScheduledNotification,
} from "./notifications/types";
import {
  applyPreferredTimeAndQuietHours,
  hasNotificationBeenDelivered,
  isDateInQuietHours,
  markNotificationDelivered,
} from "./notifications/delivery-log";
import { computeGoalNotifications } from "./notifications/goal-alerts";
import { computeFixedItemNotifications } from "./notifications/fixed-alerts";
import { computeCreditCardNotifications } from "./notifications/credit-alerts";
import { toast } from "sonner";

// Re-export obligatorio para mantener compatibilidad con consumidores y tests existentes
export {
  type NotificationPreferences,
  type NotificationPermissionState,
  type NotificationRepeatFrequency,
  DEFAULT_NOTIFICATION_PREFS,
} from "./finance";
export {
  ANDROID_CHANNEL_ID,
  hashCode,
  formatCurrency,
  type NotificationType,
  type ScheduledNotification,
} from "./notifications/types";
export {
  hasNotificationBeenDelivered,
  markNotificationDelivered,
  clearDeliveredNotificationsLog,
  isDateInQuietHours,
  applyPreferredTimeAndQuietHours,
} from "./notifications/delivery-log";
export { computeGoalNotifications } from "./notifications/goal-alerts";
export { computeFixedItemNotifications } from "./notifications/fixed-alerts";
export { computeCreditCardNotifications } from "./notifications/credit-alerts";

let channelCreated = false;

// Mapa en memoria de timers para sesión Web activa
const webNotificationTimers = new Map<string, ReturnType<typeof setTimeout>>();
// Protección contra cancelación prematura de notificaciones inmediatas en Android (ventana de 3.5s)
const recentImmediateAndroidIds = new Map<number, number>();
// Cola de serialización para evitar que dos llamadas concurrentes a scheduleAllNotifications se pisen
let scheduleQueuePromise: Promise<unknown> = Promise.resolve();

/* ─────────────────────────  Permisos y Canales (Web + Android)  ───────────────────────── */

export async function getNotificationPermissionState(): Promise<NotificationPermissionState> {
  if (Capacitor.isNativePlatform()) {
    try {
      const status = await LocalNotifications.checkPermissions();
      if (status.display === "granted") return "granted";
      if (status.display === "denied") return "denied";
      return "prompt";
    } catch {
      return "prompt";
    }
  }

  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }

  const perm = Notification.permission;
  if (perm === "granted") return "granted";
  if (perm === "denied") return "denied";
  return "prompt";
}

export async function ensureAndroidNotificationChannel(
  rawPrefs?: Partial<NotificationPreferences>,
): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  const prefs = sanitizeNotificationPrefs(rawPrefs);
  try {
    await LocalNotifications.createChannel({
      id: ANDROID_CHANNEL_ID,
      name: "Recordatorios y Metas",
      description: "Alertas de próximos gastos/ingresos recurrentes, fechas límite y ritmo de metas",
      importance: 4,
      visibility: 1,
      vibration: prefs.vibrationEnabled,
      sound: prefs.soundEnabled ? "default" : undefined,
    });
    channelCreated = true;
  } catch (e) {
    logger.warn("[Notifications] Failed to create Android notification channel", { error: e });
  }
}

export async function requestNotificationPermissions(
  pushEnabled: boolean = true,
): Promise<PermissionStatus> {
  if (!Capacitor.isNativePlatform()) {
    if (typeof window !== "undefined" && "Notification" in window) {
      try {
        const perm = await Notification.requestPermission();
        if (perm === "granted" && pushEnabled) {
          import("./web-push")
            .then((m) => m.subscribeToWebPush())
            .catch((err) => {
              logger.warn("[Notifications] Web Push subscription skipped", { error: err instanceof Error ? err.message : "unknown_error" });
            });
        }
        return {
          display: perm === "granted" ? "granted" : perm === "denied" ? "denied" : "prompt",
        };
      } catch (e) {
        logger.warn("Web notification permission request failed", { error: e });
        return { display: "denied" };
      }
    }
    return { display: "denied" };
  }

  try {
    await ensureAndroidNotificationChannel();
    const localPerm = await LocalNotifications.requestPermissions();
    if (pushEnabled) {
      try {
        await PushNotifications.requestPermissions();
      } catch {
        // Push opcional si FCM no está configurado
      }
    }
    return localPerm;
  } catch (e) {
    logger.warn("Native notification permission request failed", { error: e });
    return { display: "denied" };
  }
}

export async function registerPushNotifications(): Promise<string | null> {
  if (!Capacitor.isNativePlatform()) return null;

  try {
    const perm = await PushNotifications.requestPermissions();
    if (perm.receive !== "granted") return null;

    await PushNotifications.register();
    return null;
  } catch (e) {
    logger.warn("Push registration failed", { error: e });
    return null;
  }
}

export function setupPushListeners(
  onToken: (token: string) => void,
  onNotification: (notification: PushNotificationSchema) => void,
) {
  if (!Capacitor.isNativePlatform()) return () => {};

  PushNotifications.addListener("registration", (token: Token) => {
    onToken(token.value);
  });

  PushNotifications.addListener("registrationError", (err) => {
    logger.error("Push registration error", undefined, { error: err });
  });

  PushNotifications.addListener("pushNotificationReceived", onNotification);

  return () => {
    PushNotifications.removeAllListeners();
  };
}

/* ─────────────────────────  Entrega en Web (SW + Fallback) y Android  ───────────────────────── */

export async function showWebNotification(
  notification: ScheduledNotification,
  rawPrefs?: Partial<NotificationPreferences>,
): Promise<boolean> {
  if (typeof window === "undefined" || !("Notification" in window)) return false;
  if (Notification.permission !== "granted") return false;

  const prefs = sanitizeNotificationPrefs(rawPrefs);
  const tag = notification.dedupeKey || notification.id;
  const silent = !prefs.soundEnabled;
  const vibrate = prefs.vibrationEnabled ? [100, 50, 100] : [];
  const dataPayload = {
    ...(notification.payload ?? {}),
    id: notification.id,
    type: notification.type,
    entityId: notification.entityId,
    url: notification.url || "/",
  };

  // 1. Preferir ServiceWorkerRegistration.showNotification (compatible con PWA móvil Android/iOS y escritorio)
  if ("serviceWorker" in navigator) {
    try {
      const reg =
        (await navigator.serviceWorker.getRegistration("/sw.js")) ??
        (await navigator.serviceWorker.getRegistration());
      if (reg && typeof reg.showNotification === "function") {
        await reg.showNotification(notification.title, {
          body: notification.body,
          icon: "/icon-192.png",
          badge: "/icon-192.png",
          tag,
          silent,
          vibrate,
          data: dataPayload,
        } as NotificationOptions);
        return true;
      }
    } catch (swErr) {
      logger.warn("[Notifications] ServiceWorker showNotification fallback", { error: swErr });
    }
  }

  // 2. Fallback al constructor clásico en navegadores de escritorio sin SW activo
  try {
    new Notification(notification.title, {
      body: notification.body,
      icon: "/icon-192.png",
      tag,
      silent,
      data: dataPayload,
    });
    return true;
  } catch (err) {
    logger.warn("[Notifications] Web Notification constructor failed", { error: err });
    return false;
  }
}

export function showInAppToastNotification(
  notification: ScheduledNotification,
  rawPrefs?: Partial<NotificationPreferences>,
): boolean {
  if (typeof window === "undefined") return false;
  if (typeof document !== "undefined" && document.visibilityState === "hidden") return false;
  const prefs = sanitizeNotificationPrefs(rawPrefs);
  if (!prefs.enabled || !prefs.inAppToastEnabled) return false;
  try {
    toast.info(notification.title, {
      description: notification.body,
      id: notification.dedupeKey || notification.id,
    });
    return true;
  } catch {
    return false;
  }
}

export async function scheduleLocalNotification(
  notification: ScheduledNotification,
  rawPrefs?: Partial<NotificationPreferences>,
): Promise<void> {
  const prefs = sanitizeNotificationPrefs(rawPrefs);

  if (Capacitor.isNativePlatform()) {
    if (!prefs.localEnabled) return;
    try {
      const { display } = await LocalNotifications.checkPermissions();
      if (display !== "granted") return;

      if (!channelCreated) {
        await ensureAndroidNotificationChannel(prefs);
      }

      const nowMs = Date.now();
      const isImmediate = notification.scheduledAt.getTime() <= nowMs + 2000;
      const safeAt =
        notification.scheduledAt.getTime() <= nowMs
          ? new Date(nowMs + 1500)
          : notification.scheduledAt;

      const numericId = hashCode(notification.id);
      if (isImmediate) {
        recentImmediateAndroidIds.set(numericId, nowMs + 4000);
      }

      await LocalNotifications.schedule({
        notifications: [
          {
            id: numericId,
            title: notification.title,
            body: notification.body,
            channelId: ANDROID_CHANNEL_ID,
            schedule: {
              at: safeAt,
              allowWhileIdle: true,
            },
            extra: {
              ...(notification.payload ?? {}),
              type: notification.type,
              entityId: notification.entityId,
              url: notification.url || "/",
              dedupeKey: notification.dedupeKey || notification.id,
            },
            sound: prefs.soundEnabled ? "default" : undefined,
            smallIcon: "ic_stat_notification",
            iconColor: "#3B82F6",
          },
        ],
      });
    } catch (e) {
      logger.warn("Native local notification scheduling failed", { error: e });
    }
    return;
  }

  // Programación Web en sesión activa
  if (typeof window !== "undefined") {
    if (webNotificationTimers.has(notification.id)) {
      clearTimeout(webNotificationTimers.get(notification.id)!);
      webNotificationTimers.delete(notification.id);
    }

    const canShowOsWeb =
      prefs.localEnabled && "Notification" in window && Notification.permission === "granted";
    if (!canShowOsWeb && !prefs.inAppToastEnabled) return;

    const delay = notification.scheduledAt.getTime() - Date.now();
    // Límite seguro para setTimeout (24.8 días)
    if (delay > 0 && delay <= 2147483647) {
      const timer = setTimeout(async () => {
        try {
          const key = notification.dedupeKey || notification.id;
          if (!hasNotificationBeenDelivered(key)) {
            const osShown = prefs.localEnabled
              ? await showWebNotification(notification, prefs)
              : false;
            const toastShown = prefs.inAppToastEnabled
              ? showInAppToastNotification(notification, prefs)
              : false;
            if (osShown || toastShown) {
              markNotificationDelivered(key);
            }
          }
        } catch (e) {
          logger.warn("Web Notification trigger failed", { error: e });
        } finally {
          webNotificationTimers.delete(notification.id);
        }
      }, delay);
      webNotificationTimers.set(notification.id, timer);
    }
  }
}

export async function cancelLocalNotification(id: string): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    try {
      const numericId = hashCode(id);
      recentImmediateAndroidIds.delete(numericId);
      await LocalNotifications.cancel({ notifications: [{ id: numericId }] });
    } catch (e) {
      logger.warn("Native notification cancel failed", { error: e });
    }
    return;
  }

  if (webNotificationTimers.has(id)) {
    clearTimeout(webNotificationTimers.get(id)!);
    webNotificationTimers.delete(id);
  }
}

export async function cancelAllLocalNotifications(): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    try {
      const nowMs = Date.now();
      for (const [id, exp] of recentImmediateAndroidIds.entries()) {
        if (exp <= nowMs) recentImmediateAndroidIds.delete(id);
      }
      const pending = await LocalNotifications.getPending();
      const cancellable = pending.notifications.filter(
        (n) => !recentImmediateAndroidIds.has(n.id),
      );
      if (cancellable.length > 0) {
        await LocalNotifications.cancel({
          notifications: cancellable.map((n) => ({ id: n.id })),
        });
      }
    } catch (e) {
      logger.warn("Native cancel all notifications failed", { error: e });
    }
    return;
  }

  webNotificationTimers.forEach((timer) => clearTimeout(timer));
  webNotificationTimers.clear();
}

export async function sendTestNotification(
  rawPrefs?: Partial<NotificationPreferences>,
): Promise<boolean> {
  const prefs = sanitizeNotificationPrefs(rawPrefs);

  if (Capacitor.isNativePlatform()) {
    await ensureAndroidNotificationChannel(prefs);
    const perm = await LocalNotifications.requestPermissions();
    if (perm.display !== "granted") {
      throw new Error("Permisos de notificación denegados en el dispositivo");
    }
    recentImmediateAndroidIds.set(999999, Date.now() + 4000);
    await LocalNotifications.schedule({
      notifications: [
        {
          id: 999999,
          title: "Finance Pal — Notificación activa",
          body: "¡Tus recordatorios de pagos, ingresos y metas están listos en Android!",
          channelId: ANDROID_CHANNEL_ID,
          schedule: { at: new Date(Date.now() + 1000), allowWhileIdle: true },
          extra: { test: true, url: "/ajustes?seccion=notificaciones" },
          sound: prefs.soundEnabled ? "default" : undefined,
          smallIcon: "ic_stat_notification",
          iconColor: "#3B82F6",
        },
      ],
    });
    return true;
  }

  if (typeof window !== "undefined" && "Notification" in window) {
    let perm = Notification.permission;
    if (perm !== "granted") {
      perm = await Notification.requestPermission();
    }
    if (perm !== "granted") {
      throw new Error("Permisos de notificación denegados en el navegador");
    }
    const testNotif: ScheduledNotification = {
      id: `test_notif_${Date.now()}`,
      type: "goal_deadline_upcoming",
      entityId: "test",
      title: "Finance Pal — Notificación activa",
      body: "¡Tus recordatorios de gastos, ingresos y metas funcionan correctamente!",
      scheduledAt: new Date(),
      url: "/ajustes?seccion=notificaciones",
      payload: { test: true },
    };
    const shown = await showWebNotification(testNotif, prefs);
    if (!shown) {
      throw new Error("No se pudo mostrar la notificación en el navegador");
    }
    return true;
  }

  throw new Error("Este navegador no soporta notificaciones del sistema");
}

/* ─────────────────────────  Orquestador Principal  ───────────────────────── */

async function executeScheduleAllNotifications(
  goals: Goal[],
  fixedItems: FixedItem[],
  rawPrefs: Partial<NotificationPreferences>,
  transactions: Transaction[] = [],
  now: Date = new Date(),
  budgets: Budget[] = [],
  accountIds?: ReadonlySet<string> | string[],
  accounts: Account[] = [],
  debts: Debt[] = [],
): Promise<ScheduledNotification[]> {
  await cancelAllLocalNotifications();

  const prefs = sanitizeNotificationPrefs(rawPrefs);
  if (!prefs.enabled || (!prefs.localEnabled && !prefs.inAppToastEnabled)) {
    return [];
  }

  const allNotifications: ScheduledNotification[] = [];

  for (const goal of goals) {
    allNotifications.push(...computeGoalNotifications(goal, prefs, now));
  }

  for (const item of fixedItems) {
    allNotifications.push(...computeFixedItemNotifications(item, prefs, transactions, now));
  }

  if (budgets.length > 0) {
    allNotifications.push(
      ...computeBudgetNotifications(budgets, transactions, prefs, now, accountIds),
    );
  }

  if (accounts.length > 0) {
    allNotifications.push(
      ...computeCreditCardNotifications(accounts, transactions, debts, prefs, now),
    );
  }

  const nowMs = now.getTime();

  for (const notif of allNotifications) {
    const key = notif.dedupeKey || notif.id;
    if (hasNotificationBeenDelivered(key)) {
      continue;
    }

    try {
      if (notif.scheduledAt.getTime() <= nowMs) {
        // La hora programada de hoy ya llegó o pasó
        if (isDateInQuietHours(now, prefs)) {
          // Posponer al fin del horario silencioso actual sin perder la alerta
          const postponedAt = applyPreferredTimeAndQuietHours(now, prefs, true);
          await scheduleLocalNotification({ ...notif, scheduledAt: postponedAt }, prefs);
        } else if (Capacitor.isNativePlatform()) {
          let delivered = false;
          if (prefs.localEnabled) {
            const { display } = await LocalNotifications.checkPermissions();
            if (display === "granted") {
              await scheduleLocalNotification(
                { ...notif, scheduledAt: new Date(Date.now() + 1500) },
                prefs,
              );
              delivered = true;
            }
          }
          if (prefs.inAppToastEnabled) {
            const toastShown = showInAppToastNotification(notif, prefs);
            delivered = delivered || toastShown;
          }
          if (delivered) {
            markNotificationDelivered(key, now);
          }
        } else {
          const osShown = prefs.localEnabled
            ? await showWebNotification(notif, prefs)
            : false;
          const toastShown = prefs.inAppToastEnabled
            ? showInAppToastNotification(notif, prefs)
            : false;
          if (osShown || toastShown) {
            markNotificationDelivered(key, now);
          }
        }
      } else {
        await scheduleLocalNotification(notif, prefs);
      }
    } catch (e) {
      logger.warn("Failed to schedule notification", { notifId: notif.id, error: e });
    }
  }

  return allNotifications;
}

export async function scheduleAllNotifications(
  goals: Goal[],
  fixedItems: FixedItem[],
  rawPrefs: Partial<NotificationPreferences>,
  transactions: Transaction[] = [],
  now: Date = new Date(),
  budgets: Budget[] = [],
  accountIds?: ReadonlySet<string> | string[],
  accounts: Account[] = [],
  debts: Debt[] = [],
): Promise<ScheduledNotification[]> {
  const nextRun = scheduleQueuePromise
    .catch(() => {})
    .then(() =>
      executeScheduleAllNotifications(
        goals,
        fixedItems,
        rawPrefs,
        transactions,
        now,
        budgets,
        accountIds,
        accounts,
        debts,
      ),
    );
  scheduleQueuePromise = nextRun;
  return nextRun;
}
