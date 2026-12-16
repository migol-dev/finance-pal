import { memo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { fmt } from "@/lib/finance";
import { PageHeader } from "@/components/app/PageHeader";
import { ExportDialog } from "@/components/export/ExportDialog";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  PiggyBank,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { useAnualData } from "./hooks/useAnualData";
import { YoyBadge } from "./YoyBadges";
import { AnualGeneralTab } from "./tabs/AnualGeneralTab";
import { AnualCategoriasTab } from "./tabs/AnualCategoriasTab";
import { AnualMetodosTab } from "./tabs/AnualMetodosTab";
import { AnualMetasTab } from "./tabs/AnualMetasTab";
import type { AnualTab } from "./types";

const YEAR_TABS = [
  { key: "general" as const, label: "General" },
  { key: "categorias" as const, label: "Categorías" },
  { key: "metodos" as const, label: "Métodos" },
  { key: "metas" as const, label: "Metas" },
] as const;

function AnualExportButton({ onExport }: { onExport: () => void }) {
  return (
    <button
      type="button"
      onClick={onExport}
      aria-label="Exportar CSV o PDF"
      className="size-11 min-w-[44px] min-h-[44px] rounded-lg bg-card border border-border-subtle flex items-center justify-center text-muted-foreground hover:text-foreground active:scale-[0.98] transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <Download className="size-4" strokeWidth={1.75} aria-hidden="true" />
    </button>
  );
}

function AnualYearBar({
  activeYear,
  activeMonth,
  savingsRate,
  avgNet,
  onSetActive,
}: {
  activeYear: number;
  activeMonth: number;
  savingsRate: number;
  avgNet: number;
  onSetActive: (year: number, month: number) => void;
}) {
  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-4 border-b border-border-subtle pb-5">
      <div className="flex items-center gap-2">
        <span className="text-xs uppercase font-mono-tabular tracking-wider text-muted-foreground">
          EJERCICIO FISCAL
        </span>
        <div className="inline-flex items-center gap-1 rounded-xl bg-card border border-border-subtle p-1">
          <button
            type="button"
            onClick={() => onSetActive(activeYear - 1, activeMonth)}
            className="size-9 sm:size-8 min-w-[36px] sm:min-w-[32px] h-9 sm:h-8 rounded-lg hover:bg-muted flex items-center justify-center transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            aria-label="Año anterior"
          >
            <ChevronLeft className="size-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
          <span className="px-3 h-9 sm:h-8 flex items-center text-sm font-bold font-mono-tabular tracking-tight">
            {activeYear}
          </span>
          <button
            type="button"
            onClick={() => onSetActive(activeYear + 1, activeMonth)}
            className="size-9 sm:size-8 min-w-[36px] sm:min-w-[32px] h-9 sm:h-8 rounded-lg hover:bg-muted flex items-center justify-center transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            aria-label="Año siguiente"
          >
            <ChevronRight className="size-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="flex items-center gap-4 text-xs font-mono-tabular">
        <div>
          <span className="text-muted-foreground block">Tasa de ahorro:</span>
          <span className="font-bold text-success text-sm tabular-nums">{savingsRate.toFixed(1)}%</span>
        </div>
        <div className="h-6 w-px bg-border-subtle" />
        <div>
          <span className="text-muted-foreground block">Promedio mensual neto:</span>
          <span
            className={`font-bold text-sm tabular-nums ${avgNet >= 0 ? "text-success" : "text-destructive"}`}
          >
            {fmt(avgNet)}
          </span>
        </div>
      </div>
    </div>
  );
}

