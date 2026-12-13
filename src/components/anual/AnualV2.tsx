import { memo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { fmt } from "@/lib/finance";
import { Header } from "@/components/app/Header";
import { ExportDialog } from "@/components/export/ExportDialog";
import { ChevronLeft, ChevronRight, Download, PiggyBank, TrendingDown, TrendingUp } from "lucide-react";
import { useAnualData } from "./hooks/useAnualData";
import { YoyBadge } from "./YoyBadges";
import { AnualGeneralTab } from "./tabs/AnualGeneralTab";
import { AnualCategoriasTab } from "./tabs/AnualCategoriasTab";
import { AnualMetodosTab } from "./tabs/AnualMetodosTab";
import { AnualMetasTab } from "./tabs/AnualMetasTab";
import type { AnualTab } from "./types";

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
    <div className="min-h-screen pb-32 bg-[#FAF8F5] dark:bg-[#0C0C0B] text-[#191918] dark:text-[#EDEDED]">
      <Header
        title="Resumen Anual"
        subtitle={`Visión macroeconómica y desempeño integral de ${activeYear}`}
        action={
          <button
            onClick={() => setExportOpen(true)}
            className="size-11 min-w-[44px] min-h-[44px] rounded-xl bg-white dark:bg-[#141413] border border-[#E4E0D8] dark:border-white/10 flex items-center justify-center text-muted-foreground hover:text-foreground active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2383E2]"
            aria-label="Exportar CSV o PDF"
          >
            <Download className="size-4" strokeWidth={1.5} />
          </button>
        }
      />

      <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-6">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 border-b border-[#E4E0D8] dark:border-white/10 pb-5">
          <div className="flex items-center gap-2">
            <span className="text-xs uppercase font-mono-tabular tracking-wider text-[#6E6A63] dark:text-[#8E8D8A]">
              EJERCICIO FISCAL
            </span>
            <div className="inline-flex items-center gap-1 rounded-xl bg-white dark:bg-[#141413] border border-[#E4E0D8] dark:border-white/10 p-1">
              <button
                onClick={() => setActive(activeYear - 1, activeMonth)}
                className="size-9 sm:size-8 min-w-[36px] sm:min-w-[32px] h-9 sm:h-8 rounded-lg hover:bg-[#F2EFE9] dark:hover:bg-white/5 flex items-center justify-center transition active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2383E2]"
                aria-label="Año anterior"
              >
                <ChevronLeft className="size-4" strokeWidth={1.75} />
              </button>
              <span className="px-3 h-9 sm:h-8 flex items-center text-sm font-bold font-mono-tabular tracking-tight">
                {activeYear}
              </span>
              <button
                onClick={() => setActive(activeYear + 1, activeMonth)}
                className="size-9 sm:size-8 min-w-[36px] sm:min-w-[32px] h-9 sm:h-8 rounded-lg hover:bg-[#F2EFE9] dark:hover:bg-white/5 flex items-center justify-center transition active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2383E2]"
                aria-label="Año siguiente"
              >
                <ChevronRight className="size-4" strokeWidth={1.75} />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs font-mono-tabular">
            <div>
              <span className="text-[#6E6A63] dark:text-[#8E8D8A] block">Tasa de ahorro:</span>
              <span className="font-bold text-[#1F7A5A] text-sm tabular-nums">{savingsRate.toFixed(1)}%</span>
            </div>
            <div className="h-6 w-px bg-[#E4E0D8] dark:bg-white/10" />
            <div>
              <span className="text-[#6E6A63] dark:text-[#8E8D8A] block">Promedio mensual neto:</span>
              <span className={`font-bold text-sm tabular-nums ${avg.net >= 0 ? "text-[#1F7A5A]" : "text-[#C86446]"}`}>
                {fmt(avg.net)}
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-[#E4E0D8] dark:border-white/10 bg-white dark:bg-[#141413] p-6 sm:p-8 relative overflow-hidden">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <span className="text-xs uppercase tracking-wider font-mono-tabular text-[#6E6A63] dark:text-[#8E8D8A]">
                  SUPERÁVIT / FLUJO NETO ACUMULADO
                </span>
                <span className="text-[10px] font-mono-tabular px-2 py-0.5 rounded bg-[#F2EFE9] dark:bg-white/5 border border-[#E4E0D8] dark:border-white/10">
                  {activeYear}
                </span>
              </div>
              <p className="font-display-v2 text-4xl sm:text-5xl lg:text-6xl font-normal tracking-tight text-[#191918] dark:text-[#EDEDED]">
                {fmt(totals.net)}
              </p>
              <div className="mt-3 flex items-center gap-2 text-xs font-mono-tabular">
                <YoyBadge current={totals.net} previous={totalsPrev.net} />
                <span className="text-[#6E6A63] dark:text-[#8E8D8A]">
                  vs {fmt(totalsPrev.net)} en {activeYear - 1}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4 border-t md:border-t-0 md:border-l border-[#E4E0D8] dark:border-white/10 pt-4 md:pt-0 md:pl-6">
              <div>
                <p className="text-[11px] uppercase tracking-wider font-mono-tabular text-[#6E6A63] dark:text-[#8E8D8A] flex items-center gap-1">
                  <TrendingUp className="size-3 text-[#1F7A5A]" strokeWidth={1.5} />
                  Ingresos
                </p>
                <p className="font-mono-tabular text-sm sm:text-base font-semibold mt-1 text-[#1F7A5A]">
                  {fmt(totals.income)}
                </p>
                <p className="text-[10px] text-[#6E6A63] dark:text-[#8E8D8A] font-mono-tabular">
                  Prom: {fmt(avg.income)}
                </p>
              </div>

              <div>
                <p className="text-[11px] uppercase tracking-wider font-mono-tabular text-[#6E6A63] dark:text-[#8E8D8A] flex items-center gap-1">
                  <TrendingDown className="size-3 text-[#C86446]" strokeWidth={1.5} />
                  Gastos
                </p>
                <p className="font-mono-tabular text-sm sm:text-base font-semibold mt-1 text-[#C86446]">
                  {fmt(totals.expense)}
                </p>
                <p className="text-[10px] text-[#6E6A63] dark:text-[#8E8D8A] font-mono-tabular">
                  Prom: {fmt(avg.expense)}
                </p>
              </div>

              <div>
                <p className="text-[11px] uppercase tracking-wider font-mono-tabular text-[#6E6A63] dark:text-[#8E8D8A] flex items-center gap-1">
                  <PiggyBank className="size-3 text-[#2383E2]" strokeWidth={1.5} />
                  Ahorro
                </p>
                <p className="font-mono-tabular text-sm sm:text-base font-semibold mt-1 text-[#2383E2]">
                  {fmt(totals.saving)}
                </p>
                <p className="text-[10px] text-[#6E6A63] dark:text-[#8E8D8A] font-mono-tabular">
                  {savingsRate.toFixed(1)}% tasa
                </p>
              </div>
            </div>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Vistas del resumen anual"
          className="w-full grid grid-cols-4 gap-1.5 p-1.5 rounded-2xl bg-[#F2EFE9] dark:bg-[#141413] border border-[#E4E0D8] dark:border-white/10"
        >
          {(
            [
              { key: "general" as const, label: "General" },
              { key: "categorias" as const, label: "Categorías" },
              { key: "metodos" as const, label: "Métodos" },
              { key: "metas" as const, label: "Metas" },
            ] as const
          ).map((t) => {
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setTab(t.key)}
                className={`min-h-[42px] px-2 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center justify-center text-center select-none active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2383E2] ${
                  active
                    ? "bg-white dark:bg-[#1C1C1A] text-[#191918] dark:text-[#EDEDED] border border-[#E4E0D8] dark:border-white/15 shadow-xs font-bold"
                    : "text-[#6E6A63] dark:text-[#A09E97] hover:text-[#191918] dark:hover:text-[#EDEDED] hover:bg-white/50 dark:hover:bg-white/[0.03] border border-transparent"
                }`}
              >
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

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
