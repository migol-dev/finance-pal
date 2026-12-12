import { Account, MONTHS, fmt, iconFor } from "@/lib/finance";
import { IconDisplay } from "@/components/app/IconDisplay";
import { Button } from "@/components/ui/button";
import { ChevronRight, Receipt } from "lucide-react";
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
  return (
    <section className="lg:col-span-7 space-y-6" aria-label="Lista cronológica de transacciones">
      {groupedDays.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#E4E0D8] dark:border-white/10 p-10 text-center flex flex-col items-center justify-center">
          <div className="size-12 rounded-full bg-muted/60 flex items-center justify-center mb-3 text-muted-foreground">
            <Receipt className="size-6" strokeWidth={1.5} />
          </div>
          <h3 className="font-display-v2 text-lg font-semibold tracking-tight text-foreground mb-1">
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
                <div className="flex items-center justify-between pb-1.5 border-b border-[#E4E0D8] dark:border-white/10">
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
                          ? "text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40"
                          : isNegative
                          ? "text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40"
                          : "text-muted-foreground bg-muted/40"
                      }`}
                    >
                      {isPositive ? `+${fmt(dailyNet)}` : isNegative ? `-${fmt(Math.abs(dailyNet))}` : fmt(0)}
                    </span>
                  </div>
                </div>

                <div className="divide-y divide-[#E4E0D8]/60 dark:divide-white/5">
                  {items.map((row) => {
                    const isSelected = selectedId === row.id;
                    const acct = accounts.find((a) => a.id === row.accountId);
                    const isVirtual = row._virtual;
                    const isIncome = row.type === "income";
                    const isSaving = row.type === "saving";
                    const isTransfer = row.type === "transfer";

                    return (
                      <div
                        key={row.id}
                        onClick={() => onSelectRow(row)}
                        className={`group flex items-center justify-between p-3 rounded-xl cursor-pointer transition-all duration-150 active:scale-[0.99] ${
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
                          <div className="shrink-0 size-9 rounded-lg bg-card border border-[#E4E0D8] dark:border-white/10 flex items-center justify-center text-foreground shadow-2xs">
                            <IconDisplay icon={iconFor(row)} />
                          </div>

                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="text-sm font-medium text-foreground truncate group-hover:text-primary transition-colors">
                                {row.concept}
                              </p>
                              {isVirtual && (
                                <span className="text-[9px] uppercase font-bold tracking-wider px-1.5 py-0.2 rounded bg-purple-100 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300">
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
                          <p
                            className={`font-mono-tabular text-sm font-semibold tabular-nums whitespace-nowrap ${
                              isIncome
                                ? "text-emerald-700 dark:text-emerald-400"
                                : isTransfer
                                ? "text-sky-700 dark:text-sky-400"
                                : isSaving
                                ? "text-blue-700 dark:text-blue-400"
                                : "text-rose-700 dark:text-rose-400"
                            }`}
                          >
                            {`${isIncome ? "+" : isTransfer ? "⇄" : "-"}${fmt(row.amount)}`}
                          </p>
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
