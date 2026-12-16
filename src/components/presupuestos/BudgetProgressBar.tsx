import { memo } from "react";
import { cn } from "@/lib/utils";
import type { BudgetStatus } from "@/lib/budgets";

interface BudgetProgressBarProps {
  pct: number;
  status: BudgetStatus;
  categoryLabel: string;
  thresholdMark?: number;
  compact?: boolean;
}

const FILL_BY_STATUS: Record<BudgetStatus, string> = {
  ok: "bg-success",
  warning: "bg-warning",
  exceeded: "bg-destructive",
};

export const BudgetProgressBar = memo(function BudgetProgressBar({
  pct,
  status,
  categoryLabel,
  thresholdMark = 80,
  compact = false,
}: BudgetProgressBarProps) {
  const safePct = Number.isFinite(pct) ? Math.max(0, pct) : 0;
  const clampedWidth = Math.min(100, safePct);
  const roundedVal = Math.round(safePct);

  return (
    <div
      role="progressbar"
      aria-label={`Progreso mensual de ${categoryLabel}`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={roundedVal}
      className={cn(
        "relative w-full overflow-hidden rounded-full bg-surface-subtle",
        compact ? "h-1.5" : "h-2",
      )}
    >
      <div
        className={cn(
          "h-full rounded-full transition-[width,max-height] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
          FILL_BY_STATUS[status],
        )}
        style={{ width: `${clampedWidth}%` }}
      />
      {thresholdMark > 0 && thresholdMark < 100 && (
        <span
          aria-hidden="true"
          className="absolute inset-y-0 w-px bg-foreground/25"
          style={{ left: `${thresholdMark}%` }}
        />
      )}
    </div>
  );
});
