import { fmt } from "@/lib/finance";
import { motion } from "@/lib/framer";
import { PiggyBank, TrendingDown, TrendingUp } from "lucide-react";

interface MonthlyStatsGridProps {
  income: number;
  expense: number;
  saving: number;
  savingRate: number;
  mask: (s: string) => string;
}

export function MonthlyStatsGrid({
  income,
  expense,
  saving,
  savingRate,
  mask,
}: MonthlyStatsGridProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-display-v2 text-base font-bold text-foreground">Flujo del Mes</h2>
        <span className="text-xs font-mono-tabular text-muted-foreground">
          Tasa de ahorro:{" "}
          <strong className="text-primary font-bold">
            {savingRate.toFixed(1)}%
          </strong>
        </span>
      </div>

      <div className="grid grid-cols-3 gap-4 pt-1">
        <div className="border-l-2 border-emerald-500/80 pl-3 py-1">
          <div className="flex items-center gap-1.5 text-muted-foreground text-xs">
            <TrendingUp className="size-3.5 text-emerald-500" strokeWidth={1.5} />
            <span>Ingresos</span>
          </div>
          <p className="font-mono-tabular font-bold text-sm sm:text-base text-foreground mt-0.5 truncate">
            {mask(fmt(income))}
          </p>
        </div>

        <div className="border-l-2 border-destructive/80 pl-3 py-1">
          <div className="flex items-center gap-1.5 text-muted-foreground text-xs">
            <TrendingDown className="size-3.5 text-destructive" strokeWidth={1.5} />
            <span>Gastos</span>
          </div>
          <p className="font-mono-tabular font-bold text-sm sm:text-base text-foreground mt-0.5 truncate">
            {mask(fmt(expense))}
          </p>
        </div>

        <div className="border-l-2 border-secondary/80 pl-3 py-1">
          <div className="flex items-center gap-1.5 text-muted-foreground text-xs">
            <PiggyBank className="size-3.5 text-secondary" strokeWidth={1.5} />
            <span>Ahorro</span>
          </div>
          <p className="font-mono-tabular font-bold text-sm sm:text-base text-foreground mt-0.5 truncate">
            {mask(fmt(saving))}
          </p>
        </div>
      </div>

      <div className="space-y-1.5 pt-2">
        <div className="h-1.5 rounded-full bg-muted overflow-hidden">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${Math.min(100, savingRate)}%` }}
            transition={{ duration: 0.8, ease: "easeOut" }}
            className="h-full bg-primary rounded-full"
          />
        </div>
      </div>
    </div>
  );
}