function AnualHero({
  activeYear,
  net,
  prevNet,
  income,
  expense,
  saving,
  avgIncome,
  avgExpense,
  savingsRate,
}: {
  activeYear: number;
  net: number;
  prevNet: number;
  income: number;
  expense: number;
  saving: number;
  avgIncome: number;
  avgExpense: number;
  savingsRate: number;
}) {
  return (
    <div className="rounded-xl border border-border-subtle bg-card p-6 sm:p-8 relative overflow-hidden">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs uppercase tracking-wider font-mono-tabular text-muted-foreground">
              SUPERÁVIT / FLUJO NETO ACUMULADO
            </span>
            <span className="text-[10px] font-mono-tabular px-2 py-0.5 rounded bg-surface-subtle border border-border-subtle">
              {activeYear}
            </span>
          </div>
          <p className="font-display text-4xl sm:text-5xl lg:text-6xl font-normal tracking-tight text-foreground">
            {fmt(net)}
          </p>
          <div className="mt-3 flex items-center gap-2 text-xs font-mono-tabular">
            <YoyBadge current={net} previous={prevNet} />
            <span className="text-muted-foreground">
              vs {fmt(prevNet)} en {activeYear - 1}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4 border-t md:border-t-0 md:border-l border-border-subtle pt-4 md:pt-0 md:pl-6">
          <div>
            <p className="text-[11px] uppercase tracking-wider font-mono-tabular text-muted-foreground flex items-center gap-1">
              <TrendingUp className="size-3 text-success" strokeWidth={1.5} aria-hidden="true" />
              Ingresos
            </p>
            <p className="font-mono-tabular text-sm sm:text-base font-semibold mt-1 text-success">
              {fmt(income)}
            </p>
            <p className="text-[10px] text-muted-foreground font-mono-tabular">
              Prom: {fmt(avgIncome)}
            </p>
          </div>

          <div>
            <p className="text-[11px] uppercase tracking-wider font-mono-tabular text-muted-foreground flex items-center gap-1">
              <TrendingDown className="size-3 text-destructive" strokeWidth={1.5} aria-hidden="true" />
              Gastos
            </p>
            <p className="font-mono-tabular text-sm sm:text-base font-semibold mt-1 text-destructive">
              {fmt(expense)}
            </p>
            <p className="text-[10px] text-muted-foreground font-mono-tabular">
              Prom: {fmt(avgExpense)}
            </p>
          </div>

          <div>
            <p className="text-[11px] uppercase tracking-wider font-mono-tabular text-muted-foreground flex items-center gap-1">
              <PiggyBank className="size-3 text-primary" strokeWidth={1.5} aria-hidden="true" />
              Ahorro
            </p>
            <p className="font-mono-tabular text-sm sm:text-base font-semibold mt-1 text-primary">
              {fmt(saving)}
            </p>
            <p className="text-[10px] text-muted-foreground font-mono-tabular">
              {savingsRate.toFixed(1)}% tasa
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function AnualTabList({
  tab,
  onTabChange,
}: {
  tab: AnualTab;
  onTabChange: (tab: AnualTab) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="Vistas del resumen anual"
      className="w-full grid grid-cols-4 gap-1.5 p-1.5 rounded-xl bg-surface-subtle border border-border-subtle"
    >
      {YEAR_TABS.map((t) => {
        const active = tab === t.key;
        return (
          <button
            key={t.key}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onTabChange(t.key)}
            className={`min-h-[42px] px-2 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none flex items-center justify-center text-center select-none active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              active
                ? "bg-card text-foreground border border-border-subtle shadow-xs font-bold"
                : "text-muted-foreground hover:text-foreground border border-transparent"
            }`}
          >
            <span>{t.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export const AnualV2 = memo(function AnualV2() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<AnualTab>("general");
  const [exportOpen, setExportOpen] = useState(false);
  const {
    activeYear,
    activeMonth,
    setActive,
    customCategories,
    monthly,
    totals,
    totalsPrev,
    avg,
    savingsRate,
    bestNet,
    worstNet,
    topExpenseMonth,
    byCategory,
    topConcepts,
    byMethod,
    goalsThisYear,
    debtsYear,
    maxMonthValue,
  } = useAnualData();

  const handleSelectMonth = (monthIdx: number) => {
    setActive(activeYear, monthIdx);
    navigate("/");
  };

  return (
    <div className="min-h-screen pb-32 text-foreground">
      <PageHeader
        title="Resumen Anual"
        subtitle={`Visión macroeconómica y desempeño integral de ${activeYear}`}
        actions={<AnualExportButton onExport={() => setExportOpen(true)} />}
      />

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-0 pt-4 space-y-6">
        <AnualYearBar
          activeYear={activeYear}
          activeMonth={activeMonth}
          savingsRate={savingsRate}
          avgNet={avg.net}
          onSetActive={setActive}
        />

        <AnualHero
          activeYear={activeYear}
          net={totals.net}
          prevNet={totalsPrev.net}
          income={totals.income}
          expense={totals.expense}
          saving={totals.saving}
          avgIncome={avg.income}
          avgExpense={avg.expense}
          savingsRate={savingsRate}
        />

        <AnualTabList tab={tab} onTabChange={setTab} />

        {tab === "general" && (
          <AnualGeneralTab
            activeYear={activeYear}
            monthly={monthly}
            totals={totals}
            totalsPrev={totalsPrev}
            bestNet={bestNet}
            worstNet={worstNet}
            topExpenseMonth={topExpenseMonth}
            debtsYear={debtsYear}
            maxMonthValue={maxMonthValue}
            onSelectMonth={handleSelectMonth}
          />
        )}

        {tab === "categorias" && (
          <AnualCategoriasTab
            activeYear={activeYear}
            totalExpense={totals.expense}
            byCategory={byCategory}
            topConcepts={topConcepts}
            customCategories={customCategories}
          />
        )}

        {tab === "metodos" && <AnualMetodosTab activeYear={activeYear} byMethod={byMethod} />}

        {tab === "metas" && (
          <AnualMetasTab
            activeYear={activeYear}
            goalsThisYear={goalsThisYear}
            onNavigateMetas={() => navigate("/metas")}
          />
        )}
      </div>

      <ExportDialog
        open={exportOpen}
        onOpenChange={setExportOpen}
        defaultFormat="csv"
        defaultScope="annual"
        annualSummary={{ monthly, totals, savingsRate }}
      />
    </div>
  );
});

export default AnualV2;
