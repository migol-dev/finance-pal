import type {
  QuickCapturePreset,
  WidgetFamilyId,
  WidgetInstanceConfig,
} from "@/lib/widgets";
import type { AccentColor } from "@/lib/finance/types";

export interface WidgetAccentSwatch {
  id: AccentColor;
  label: string;
  light: string;
  dark: string;
}

export const WIDGET_ACCENT_SWATCHES: readonly WidgetAccentSwatch[] = [
  { id: "emerald", label: "Esmeralda", light: "#1F7A5B", dark: "#35D49A" },
  { id: "blue", label: "Azul", light: "#2081E2", dark: "#61A6FA" },
  { id: "amber", label: "Ámbar", light: "#C97A00", dark: "#F5A518" },
  { id: "rose", label: "Rosa", light: "#BA4961", dark: "#FB7188" },
  { id: "violet", label: "Violeta", light: "#6247E6", dark: "#9E88FA" },
] as const;

export const DEFAULT_QUICK_CAPTURE_PRESETS: QuickCapturePreset[] = [
  {
    id: "default_cafe",
    label: "Café",
    type: "expense",
    amount: 65,
    category: "Alimentación",
  },
  {
    id: "default_transporte",
    label: "Transporte",
    type: "expense",
    amount: 20,
    category: "Transporte",
  },
];

export type WidgetPreviewSize = "1x1" | "2x1" | "4x1" | "2x2" | "4x2" | "2x3" | "4x3";

export interface WidgetFamilySpec {
  id: WidgetFamilyId;
  code: string;
  title: string;
  description: string;
  sizes: WidgetPreviewSize[];
  defaultSize: WidgetPreviewSize;
  supportsPrivacyToggle: boolean;
  iconName:
    | "wallet"
    | "plus"
    | "target"
    | "pie_chart"
    | "credit_card"
    | "calendar"
    | "trending_up"
    | "receipt";
}

export const WIDGET_FAMILY_CATALOG: readonly WidgetFamilySpec[] = [
  {
    id: "liquidity_pulse",
    code: "W1",
    title: "Disponible & Patrimonio",
    description:
      "Muestra efectivo y débito sin mezclar inversiones ni deuda MSI. Incluye botón de visibilidad permanente.",
    sizes: ["1x1", "2x1", "4x1", "2x2", "4x2", "2x3", "4x3"],
    defaultSize: "4x2",
    supportsPrivacyToggle: true,
    iconName: "wallet",
  },
  {
    id: "quick_capture",
    code: "W2",
    title: "Registro Rápido 1-Toque",
    description:
      "Abre captura flotante instantánea o dispara tus plantillas favoritas en 1 solo toque.",
    sizes: ["1x1", "2x1", "4x1", "2x2", "4x2", "2x3", "4x3"],
    defaultSize: "4x2",
    supportsPrivacyToggle: false,
    iconName: "plus",
  },
  {
    id: "goal_spotlight",
    code: "W3",
    title: "Metas de Ahorro",
    description:
      "Seguimiento de una meta o varias, estado de ritmo y chips rápidos de abono (+$200 / +$500).",
    sizes: ["1x1", "2x1", "4x1", "2x2", "4x2", "2x3", "4x3"],
    defaultSize: "4x2",
    supportsPrivacyToggle: true,
    iconName: "target",
  },
  {
    id: "budgets_radar",
    code: "W4",
    title: "Presupuestos del Mes",
    description:
      "Prorrateo exacto MSI 1/N y semáforos accesibles con etiqueta textual y proyección.",
    sizes: ["1x1", "2x1", "4x1", "2x2", "4x2", "2x3", "4x3"],
    defaultSize: "4x2",
    supportsPrivacyToggle: true,
    iconName: "pie_chart",
  },
  {
    id: "credit_radar",
    code: "W5",
    title: "Tarjetas & Corte Totalero",
    description:
      "Pago para no generar intereses, días al vencimiento y barra de uso saludable.",
    sizes: ["1x1", "2x1", "4x1", "2x2", "4x2", "2x3", "4x3"],
    defaultSize: "4x2",
    supportsPrivacyToggle: true,
    iconName: "credit_card",
  },
  {
    id: "upcoming_bills",
    code: "W6",
    title: "Próximos Pagos & Fijos",
    description:
      "Agenda de 14 días con conceptos fijos y cortes de tarjeta. Marca pagado en 1 toque.",
    sizes: ["1x1", "2x1", "4x1", "2x2", "4x2", "2x3", "4x3"],
    defaultSize: "4x2",
    supportsPrivacyToggle: true,
    iconName: "calendar",
  },
  {
    id: "investments_gat",
    code: "W7",
    title: "Inversiones & Cajitas GAT",
    description:
      "Saldo separado de tus metas con ganancia diaria/mensual estimada y abono sugerido.",
    sizes: ["1x1", "2x1", "4x1", "2x2", "4x2", "2x3", "4x3"],
    defaultSize: "4x2",
    supportsPrivacyToggle: true,
    iconName: "trending_up",
  },
  {
    id: "daily_ledger",
    code: "W8",
    title: "Pulso Diario & Bitácora",
    description:
      "Cuánto llevas gastado hoy vs tu margen diario o historial reciente desplazable.",
    sizes: ["1x1", "2x1", "4x1", "2x2", "4x2", "2x3", "4x3"],
    defaultSize: "4x3",
    supportsPrivacyToggle: true,
    iconName: "receipt",
  },
] as const;

export const WIDGET_SIZE_DIMENSIONS: Record<WidgetPreviewSize, { widthDp: number; heightDp: number; label: string }> = {
  "1x1": { widthDp: 84, heightDp: 84, label: "1×1" },
  "2x1": { widthDp: 184, heightDp: 84, label: "2×1" },
  "4x1": { widthDp: 344, heightDp: 84, label: "4×1" },
  "2x2": { widthDp: 184, heightDp: 176, label: "2×2" },
  "4x2": { widthDp: 344, heightDp: 176, label: "4×2" },
  "2x3": { widthDp: 184, heightDp: 256, label: "2×3" },
  "4x3": { widthDp: 344, heightDp: 256, label: "4×3" },
};

export function findWidgetFamilySpec(family: WidgetFamilyId): WidgetFamilySpec {
  return WIDGET_FAMILY_CATALOG.find((item) => item.id === family) ?? WIDGET_FAMILY_CATALOG[0];
}

export function createDefaultWidgetConfig(
  family: WidgetFamilyId,
  appWidgetId = -1,
): WidgetInstanceConfig {
  const spec = findWidgetFamilySpec(family);
  const dims = WIDGET_SIZE_DIMENSIONS[spec.defaultSize];
  return {
    appWidgetId,
    family,
    widthDp: dims.widthDp,
    heightDp: dims.heightDp,
    themeStyle: "follow_app",
    accentColor: "emerald",
    backgroundOpacityPct: 100,
    privacyLevel: "visible",
    isMasked: false,
    showQuickActions: true,
    showTrendBadges: true,
    quickAmounts: [200, 500],
    updatedAt: new Date().toISOString(),
  };
}

export function inferPreviewSize(widthDp: number, heightDp: number): WidgetPreviewSize {
  if (widthDp < 130 && heightDp < 120) return "1x1";
  if (heightDp < 120) return widthDp >= 260 ? "4x1" : "2x1";
  if (heightDp >= 220) return widthDp >= 260 ? "4x3" : "2x3";
  return widthDp >= 260 ? "4x2" : "2x2";
}
