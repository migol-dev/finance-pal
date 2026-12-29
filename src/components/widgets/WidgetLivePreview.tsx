import type { ReactNode } from "react";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Calendar,
  Check,
  CreditCard,
  Eye,
  EyeOff,
  PieChart,
  Plus,
  Receipt,
  Target,
  TrendingUp,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { AccentColor } from "@/lib/finance/types";
import { fmt, fromCents } from "@/lib/finance";
import type {
  QuickCapturePreset,
  WidgetDomainSnapshot,
  WidgetFamilyId,
  WidgetSnapshotGoal,
  WidgetSnapshotRecentTx,
  WidgetSnapshotUpcomingBill,
  WidgetThemeStyle,
} from "@/lib/widgets";
import { cn } from "@/lib/utils";
import {
  DEFAULT_QUICK_CAPTURE_PRESETS,
  WIDGET_ACCENT_SWATCHES,
  type WidgetPreviewSize,
} from "./widget-catalog";

export interface WidgetLivePreviewProps {
  family: WidgetFamilyId;
  size: WidgetPreviewSize;
  themeStyle: WidgetThemeStyle;
  opacityPct: number;
  isMasked: boolean;
  snapshot: WidgetDomainSnapshot;
  onToggleMask?: () => void;
  accentColor?: AccentColor;
  showQuickActions?: boolean;
  showTrendBadges?: boolean;
  presets?: QuickCapturePreset[];
  quickAmounts?: [number, number];
  targetGoalIds?: string[];
  targetAccountIds?: string[];
  targetBudgetCategories?: string[];
}

interface PreviewPalette {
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

interface BodyProps {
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

function withAlpha(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return hex;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
}

function resolvePalette(
  themeStyle: WidgetThemeStyle,
  accentColor: AccentColor,
  snapshot: WidgetDomainSnapshot,
  opacityPct: number,
): PreviewPalette {
  const surfaceOpacity = Math.max(0.65, Math.min(1, opacityPct / 100));
  const style =
    themeStyle === "editorial_light"
      ? "light"
      : themeStyle === "obsidian_dark"
        ? "dark"
        : themeStyle === "material_you"
          ? "material_you"
          : snapshot.appTheme === "dark"
            ? "dark"
            : "light";

  if (style === "material_you") {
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

  const isDark = style === "dark";
  const swatch =
    WIDGET_ACCENT_SWATCHES.find((item) => item.id === accentColor) ?? WIDGET_ACCENT_SWATCHES[0];
  const primary = isDark ? swatch.dark : swatch.light;

  if (isDark) {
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

function statusColors(palette: PreviewPalette, tone: string): { fg: string; bg: string } {
  if (tone === "exceeded" || tone === "danger" || tone === "high" || tone === "behind") {
    return { fg: palette.danger, bg: palette.dangerContainer };
  }
  if (tone === "warning" || tone === "moderate") {
    return { fg: palette.warning, bg: palette.warningContainer };
  }
  return { fg: palette.primary, bg: palette.primaryContainer };
}

function money(cents: number, masked: boolean): string {
  return masked ? "$••••" : fmt(fromCents(cents));
}

function compactMoney(cents: number, masked: boolean): string {
  if (masked) return "$••••";
  const amount = cents / 100;
  const abs = Math.abs(amount);
  if (abs >= 1_000_000) return `$${(amount / 1_000_000).toFixed(1)}M`;
  if (abs >= 10_000) return `$${(amount / 1_000).toFixed(1)}k`;
  return fmt(amount);
}

function pctInt(pct: number): number {
  return Number.isFinite(pct) ? Math.trunc(pct) : 0;
}

const SIZE_BOX: Record<WidgetPreviewSize, string> = {
  "1x1": "w-[104px] h-[104px]",
  "2x1": "w-[220px] h-[88px]",
  "4x1": "w-full max-w-[380px] h-[88px]",
  "2x2": "w-[220px] h-[176px]",
  "4x2": "w-full max-w-[380px] h-[176px]",
  "2x3": "w-[220px] h-[256px]",
  "4x3": "w-full max-w-[380px] h-[256px]",
};

function surfacePadding(size: WidgetPreviewSize): number {
  if (size === "1x1" || size === "2x1") return 8;
  if (size === "4x1") return 10;
  return 12;
}

function PreviewSurface({
  size,
  palette,
  padding,
  backgroundColor,
  applyOpacity = true,
  children,
}: {
  size: WidgetPreviewSize;
  palette: PreviewPalette;
  padding?: number;
  backgroundColor?: string;
  applyOpacity?: boolean;
  children: ReactNode;
}) {
  const bg = backgroundColor ?? palette.surface;
  return (
    <div
      className={cn(
        "rounded-[24px] border flex flex-col overflow-hidden transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
        SIZE_BOX[size],
      )}
      style={{
        backgroundColor: applyOpacity ? withAlpha(bg, palette.surfaceOpacity) : bg,
        borderColor: palette.hairline,
      }}
    >
      <div
        className="flex flex-col flex-1 min-h-0 min-w-0"
        style={{ padding: padding ?? surfacePadding(size) }}
      >
        {children}
      </div>
    </div>
  );
}

function PrivacyButton({
  masked,
  palette,
  onToggleMask,
}: {
  masked: boolean;
  palette: PreviewPalette;
  onToggleMask?: () => void;
}) {
  if (!onToggleMask) return null;
  const label = masked ? "Mostrar cifras en vista previa" : "Ocultar cifras en vista previa";
  return (
    <button
      type="button"
      onClick={onToggleMask}
      aria-label={label}
      title={label}
      className="size-7 shrink-0 rounded-lg border border-border-subtle bg-surface-subtle inline-flex items-center justify-center transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      style={{
        backgroundColor: palette.surfaceSubtle,
        borderColor: palette.hairline,
        color: palette.onSurfaceMuted,
      }}
    >
      {masked ? (
        <EyeOff className="size-4" strokeWidth={1.75} aria-hidden="true" />
      ) : (
        <Eye className="size-4" strokeWidth={1.75} aria-hidden="true" />
      )}
    </button>
  );
}

function Pill({
  text,
  palette,
  tone = "ok",
  className,
}: {
  text: string;
  palette: PreviewPalette;
  tone?: string;
  className?: string;
}) {
  const { fg, bg } = statusColors(palette, tone);
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full px-2 py-[3px] text-[10px] font-bold leading-none whitespace-nowrap",
        className,
      )}
      style={{ color: fg, backgroundColor: bg }}
    >
      {text}
    </span>
  );
}

function ProgressBar({
  pct,
  palette,
  tone = "ok",
  height = 6,
}: {
  pct: number;
  palette: PreviewPalette;
  tone?: string;
  height?: number;
}) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(pct) ? pct : 0));
  const { fg } = statusColors(palette, tone);
  return (
    <div
      className="w-full rounded-full overflow-hidden shrink-0"
      style={{ height, backgroundColor: palette.surfaceSubtle }}
    >
      <div
        className="h-full rounded-full transition-[width] duration-500 ease-out motion-reduce:transition-none"
        style={{ width: `${clamped}%`, backgroundColor: fg }}
      />
    </div>
  );
}

function HDivider({ palette, className }: { palette: PreviewPalette; className?: string }) {
  return (
    <div
      className={cn("w-full h-px shrink-0", className)}
      style={{ backgroundColor: palette.hairline }}
    />
  );
}

function VDivider({ palette }: { palette: PreviewPalette }) {
  return (
    <div
      className="w-px shrink-0 self-stretch my-1 mx-2.5"
      style={{ backgroundColor: palette.hairline }}
    />
  );
}

function HeaderRow({
  title,
  palette,
  trailing,
  className,
}: {
  title: string;
  palette: PreviewPalette;
  trailing?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-1.5 w-full min-w-0 shrink-0", className)}>
      <span
        className="text-[11px] font-bold leading-none truncate flex-1 min-w-0"
        style={{ color: palette.onSurfaceMuted }}
      >
        {title}
      </span>
      {trailing}
    </div>
  );
}

function ActionButton({
  text,
  icon: Icon,
  palette,
  filled = true,
  bgColor,
  fgColor,
  fullWidth = false,
}: {
  text: string;
  icon?: LucideIcon;
  palette: PreviewPalette;
  filled?: boolean;
  bgColor?: string;
  fgColor?: string;
  fullWidth?: boolean;
}) {
  const bg = bgColor ?? (filled ? palette.primary : palette.surfaceSubtle);
  const fg = fgColor ?? (filled ? palette.onPrimary : palette.onSurface);
  return (
    <div
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-[12px] px-2.5 py-2 text-[11px] font-bold leading-none select-none",
        fullWidth && "w-full",
      )}
      style={{ backgroundColor: bg, color: fg }}
    >
      {Icon ? <Icon className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" /> : null}
      <span className="truncate">{text}</span>
    </div>
  );
}

function CompactIconButton({
  icon: Icon,
  fg,
  bg,
  size = 28,
}: {
  icon: LucideIcon;
  fg: string;
  bg: string;
  size?: number;
}) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-[10px]"
      style={{ width: size, height: size, color: fg, backgroundColor: bg }}
    >
      <Icon className="size-4" strokeWidth={1.75} aria-hidden="true" />
    </span>
  );
}

