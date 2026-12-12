import { MONTHS, fmt } from "@/lib/finance";
import SimpleAreaChart from "@/components/ui/SimpleAreaChart";
import { AlertTriangle, ArrowDownRight, ArrowUpRight, TrendingDown, Trophy } from "lucide-react";
import { YoyTile } from "../YoyBadges";
import type { AnualTotals, DebtsYearSummary, MonthRow } from "../types";

interface AnualGeneralTabProps {
  activeYear: number;
  monthly: MonthRow[];
  totals: AnualTotals;
  totalsPrev: AnualTotals;
  bestNet: MonthRow | null;
  worstNet: MonthRow | null;
  topExpenseMonth: MonthRow | null;
  debtsYear: DebtsYearSummary;
  maxMonthValue: number;
  onSelectMonth: (monthIdx: number) => void;
}

export function AnualGeneralTab({
  activeYear,
  monthly,
  totals,
  totalsPrev,
  bestNet,
  worstNet,
  topExpenseMonth,
  debtsYear,
  maxMonthValue,
  onSelectMonth,
}: AnualGeneralTabProps) {
  return (
    <div className="space-y-6">
      {(bestNet || worstNet || topExpenseMonth) && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {bestNet && (
            <button
              onClick={() => onSelectMonth(bestNet.idx)}
              className="p-4 rounded-xl border border-[#E4E0D8] dark:border-white/10 bg-white dark:bg-[#141413] text-left active:scale-[0.98] transition hover:border-[#1F7A5A]/50 min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F7A5A]"
            >
              <div className="flex items-center justify-between text-xs text-[#1F7A5A] font-bold">
                <span className="flex items-center gap-1.5">
                  <Trophy className="size-3.5" strokeWidth={1.5} />
                  Mejor Mes
                </span>
                <ArrowUpRight className="size-3.5" />
              </div>
              <p className="font-display-v2 text-lg font-normal mt-1.5">{MONTHS[bestNet.idx]}</p>
              <p className="text-xs font-mono-tabular text-[#1F7A5A] mt-0.5 font-semibold">
                Neto {fmt(bestNet.Neto)}
              </p>
            </button>
          )}

          {worstNet && worstNet.Neto < 0 && (
            <button
              onClick={() => onSelectMonth(worstNet.idx)}
              className="p-4 rounded-xl border border-[#E4E0D8] dark:border-white/10 bg-white dark:bg-[#141413] text-left active:scale-[0.98] transition hover:border-[#C86446]/50 min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C86446]"
            >
              <div className="flex items-center justify-between text-xs text-[#C86446] font-bold">
                <span className="flex items-center gap-1.5">
                  <AlertTriangle className="size-3.5" strokeWidth={1.5} />
                  Mes con Déficit
                </span>
                <ArrowDownRight className="size-3.5" />
              </div>
              <p className="font-display-v2 text-lg font-normal mt-1.5">{MONTHS[worstNet.idx]}</p>
              <p className="text-xs font-mono-tabular text-[#C86446] mt-0.5 font-semibold">
                Neto {fmt(worstNet.Neto)}
              </p>
            </button>
          )}

          {topExpenseMonth && (
            <button
              onClick={() => onSelectMonth(topExpenseMonth.idx)}
              className="p-4 rounded-xl border border-[#E4E0D8] dark:border-white/10 bg-white dark:bg-[#141413] text-left active:scale-[0.98] transition hover:border-[#D9730D]/50 min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9730D]"
            >
              <div className="flex items-center justify-between text-xs text-[#D9730D] font-bold">
                <span className="flex items-center gap-1.5">
                  <TrendingDown className="size-3.5" strokeWidth={1.5} />
                  Mayor Gasto
                </span>
                <ArrowUpRight className="size-3.5" />
              </div>
              <p className="font-display-v2 text-lg font-normal mt-1.5">{MONTHS[topExpenseMonth.idx]}</p>
              <p className="text-xs font-mono-tabular text-[#D9730D] mt-0.5 font-semibold">
                Gastos {fmt(topExpenseMonth.Gastos)}
              </p>
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          <div className="rounded-2xl border border-[#E4E0D8] dark:border-white/10 bg-white dark:bg-[#141413] p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display-v2 text-base font-normal">
                Flujo Mensual: Ingresos vs Gastos
              </h3>
              <span className="text-[11px] font-mono-tabular text-[#6E6A63] dark:text-[#8E8D8A]">
                12 Meses
              </span>
            </div>
            <SimpleAreaChart
              data={monthly}
              xKey="mes"
              height={220}
              series={[
                {
                  key: "Ingresos",
                  label: "Ingresos",
                  color: "#1F7A5A",
                  type: "area",
                  formatter: (v) => fmt(Number(v)),
                },
                {
                  key: "Gastos",
                  label: "Gastos",
                  color: "#C86446",
                  type: "area",
                  formatter: (v) => fmt(Number(v)),
                },
              ]}
            />
          </div>

          <div className="rounded-2xl border border-[#E4E0D8] dark:border-white/10 bg-white dark:bg-[#141413] p-5 overflow-x-auto no-scrollbar">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display-v2 text-base font-normal">Detalle por Mes</h3>
              <span className="text-[11px] font-mono-tabular text-[#6E6A63] dark:text-[#8E8D8A]">
                Haz clic en un mes para examinarlo
              </span>
            </div>

            <table className="w-full text-xs font-mono-tabular min-w-[420px]">
              <thead>
                <tr className="border-b border-[#E4E0D8] dark:border-white/10 text-[#6E6A63] dark:text-[#8E8D8A] text-left">
                  <th className="pb-2.5 font-semibold">Mes</th>
                  <th className="pb-2.5 text-right font-semibold">Ingresos</th>
                  <th className="pb-2.5 text-right font-semibold">Gastos</th>
                  <th className="pb-2.5 text-right font-semibold">Neto</th>
                  <th className="pb-2.5 text-right font-semibold">Tasa</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E0D8]/60 dark:divide-white/5">
                {monthly.map((d) => (
                  <tr
                    key={d.mes}
                    role="button"
                    tabIndex={0}
                    aria-label={`Ver detalle mensual de ${d.mes} ${activeYear}`}
                    onClick={() => onSelectMonth(d.idx)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onSelectMonth(d.idx);
                      }
                    }}
                    className="hover:bg-[#F2EFE9]/50 dark:hover:bg-white/[0.02] cursor-pointer transition-colors group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2383E2]"
                  >
                    <td className="py-2.5 font-bold text-foreground flex items-center gap-2">
                      <span>{d.mes}</span>
                      <div className="hidden sm:flex items-center gap-1 w-20 h-1.5 bg-[#F2EFE9] dark:bg-white/5 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#1F7A5A] rounded-full"
                          style={{ width: `${Math.min(100, (d.Ingresos / maxMonthValue) * 100)}%` }}
                        />
                      </div>
                    </td>
                    <td className="py-2.5 text-right text-[#1F7A5A] font-semibold tabular-nums">
                      {fmt(d.Ingresos)}
                    </td>
                    <td className="py-2.5 text-right text-[#C86446] font-semibold tabular-nums">
                      {fmt(d.Gastos)}
                    </td>
                    <td
                      className={`py-2.5 text-right font-bold tabular-nums ${
                        d.Neto >= 0 ? "text-[#1F7A5A]" : "text-[#C86446]"
                      }`}
                    >
                      {fmt(d.Neto)}
                    </td>
                    <td className="py-2.5 text-right text-[#6E6A63] dark:text-[#8E8D8A] tabular-nums">
                      {d.Tasa}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-2xl border border-[#E4E0D8] dark:border-white/10 bg-white dark:bg-[#141413] p-5 space-y-4">
            <h3 className="font-display-v2 text-base font-normal">
              Comparativa Anual ({activeYear} vs {activeYear - 1})
            </h3>

            <div className="grid grid-cols-2 gap-3">
              <YoyTile
                label="Ingresos"
                current={totals.income}
                previous={totalsPrev.income}
                positiveIsGood={true}
              />
              <YoyTile
                label="Gastos"
                current={totals.expense}
                previous={totalsPrev.expense}
                positiveIsGood={false}
              />
              <YoyTile
                label="Ahorro"
                current={totals.saving}
                previous={totalsPrev.saving}
                positiveIsGood={true}
              />
              <YoyTile
                label="Neto"
                current={totals.net}
                previous={totalsPrev.net}
                positiveIsGood={true}
              />
            </div>
          </div>

          <div className="rounded-2xl border border-[#E4E0D8] dark:border-white/10 bg-white dark:bg-[#141413] p-5">
            <h3 className="font-display-v2 text-base font-normal mb-3">
              Curva de Superávit Mensual
            </h3>
            <SimpleAreaChart
              data={monthly}
              xKey="mes"
              height={160}
              series={[
                {
                  key: "Neto",
                  label: "Neto",
                  color: "#2383E2",
                  type: "line",
                  formatter: (v) => fmt(Number(v)),
                },
              ]}
            />
          </div>

          {debtsYear.lent + debtsYear.collected + debtsYear.outstanding > 0 && (
            <div className="rounded-2xl border border-[#E4E0D8] dark:border-white/10 bg-white dark:bg-[#141413] p-5 space-y-3">
              <h3 className="font-display-v2 text-base font-normal">
                Flujo de Préstamos y Deudas
              </h3>
              <div className="grid grid-cols-3 gap-2 text-center font-mono-tabular">
                <div className="p-2.5 rounded-xl bg-[#FAF8F5] dark:bg-white/[0.02] border border-[#E4E0D8]/60 dark:border-white/5">
                  <p className="text-[10px] uppercase text-[#6E6A63] dark:text-[#8E8D8A]">Prestado</p>
                  <p className="text-xs font-bold mt-1 text-[#D9730D]">{fmt(debtsYear.lent)}</p>
                </div>
                <div className="p-2.5 rounded-xl bg-[#FAF8F5] dark:bg-white/[0.02] border border-[#E4E0D8]/60 dark:border-white/5">
                  <p className="text-[10px] uppercase text-[#6E6A63] dark:text-[#8E8D8A]">Cobrado</p>
                  <p className="text-xs font-bold mt-1 text-[#1F7A5A]">{fmt(debtsYear.collected)}</p>
                </div>
                <div className="p-2.5 rounded-xl bg-[#FAF8F5] dark:bg-white/[0.02] border border-[#E4E0D8]/60 dark:border-white/5">
                  <p className="text-[10px] uppercase text-[#6E6A63] dark:text-[#8E8D8A]">Por Cobrar</p>
                  <p className="text-xs font-bold mt-1 text-[#C86446]">{fmt(debtsYear.outstanding)}</p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
