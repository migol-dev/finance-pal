import { registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import type {
  PendingWidgetAction,
  WidgetCloudAuthPayload,
  WidgetDomainSnapshot,
  WidgetFamilyId,
  WidgetInstanceConfig,
} from "@/lib/widgets";

export interface FinanceWidgetsPluginInterface {
  syncSnapshot(options: { snapshot: WidgetDomainSnapshot }): Promise<{ updatedCount: number }>;
  syncCloudAuth(options: { auth: WidgetCloudAuthPayload | null }): Promise<void>;
  clearSnapshot(): Promise<void>;
  listActiveWidgets(): Promise<{ widgets: WidgetInstanceConfig[]; pinSupported: boolean }>;
  updateWidgetConfig(options: { config: WidgetInstanceConfig }): Promise<void>;
  requestPinWidget(options: {
    family: WidgetFamilyId;
    presetConfig?: Partial<WidgetInstanceConfig>;
  }): Promise<{ requested: boolean }>;
  consumePendingActions(): Promise<{ actions: PendingWidgetAction[] }>;
  acknowledgeActions(options: { actionIds: string[] }): Promise<void>;
  addListener(
    eventName: "widgetActionQueued",
    listenerFunc: (event: { count: number }) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: "widgetConfigChanged",
    listenerFunc: (event: { appWidgetId: number }) => void,
  ): Promise<PluginListenerHandle>;
}

const webFallbackHandle: PluginListenerHandle = {
  remove: async () => {},
};

const webFallback: FinanceWidgetsPluginInterface = {
  syncSnapshot: async () => ({ updatedCount: 0 }),
  syncCloudAuth: async () => {},
  clearSnapshot: async () => {},
  listActiveWidgets: async () => ({ widgets: [], pinSupported: false }),
  updateWidgetConfig: async () => {},
  requestPinWidget: async () => ({ requested: false }),
  consumePendingActions: async () => ({ actions: [] }),
  acknowledgeActions: async () => {},
  addListener: async () => webFallbackHandle,
};

let cachedPlugin: FinanceWidgetsPluginInterface | null = null;

function getPlugin(): FinanceWidgetsPluginInterface {
  if (cachedPlugin) return cachedPlugin;
  if (typeof registerPlugin !== "function") {
    return webFallback;
  }
  cachedPlugin = registerPlugin<FinanceWidgetsPluginInterface>("FinanceWidgets", {
    web: () => Promise.resolve(webFallback),
  });
  return cachedPlugin;
}

export const FinanceWidgets: FinanceWidgetsPluginInterface = {
  syncSnapshot: (options) => getPlugin().syncSnapshot(options),
  syncCloudAuth: (options) => getPlugin().syncCloudAuth(options),
  clearSnapshot: () => getPlugin().clearSnapshot(),
  listActiveWidgets: () => getPlugin().listActiveWidgets(),
  updateWidgetConfig: (options) => getPlugin().updateWidgetConfig(options),
  requestPinWidget: (options) => getPlugin().requestPinWidget(options),
  consumePendingActions: () => getPlugin().consumePendingActions(),
  acknowledgeActions: (options) => getPlugin().acknowledgeActions(options),
  addListener: ((
    eventName: "widgetActionQueued" | "widgetConfigChanged",
    listenerFunc: ((event: { count: number }) => void) | ((event: { appWidgetId: number }) => void),
  ) =>
    getPlugin().addListener(
      eventName as "widgetActionQueued",
      listenerFunc as (event: { count: number }) => void,
    )) as FinanceWidgetsPluginInterface["addListener"],
};

export async function clearAndroidWidgetSnapshotSafe(): Promise<void> {
  try {
    await FinanceWidgets.clearSnapshot();
  } catch {
    // Safe no-op on web or when plugin is unavailable.
  }
}
