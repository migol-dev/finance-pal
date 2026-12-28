import { registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import type {
  PendingWidgetAction,
  WidgetDomainSnapshot,
  WidgetFamilyId,
  WidgetInstanceConfig,
} from "@/lib/widgets";

export interface FinanceWidgetsPluginInterface {
  syncSnapshot(options: { snapshot: WidgetDomainSnapshot }): Promise<{ updatedCount: number }>;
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
  clearSnapshot: async () => {},
  listActiveWidgets: async () => ({ widgets: [], pinSupported: false }),
  updateWidgetConfig: async () => {},
  requestPinWidget: async () => ({ requested: false }),
  consumePendingActions: async () => ({ actions: [] }),
  acknowledgeActions: async () => {},
  addListener: async () => webFallbackHandle,
};

export const FinanceWidgets = registerPlugin<FinanceWidgetsPluginInterface>("FinanceWidgets", {
  web: () => Promise.resolve(webFallback),
});

export async function clearAndroidWidgetSnapshotSafe(): Promise<void> {
  try {
    await FinanceWidgets.clearSnapshot();
  } catch {
    // Safe no-op on web or when plugin is unavailable.
  }
}
