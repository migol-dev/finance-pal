import type { ComponentType } from "react";
import type { AccentColor } from "@/lib/finance/types";
import type {
  QuickCapturePreset,
  WidgetDomainSnapshot,
  WidgetFamilyId,
  WidgetThemeStyle,
} from "@/lib/widgets";
import type { WidgetPreviewSize } from "./widget-catalog";
import { resolvePalette, type PreviewBodyProps } from "./preview/preview-core";
import { LiquidityPulsePreview } from "./preview/LiquidityPulsePreview";
import { QuickCapturePreview } from "./preview/QuickCapturePreview";
import { GoalSpotlightPreview } from "./preview/GoalSpotlightPreview";
import { BudgetsRadarPreview } from "./preview/BudgetsRadarPreview";
import { CreditRadarPreview } from "./preview/CreditRadarPreview";
import { UpcomingBillsPreview } from "./preview/UpcomingBillsPreview";
import { InvestmentsGatPreview } from "./preview/InvestmentsGatPreview";
import { DailyLedgerPreview } from "./preview/DailyLedgerPreview";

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

const PREVIEW_MAP: Record<WidgetFamilyId, ComponentType<PreviewBodyProps>> = {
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
