import { Link } from "react-router-dom";
import { Transaction, fmt, fmtDate, iconFor } from "@/lib/finance";
import { IconDisplay } from "@/components/app/IconDisplay";
import { AppIcon } from "@/components/icons/AppIcon";
import { ChevronRight, Plus } from "lucide-react";

interface RecentTransactionsSectionProps {
  recent: Transaction[];
  mask: (s: string) => string;
  onQuickExpense: () => void;
}

export function RecentTransactionsSection({
  recent,
  mask,
  onQuickExpense,
}: RecentTransactionsSectionProps) {
  return (
    <div className="space-y-3 pt-2">
      <div className="flex items-center justify-between">
        <h2 className="font-display-v2 text-base font-bold text-foreground">Movimientos Recientes</h2>
        <Link
          to="/movimientos"
          className="text-xs font-semibold text-primary hover:text-primary/80 transition inline-flex items-center gap-1"
        >
          Ver todos
          <ChevronRight className="size-3.5" strokeWidth={1.5} />
        </Link>
      </div>

      {recent.length === 0 ? (
        <div className="py-10 text-center border border-dashed border-[#E4E0D8] dark:border-white/10 rounded-xl space-y-2">
          <div className="flex justify-center" aria-hidden="true">
            <AppIcon name="feather" className="w-6 h-6 text-primary" />
          </div>
          <p className="text-sm font-semibold text-foreground">Sin transacciones en este mes</p>
          <p className="text-xs text-muted-foreground max-w-xs mx-auto">
            Registra tu primer movimiento para comenzar el seguimiento del periodo.
          </p>
          <button
            onClick={onQuickExpense}
            className="mt-3 px-3.5 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-bold transition hover:opacity-90 active:scale-95 inline-flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="size-3.5" strokeWidth={1.75} />
            Nuevo Movimiento
          </button>
        </div>
      ) : (
        <div className="divide-y divide-[#E4E0D8] dark:divide-white/10 border-t border-b border-[#E4E0D8] dark:border-white/10">
          {recent.map((t) => {
            const isIncome = t.type === "income";
            const isTransfer = t.type === "transfer";
            const isSaving = t.type === "saving";

            return (
              <div
                key={t.id}
                className="py-3 flex items-center gap-3.5 hover:bg-muted/30 px-1 transition-colors rounded-sm"
              >
                <IconDisplay icon={iconFor(t)} size="sm" />
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sm truncate text-foreground">{t.concept}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {fmtDate(t.date)} {t.category ? `• ${t.category}` : ""}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p
                    className={`font-mono-tabular font-bold text-sm ${
                      isIncome
                        ? "text-emerald-600 dark:text-emerald-400"
                        : isSaving
                        ? "text-secondary"
                        : isTransfer
                        ? "text-primary"
                        : "text-destructive"
                    }`}
                  >
                    {isIncome ? "+" : isTransfer ? "⇄" : "-"}
                    {mask(fmt(t.amount))}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
