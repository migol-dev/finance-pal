import type { AccentColor } from "@/lib/finance/types";
import { fmt } from "@/lib/finance";
import type {
  QuickCapturePreset,
  WidgetDomainSnapshot,
  WidgetThemeStyle,
} from "@/lib/widgets";
import { WIDGET_ACCENT_SWATCHES, type WidgetPreviewSize } from "../widget-catalog";

export interface PreviewPalette {
  isDark: boolean;
  surface: string;
  surfaceSubtle: string;
  onSurface: string;
  onSurfaceMuted: string;
  hairline: string;
  primary: string;
  primaryContainer: string;
  onPrimary: string;
  income: string;
  incomeContainer: string;
  expense: string;
  expenseContainer: string;
  transfer: string;
  transferContainer: string;
  warning: string;
  warningContainer: string;
  danger: string;
  dangerContainer: string;
  surfaceOpacity: number;
}

export interface PreviewBodyProps {
  snapshot: WidgetDomainSnapshot;
  size: WidgetPreviewSize;
  masked: boolean;
  palette: PreviewPalette;
  showQuickActions: boolean;
  showTrendBadges: boolean;
  quickAmounts: [number, number];
  targetGoalIds?: string[];
  targetAccountIds?: string[];
  targetBudgetCategories?: string[];
  presets?: QuickCapturePreset[];
  onToggleMask?: () => void;
}

export function withAlpha(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return hex;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
}

function resolveStyle(
  themeStyle: WidgetThemeStyle,
  snapshot: WidgetDomainSnapshot,
): "light" | "dark" | "material_you" {
  if (themeStyle === "editorial_light") return "light";
  if (themeStyle === "obsidian_dark") return "dark";
  if (themeStyle === "material_you") return "material_you";
  return snapshot.appTheme === "dark" ? "dark" : "light";
}

function resolveAccentPrimary(accentColor: AccentColor, isDark: boolean): string {
  const swatch =
    WIDGET_ACCENT_SWATCHES.find((item) => item.id === accentColor) ?? WIDGET_ACCENT_SWATCHES[0];
  return isDark ? swatch.dark : swatch.light;
}

function materialYouPalette(surfaceOpacity: number): PreviewPalette {
  return {
    isDark: false,
    surface: "#EBF2EE",
    surfaceSubtle: "#DCE7E1",
    onSurface: "#121D18",
    onSurfaceMuted: "#3F4E47",
    hairline: "#BFCFC6",
    primary: "#146B50",
    primaryContainer: withAlpha("#146B50", 0.14),
    onPrimary: "#FFFFFF",
    income: "#1F7A5B",
    incomeContainer: "#E4F4EE",
    expense: "#BA4961",
    expenseContainer: "#F8E5E9",
    transfer: "#2081E2",
    transferContainer: "#E6F1FC",
    warning: "#B87000",
    warningContainer: "#FBF0D9",
    danger: "#BA4961",
    dangerContainer: "#F8E5E9",
    surfaceOpacity,
  };
}

function darkPalette(primary: string, surfaceOpacity: number): PreviewPalette {
  return {
    isDark: true,
    surface: "#141413",
    surfaceSubtle: "#20201E",
    onSurface: "#EDEDEB",
    onSurfaceMuted: "#B0ADA7",
    hairline: "#2A2A28",
    primary,
    primaryContainer: withAlpha(primary, 0.2),
    onPrimary: "#0D0D0C",
    income: "#35D49A",
    incomeContainer: "#143026",
    expense: "#FB7188",
    expenseContainer: "#36181E",
    transfer: "#61A6FA",
    transferContainer: "#16263A",
    warning: "#F5A518",
    warningContainer: "#332611",
    danger: "#FB7188",
    dangerContainer: "#36181E",
    surfaceOpacity,
  };
}

function lightPalette(primary: string, surfaceOpacity: number): PreviewPalette {
  return {
    isDark: false,
    surface: "#FAF8F5",
    surfaceSubtle: "#F2EDE5",
    onSurface: "#1A1A19",
    onSurfaceMuted: "#45423D",
    hairline: "#E3DDD3",
    primary,
    primaryContainer: withAlpha(primary, 0.14),
    onPrimary: "#FFFFFF",
    income: "#1F7A5B",
    incomeContainer: "#E4F4EE",
    expense: "#BA4961",
    expenseContainer: "#F8E5E9",
    transfer: "#2081E2",
    transferContainer: "#E6F1FC",
    warning: "#B87000",
    warningContainer: "#FBF0D9",
    danger: "#BA4961",
    dangerContainer: "#F8E5E9",
    surfaceOpacity,
  };
}

export function resolvePalette(
  themeStyle: WidgetThemeStyle,
  accentColor: AccentColor,
  snapshot: WidgetDomainSnapshot,
  opacityPct: number,
): PreviewPalette {
  const surfaceOpacity = Math.max(0.65, Math.min(1, opacityPct / 100));
  const style = resolveStyle(themeStyle, snapshot);
  if (style === "material_you") return materialYouPalette(surfaceOpacity);
  const isDark = style === "dark";
  const primary = resolveAccentPrimary(accentColor, isDark);
  return isDark ? darkPalette(primary, surfaceOpacity) : lightPalette(primary, surfaceOpacity);
}

export function statusColors(palette: PreviewPalette, tone: string): { fg: string; bg: string } {
  if (tone === "exceeded" || tone === "danger" || tone === "high" || tone === "behind") {
    return { fg: palette.danger, bg: palette.dangerContainer };
  }
  if (tone === "warning" || tone === "moderate") {
    return { fg: palette.warning, bg: palette.warningContainer };
  }
  return { fg: palette.primary, bg: palette.primaryContainer };
}

export function money(cents: number, masked: boolean): string {
  return masked ? "$••••" : fmt(cents / 100);
}

export function compactMoney(cents: number, masked: boolean): string {
  if (masked) return "$••••";
  const amount = cents / 100;
  const abs = Math.abs(amount);
  if (abs >= 1_000_000) return `$${(amount / 1_000_000).toFixed(1)}M`;
  if (abs >= 10_000) return `$${(amount / 1_000).toFixed(1)}k`;
  return fmt(amount);
}

export function pctInt(pct: number): number {
  return Number.isFinite(pct) ? Math.trunc(pct) : 0;
}
