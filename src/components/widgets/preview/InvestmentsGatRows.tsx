import { TrendingUp } from "lucide-react";
import type { WidgetSnapshotInvestment } from "@/lib/widgets";
import { compactMoney } from "./preview-core";
import type { PreviewPalette } from "./preview-core";
import { investmentLiquidityLabel, investmentLiquidityShort } from "./preview-helpers";

export function InvestmentCompactRow({
  inv,
  masked,
  palette,
}: {
  inv: WidgetSnapshotInvestment;
  masked: boolean;
  palette: PreviewPalette;
}) {
  return (
    <div className="flex items-center w-full min-w-0">
      <TrendingUp
        className="size-[11px] shrink-0"
        style={{ color: palette.primary }}
        strokeWidth={1.75}
        aria-hidden="true"
      />
      <div className="ml-1 flex flex-col flex-1 min-w-0">
        <span
          className="text-[10px] font-bold leading-tight truncate"
          style={{ color: palette.onSurface }}
        >
          {inv.name}
        </span>
        <span
          className="text-[8px] leading-tight truncate"
          style={{ color: palette.onSurfaceMuted }}
        >
          {inv.annualRatePct}% · {investmentLiquidityShort(inv)}
        </span>
      </div>
      <span className="ml-1 text-[10px] font-bold shrink-0" style={{ color: palette.onSurface }}>
        {compactMoney(inv.balanceCents, masked)}
      </span>
    </div>
  );
}

export function InvestmentRow({
  inv,
  masked,
  palette,
  showDailyYield,
}: {
  inv: WidgetSnapshotInvestment;
  masked: boolean;
  palette: PreviewPalette;
  showDailyYield: boolean;
}) {
  return (
    <div className="flex items-center w-full min-w-0">
      <TrendingUp
        className="size-[13px] shrink-0"
        style={{ color: palette.primary }}
        strokeWidth={1.75}
        aria-hidden="true"
      />
      <div className="ml-1.5 flex flex-col flex-1 min-w-0">
        <span
          className="text-[11px] font-bold leading-tight truncate"
          style={{ color: palette.onSurface }}
        >
          {inv.name}
        </span>
        <span
          className="text-[9px] leading-tight truncate"
          style={{ color: palette.onSurfaceMuted }}
        >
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
