import { Debt, fmt, fmtDate, iconFor, isIOweDebt } from "@/lib/finance";
import { IconDisplay } from "@/components/app/IconDisplay";
import { Button } from "@/components/ui/button";
import { ArrowDownLeft, ArrowUpRight, Calendar, CheckCircle2, HandCoins } from "lucide-react";
import { getDebtAmortization } from "./debt-helpers";

interface DebtListSectionProps {
  totalDebtsCount: number;
  visibleDebts: Debt[];
  selectedId: string | null;
  onSelectDebt: (d: Debt) => void;
  onOpenNew: () => void;
  onResetFilters: () => void;
}

export function DebtListSection({
  totalDebtsCount,
  visibleDebts,
  selectedId,
  onSelectDebt,
  onOpenNew,
  onResetFilters,
}: DebtListSectionProps) {
  return (
    <section className="lg:col-span-7 space-y-3" aria-label="Lista de deudas">
      {totalDebtsCount === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#E4E0D8] dark:border-white/10 p-10 text-center flex flex-col items-center justify-center">
          <HandCoins className="size-8 text-muted-foreground mb-3" strokeWidth={1.5} />
          <h3 className="font-display-v2 text-lg font-semibold tracking-tight text-foreground mb-1">
            Sin deudas ni préstamos
          </h3>
          <p className="text-xs text-muted-foreground max-w-sm mb-4 leading-relaxed">
            Lleva el control de lo que debes y te deben fácilmente. Registra tu primer préstamo o compromiso financiero.
          </p>
          <Button
            onClick={onOpenNew}
            className="rounded-xl gradient-primary text-primary-foreground border-0 shadow-glow h-9 text-xs font-medium"
          >
            Registrar primera deuda
          </Button>
        </div>
      ) : visibleDebts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#E4E0D8] dark:border-white/10 p-8 text-center flex flex-col items-center justify-center">
          <p className="text-xs text-muted-foreground mb-3">
            No se encontraron deudas con los filtros seleccionados.
          </p>
          <Button variant="outline" size="sm" onClick={onResetFilters} className="text-xs rounded-lg">
            Restablecer filtros
          </Button>
        </div>
      ) : (
        visibleDebts.map((d) => {
          const { paid, pending, pct, settled } = getDebtAmortization(d);
          const isOwe = isIOweDebt(d);
          const isSelected = selectedId === d.id;

          return (
            <div
              key={d.id}
              onClick={() => onSelectDebt(d)}
              className={`group cursor-pointer rounded-2xl border p-4 transition-all duration-200 active:scale-[0.99] ${
                isSelected
                  ? "border-primary bg-primary/[0.03] ring-1 ring-primary shadow-xs"
                  : "border-[#E4E0D8] dark:border-white/10 bg-card hover:border-primary/40 hover:bg-muted/10"
              }`}
            >
              <div className="flex items-start justify-between gap-3 mb-2.5">
                <div className="flex items-center gap-3 min-w-0">
                  <IconDisplay icon={iconFor({ icon: d.icon, category: "Otros" })} size="md" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h4
                        className={`text-sm font-bold truncate ${
                          settled ? "line-through text-muted-foreground" : "text-foreground"
                        }`}
                      >
                        {d.person}
                      </h4>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border flex items-center gap-1 ${
                          isOwe
                            ? "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20"
                            : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20"
                        }`}
                      >
                        {isOwe ? (
                          <>
                            <ArrowUpRight className="size-2.5" /> Yo debo
                          </>
                        ) : (
                          <>
                            <ArrowDownLeft className="size-2.5" /> Me deben
                          </>
                        )}
                      </span>
                      {settled && (
                        <span className="text-[10px] font-bold uppercase bg-emerald-600 text-white px-2 py-0.2 rounded-full flex items-center gap-0.5">
                          <CheckCircle2 className="size-2.5" /> Saldada
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground truncate mt-0.5">{d.concept}</p>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <p className="text-sm font-bold font-mono-tabular text-foreground">{fmt(pending)}</p>
                  <p className="text-[11px] text-muted-foreground">Saldo pendiente</p>
                </div>
              </div>

              <div className="space-y-1 mt-3 pt-2.5 border-t border-[#E4E0D8]/60 dark:border-white/5">
                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>
                    Amortizado: <span className="font-mono-tabular font-medium text-foreground">{fmt(paid)}</span> de{" "}
                    <span className="font-mono-tabular">{fmt(d.amount)}</span>
                  </span>
                  <span className="font-mono-tabular font-semibold text-foreground">{pct.toFixed(0)}%</span>
                </div>
                <div className="h-2 rounded-full bg-muted overflow-hidden relative">
                  <div
                    style={{ width: `${pct}%` }}
                    className={`h-full rounded-full transition-all duration-500 ${
                      settled ? "bg-emerald-600" : isOwe ? "bg-rose-600" : "bg-emerald-600"
                    }`}
                  />
                </div>
              </div>

              {d.dueDate && (
                <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground mt-2">
                  <Calendar className="size-3" />
                  <span>Vence: {fmtDate(d.dueDate)}</span>
                </div>
              )}
            </div>
          );
        })
      )}
    </section>
  );
}