function IconActionTile({
  label,
  subtitle,
  icon: Icon,
  fg,
  bg,
  horizontal = false,
  compact = false,
  className,
}: {
  label: string;
  subtitle?: string;
  icon: LucideIcon;
  fg: string;
  bg: string;
  horizontal?: boolean;
  compact?: boolean;
  className?: string;
}) {
  const radius = compact ? 11 : 14;
  const px = compact ? 4 : 10;
  const py = compact ? 5 : 8;
  const iconSize = compact ? 14 : 16;
  const labelSize = compact ? "text-[9px]" : "text-[11px]";
  const subtitleSize = compact ? "text-[8px]" : "text-[9px]";

  if (horizontal) {
    return (
      <div
        className={cn(
          "flex flex-row items-center justify-center min-w-0 max-w-full overflow-hidden",
          className,
        )}
        style={{ backgroundColor: bg, color: fg, padding: `${py}px ${px}px`, borderRadius: radius }}
      >
        <Icon
          className="shrink-0"
          style={{ width: iconSize - 1, height: iconSize - 1 }}
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <div className="ml-1.5 min-w-0 flex flex-col">
          <span className={cn("font-bold leading-tight truncate", labelSize)}>{label}</span>
          {subtitle ? (
            <span className={cn("font-medium leading-tight truncate", subtitleSize)}>
              {subtitle}
            </span>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center min-w-0 max-w-full overflow-hidden",
        className,
      )}
      style={{ backgroundColor: bg, color: fg, padding: `${py}px ${px}px`, borderRadius: radius }}
    >
      <Icon
        className="shrink-0"
        style={{ width: iconSize, height: iconSize }}
        strokeWidth={1.75}
        aria-hidden="true"
      />
      <span className={cn("font-bold leading-tight truncate max-w-full", compact ? "mt-0.5" : "mt-[3px]", labelSize)}>
        {label}
      </span>
      {subtitle ? (
        <span className={cn("font-medium leading-tight truncate max-w-full mt-0.5", subtitleSize)}>
          {subtitle}
        </span>
      ) : null}
    </div>
  );
}

function EmptyState({
  title,
  subtitle,
  palette,
  size,
}: {
  title: string;
  subtitle: string;
  palette: PreviewPalette;
  size: WidgetPreviewSize;
}) {
  return (
    <PreviewSurface size={size} palette={palette} padding={14}>
      <div className="flex flex-col justify-center h-full min-w-0">
        <span className="text-[13px] font-bold truncate" style={{ color: palette.onSurface }}>
          {title}
        </span>
        <span
          className="mt-1 text-[11px] leading-snug line-clamp-2"
          style={{ color: palette.onSurfaceMuted }}
        >
          {subtitle}
        </span>
      </div>
    </PreviewSurface>
  );
}

function PillarRow({
  label,
  value,
  icon: Icon,
  palette,
}: {
  label: string;
  value: string;
  icon: LucideIcon;
  palette: PreviewPalette;
}) {
  return (
    <div className="flex items-center gap-1.5 w-full min-w-0">
      <Icon className="size-[13px] shrink-0" style={{ color: palette.onSurfaceMuted }} strokeWidth={1.75} aria-hidden="true" />
      <div className="flex flex-col min-w-0 flex-1">
        <span className="text-[9px] leading-tight truncate" style={{ color: palette.onSurfaceMuted }}>
          {label}
        </span>
        <span className="text-[12px] font-bold leading-tight truncate" style={{ color: palette.onSurface }}>
          {value}
        </span>
      </div>
    </div>
  );
}

function PillarInlineRow({
  label,
  value,
  icon: Icon,
  palette,
}: {
  label: string;
  value: string;
  icon: LucideIcon;
  palette: PreviewPalette;
}) {
  return (
    <div className="flex items-center gap-1.5 w-full min-w-0">
      <Icon className="size-[13px] shrink-0" style={{ color: palette.onSurfaceMuted }} strokeWidth={1.75} aria-hidden="true" />
      <span className="text-[10px] flex-1 min-w-0 truncate" style={{ color: palette.onSurfaceMuted }}>
        {label}
      </span>
      <span className="ml-1 text-[12px] font-bold shrink-0" style={{ color: palette.onSurface }}>
        {value}
      </span>
    </div>
  );
}

function LiquidityPulsePreview({
  snapshot,
  size,
  masked,
  palette,
  showQuickActions,
  showTrendBadges,
  onToggleMask,
}: BodyProps) {
  const hero = snapshot.hero;
  const heroText = money(hero.availableMoneyCents, masked);
  const trendTone = hero.trendDirection === "down" ? "danger" : "ok";
  const trendLabel = `${hero.trendPct}%`;
  const privacy = (
    <PrivacyButton masked={masked} palette={palette} onToggleMask={onToggleMask} />
  );

  if (size === "1x1") {
    return (
      <PreviewSurface size={size} palette={palette}>
        <div className="flex flex-col items-center justify-center h-full gap-0.5 min-w-0">
          <Wallet className="size-[18px] shrink-0" style={{ color: palette.primary }} strokeWidth={1.75} aria-hidden="true" />
          <span className="text-[13px] font-bold leading-none max-w-full truncate" style={{ color: palette.onSurface }}>
            {heroText}
          </span>
        </div>
      </PreviewSurface>
    );
  }

  if (size === "2x1") {
    return (
      <PreviewSurface size={size} palette={palette}>
        <HeaderRow title="Disponible" palette={palette} trailing={privacy} />
        <div className="mt-0.5 flex items-center w-full min-w-0">
          <span className="text-[18px] font-bold leading-none flex-1 min-w-0 truncate" style={{ color: palette.onSurface }}>
            {heroText}
          </span>
          {showTrendBadges ? (
            <Pill text={trendLabel} palette={palette} tone={trendTone} className="ml-1" />
          ) : null}
        </div>
      </PreviewSurface>
    );
  }

  if (size === "4x1") {
    return (
      <PreviewSurface size={size} palette={palette}>
        <div className="flex items-center gap-2 w-full h-full min-w-0">
          <div className="flex flex-col min-w-0 flex-1">
            <span className="text-[10px] font-medium leading-none truncate" style={{ color: palette.onSurfaceMuted }}>
              Disponible para usar
            </span>
            <div className="mt-1 flex items-center w-full min-w-0">
              <span className="text-[20px] font-bold leading-none flex-1 min-w-0 truncate" style={{ color: palette.onSurface }}>
                {heroText}
              </span>
              {showTrendBadges ? (
                <Pill text={trendLabel} palette={palette} tone={trendTone} className="ml-1" />
              ) : null}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {privacy}
            {showQuickActions ? (
              <CompactIconButton icon={Plus} fg={palette.onPrimary} bg={palette.primary} size={28} />
            ) : null}
          </div>
        </div>
      </PreviewSurface>
    );
  }

  if (size === "2x2") {
    return (
      <PreviewSurface size={size} palette={palette}>
        <HeaderRow title="Disponible" palette={palette} trailing={privacy} />
        <span className="mt-0.5 text-[22px] font-bold leading-none truncate" style={{ color: palette.onSurface }}>
          {heroText}
        </span>
        <div className="mt-1">
          {showTrendBadges ? (
            <Pill text={`${trendLabel} este mes`} palette={palette} tone={trendTone} />
          ) : null}
        </div>
        <div className="mt-auto">
          <HDivider palette={palette} />
          <span className="mt-1.5 block text-[10px] leading-none truncate" style={{ color: palette.onSurfaceMuted }}>
            Efec. {compactMoney(hero.cashCents, masked)} · Déb. {compactMoney(hero.debitBankCents, masked)}
          </span>
        </div>
      </PreviewSurface>
    );
  }

  if (size === "2x3") {
    return (
      <PreviewSurface size={size} palette={palette}>
        <HeaderRow title="Disponible" palette={palette} trailing={privacy} />
        <span className="mt-1 text-[24px] font-bold leading-none truncate" style={{ color: palette.onSurface }}>
          {heroText}
        </span>
        <div className="mt-1.5">
          <HDivider palette={palette} />
        </div>
        <div className="mt-2 flex flex-col gap-[7px]">
          <PillarInlineRow label="Inversiones" value={compactMoney(hero.investmentsTotalCents, masked)} icon={TrendingUp} palette={palette} />
          <PillarInlineRow label="En metas" value={compactMoney(hero.goalsSavedCents, masked)} icon={Target} palette={palette} />
          <PillarInlineRow label="Corte TDC" value={compactMoney(hero.creditDueThisCycleCents, masked)} icon={CreditCard} palette={palette} />
        </div>
        {showQuickActions ? (
          <div className="mt-auto pt-2">
            <ActionButton text="+ Registrar" palette={palette} fullWidth />
          </div>
        ) : null}
      </PreviewSurface>
    );
  }

  // 4x2 and 4x3
  const net = hero.monthlyNetFlowCents;
  const netPct = hero.availableMoneyCents > 0 ? (Math.abs(net) / hero.availableMoneyCents) * 100 : 0;
  const netTone = net < 0 ? "danger" : "ok";
  const netText = `${net >= 0 ? "+" : "-"}${compactMoney(Math.abs(net), masked)}`;

  return (
    <PreviewSurface size={size} palette={palette}>
      <div className="flex items-center w-full min-w-0">
        <div className="flex flex-col min-w-0 flex-1">
          <HeaderRow title="Disponible para usar" palette={palette} trailing={privacy} />
          <span className="mt-1 text-[24px] font-bold leading-none truncate" style={{ color: palette.onSurface }}>
            {heroText}
          </span>
          <div className="mt-1">
            {showTrendBadges ? (
              <Pill text={`${trendLabel} este mes`} palette={palette} tone={trendTone} />
            ) : null}
          </div>
          {showQuickActions ? (
            <div className="mt-2">
              <ActionButton text="+ Registrar" palette={palette} />
            </div>
          ) : null}
        </div>
        <VDivider palette={palette} />
        <div className="flex flex-col gap-2.5 min-w-0 flex-1">
          <PillarRow label="Inversiones" value={compactMoney(hero.investmentsTotalCents, masked)} icon={TrendingUp} palette={palette} />
          <PillarRow label="En metas" value={compactMoney(hero.goalsSavedCents, masked)} icon={Target} palette={palette} />
          <PillarRow label="Corte TDC" value={compactMoney(hero.creditDueThisCycleCents, masked)} icon={CreditCard} palette={palette} />
        </div>
      </div>
      {size === "4x3" ? (
        <>
          <div className="mt-2">
            <HDivider palette={palette} />
          </div>
          <div className="mt-2 flex items-start gap-3 w-full min-w-0">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1 min-w-0">
                <Wallet className="size-3 shrink-0" style={{ color: palette.onSurfaceMuted }} strokeWidth={1.75} aria-hidden="true" />
                <span className="text-[9px] font-medium truncate" style={{ color: palette.onSurfaceMuted }}>
                  Efectivo / Débito
                </span>
              </div>
              <span className="mt-0.5 block text-[12px] font-bold leading-none truncate" style={{ color: palette.onSurface }}>
                {compactMoney(hero.cashCents, masked)} · {compactMoney(hero.debitBankCents, masked)}
              </span>
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1 min-w-0">
                <TrendingUp className="size-3 shrink-0" style={{ color: palette.onSurfaceMuted }} strokeWidth={1.75} aria-hidden="true" />
                <span className="text-[9px] font-medium truncate" style={{ color: palette.onSurfaceMuted }}>
                  Flujo neto mensual
                </span>
              </div>
              <span className="mt-0.5 block text-[12px] font-bold leading-none truncate" style={{ color: palette.onSurface }}>
                {netText}
              </span>
              <div className="mt-1">
                <ProgressBar pct={netPct} palette={palette} tone={netTone} height={5} />
              </div>
            </div>
          </div>
        </>
      ) : null}
    </PreviewSurface>
  );
}

function presetAmountCents(preset: QuickCapturePreset): number {
  return Math.max(1, Math.round((preset.amount ?? 0) * 100));
}

function effectivePresets(presets?: QuickCapturePreset[]): QuickCapturePreset[] {
  const configured = presets?.filter((preset) => preset.label.trim().length > 0);
  return configured && configured.length > 0 ? configured : DEFAULT_QUICK_CAPTURE_PRESETS;
}

function QuickPresetTile({
  preset,
  palette,
  horizontal,
  className,
}: {
  preset: QuickCapturePreset;
  palette: PreviewPalette;
  horizontal: boolean;
  className?: string;
}) {
  const type = preset.type || "expense";
  const icon = type === "income" ? ArrowUpRight : type === "transfer" ? ArrowLeftRight : ArrowDownLeft;
  const fg = type === "income" ? palette.income : type === "transfer" ? palette.transfer : palette.expense;
  const bg =
    type === "income"
      ? palette.incomeContainer
      : type === "transfer"
        ? palette.transferContainer
        : palette.expenseContainer;
  return (
    <IconActionTile
      label={preset.label}
      subtitle={compactMoney(presetAmountCents(preset), false)}
      icon={icon}
      fg={fg}
      bg={bg}
      horizontal={horizontal}
      className={className}
    />
  );
}

function QuickBento2Plus1({ palette }: { palette: PreviewPalette }) {
  return (
    <div className="flex flex-col w-full min-w-0">
      <div className="flex w-full gap-1.5 min-w-0">
        <IconActionTile
          label="Gasto"
          icon={ArrowDownLeft}
          fg={palette.expense}
          bg={palette.expenseContainer}
          className="flex-1"
        />
        <IconActionTile
          label="Ingreso"
          icon={ArrowUpRight}
          fg={palette.income}
          bg={palette.incomeContainer}
          className="flex-1"
        />
      </div>
      <IconActionTile
        label="Traspaso"
        subtitle="Entre cuentas"
        icon={ArrowLeftRight}
        fg={palette.transfer}
        bg={palette.transferContainer}
        horizontal
        className="mt-1.5 w-full"
      />
    </div>
  );
}

function QuickCapturePreview({ size, palette, presets }: BodyProps) {
  if (size === "1x1") {
    return (
      <PreviewSurface size={size} palette={palette} backgroundColor={palette.primary} applyOpacity={false}>
        <div className="flex flex-col items-center justify-center h-full min-w-0" style={{ color: palette.onPrimary }}>
          <Plus className="size-[22px] shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span className="mt-0.5 text-[11px] font-bold leading-none">Nuevo</span>
        </div>
      </PreviewSurface>
    );
  }

  if (size === "2x1") {
    return (
      <PreviewSurface size={size} palette={palette}>
        <div className="flex items-center gap-1 w-full h-full min-w-0">
          <IconActionTile
            label="Gasto"
            icon={ArrowDownLeft}
            fg={palette.expense}
            bg={palette.expenseContainer}
            compact
            className="flex-1 h-full"
          />
          <IconActionTile
            label="Ingreso"
            icon={ArrowUpRight}
            fg={palette.income}
            bg={palette.incomeContainer}
            compact
            className="flex-1 h-full"
          />
          <IconActionTile
            label="Trasp."
            icon={ArrowLeftRight}
            fg={palette.transfer}
            bg={palette.transferContainer}
            compact
            className="flex-1 h-full"
          />
        </div>
      </PreviewSurface>
    );
  }

  if (size === "4x1") {
    return (
      <PreviewSurface size={size} palette={palette}>
        <div className="flex items-center gap-1.5 w-full h-full min-w-0">
          <IconActionTile
            label="Gasto"
            icon={ArrowDownLeft}
            fg={palette.expense}
            bg={palette.expenseContainer}
            horizontal
            className="flex-1"
          />
          <IconActionTile
            label="Ingreso"
            icon={ArrowUpRight}
            fg={palette.income}
            bg={palette.incomeContainer}
            horizontal
            className="flex-1"
          />
          <IconActionTile
            label="Traspaso"
            icon={ArrowLeftRight}
            fg={palette.transfer}
            bg={palette.transferContainer}
            horizontal
            className="flex-1"
          />
        </div>
      </PreviewSurface>
    );
  }

  if (size === "2x2") {
    return (
      <PreviewSurface size={size} palette={palette}>
        <span className="text-[11px] font-bold leading-none" style={{ color: palette.onSurfaceMuted }}>
          Registro rápido
        </span>
        <div className="mt-1.5 flex-1 min-h-0">
          <QuickBento2Plus1 palette={palette} />
        </div>
      </PreviewSurface>
    );
  }

  if (size === "4x2") {
    const list = effectivePresets(presets).slice(0, 2);
    return (
      <PreviewSurface size={size} palette={palette}>
        <div className="flex items-center w-full h-full min-w-0">
          <div className="flex flex-col min-w-0 flex-1">
            <QuickBento2Plus1 palette={palette} />
          </div>
          <VDivider palette={palette} />
          <div className="flex flex-col min-w-0 flex-1">
            <span className="text-[11px] font-bold leading-none" style={{ color: palette.onSurfaceMuted }}>
              1-Toque
            </span>
            <div className="mt-1.5 flex flex-col gap-1.5">
              {list.map((preset) => (
                <QuickPresetTile key={preset.id} preset={preset} palette={palette} horizontal className="w-full" />
              ))}
            </div>
          </div>
        </div>
      </PreviewSurface>
    );
  }

  if (size === "2x3") {
    const list = effectivePresets(presets).slice(0, 2);
    return (
      <PreviewSurface size={size} palette={palette}>
        <QuickBento2Plus1 palette={palette} />
        <div className="mt-2">
          <HDivider palette={palette} />
        </div>
        <div className="mt-2 flex flex-col gap-1.5">
          {list.map((preset) => (
            <QuickPresetTile key={preset.id} preset={preset} palette={palette} horizontal className="w-full" />
          ))}
        </div>
      </PreviewSurface>
    );
  }

  // 4x3
  const list = effectivePresets(presets).slice(0, 4);
  return (
    <PreviewSurface size={size} palette={palette}>
      <div className="flex items-center gap-1.5 w-full min-w-0">
        <IconActionTile label="Gasto" icon={ArrowDownLeft} fg={palette.expense} bg={palette.expenseContainer} horizontal className="flex-1" />
        <IconActionTile label="Ingreso" icon={ArrowUpRight} fg={palette.income} bg={palette.incomeContainer} horizontal className="flex-1" />
        <IconActionTile label="Traspaso" icon={ArrowLeftRight} fg={palette.transfer} bg={palette.transferContainer} horizontal className="flex-1" />
      </div>
      <div className="mt-2">
        <HDivider palette={palette} />
      </div>
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        {list.map((preset) => (
          <QuickPresetTile key={preset.id} preset={preset} palette={palette} horizontal={false} className="w-full" />
        ))}
      </div>
    </PreviewSurface>
  );
}

function paceLabel(status: WidgetSnapshotGoal["paceStatus"]): string {
  if (status === "ahead") return "Adelantado";
  if (status === "behind") return "Atrasado";
  if (status === "done") return "Completada";
  return "En ritmo";
}

function GoalPrimaryColumn({
  primary,
  palette,
  masked,
  showTrendBadges,
  onToggleMask,
}: {
  primary: WidgetSnapshotGoal;
  palette: PreviewPalette;
  masked: boolean;
  showTrendBadges: boolean;
  onToggleMask?: () => void;
}) {
  const pctLabel = `${pctInt(primary.pct)}%`;
  const savedText = compactMoney(primary.savedCents, masked);
  const targetText = compactMoney(primary.targetCents, masked);
  return (
    <div className="flex flex-col min-w-0 flex-1">
      <HeaderRow
        title={primary.name}
        palette={palette}
        trailing={<PrivacyButton masked={masked} palette={palette} onToggleMask={onToggleMask} />}
      />
      <span className="mt-1 text-[23px] font-bold leading-none truncate" style={{ color: palette.onSurface }}>
        {savedText}
      </span>
      <div className="mt-1">
        <ProgressBar pct={primary.pct} palette={palette} tone={primary.paceStatus} height={7} />
      </div>
      <span className="mt-1 text-[9px] leading-none truncate" style={{ color: palette.onSurfaceMuted }}>
        Meta {targetText} · {pctLabel}
      </span>
      {showTrendBadges ? (
        <div className="mt-1.5">
          <Pill text={`${paceLabel(primary.paceStatus)} · ${pctLabel}`} palette={palette} tone={primary.paceStatus} />
        </div>
      ) : null}
    </div>
  );
}

function GoalSplitContent({
  primary,
  palette,
  masked,
  showQuickActions,
  showTrendBadges,
  quickAmounts,
  onToggleMask,
}: {
  primary: WidgetSnapshotGoal;
  palette: PreviewPalette;
  masked: boolean;
  showQuickActions: boolean;
  showTrendBadges: boolean;
  quickAmounts: [number, number];
  onToggleMask?: () => void;
}) {
  const q1 = quickAmounts[0] ?? 200;
  const q2 = quickAmounts[1] ?? 500;
  if (!showQuickActions) {
    return (
      <div className="flex w-full min-w-0">
        <GoalPrimaryColumn
          primary={primary}
          palette={palette}
          masked={masked}
          showTrendBadges={showTrendBadges}
          onToggleMask={onToggleMask}
        />
      </div>
    );
  }
  return (
    <div className="flex items-center w-full min-w-0">
      <GoalPrimaryColumn
        primary={primary}
        palette={palette}
        masked={masked}
        showTrendBadges={showTrendBadges}
        onToggleMask={onToggleMask}
      />
      <VDivider palette={palette} />
      <div className="flex flex-col gap-1.5 w-[108px] shrink-0">
        <ActionButton text={`+ $${q1}`} palette={palette} filled={false} fullWidth />
        <ActionButton text={`+ $${q2}`} palette={palette} filled={false} fullWidth />
        <ActionButton text="Otro…" palette={palette} filled fullWidth />
      </div>
    </div>
  );
}

function GoalSpotlightPreview({
  snapshot,
  size,
  masked,
  palette,
  showQuickActions,
  showTrendBadges,
  quickAmounts,
  targetGoalIds,
  onToggleMask,
}: BodyProps) {
  const allGoals = snapshot.goals;
  if (allGoals.length === 0) {
    return (
      <EmptyState
        title="Metas de Ahorro"
        subtitle="Crea una meta en la app para seguir su avance"
        palette={palette}
        size={size}
      />
    );
  }
  const targetId = targetGoalIds?.[0];
  const primary = allGoals.find((goal) => goal.id === targetId) ?? allGoals[0];
  const pctLabel = `${pctInt(primary.pct)}%`;
  const savedText = compactMoney(primary.savedCents, masked);
  const targetText = compactMoney(primary.targetCents, masked);

  if (size === "1x1") {
    return (
      <PreviewSurface size={size} palette={palette}>
        <div className="flex flex-col items-center justify-center h-full min-w-0">
          <Target className="size-4 shrink-0" style={{ color: palette.primary }} strokeWidth={1.75} aria-hidden="true" />
          <span className="mt-0.5 text-[8px] font-bold leading-none max-w-full truncate" style={{ color: palette.onSurfaceMuted }}>
            {primary.name}
          </span>
          <span className="text-[13px] font-bold leading-tight" style={{ color: palette.onSurface }}>
            {pctLabel}
          </span>
        </div>
      </PreviewSurface>
    );
  }

  if (size === "2x1") {
    return (
      <PreviewSurface size={size} palette={palette}>
        <div className="flex items-center w-full min-w-0">
          <span className="text-[10px] font-bold flex-1 min-w-0 truncate" style={{ color: palette.onSurface }}>
            {primary.name}
          </span>
          <span className="ml-1 text-[11px] font-bold shrink-0" style={{ color: palette.primary }}>
            {pctLabel}
          </span>
        </div>
        <div className="mt-1">
          <ProgressBar pct={primary.pct} palette={palette} tone={primary.paceStatus} height={6} />
        </div>
        <span className="mt-1 block text-[9px] leading-none truncate" style={{ color: palette.onSurfaceMuted }}>
          {savedText} / {targetText}
        </span>
      </PreviewSurface>
    );
  }

  if (size === "4x1") {
    return (
      <PreviewSurface size={size} palette={palette}>
        <div className="flex items-center gap-2 w-full h-full min-w-0">
          <div className="flex flex-col flex-1 min-w-0">
            <div className="flex items-center w-full min-w-0">
              <span className="text-[11px] font-bold flex-1 min-w-0 truncate" style={{ color: palette.onSurface }}>
                {primary.name}
              </span>
              <span className="ml-1.5 text-[9px] shrink-0" style={{ color: palette.onSurfaceMuted }}>
                {savedText} / {targetText}
              </span>
            </div>
            <div className="mt-1">
              <ProgressBar pct={primary.pct} palette={palette} tone={primary.paceStatus} height={6} />
            </div>
          </div>
          <span className="text-[15px] font-bold shrink-0" style={{ color: palette.primary }}>
            {pctLabel}
          </span>
          {showQuickActions ? (
            <CompactIconButton icon={Plus} fg={palette.primary} bg={palette.primaryContainer} size={28} />
          ) : null}
        </div>
      </PreviewSurface>
    );
  }

  if (size === "2x2") {
    return (
      <PreviewSurface size={size} palette={palette}>
        <HeaderRow
          title={primary.name}
          palette={palette}
          trailing={<PrivacyButton masked={masked} palette={palette} onToggleMask={onToggleMask} />}
        />
        <span className="mt-1 text-[21px] font-bold leading-none truncate" style={{ color: palette.onSurface }}>
          {savedText}
        </span>
        <span className="mt-0.5 text-[10px] leading-none truncate" style={{ color: palette.onSurfaceMuted }}>
          Meta {targetText} · {pctLabel}
        </span>
        <div className="mt-1.5">
          <ProgressBar pct={primary.pct} palette={palette} tone={primary.paceStatus} height={7} />
        </div>
        {showQuickActions ? (
          <div className="mt-auto pt-1.5">
            <ActionButton text="+ Abonar" palette={palette} filled={false} fullWidth />
          </div>
        ) : null}
      </PreviewSurface>
    );
  }

  if (size === "2x3") {
    return (
      <PreviewSurface size={size} palette={palette}>
        <HeaderRow
          title="Mis Metas"
          palette={palette}
          trailing={<PrivacyButton masked={masked} palette={palette} onToggleMask={onToggleMask} />}
        />
        <div className="mt-1.5 flex flex-col gap-2 min-w-0">
          {allGoals.slice(0, 3).map((goal) => (
            <div key={goal.id} className="flex flex-col min-w-0 w-full">
              <div className="flex items-center w-full min-w-0">
                <span className="text-[11px] font-bold flex-1 min-w-0 truncate" style={{ color: palette.onSurface }}>
                  {goal.name}
                </span>
                <span className="ml-1.5 text-[10px] font-bold shrink-0" style={{ color: palette.primary }}>
                  {pctInt(goal.pct)}%
                </span>
              </div>
              <div className="mt-0.5">
                <ProgressBar pct={goal.pct} palette={palette} tone={goal.paceStatus} height={5} />
              </div>
              <span className="mt-0.5 block text-[8px] leading-none truncate" style={{ color: palette.onSurfaceMuted }}>
                {compactMoney(goal.savedCents, masked)} / {compactMoney(goal.targetCents, masked)}
              </span>
            </div>
          ))}
        </div>
        {showQuickActions ? (
          <div className="mt-auto pt-2">
            <ActionButton text="+ Abonar ahorro" palette={palette} fullWidth />
          </div>
        ) : null}
      </PreviewSurface>
    );
  }

  // 4x2 and 4x3
  const secondary = allGoals.filter((goal) => goal.id !== primary.id).slice(0, 2);
  return (
    <PreviewSurface size={size} palette={palette}>
      <GoalSplitContent
        primary={primary}
        palette={palette}
        masked={masked}
        showQuickActions={showQuickActions}
        showTrendBadges={showTrendBadges}
        quickAmounts={quickAmounts}
        onToggleMask={onToggleMask}
      />
      {size === "4x3" && secondary.length > 0 ? (
        <>
          <div className="mt-2">
            <HDivider palette={palette} />
          </div>
          <div className="mt-2 flex flex-col gap-2">
            {secondary.map((goal) => (
              <div key={goal.id} className="flex items-center gap-1.5 w-full min-w-0">
                <Target className="size-3.5 shrink-0" style={{ color: palette.primary }} strokeWidth={1.75} aria-hidden="true" />
                <div className="flex flex-col flex-1 min-w-0">
                  <div className="flex items-center w-full min-w-0">
                    <span className="text-[10px] font-bold flex-1 min-w-0 truncate" style={{ color: palette.onSurface }}>
                      {goal.name}
                    </span>
                    <span className="text-[9px] font-bold shrink-0" style={{ color: palette.primary }}>
                      {pctInt(goal.pct)}%
                    </span>
                  </div>
                  <div className="mt-0.5">
                    <ProgressBar pct={goal.pct} palette={palette} tone={goal.paceStatus} height={5} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      ) : null}
    </PreviewSurface>
  );
}

function budgetStatusText(status: string, pct: number): string {
  if (status === "exceeded") return `Excedido ${pct}%`;
  if (status === "warning") return `Cerca ${pct}%`;
  return `En orden ${pct}%`;
}

function BudgetsRadarPreview({
  snapshot,
  size,
  masked,
  palette,
  targetBudgetCategories,
  onToggleMask,
}: BodyProps) {
  const all = snapshot.budgets;
  if (all.length === 0) {
    return (
      <EmptyState
        title="Presupuestos"
        subtitle="Define topes mensuales en /presupuestos"
        palette={palette}
        size={size}
      />
    );
  }
  const filtered =
    targetBudgetCategories && targetBudgetCategories.length > 0
      ? all.filter((item) => targetBudgetCategories.includes(item.category))
      : all;
  const items = filtered.length > 0 ? filtered : all;
  const top = items[0];
  const topPct = pctInt(top.pct);
  const topStatus = budgetStatusText(top.status, topPct);
  const topRemaining = compactMoney(Math.max(0, top.remainingCents), masked);
  const privacy = (
    <PrivacyButton masked={masked} palette={palette} onToggleMask={onToggleMask} />
  );

  if (size === "1x1") {
    return (
      <PreviewSurface size={size} palette={palette}>
        <div className="flex flex-col items-center justify-center h-full min-w-0">
          <PieChart className="size-4 shrink-0" style={{ color: palette.primary }} strokeWidth={1.75} aria-hidden="true" />
          <span className="mt-0.5 text-[8px] font-bold leading-none max-w-full truncate" style={{ color: palette.onSurfaceMuted }}>
            {top.category}
          </span>
          <span className="text-[13px] font-bold leading-tight" style={{ color: palette.onSurface }}>
            {topPct}%
          </span>
        </div>
      </PreviewSurface>
    );
  }

  if (size === "2x1") {
    return (
      <PreviewSurface size={size} palette={palette}>
        <div className="flex items-center w-full min-w-0">
          <span className="text-[11px] font-bold flex-1 min-w-0 truncate" style={{ color: palette.onSurface }}>
            {top.category}
          </span>
          <span className="ml-1 text-[11px] font-bold shrink-0" style={{ color: palette.primary }}>
            {topPct}%
          </span>
        </div>
        <div className="mt-1">
          <ProgressBar pct={top.pct} palette={palette} tone={top.status} height={6} />
        </div>
        <span className="mt-1 block text-[9px] leading-none truncate" style={{ color: palette.onSurfaceMuted }}>
          Restan {topRemaining}
        </span>
      </PreviewSurface>
    );
  }

  if (size === "4x1") {
    return (
      <PreviewSurface size={size} palette={palette}>
        <div className="flex items-center w-full min-w-0">
          <span className="text-[12px] font-bold flex-1 min-w-0 truncate" style={{ color: palette.onSurface }}>
            {top.category}
          </span>
          <Pill text={topStatus} palette={palette} tone={top.status} className="ml-1.5" />
        </div>
        <span className="mt-0.5 block text-[10px] leading-none truncate" style={{ color: palette.onSurfaceMuted }}>
          {compactMoney(top.spentCents, masked)} de {compactMoney(top.limitCents, masked)}
        </span>
        <div className="mt-1">
          <ProgressBar pct={top.pct} palette={palette} tone={top.status} height={6} />
        </div>
      </PreviewSurface>
    );
  }

  if (size === "2x2") {
    return (
      <PreviewSurface size={size} palette={palette}>
        <HeaderRow title="Presupuestos" palette={palette} trailing={privacy} />
        <div className="mt-0.5 flex items-center min-w-0">
          <PieChart className="size-[13px] shrink-0" style={{ color: palette.primary }} strokeWidth={1.75} aria-hidden="true" />
          <span className="ml-1 text-[14px] font-bold truncate" style={{ color: palette.onSurface }}>
            {top.category}
          </span>
        </div>
        <span className="mt-0.5 text-[21px] font-bold leading-none truncate" style={{ color: palette.onSurface }}>
          {topRemaining}
        </span>
        <span className="text-[10px] leading-none truncate" style={{ color: palette.onSurfaceMuted }}>
          disponibles este mes
        </span>
        <div className="mt-1">
          <Pill text={topStatus} palette={palette} tone={top.status} />
        </div>
        <div className="mt-1.5">
          <ProgressBar pct={top.pct} palette={palette} tone={top.status} height={7} />
        </div>
      </PreviewSurface>
    );
  }

  if (size === "4x2") {
    const list = items.slice(0, 2);
    return (
      <PreviewSurface size={size} palette={palette}>
        <HeaderRow title="Presupuestos del mes" palette={palette} trailing={privacy} />
        <div className="mt-1.5 flex flex-col gap-2 min-w-0">
          {list.map((item) => {
            const statusColor = statusColors(palette, item.status).fg;
            return (
              <div key={item.id} className="flex flex-col w-full min-w-0">
                <div className="flex items-center w-full min-w-0">
                  <span className="text-[11px] font-bold flex-1 min-w-0 truncate" style={{ color: palette.onSurface }}>
                    {item.category}
                  </span>
                  <span className="ml-1.5 text-[9px] font-bold shrink-0" style={{ color: statusColor }}>
                    {budgetStatusText(item.status, pctInt(item.pct))}
                  </span>
                </div>
                <div className="mt-1">
                  <ProgressBar pct={item.pct} palette={palette} tone={item.status} height={6} />
                </div>
                <span className="mt-0.5 block text-[9px] leading-none truncate" style={{ color: palette.onSurfaceMuted }}>
                  {compactMoney(item.spentCents, masked)} de {compactMoney(item.limitCents, masked)}
                </span>
              </div>
            );
          })}
        </div>
        {items.length > 2 ? (
          <span className="mt-auto block text-[9px] font-medium leading-none truncate" style={{ color: palette.onSurfaceMuted }}>
            +{items.length - 2} categorías más
          </span>
        ) : null}
      </PreviewSurface>
    );
  }

  if (size === "2x3") {
    const list = items.slice(0, 3);
    return (
      <PreviewSurface size={size} palette={palette}>
        <HeaderRow title="Presupuestos" palette={palette} trailing={privacy} />
        <div className="mt-1.5 flex flex-col gap-2 min-w-0">
          {list.map((item) => {
            const statusColor = statusColors(palette, item.status).fg;
            return (
              <div key={item.id} className="flex flex-col w-full min-w-0">
                <div className="flex items-center w-full min-w-0">
                  <span className="text-[11px] font-bold flex-1 min-w-0 truncate" style={{ color: palette.onSurface }}>
                    {item.category}
                  </span>
                  <span className="ml-1.5 text-[9px] font-bold shrink-0" style={{ color: statusColor }}>
                    {budgetStatusText(item.status, pctInt(item.pct))}
                  </span>
                </div>
                <div className="mt-0.5">
                  <ProgressBar pct={item.pct} palette={palette} tone={item.status} height={5} />
                </div>
                <span className="mt-0.5 block text-[8px] leading-none truncate" style={{ color: palette.onSurfaceMuted }}>
                  {compactMoney(item.spentCents, masked)} de {compactMoney(item.limitCents, masked)}
                </span>
              </div>
            );
          })}
        </div>
      </PreviewSurface>
    );
  }

  // 4x3
  return (
    <PreviewSurface size={size} palette={palette}>
      <HeaderRow title="Radar de Presupuestos" palette={palette} trailing={privacy} />
      <div className="mt-2 flex flex-col gap-2.5 flex-1 min-h-0 overflow-y-auto pr-0.5">
        {items.map((item) => (
          <div key={item.id} className="flex flex-col w-full min-w-0">
            <div className="flex items-center w-full min-w-0">
              <span className="text-[12px] font-bold flex-1 min-w-0 truncate" style={{ color: palette.onSurface }}>
                {item.category}
              </span>
              <Pill
                text={budgetStatusText(item.status, pctInt(item.pct))}
                palette={palette}
                tone={item.status}
                className="ml-1.5"
              />
            </div>
            <div className="mt-1">
              <ProgressBar pct={item.pct} palette={palette} tone={item.status} height={6} />
            </div>
            <span className="mt-0.5 block text-[9px] leading-none truncate" style={{ color: palette.onSurfaceMuted }}>
              {compactMoney(item.spentCents, masked)} de {compactMoney(item.limitCents, masked)}
            </span>
          </div>
        ))}
      </div>
    </PreviewSurface>
  );
}

function dueText(days: number): string {
  if (days < 0) return `Venció ${-days}d`;
  if (days === 0) return "Vence hoy";
  if (days === 1) return "Vence mañana";
  return `Vence en ${days}d`;
}

function cardTitle(card: { name: string; last4?: string }): string {
  return card.last4 ? `${card.name} ••${card.last4}` : card.name;
}

function usageTone(tone: string): string {
  if (tone === "high") return "danger";
  if (tone === "moderate") return "warning";
  return "ok";
}

function CreditRadarPreview({
  snapshot,
  size,
  masked,
  palette,
  showQuickActions,
  targetAccountIds,
  onToggleMask,
}: BodyProps) {
  const allCards = snapshot.creditCards;
  if (allCards.length === 0) {
    return (
      <EmptyState
        title="Tarjetas de Crédito"
        subtitle="Agrega tu tarjeta en /cuentas para ver su corte"
        palette={palette}
        size={size}
      />
    );
  }
  const targetId = targetAccountIds?.[0];
  const card = allCards.find((item) => item.accountId === targetId) ?? allCards[0];
  const title = cardTitle(card);
  const dueTone = card.daysUntilDue <= 3 && card.paymentToAvoidInterestCents > 0 ? "warning" : "ok";
  const paymentText = money(card.paymentToAvoidInterestCents, masked);
  const privacy = (
    <PrivacyButton masked={masked} palette={palette} onToggleMask={onToggleMask} />
  );

  if (size === "1x1") {
    return (
      <PreviewSurface size={size} palette={palette}>
        <div className="flex flex-col items-center justify-center h-full min-w-0">
          <CreditCard className="size-4 shrink-0" style={{ color: palette.primary }} strokeWidth={1.75} aria-hidden="true" />
          <span className="mt-0.5 text-[8px] font-bold leading-none max-w-full truncate" style={{ color: palette.onSurfaceMuted }}>
            {card.name}
          </span>
          <span className="text-[11px] font-bold leading-tight max-w-full truncate" style={{ color: palette.onSurface }}>
            {paymentText}
          </span>
        </div>
      </PreviewSurface>
    );
  }

  if (size === "2x1") {
    return (
      <PreviewSurface size={size} palette={palette}>
        <div className="flex items-center w-full min-w-0">
          <span className="text-[10px] font-bold flex-1 min-w-0 truncate" style={{ color: palette.onSurfaceMuted }}>
            {title}
          </span>
          <Pill text={dueText(card.daysUntilDue)} palette={palette} tone={dueTone} className="ml-1" />
        </div>
        <span className="mt-0.5 block text-[8px] leading-none truncate" style={{ color: palette.onSurfaceMuted }}>
          Pago sin intereses
        </span>
        <span className="mt-0.5 block text-[17px] font-bold leading-none truncate" style={{ color: palette.onSurface }}>
          {paymentText}
        </span>
      </PreviewSurface>
    );
  }

  if (size === "4x1") {
    return (
      <PreviewSurface size={size} palette={palette}>
        <div className="flex items-center gap-2 w-full h-full min-w-0">
          <div className="flex flex-col flex-1 min-w-0">
            <span className="text-[10px] font-bold leading-none truncate" style={{ color: palette.onSurfaceMuted }}>
              {title}
            </span>
            <span className="mt-1 text-[19px] font-bold leading-none truncate" style={{ color: palette.onSurface }}>
              {paymentText}
            </span>
          </div>
          <div className="flex flex-col flex-1 min-w-0">
            <span className="text-[9px] font-medium leading-none truncate" style={{ color: palette.onSurfaceMuted }}>
              Uso {pctInt(card.utilizationPct)}%
            </span>
            <div className="mt-1">
              <ProgressBar pct={card.utilizationPct} palette={palette} tone={usageTone(card.utilizationTone)} height={6} />
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <Pill text={dueText(card.daysUntilDue)} palette={palette} tone={dueTone} />
            {privacy}
          </div>
        </div>
      </PreviewSurface>
    );
  }

  if (size === "2x2") {
    return (
      <PreviewSurface size={size} palette={palette}>
        <HeaderRow title={title} palette={palette} trailing={privacy} />
        <span className="mt-1 block text-[10px] leading-none truncate" style={{ color: palette.onSurfaceMuted }}>
          Pago sin intereses
        </span>
        <div className="mt-0.5 flex items-center w-full min-w-0">
          <span className="text-[21px] font-bold leading-none flex-1 min-w-0 truncate" style={{ color: palette.onSurface }}>
            {paymentText}
          </span>
          <Pill text={dueText(card.daysUntilDue)} palette={palette} tone={dueTone} className="ml-1" />
        </div>
        <div className="mt-0.5 flex items-center w-full min-w-0">
          <span className="text-[10px] flex-1 min-w-0 truncate" style={{ color: palette.onSurfaceMuted }}>
            {card.activePlansCount} MSI
          </span>
          <span className="text-[9px] shrink-0" style={{ color: palette.onSurfaceMuted }}>
            Uso {pctInt(card.utilizationPct)}%
          </span>
        </div>
        <div className="mt-1.5">
          <ProgressBar pct={card.utilizationPct} palette={palette} tone={usageTone(card.utilizationTone)} height={7} />
        </div>
      </PreviewSurface>
    );
  }

  if (size === "2x3") {
    return (
      <PreviewSurface size={size} palette={palette}>
        <HeaderRow title="Mis Tarjetas" palette={palette} trailing={privacy} />
        <div className="mt-2 flex flex-col gap-2.5 min-w-0">
          {allCards.slice(0, 3).map((item) => (
            <div key={item.accountId} className="flex flex-col w-full min-w-0">
              <div className="flex items-center w-full min-w-0">
                <span className="text-[11px] font-bold flex-1 min-w-0 truncate" style={{ color: palette.onSurface }}>
                  {cardTitle(item)}
                </span>
                <span className="ml-1.5 text-[12px] font-bold shrink-0" style={{ color: palette.onSurface }}>
                  {compactMoney(item.paymentToAvoidInterestCents, masked)}
                </span>
              </div>
              <div className="mt-0.5 flex items-center w-full min-w-0">
                <span className="text-[9px] flex-1 min-w-0 truncate" style={{ color: palette.onSurfaceMuted }}>
                  Uso {pctInt(item.utilizationPct)}% · {item.activePlansCount} MSI
                </span>
                <span className="ml-1.5 text-[9px] shrink-0" style={{ color: palette.onSurfaceMuted }}>
                  {dueText(item.daysUntilDue)}
                </span>
              </div>
              <div className="mt-1">
                <ProgressBar pct={item.utilizationPct} palette={palette} tone={usageTone(item.utilizationTone)} height={5} />
              </div>
            </div>
          ))}
        </div>
      </PreviewSurface>
    );
  }

  // 4x2 and 4x3
  const secondary = allCards.filter((item) => item.accountId !== card.accountId).slice(0, 2);
  return (
    <PreviewSurface size={size} palette={palette} padding={size === "4x3" ? 10 : 12}>
      <div className="flex items-center w-full min-w-0">
        <div className="flex flex-col flex-1 min-w-0">
          <HeaderRow title={title} palette={palette} trailing={privacy} />
          <span className="mt-1 text-[22px] font-bold leading-none truncate" style={{ color: palette.onSurface }}>
            {paymentText}
          </span>
          <div className="mt-1">
            <Pill text={dueText(card.daysUntilDue)} palette={palette} tone={dueTone} />
          </div>
          {showQuickActions ? (
            <div className="mt-2">
              <ActionButton
                text="Pagar tarjeta"
                icon={CreditCard}
                palette={palette}
                bgColor={palette.transferContainer}
                fgColor={palette.transfer}
                fullWidth
              />
            </div>
          ) : null}
        </div>
        <VDivider palette={palette} />
        <div className="flex flex-col flex-1 min-w-0">
          <span className="text-[11px] font-bold leading-none truncate" style={{ color: palette.onSurface }}>
            Uso {pctInt(card.utilizationPct)}%
          </span>
          <div className="mt-1">
            <ProgressBar pct={card.utilizationPct} palette={palette} tone={usageTone(card.utilizationTone)} height={6} />
          </div>
          <div className="mt-2.5 flex items-center gap-1 min-w-0">
            <Calendar className="size-[11px] shrink-0" style={{ color: palette.onSurfaceMuted }} strokeWidth={1.75} aria-hidden="true" />
            <span className="text-[9px] truncate" style={{ color: palette.onSurfaceMuted }}>
              Próximo corte
            </span>
          </div>
          <span className="mt-0.5 text-[13px] font-bold leading-none truncate" style={{ color: palette.onSurface }}>
            {compactMoney(card.nextStatementCents, masked)}
          </span>
          <span className="mt-1.5 block text-[9px] leading-none truncate" style={{ color: palette.onSurfaceMuted }}>
            MSI diferido: {compactMoney(card.deferredMsiCents, masked)}
          </span>
        </div>
      </div>
      {size === "4x3" && secondary.length > 0 ? (
        <>
          <div className="mt-1.5">
            <HDivider palette={palette} />
          </div>
          <div className="mt-1.5 flex flex-col gap-1.5">
            {secondary.map((item) => (
              <div key={item.accountId} className="flex items-center gap-1.5 w-full min-w-0">
                <CreditCard className="size-3.5 shrink-0" style={{ color: palette.primary }} strokeWidth={1.75} aria-hidden="true" />
                <div className="flex flex-col flex-1 min-w-0">
                  <div className="flex items-center w-full min-w-0">
                    <span className="text-[11px] font-bold flex-1 min-w-0 truncate" style={{ color: palette.onSurface }}>
                      {cardTitle(item)}
                    </span>
                    <span className="ml-1.5 text-[11px] font-bold shrink-0" style={{ color: palette.onSurface }}>
                      {compactMoney(item.paymentToAvoidInterestCents, masked)}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center w-full min-w-0">
                    <span className="text-[9px] flex-1 min-w-0 truncate" style={{ color: palette.onSurfaceMuted }}>
                      Uso {pctInt(item.utilizationPct)}% · {item.activePlansCount} MSI
                    </span>
                    <span className="ml-1.5 text-[9px] shrink-0" style={{ color: palette.onSurfaceMuted }}>
                      {dueText(item.daysUntilDue)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      ) : null}
    </PreviewSurface>
  );
}

function billDaysLabel(days: number): string {
  if (days < 0) return "Vencido";
  if (days === 0) return "Hoy";
  if (days === 1) return "Mañana";
  return `En ${days}d`;
}

function billDaysTone(days: number): string {
  if (days < 0) return "danger";
  if (days <= 2) return "warning";
  return "ok";
}

function fixedParts(bill: WidgetSnapshotUpcomingBill): { fixedId: string; dueISO: string } | null {
  if (bill.kind !== "fixed_item") return null;
  const parts = bill.id.split(":");
  if (parts.length < 3) return null;
  return { fixedId: parts[1], dueISO: parts[2] };
}

function BillLooseRow({
  bill,
  masked,
  palette,
  showCheck,
}: {
  bill: WidgetSnapshotUpcomingBill;
  masked: boolean;
  palette: PreviewPalette;
  showCheck: boolean;
}) {
  const canMarkPaid = Boolean(fixedParts(bill));
  return (
    <div
      className="flex items-center w-full min-w-0 rounded-[12px] px-2 py-1.5"
      style={{ backgroundColor: palette.surfaceSubtle }}
    >
      <div className="flex flex-col flex-1 min-w-0">
        <span className="text-[11px] font-bold leading-tight truncate" style={{ color: palette.onSurface }}>
          {bill.title}
        </span>
        <span className="text-[9px] leading-tight truncate" style={{ color: palette.onSurfaceMuted }}>
          {billDaysLabel(bill.daysUntil)} · {bill.subtitle}
        </span>
      </div>
      <span className="ml-1.5 text-[12px] font-bold shrink-0" style={{ color: palette.onSurface }}>
        {compactMoney(bill.amountCents, masked)}
      </span>
      {canMarkPaid && showCheck ? (
        <span className="ml-1.5">
          <CompactIconButton icon={Check} fg={palette.primary} bg={palette.primaryContainer} size={28} />
        </span>
      ) : null}
    </div>
  );
}

function UpcomingBillsPreview({
  snapshot,
  size,
  masked,
  palette,
  showQuickActions,
  onToggleMask,
}: BodyProps) {
  const bills = snapshot.upcomingBills;
  if (bills.length === 0) {
    return (
      <EmptyState
        title="Próximos Pagos"
        subtitle="Todo al corriente en los próximos 14 días"
        palette={palette}
        size={size}
      />
    );
  }
  const first = bills[0];
  const firstCanMark = Boolean(fixedParts(first));
  const privacy = (
    <PrivacyButton masked={masked} palette={palette} onToggleMask={onToggleMask} />
  );

  if (size === "1x1") {
    return (
      <PreviewSurface size={size} palette={palette}>
        <div className="flex flex-col items-center justify-center h-full min-w-0">
          <Calendar className="size-4 shrink-0" style={{ color: palette.primary }} strokeWidth={1.75} aria-hidden="true" />
          <span className="mt-0.5 text-[9px] font-bold leading-none" style={{ color: palette.onSurfaceMuted }}>
            {billDaysLabel(first.daysUntil)}
          </span>
          <span className="text-[12px] font-bold leading-tight max-w-full truncate" style={{ color: palette.onSurface }}>
            {compactMoney(first.amountCents, masked)}
          </span>
        </div>
      </PreviewSurface>
    );
  }

  if (size === "2x1") {
    return (
      <PreviewSurface size={size} palette={palette}>
        <div className="flex items-center w-full min-w-0">
          <span className="text-[9px] font-bold flex-1 min-w-0 truncate" style={{ color: palette.onSurfaceMuted }}>
            Próximo
          </span>
          <Pill text={billDaysLabel(first.daysUntil)} palette={palette} tone={billDaysTone(first.daysUntil)} />
        </div>
        <div className="mt-1 flex items-center w-full min-w-0">
          <span className="text-[11px] font-bold flex-1 min-w-0 truncate" style={{ color: palette.onSurface }}>
            {first.title}
          </span>
          <span className="ml-1 text-[14px] font-bold shrink-0" style={{ color: palette.primary }}>
            {compactMoney(first.amountCents, masked)}
          </span>
        </div>
      </PreviewSurface>
    );
  }

  if (size === "4x1") {
    return (
      <PreviewSurface size={size} palette={palette}>
        <div className="flex items-center gap-2 w-full h-full min-w-0">
          <div className="flex flex-col flex-1 min-w-0">
            <span className="text-[12px] font-bold leading-none truncate" style={{ color: palette.onSurface }}>
              {first.title}
            </span>
            <span className="mt-1 text-[9px] leading-none truncate" style={{ color: palette.onSurfaceMuted }}>
              {billDaysLabel(first.daysUntil)} · {first.subtitle}
            </span>
          </div>
          <span className="text-[15px] font-bold shrink-0" style={{ color: palette.onSurface }}>
            {compactMoney(first.amountCents, masked)}
          </span>
          {firstCanMark && showQuickActions ? (
            <CompactIconButton icon={Check} fg={palette.primary} bg={palette.primaryContainer} size={28} />
          ) : null}
        </div>
      </PreviewSurface>
    );
  }

  if (size === "2x2") {
    return (
      <PreviewSurface size={size} palette={palette}>
        <HeaderRow
          title="Próximo pago"
          palette={palette}
          trailing={<Pill text={billDaysLabel(first.daysUntil)} palette={palette} tone={billDaysTone(first.daysUntil)} />}
        />
        <span className="mt-1.5 block text-[14px] font-bold leading-none truncate" style={{ color: palette.onSurface }}>
          {first.title}
        </span>
        <span className="mt-0.5 block text-[21px] font-bold leading-none truncate" style={{ color: palette.onSurface }}>
          {compactMoney(first.amountCents, masked)}
        </span>
        {bills.length > 1 ? (
          <span className="mt-0.5 block text-[10px] leading-none truncate" style={{ color: palette.onSurfaceMuted }}>
            +{bills.length - 1} en 14d
          </span>
        ) : null}
        {firstCanMark && showQuickActions ? (
          <div className="mt-auto pt-1.5">
            <ActionButton
              text="Marcar pagado"
              icon={Check}
              palette={palette}
              filled={false}
              bgColor={palette.primaryContainer}
              fgColor={palette.primary}
              fullWidth
            />
          </div>
        ) : null}
      </PreviewSurface>
    );
  }

  if (size === "4x2") {
    return (
      <PreviewSurface size={size} palette={palette}>
        <HeaderRow title={`Próximos 14 días (${bills.length})`} palette={palette} trailing={privacy} />
        <div className="mt-1.5 flex flex-col gap-1.5 min-w-0">
          {bills.slice(0, 2).map((bill) => (
            <BillLooseRow key={bill.id} bill={bill} masked={masked} palette={palette} showCheck={showQuickActions} />
          ))}
        </div>
      </PreviewSurface>
    );
  }

  if (size === "2x3") {
    return (
      <PreviewSurface size={size} palette={palette}>
        <HeaderRow title="Agenda 14d" palette={palette} trailing={privacy} />
        <div className="mt-2 flex flex-col gap-2 min-w-0">
          {bills.slice(0, 3).map((bill) => (
            <div key={bill.id} className="flex flex-col w-full min-w-0">
              <div className="flex items-center w-full min-w-0">
                <span className="text-[11px] font-bold flex-1 min-w-0 truncate" style={{ color: palette.onSurface }}>
                  {bill.title}
                </span>
                <Pill
                  text={billDaysLabel(bill.daysUntil)}
                  palette={palette}
                  tone={billDaysTone(bill.daysUntil)}
                  className="ml-1.5"
                />
              </div>
              <div className="mt-0.5 flex items-center w-full min-w-0">
                <span className="text-[9px] flex-1 min-w-0 truncate" style={{ color: palette.onSurfaceMuted }}>
                  {bill.subtitle}
                </span>
                <span className="ml-1.5 text-[12px] font-bold shrink-0" style={{ color: palette.onSurface }}>
                  {compactMoney(bill.amountCents, masked)}
                </span>
              </div>
            </div>
          ))}
        </div>
      </PreviewSurface>
    );
  }

  // 4x3
  return (
    <PreviewSurface size={size} palette={palette}>
      <HeaderRow title={`Agenda 14 días (${bills.length})`} palette={palette} trailing={privacy} />
      <div className="mt-2 flex flex-col gap-1.5 flex-1 min-h-0 overflow-y-auto pr-0.5">
        {bills.map((bill) => (
          <BillLooseRow key={bill.id} bill={bill} masked={masked} palette={palette} showCheck={showQuickActions} />
        ))}
      </div>
    </PreviewSurface>
  );
}

type SnapshotInvestment = WidgetDomainSnapshot["investments"][number];

function investmentLiquidityLabel(inv: SnapshotInvestment): string {
  return inv.liquidity === "instant" ? "Disponible 24/7" : `Vence en ${inv.daysUntilMaturity ?? 0}d`;
}

function investmentLiquidityShort(inv: SnapshotInvestment): string {
  return inv.liquidity === "instant" ? "24/7" : `${inv.daysUntilMaturity ?? 0}d`;
}

function InvestmentCompactRow({
  inv,
  masked,
  palette,
}: {
  inv: SnapshotInvestment;
  masked: boolean;
  palette: PreviewPalette;
}) {
  return (
    <div className="flex items-center w-full min-w-0">
      <TrendingUp className="size-[11px] shrink-0" style={{ color: palette.primary }} strokeWidth={1.75} aria-hidden="true" />
      <div className="ml-1 flex flex-col flex-1 min-w-0">
        <span className="text-[10px] font-bold leading-tight truncate" style={{ color: palette.onSurface }}>
          {inv.name}
        </span>
        <span className="text-[8px] leading-tight truncate" style={{ color: palette.onSurfaceMuted }}>
          {inv.annualRatePct}% · {investmentLiquidityShort(inv)}
        </span>
      </div>
      <span className="ml-1 text-[10px] font-bold shrink-0" style={{ color: palette.onSurface }}>
        {compactMoney(inv.balanceCents, masked)}
      </span>
    </div>
  );
}

function InvestmentRow({
  inv,
  masked,
  palette,
  showDailyYield,
}: {
  inv: SnapshotInvestment;
  masked: boolean;
  palette: PreviewPalette;
  showDailyYield: boolean;
}) {
  return (
    <div className="flex items-center w-full min-w-0">
      <TrendingUp className="size-[13px] shrink-0" style={{ color: palette.primary }} strokeWidth={1.75} aria-hidden="true" />
      <div className="ml-1.5 flex flex-col flex-1 min-w-0">
        <span className="text-[11px] font-bold leading-tight truncate" style={{ color: palette.onSurface }}>
          {inv.name}
        </span>
        <span className="text-[9px] leading-tight truncate" style={{ color: palette.onSurfaceMuted }}>
          {inv.annualRatePct}% GAT · {investmentLiquidityLabel(inv)}
        </span>
      </div>
      <div className="ml-1.5 flex flex-col items-end shrink-0">
        <span className="text-[12px] font-bold leading-tight" style={{ color: palette.onSurface }}>
          {compactMoney(inv.balanceCents, masked)}
        </span>
        {showDailyYield ? (
          <span className="text-[8px] font-medium leading-tight" style={{ color: palette.primary }}>
            +{compactMoney(inv.dailyYieldCents, masked)}/d
          </span>
        ) : null}
      </div>
    </div>
  );
}

function InvestmentsGatPreview({
  snapshot,
  size,
  masked,
  palette,
  showQuickActions,
  showTrendBadges,
  targetAccountIds,
  onToggleMask,
}: BodyProps) {
  const items = snapshot.investments;
  if (items.length === 0) {
    return (
      <EmptyState
        title="Inversiones & Cajitas"
        subtitle="Registra una inversión o CETES en /cuentas"
        palette={palette}
        size={size}
      />
    );
  }
  const targetId = targetAccountIds?.[0];
  const primary = items.find((item) => item.accountId === targetId) ?? items[0];
  const totalCents = snapshot.hero.investmentsTotalCents;
  const monthlyTotalCents = items.reduce((sum, item) => sum + item.monthlyYieldCents, 0);
  const suggestedItem = items.find((item) => item.suggestedYieldCents > 0);
  const privacy = (
    <PrivacyButton masked={masked} palette={palette} onToggleMask={onToggleMask} />
  );

  if (size === "1x1") {
    return (
      <PreviewSurface size={size} palette={palette}>
        <div className="flex flex-col items-center justify-center h-full min-w-0">
          <TrendingUp className="size-4 shrink-0" style={{ color: palette.primary }} strokeWidth={1.75} aria-hidden="true" />
          <span className="mt-0.5 text-[8px] font-bold leading-none max-w-full truncate" style={{ color: palette.onSurfaceMuted }}>
            {primary.name}
          </span>
          <span className="text-[11px] font-bold leading-tight max-w-full truncate" style={{ color: palette.onSurface }}>
            {compactMoney(primary.balanceCents, masked)}
          </span>
        </div>
      </PreviewSurface>
    );
  }

  if (size === "2x1") {
    return (
      <PreviewSurface size={size} palette={palette}>
        <div className="flex items-center w-full min-w-0">
          <span className="text-[10px] font-bold flex-1 min-w-0 truncate" style={{ color: palette.onSurface }}>
            {primary.name}
          </span>
          <Pill text={`${primary.annualRatePct}%`} palette={palette} tone="ok" className="ml-1" />
        </div>
        <div className="mt-1 flex items-center w-full min-w-0">
          <span className="text-[16px] font-bold leading-none flex-1 min-w-0 truncate" style={{ color: palette.onSurface }}>
            {compactMoney(primary.balanceCents, masked)}
          </span>
          {showTrendBadges ? (
            <span className="ml-1 text-[9px] font-bold shrink-0" style={{ color: palette.primary }}>
              +{compactMoney(primary.dailyYieldCents, masked)}/d
            </span>
          ) : null}
        </div>
      </PreviewSurface>
    );
  }

  if (size === "4x1") {
    return (
      <PreviewSurface size={size} palette={palette}>
        <div className="flex items-center gap-2 w-full h-full min-w-0">
          <div className="flex flex-col flex-1 min-w-0">
            <span className="text-[10px] font-medium leading-none truncate" style={{ color: palette.onSurfaceMuted }}>
              En inversiones
            </span>
            <span className="mt-1 text-[19px] font-bold leading-none truncate" style={{ color: palette.onSurface }}>
              {compactMoney(totalCents, masked)}
            </span>
          </div>
          {showTrendBadges ? (
            <Pill text={`+${compactMoney(monthlyTotalCents, masked)}/mes`} palette={palette} tone="ok" />
          ) : null}
          {privacy}
        </div>
      </PreviewSurface>
    );
  }

  if (size === "2x2") {
    return (
      <PreviewSurface size={size} palette={palette}>
        <HeaderRow
          title={primary.name}
          palette={palette}
          trailing={<Pill text={`${primary.annualRatePct}% GAT`} palette={palette} tone="ok" />}
        />
        <span className="mt-1 text-[21px] font-bold leading-none truncate" style={{ color: palette.onSurface }}>
          {compactMoney(primary.balanceCents, masked)}
        </span>
        {showTrendBadges ? (
          <span className="mt-0.5 text-[10px] font-medium leading-none truncate" style={{ color: palette.primary }}>
            +{compactMoney(primary.dailyYieldCents, masked)}/día · +{compactMoney(primary.monthlyYieldCents, masked)}/mes
          </span>
        ) : null}
        <div className="mt-auto flex items-center w-full min-w-0">
          <span className="text-[10px] flex-1 min-w-0 truncate" style={{ color: palette.onSurfaceMuted }}>
            {investmentLiquidityLabel(primary)}
          </span>
          {privacy}
        </div>
      </PreviewSurface>
    );
  }

  if (size === "2x3") {
    return (
      <PreviewSurface size={size} palette={palette}>
        <HeaderRow title="Inversiones" palette={palette} trailing={privacy} />
        <div className="mt-1 flex items-center w-full min-w-0">
          <span className="text-[22px] font-bold leading-none flex-1 min-w-0 truncate" style={{ color: palette.onSurface }}>
            {compactMoney(totalCents, masked)}
          </span>
          {showTrendBadges ? (
            <Pill text={`+${compactMoney(monthlyTotalCents, masked)}/mes`} palette={palette} tone="ok" className="ml-1" />
          ) : null}
        </div>
        <div className="mt-1.5">
          <HDivider palette={palette} />
        </div>
        <div className="mt-2 flex flex-col gap-2.5 min-w-0">
          {items.slice(0, 3).map((inv) => (
            <InvestmentRow key={inv.accountId} inv={inv} masked={masked} palette={palette} showDailyYield={false} />
          ))}
        </div>
      </PreviewSurface>
    );
  }

  // 4x2 and 4x3
  return (
    <PreviewSurface size={size} palette={palette}>
      <div className="flex items-center w-full min-w-0">
        <div className="flex flex-col flex-1 min-w-0">
          <HeaderRow title={`En inversiones (${items.length})`} palette={palette} trailing={privacy} />
          <span className="mt-1 text-[22px] font-bold leading-none truncate" style={{ color: palette.onSurface }}>
            {compactMoney(totalCents, masked)}
          </span>
          {showTrendBadges ? (
            <div className="mt-1">
              <Pill text={`+${compactMoney(monthlyTotalCents, masked)}/mes est.`} palette={palette} tone="ok" />
            </div>
          ) : null}
          {showQuickActions && suggestedItem ? (
            <div className="mt-1.5">
              <ActionButton
                text={`+ Abonar ${compactMoney(suggestedItem.suggestedYieldCents, masked)}`}
                palette={palette}
                fullWidth
              />
            </div>
          ) : null}
        </div>
        <VDivider palette={palette} />
        <div className="flex flex-col gap-2 flex-1 min-w-0">
          {items.slice(0, 3).map((inv) => (
            <InvestmentCompactRow key={inv.accountId} inv={inv} masked={masked} palette={palette} />
          ))}
        </div>
      </div>
      {size === "4x3" ? (
        <>
          <div className="mt-2">
            <HDivider palette={palette} />
          </div>
          <div className="mt-2 flex flex-col gap-2 flex-1 min-h-0 overflow-y-auto pr-0.5">
            {items.map((inv) => (
              <InvestmentRow key={inv.accountId} inv={inv} masked={masked} palette={palette} showDailyYield />
            ))}
          </div>
        </>
      ) : null}
    </PreviewSurface>
  );
}

function txColors(type: WidgetSnapshotRecentTx["type"], palette: PreviewPalette): { fg: string; bg: string } {
  if (type === "income") return { fg: palette.income, bg: palette.incomeContainer };
  if (type === "transfer") return { fg: palette.transfer, bg: palette.transferContainer };
  return { fg: palette.expense, bg: palette.expenseContainer };
}

function txIcon(type: WidgetSnapshotRecentTx["type"]): LucideIcon {
  if (type === "income") return ArrowUpRight;
  if (type === "transfer") return ArrowLeftRight;
  return ArrowDownLeft;
}

function txAmountText(tx: WidgetSnapshotRecentTx, masked: boolean): string {
  const magnitude = compactMoney(tx.amountCents, masked);
  if (tx.type === "income") return `+${magnitude}`;
  if (tx.type === "transfer") return magnitude;
  return `-${magnitude}`;
}

function txSubtitle(tx: WidgetSnapshotRecentTx): string {
  return tx.msiLabel ? `${tx.accountName} · ${tx.msiLabel}` : `${tx.accountName} · ${tx.category}`;
}

function msiBadgeLabel(label: string): string {
  return label.toLowerCase().includes("msi") ? label : `MSI ${label}`;
}

function TxIconBadge({
  tx,
  palette,
  sizeDp,
}: {
  tx: WidgetSnapshotRecentTx;
  palette: PreviewPalette;
  sizeDp: number;
}) {
  const Icon = txIcon(tx.type);
  const { fg, bg } = txColors(tx.type, palette);
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-[7px]"
      style={{ width: sizeDp, height: sizeDp, backgroundColor: bg, color: fg }}
    >
      <Icon style={{ width: sizeDp - 8, height: sizeDp - 8 }} strokeWidth={1.75} aria-hidden="true" />
    </span>
  );
}

function TxCompactRow({
  tx,
  masked,
  palette,
}: {
  tx: WidgetSnapshotRecentTx;
  masked: boolean;
  palette: PreviewPalette;
}) {
  return (
    <div className="flex items-center w-full min-w-0">
      <TxIconBadge tx={tx} palette={palette} sizeDp={20} />
      <div className="ml-1.5 flex flex-col flex-1 min-w-0">
        <span className="text-[10px] font-bold leading-tight truncate" style={{ color: palette.onSurface }}>
          {tx.concept}
        </span>
        <span className="text-[8px] leading-tight truncate" style={{ color: palette.onSurfaceMuted }}>
          {txSubtitle(tx)}
        </span>
      </div>
      <span className="ml-1 text-[10px] font-bold shrink-0" style={{ color: palette.onSurface }}>
        {txAmountText(tx, masked)}
      </span>
    </div>
  );
}

function TxListRow({
  tx,
  masked,
  palette,
}: {
  tx: WidgetSnapshotRecentTx;
  masked: boolean;
  palette: PreviewPalette;
}) {
  return (
    <div className="flex items-center w-full min-w-0">
      <TxIconBadge tx={tx} palette={palette} sizeDp={24} />
      <div className="ml-1.5 flex flex-col flex-1 min-w-0">
        <span className="text-[11px] font-bold leading-tight truncate" style={{ color: palette.onSurface }}>
          {tx.concept}
        </span>
        <span className="text-[9px] leading-tight truncate" style={{ color: palette.onSurfaceMuted }}>
          {txSubtitle(tx)}
        </span>
      </div>
      <div className="ml-1.5 flex flex-col items-end shrink-0">
        <span className="text-[11px] font-bold leading-tight" style={{ color: palette.onSurface }}>
          {txAmountText(tx, masked)}
        </span>
        {tx.msiLabel ? (
          <span
            className="mt-0.5 rounded-[6px] px-[5px] py-[1px] text-[8px] font-bold leading-tight"
            style={{ color: palette.primary, backgroundColor: palette.primaryContainer }}
          >
            {msiBadgeLabel(tx.msiLabel)}
          </span>
        ) : null}
      </div>
    </div>
  );
}

function DailyLedgerPreview({
  snapshot,
  size,
  masked,
  palette,
  showQuickActions,
  showTrendBadges,
  onToggleMask,
}: BodyProps) {
  const pulse = snapshot.dailyPulse;
  const allowance = pulse.safeDailyAllowanceCents;
  const pct = allowance > 0 ? (pulse.spentTodayCents / allowance) * 100 : 0;
  const tone = allowance > 0 && pct >= 100 ? "danger" : allowance > 0 && pct >= 80 ? "warning" : "ok";
  const spentText = money(pulse.spentTodayCents, masked);
  const spentCompact = compactMoney(pulse.spentTodayCents, masked);
  const marginCompact = compactMoney(allowance, masked);
  const recent = pulse.recentTransactions;
  const privacy = (
    <PrivacyButton masked={masked} palette={palette} onToggleMask={onToggleMask} />
  );

  if (size === "1x1") {
    return (
      <PreviewSurface size={size} palette={palette}>
        <div className="flex flex-col items-center justify-center h-full min-w-0">
          <Receipt className="size-4 shrink-0" style={{ color: palette.primary }} strokeWidth={1.75} aria-hidden="true" />
          <span className="mt-0.5 text-[8px] font-bold leading-none" style={{ color: palette.onSurfaceMuted }}>
            Hoy
          </span>
          <span className="text-[11px] font-bold leading-tight max-w-full truncate" style={{ color: palette.onSurface }}>
            {spentCompact}
          </span>
        </div>
      </PreviewSurface>
    );
  }

  if (size === "2x1") {
    return (
      <PreviewSurface size={size} palette={palette}>
        <div className="flex items-center w-full min-w-0">
          <span className="text-[9px] font-bold flex-1 min-w-0 truncate" style={{ color: palette.onSurfaceMuted }}>
            Gastado hoy
          </span>
          {allowance > 0 ? (
            <span className="text-[9px] font-bold shrink-0" style={{ color: palette.onSurfaceMuted }}>
              {pctInt(pct)}%
            </span>
          ) : null}
        </div>
        <span className="mt-0.5 text-[18px] font-bold leading-none truncate" style={{ color: palette.onSurface }}>
          {spentText}
        </span>
        <div className="mt-1">
          <ProgressBar pct={pct} palette={palette} tone={tone} height={5} />
        </div>
      </PreviewSurface>
    );
  }

  if (size === "4x1") {
    return (
      <PreviewSurface size={size} palette={palette}>
        <div className="flex items-center gap-2 w-full h-full min-w-0">
          <div className="flex flex-col flex-1 min-w-0">
            <span className="text-[10px] font-medium leading-none truncate" style={{ color: palette.onSurfaceMuted }}>
              Gastado hoy
            </span>
            <span className="mt-1 text-[19px] font-bold leading-none truncate" style={{ color: palette.onSurface }}>
              {spentText}
            </span>
            <div className="mt-1">
              <ProgressBar pct={pct} palette={palette} tone={tone} height={5} />
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {privacy}
            {showQuickActions ? (
              <CompactIconButton icon={Plus} fg={palette.onPrimary} bg={palette.primary} size={30} />
            ) : null}
          </div>
        </div>
      </PreviewSurface>
    );
  }

  if (size === "2x2") {
    return (
      <PreviewSurface size={size} palette={palette}>
        <HeaderRow title="Gastado hoy" palette={palette} trailing={privacy} />
        <span className="mt-1 text-[22px] font-bold leading-none truncate" style={{ color: palette.onSurface }}>
          {spentText}
        </span>
        {allowance > 0 ? (
          <>
            <span className="mt-0.5 text-[10px] leading-none truncate" style={{ color: palette.onSurfaceMuted }}>
              Margen diario: {marginCompact}
            </span>
            {showTrendBadges ? (
              <div className="mt-1">
                <Pill text={`${pctInt(pct)}%`} palette={palette} tone={tone} />
              </div>
            ) : null}
          </>
        ) : null}
        <div className="mt-1.5">
          <ProgressBar pct={pct} palette={palette} tone={tone} height={7} />
        </div>
      </PreviewSurface>
    );
  }

  if (size === "2x3") {
    return (
      <PreviewSurface size={size} palette={palette}>
        <HeaderRow title="Actividad" palette={palette} trailing={privacy} />
        <span className="mt-0.5 text-[18px] font-bold leading-none truncate" style={{ color: palette.onSurface }}>
          Hoy {spentCompact}
        </span>
        <div className="mt-1">
          <HDivider palette={palette} />
        </div>
        <div className="mt-1.5 flex flex-col gap-1.5 min-w-0">
          {recent.slice(0, 4).map((tx) => (
            <TxCompactRow key={tx.id} tx={tx} masked={masked} palette={palette} />
          ))}
        </div>
      </PreviewSurface>
    );
  }

  if (size === "4x2") {
    const list = recent.slice(0, 3);
    return (
      <PreviewSurface size={size} palette={palette}>
        <div className="flex items-center w-full min-w-0">
          <div className="flex flex-col flex-1 min-w-0">
            <span className="text-[10px] font-medium leading-none truncate" style={{ color: palette.onSurfaceMuted }}>
              Gastado hoy
            </span>
            <span className="mt-0.5 text-[20px] font-bold leading-none truncate" style={{ color: palette.onSurface }}>
              {spentText}
            </span>
            <div className="mt-1">
              <ProgressBar pct={pct} palette={palette} tone={tone} height={6} />
            </div>
            <span className="mt-0.5 text-[9px] leading-none truncate" style={{ color: palette.onSurfaceMuted }}>
              Margen {marginCompact}
            </span>
            {showQuickActions ? (
              <div className="mt-1.5">
                <ActionButton text="+ Nuevo" palette={palette} fullWidth />
              </div>
            ) : null}
          </div>
          <VDivider palette={palette} />
          <div className="flex flex-col flex-1 min-w-0">
            <HeaderRow title="Recientes" palette={palette} trailing={privacy} />
            <div className="mt-1 flex flex-col gap-1.5 min-w-0">
              {list.length === 0 ? (
                <span className="text-[9px] leading-none" style={{ color: palette.onSurfaceMuted }}>
                  Sin movimientos
                </span>
              ) : (
                list.map((tx) => <TxCompactRow key={tx.id} tx={tx} masked={masked} palette={palette} />)
              )}
            </div>
          </div>
        </div>
      </PreviewSurface>
    );
  }

  // 4x3
  return (
    <PreviewSurface size={size} palette={palette}>
      <HeaderRow
        title="Pulso Diario"
        palette={palette}
        trailing={
          <div className="flex items-center gap-1.5">
            {privacy}
            {showQuickActions ? (
              <CompactIconButton icon={Plus} fg={palette.onPrimary} bg={palette.primary} size={28} />
            ) : null}
          </div>
        }
      />
      <div className="mt-1.5 flex items-center w-full min-w-0">
        <span className="text-[12px] font-bold flex-1 min-w-0 truncate" style={{ color: palette.onSurface }}>
          Hoy {spentCompact} / {marginCompact}
        </span>
        {showTrendBadges && allowance > 0 ? (
          <Pill text={`${pctInt(pct)}%`} palette={palette} tone={tone} className="ml-1" />
        ) : null}
      </div>
      <div className="mt-1">
        <ProgressBar pct={pct} palette={palette} tone={tone} height={7} />
      </div>
      <div className="mt-2">
        <HDivider palette={palette} />
      </div>
      <div className="mt-2 flex flex-col gap-1.5 flex-1 min-h-0 overflow-y-auto pr-0.5">
        {recent.slice(0, 10).map((tx) => (
          <TxListRow key={tx.id} tx={tx} masked={masked} palette={palette} />
        ))}
      </div>
    </PreviewSurface>
  );
}

const PREVIEW_MAP: Record<WidgetFamilyId, (props: BodyProps) => ReactNode> = {
  liquidity_pulse: LiquidityPulsePreview,
  quick_capture: QuickCapturePreview,
  goal_spotlight: GoalSpotlightPreview,
  budgets_radar: BudgetsRadarPreview,
  credit_radar: CreditRadarPreview,
  upcoming_bills: UpcomingBillsPreview,
  investments_gat: InvestmentsGatPreview,
  daily_ledger: DailyLedgerPreview,
};

export function WidgetLivePreview({
  family,
  size,
  themeStyle,
  opacityPct,
  isMasked,
  snapshot,
  onToggleMask,
  accentColor,
  showQuickActions = true,
  showTrendBadges = true,
  presets,
  quickAmounts,
  targetGoalIds,
  targetAccountIds,
  targetBudgetCategories,
}: WidgetLivePreviewProps) {
  const effectiveAccent = accentColor ?? snapshot.appAccent ?? "emerald";
  const palette = resolvePalette(themeStyle, effectiveAccent, snapshot, opacityPct);
  const Body = PREVIEW_MAP[family];

  return (
    <div className="relative flex justify-center w-full">
      <Body
        snapshot={snapshot}
        size={size}
        masked={isMasked}
        palette={palette}
        showQuickActions={showQuickActions}
        showTrendBadges={showTrendBadges}
        quickAmounts={quickAmounts ?? [200, 500]}
        targetGoalIds={targetGoalIds}
        targetAccountIds={targetAccountIds}
        targetBudgetCategories={targetBudgetCategories}
        presets={presets}
        onToggleMask={onToggleMask}
      />
    </div>
  );
}
