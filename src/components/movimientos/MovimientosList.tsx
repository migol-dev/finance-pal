import { useFinanceData } from "@/hooks/useFinanceData";
import { Account, MONTHS, fmt, iconFor } from "@/lib/finance";
import { IconDisplay } from "@/components/app/IconDisplay";
import { Button } from "@/components/ui/button";
import { ChevronRight, Receipt } from "lucide-react";
import { formatInstallmentBadge } from "./transaction-form-utils";
import { GroupedDay, MovimientoRow, TxType } from "./types";

interface MovimientosListProps {
  groupedDays: GroupedDay[];
  selectedId: string | null;
  accounts: Account[];
  activeMonth: number;
  activeYear: number;
  hasActiveFilters: boolean;
  onResetFilters: () => void;
  onOpenNew: (type: TxType) => void;
  onSelectRow: (row: MovimientoRow) => void;
}

export function MovimientosList({
  groupedDays,
  selectedId,
  accounts,
  activeMonth,
  activeYear,
  hasActiveFilters,
  onResetFilters,
  onOpenNew,
  onSelectRow,
}: MovimientosListProps) {
  const { goals = [] } = useFinanceData();
  return (
    <section className="lg:col-span-7 space-y-6" aria-label="Lista cronológica de transacciones">
      {groupedDays.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border-subtle p-10 text-center flex flex-col items-center justify-center">
          <div className="size-12 rounded-full bg-muted/60 flex items-center justify-center mb-3 text-muted-foreground">
            <Receipt className="size-6" strokeWidth={1.5} />
          </div>
          <h3 className="font-semibold text-lg font-semibold tracking-tight text-foreground mb-1">
            Sin movimientos registrados
          </h3>
          <p className="text-xs text-muted-foreground max-w-sm mb-4 leading-relaxed">
            {hasActiveFilters
              ? "No se encontraron transacciones que coincidan con los filtros aplicados. Prueba restablecerlos."
              : `No hay registros en ${MONTHS[activeMonth]} de ${activeYear}. Comienza añadiendo tus gastos o ingresos.`}
          </p>
          {hasActiveFilters ? (
            <Button variant="outline" size="sm" onClick={onResetFilters} className="text-xs rounded-lg">
              Restablecer filtros
            </Button>
          ) : (
            <Button
              size="sm"
              onClick={() => onOpenNew("expense")}
              className="text-xs rounded-lg bg-primary text-primary-foreground font-medium"
            >
              Crear primer movimiento
            </Button>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {groupedDays.map(({ dateKey, displayDate, items, dailyNet }) => {
            const isPositive = dailyNet > 0;
            const isNegative = dailyNet < 0;

            return (
              <div key={dateKey} className="space-y-2">
                <div className="flex items-center justify-between pb-1.5 border-b border-border-subtle">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold tracking-wide uppercase text-muted-foreground">
                      {displayDate}
                    </span>
                    <span className="text-[10px] text-muted-foreground font-mono-tabular">
                      ({items.length} {items.length === 1 ? "movimiento" : "movimientos"})
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
                      Subtotal:
                    </span>
                    <span
                      className={`font-mono-tabular text-xs font-semibold tabular-nums px-2 py-0.5 rounded ${
                        isPositive
                          ? "text-success bg-success/10"
                          : isNegative
                          ? "text-destructive bg-destructive/10"
                          : "text-muted-foreground bg-muted/40"
                      }`}
                    >
                      {isPositive ? `+${fmt(dailyNet)}` : isNegative ? `-${fmt(Math.abs(dailyNet))}` : fmt(0)}
                    </span>
                  </div>
                </div>

                <div className="divide-y divide-border-subtle">
                  {items.map((row) => {
                    const isSelected = selectedId === row.id;
                    const acct = accounts.find((a) => a.id === row.accountId);
                    const isVirtual = row._virtual;
                    const isIncome = row.type === "income";
                    const isSaving = row.type === "saving";
                    const isTransfer = row.type === "transfer";
                    const installmentBadge = formatInstallmentBadge(row);
                    const linkedGoal = row.goalMeta?.goalId
                      ? goals.find((g) => g.id === row.goalMeta?.goalId)
                      : undefined;

                    return (
                      <div
                        key={row.id}
                        onClick={() => onSelectRow(row)}
                        className={`group flex items-center justify-between p-3 rounded-xl cursor-pointer transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none active:scale-[0.99] ${
                          isSelected
                            ? "bg-muted/80 ring-1 ring-primary/40 shadow-xs"
                            : "hover:bg-muted/40"
                        }`}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            onSelectRow(row);
                          }
                        }}
                        aria-label={`Ver detalles de ${row.concept}`}
                      >
                        <div className="flex items-center gap-3 min-w-0 pr-3">
                          <div className="shrink-0 size-9 rounded-lg bg-card border border-border-subtle flex items-center justify-center text-foreground shadow-2xs">
                            <IconDisplay icon={iconFor(row)} />
                          </div>

                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="text-sm font-medium text-foreground truncate group-hover:text-primary transition-colors">
                                {row.concept}
                              </p>
                              {isVirtual && (
                                <span className="text-[9px] uppercase font-bold tracking-wider px-1.5 py-0.2 rounded bg-primary/10 text-primary">
                                  Deuda
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 text-xs text-muted-foreground truncate mt-0.5">
                              <span>{row.category}</span>
                              {acct && (
                                <>
                                  <span>·</span>
                                  <span className="truncate">{acct.name}</span>
                                </>
                              )}
                              {row.note && (
                                <>
                                  <span>·</span>
                                  <span className="italic truncate max-w-[120px]">{row.note}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0 flex items-center gap-2">
                          <div className="flex flex-col items-end gap-0.5">
                            <p
                              className={`font-mono-tabular text-sm font-semibold tabular-nums whitespace-nowrap ${
                                isIncome
                                  ? "text-success"
                                  : isTransfer
                                  ? "text-primary"
                                  : isSaving
                                  ? "text-primary"
                                  : "text-destructive"
                              }`}
                            >
                              {`${isIncome ? "+" : isTransfer ? "⇄" : "-"}${fmt(row.amount)}`}
                            </p>
                            {installmentBadge && (
                              <span className="rounded bg-surface-subtle px-1.5 py-0.5 font-mono-tabular text-[10px] font-medium text-muted-foreground whitespace-nowrap">
                                {installmentBadge}
                              </span>
                            )}
                            {row.goalMeta?.goalId && (
                              <span className="rounded bg-success/10 px-1.5 py-0.5 text-[10px] font-medium text-success whitespace-nowrap">
                                Meta: {linkedGoal?.name ?? "Meta"}
                              </span>
                            )}
                          </div>
                          <ChevronRight className="size-4 text-muted-foreground/40 group-hover:text-foreground transition-colors hidden sm:block" />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
