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
  ok: "bg-[#1F7A5A] dark:bg-emerald-500",
  warning: "bg-[#D9730D] dark:bg-amber-500",
  exceeded: "bg-[#C86446] dark:bg-rose-500",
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
        "relative w-full overflow-hidden rounded-full bg-[#E4E0D8]/60 dark:bg-white/[0.08]",
        compact ? "h-1.5" : "h-2",
      )}
    >
      <div
        className={cn(
          "h-full rounded-full transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
          FILL_BY_STATUS[status],
        )}
        style={{ width: `${clampedWidth}%` }}
      />
      {thresholdMark > 0 && thresholdMark < 100 && (
        <span
          aria-hidden="true"
          className="absolute inset-y-0 w-px bg-[#191918]/25 dark:bg-white/30"
          style={{ left: `${thresholdMark}%` }}
        />
      )}
    </div>
  );
});
