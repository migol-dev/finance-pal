import { MONTHS, fmt } from "@/lib/finance";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";

interface BalanceHeroCardProps {
  activeMonth: number;
  activeYear: number;
  trend: "up" | "down" | "flat";
  formattedPercent: string;
  mask: (s: string) => string;
  wealthBreakdown: {
    netWorth: number;
    monthlyNetFlow: number;
    totalAssets: number;
    liabilities: number;
    liquidAssets: number;
    receivables: number;
    goalsSaved: number;
  };
}

const TREND_BASE =
  "inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-mono-tabular font-semibold border";
const TREND_UP = "bg-primary/10 text-primary border-primary/20";
const TREND_DOWN = "bg-destructive/10 text-destructive border-destructive/20";
const TREND_FLAT = "bg-muted text-muted-foreground border-border-subtle";

function trendTone(trend: BalanceHeroCardProps["trend"]): string {
  if (trend === "up") return TREND_UP;
  if (trend === "down") return TREND_DOWN;
  return TREND_FLAT;
}

function TrendIcon({ trend }: { trend: BalanceHeroCardProps["trend"] }) {
  if (trend === "up") return <ArrowUpRight className="size-3.5" strokeWidth={1.75} />;
  if (trend === "down") return <ArrowDownRight className="size-3.5" strokeWidth={1.75} />;
  return <Minus className="size-3.5" strokeWidth={1.75} />;
}

function AssetBreakdownRows({
  mask,
  wealthBreakdown,
}: Pick<BalanceHeroCardProps, "mask" | "wealthBreakdown">) {
  return (
    <>
      <div className="flex items-center justify-between gap-x-4 gap-y-2 text-xs font-mono-tabular flex-wrap">
        <div className="flex items-center gap-2 shrink-0">
          <span className="size-2 rounded-full bg-primary shrink-0" aria-hidden="true" />
          <span className="text-muted-foreground font-sans">
            Lo que tienes:
            <span className="sr-only">Activos Totales:</span>
          </span>
          <span className="font-semibold text-foreground">
            {mask(fmt(wealthBreakdown.totalAssets))}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="size-2 rounded-full bg-destructive shrink-0" aria-hidden="true" />
          <span className="text-muted-foreground font-sans">
            Lo que debes:
            <span className="sr-only">Pasivos / Obligaciones:</span>
          </span>
          <span className="font-semibold text-foreground">
            {mask(fmt(wealthBreakdown.liabilities))}
          </span>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between text-xs text-muted-foreground gap-2">
        <span>
          Disponibles en cuentas y efectivo:{" "}
          <strong className="text-foreground font-mono-tabular">
            {mask(fmt(wealthBreakdown.liquidAssets))}
          </strong>
        </span>
        {wealthBreakdown.receivables > 0 && (
          <span>
            Por cobrar:{" "}
            <strong className="text-foreground font-mono-tabular">
              {mask(fmt(wealthBreakdown.receivables))}
            </strong>
          </span>
        )}
        {wealthBreakdown.goalsSaved > 0 && (
          <span>
            En metas de ahorro:{" "}
            <strong className="text-foreground font-mono-tabular">
              {mask(fmt(wealthBreakdown.goalsSaved))}
            </strong>
          </span>
        )}
      </div>
    </>
  );
}

export function BalanceHeroCard({
  activeMonth,
  activeYear,
  trend,
  formattedPercent,
  mask,
  wealthBreakdown,
}: BalanceHeroCardProps) {
  const totalBase = wealthBreakdown.totalAssets + wealthBreakdown.liabilities;
  const assetsPct = totalBase > 0 ? (wealthBreakdown.totalAssets / totalBase) * 100 : 100;
  const liabilitiesPct = totalBase > 0 ? (wealthBreakdown.liabilities / totalBase) * 100 : 0;

  return (
    <section aria-label="Resumen de patrimonio" className="pt-2">
      <div className="flex items-baseline justify-between gap-4 flex-wrap">
        <div>
          <p className="text-xs font-medium text-muted-foreground">
            Tu dinero total
            <span className="sr-only">Patrimonio Neto Total</span>
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">Lo que tienes menos lo que debes</p>
          <div className="flex items-baseline gap-3 mt-1.5 flex-wrap">
            <span className="font-display font-mono-tabular text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-tight text-foreground">
              {mask(fmt(wealthBreakdown.netWorth))}
            </span>
            <div className={`${TREND_BASE} ${trendTone(trend)}`}>
              <TrendIcon trend={trend} />
              <span>
                {trend === "up" ? "+" : ""}
                {mask(fmt(wealthBreakdown.monthlyNetFlow))}
              </span>
              <span className="opacity-75">
                ({trend === "up" ? "+" : ""}
                {formattedPercent}%)
              </span>
            </div>
          </div>
        </div>

        <div className="text-right">
          <span className="text-xs text-muted-foreground block">Mes actual</span>
          <span className="text-xs font-mono-tabular text-foreground font-medium">
            {MONTHS[activeMonth]} {activeYear}
          </span>
        </div>
      </div>

      <div className="mt-6 pt-5 border-t border-border-subtle space-y-3">
        <div className="space-y-2">
          <AssetBreakdownRows mask={mask} wealthBreakdown={wealthBreakdown} />
        </div>
        <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden flex">
          <div
            className="h-full bg-primary transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
            style={{ width: `${assetsPct}%` }}
          />
          <div
            className="h-full bg-destructive transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
            style={{ width: `${liabilitiesPct}%` }}
          />
        </div>
      </div>
    </section>
  );
}
