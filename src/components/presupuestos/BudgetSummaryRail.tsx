import { memo } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { fmt } from "@/lib/finance";
import { BudgetProgressBar } from "./BudgetProgressBar";
import { cn } from "@/lib/utils";
import type { BudgetStatus } from "@/lib/budgets";

export type BudgetFilterMode = "active" | "warning" | "exceeded" | "archived";

interface BudgetSummaryRailProps {
  totalBudgeted: number;
  totalSpent: number;
  globalPct: number;
  globalStatus: BudgetStatus;
  counts: { active: number; warning: number; exceeded: number; archived: number };
  filter: BudgetFilterMode;
  onFilterChange: (next: BudgetFilterMode) => void;
  search: string;
  onSearchChange: (value: string) => void;
}

const FILTER_OPTIONS: Array<{ key: BudgetFilterMode; label: string }> = [
  { key: "active", label: "Activos" },
  { key: "warning", label: "En alerta" },
  { key: "exceeded", label: "Excedidos" },
  { key: "archived", label: "Archivados" },
];

function BudgetSummaryTotals({
  totalBudgeted,
  totalSpent,
  globalPct,
  globalStatus,
  counts,
}: Pick<BudgetSummaryRailProps, "totalBudgeted" | "totalSpent" | "globalPct" | "globalStatus" | "counts">) {
  return (
    <div className="space-y-3 border-b border-[#E4E0D8] dark:border-white/10 pb-5">
      <span className="text-[11px] font-mono-tabular uppercase tracking-wider text-muted-foreground">
        Presupuesto mensual total
      </span>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-2xl font-bold font-mono-tabular text-foreground">{fmt(totalSpent)}</span>
        <span className="text-xs font-mono-tabular text-muted-foreground">
          / {fmt(totalBudgeted)} ({Math.round(globalPct)}%)
        </span>
      </div>
      <BudgetProgressBar pct={globalPct} status={globalStatus} categoryLabel="presupuesto total" />
      <div className="grid grid-cols-3 gap-2 pt-2 text-xs font-mono-tabular">
        <div>
          <p className="text-muted-foreground text-[10px] uppercase">Activos</p>
          <p className="font-semibold text-foreground">{counts.active}</p>
        </div>
        <div>
          <p className="text-muted-foreground text-[10px] uppercase">En alerta</p>
          <p className="font-semibold text-[#D9730D] dark:text-amber-400">{counts.warning}</p>
        </div>
        <div>
          <p className="text-muted-foreground text-[10px] uppercase">Excedidos</p>
          <p className="font-semibold text-[#C86446] dark:text-rose-400">{counts.exceeded}</p>
        </div>
      </div>
    </div>
  );
}

function BudgetSummaryFilters({
  counts,
  filter,
  onFilterChange,
  search,
  onSearchChange,
}: Pick<BudgetSummaryRailProps, "counts" | "filter" | "onFilterChange" | "search" | "onSearchChange">) {
  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" strokeWidth={1.5} />
        <Input
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Buscar categoría..."
          aria-label="Buscar presupuesto por categoría"
          className="pl-9 h-10 rounded-xl text-xs"
        />
      </div>
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filtrar presupuestos">
        {FILTER_OPTIONS.map((opt) => (
          <button
            key={opt.key}
            type="button"
            role="tab"
            aria-selected={filter === opt.key}
            onClick={() => onFilterChange(opt.key)}
            className={cn(
              "px-3 py-1.5 rounded-lg text-xs font-medium transition border",
              filter === opt.key
                ? "bg-[#191918] text-white dark:bg-white dark:text-[#0C0C0B] border-transparent"
                : "bg-transparent border-[#E4E0D8] dark:border-white/10 text-muted-foreground hover:text-foreground",
            )}
          >
            {opt.label} ({counts[opt.key]})
          </button>
        ))}
      </div>
    </div>
  );
}

export const BudgetSummaryRail = memo(function BudgetSummaryRail(props: BudgetSummaryRailProps) {
  return (
    <aside className="lg:col-span-4 space-y-6 lg:border-r lg:border-[#E4E0D8] dark:lg:border-white/10 lg:pr-6">
      <BudgetSummaryTotals
        totalBudgeted={props.totalBudgeted}
        totalSpent={props.totalSpent}
        globalPct={props.globalPct}
        globalStatus={props.globalStatus}
        counts={props.counts}
      />
      <BudgetSummaryFilters
        counts={props.counts}
        filter={props.filter}
        onFilterChange={props.onFilterChange}
        search={props.search}
        onSearchChange={props.onSearchChange}
      />
    </aside>
  );
});
