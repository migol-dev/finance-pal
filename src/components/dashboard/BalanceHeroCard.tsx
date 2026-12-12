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
    <div className="relative pt-2">
      <div className="flex items-baseline justify-between gap-4 flex-wrap">
        <div>
          <p className="font-display-v2 text-xs uppercase tracking-widest font-semibold text-muted-foreground">
            Tu dinero total
            <span className="sr-only">Patrimonio Neto Total</span>
          </p>
          <p className="text-[11px] text-muted-foreground mt-0.5">Lo que tienes menos lo que debes</p>
          <div className="flex items-baseline gap-3 mt-1.5 flex-wrap">
            <span className="font-mono-tabular text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-foreground">
              {mask(fmt(wealthBreakdown.netWorth))}
            </span>
            <div
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-mono-tabular font-bold border ${
                trend === "up"
                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                  : trend === "down"
                  ? "bg-destructive/10 text-destructive border-destructive/20"
                  : "bg-muted text-muted-foreground border-border"
              }`}
            >
              {trend === "up" ? (
                <ArrowUpRight className="size-3.5" strokeWidth={1.75} />
              ) : trend === "down" ? (
                <ArrowDownRight className="size-3.5" strokeWidth={1.75} />
              ) : (
                <Minus className="size-3.5" strokeWidth={1.75} />
              )}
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
          <span className="text-[11px] text-muted-foreground uppercase tracking-wider block">
            Mes actual
            <span className="sr-only">Corte del periodo</span>
          </span>
          <span className="text-xs font-mono-tabular text-foreground/80 font-medium">
            {MONTHS[activeMonth]} {activeYear}
          </span>
        </div>
      </div>

      <div className="mt-6 pt-5 border-t border-[#E4E0D8] dark:border-white/10 space-y-2.5">
        <div className="flex items-center justify-between gap-x-4 gap-y-2 text-xs font-mono-tabular flex-wrap">
          <div className="flex items-center gap-2 shrink-0">
            <span className="size-2 rounded-full bg-primary shrink-0" />
            <span className="text-muted-foreground font-sans">
              Lo que tienes:
              <span className="sr-only">Activos Totales:</span>
            </span>
            <span className="font-semibold text-foreground">{mask(fmt(wealthBreakdown.totalAssets))}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="size-2 rounded-full bg-destructive shrink-0" />
            <span className="text-muted-foreground font-sans">
              Lo que debes:
              <span className="sr-only">Pasivos / Obligaciones:</span>
            </span>
            <span className="font-semibold text-foreground">{mask(fmt(wealthBreakdown.liabilities))}</span>
          </div>
        </div>

        <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden flex">
          <div className="h-full bg-primary transition-all duration-500" style={{ width: `${assetsPct}%` }} />
          <div
            className="h-full bg-destructive transition-all duration-500"
            style={{ width: `${liabilitiesPct}%` }}
          />
        </div>

        <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1 flex-wrap gap-2">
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
      </div>
    </div>
  );
}
