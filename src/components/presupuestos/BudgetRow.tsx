import { memo } from "react";
import { Archive, ArchiveRestore, AlertTriangle, Pencil, Trash2 } from "lucide-react";
import { AppIcon } from "@/components/icons/AppIcon";
import { fmt } from "@/lib/finance";
import { normalizeAlertThresholds, type Budget, type BudgetProgress } from "@/lib/budgets";
import type { AppIconId } from "@/lib/icon-ids";
import { cn } from "@/lib/utils";
import { BudgetProgressBar } from "./BudgetProgressBar";

interface BudgetRowProps {
  progress: BudgetProgress;
  categoryIcon?: AppIconId;
  onEdit: (budget: Budget) => void;
  onToggleArchive: (budget: Budget) => void;
  onDelete: (budget: Budget) => void;
}

const STATUS_BADGE: Record<BudgetProgress["status"], { text: string; cls: string }> = {
  ok: {
    text: "En orden",
    cls: "bg-[#1F7A5A]/10 text-[#1F7A5A] dark:text-emerald-400 border-[#1F7A5A]/20",
  },
  warning: {
    text: "En alerta",
    cls: "bg-[#D9730D]/10 text-[#D9730D] dark:text-amber-400 border-[#D9730D]/20",
  },
  exceeded: {
    text: "Excedido",
    cls: "bg-[#C86446]/10 text-[#C86446] dark:text-rose-400 border-[#C86446]/25",
  },
};

function renderRowSubtitle(progress: BudgetProgress): string {
  if (progress.remaining < 0) {
    return `Excedido por ${fmt(Math.abs(progress.remaining))}`;
  }
  const base = `Disponible: ${fmt(progress.remaining)}`;
  if (typeof progress.projectedEom === "number") {
    return `${base} · Proyección cierre: ${fmt(progress.projectedEom)}`;
  }
  return base;
}

function BudgetRowActions({
  budget,
  onEdit,
  onToggleArchive,
  onDelete,
}: Pick<BudgetRowProps, "onEdit" | "onToggleArchive" | "onDelete"> & { budget: Budget }) {
  return (
    <div className="flex items-center gap-1 shrink-0">
      <button
        type="button"
        onClick={() => onEdit(budget)}
        aria-label={`Editar presupuesto de ${budget.category}`}
        className="size-9 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/60 transition"
      >
        <Pencil className="size-4" strokeWidth={1.5} />
      </button>
      <button
        type="button"
        onClick={() => onToggleArchive(budget)}
        aria-label={
          budget.archived
            ? `Restaurar presupuesto de ${budget.category}`
            : `Archivar presupuesto de ${budget.category}`
        }
        className="size-9 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/60 transition"
      >
        {budget.archived ? (
          <ArchiveRestore className="size-4" strokeWidth={1.5} />
        ) : (
          <Archive className="size-4" strokeWidth={1.5} />
        )}
      </button>
      <button
        type="button"
        onClick={() => onDelete(budget)}
        aria-label={`Eliminar presupuesto de ${budget.category}`}
        className="size-9 rounded-lg flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition"
      >
        <Trash2 className="size-4" strokeWidth={1.5} />
      </button>
    </div>
  );
}

export const BudgetRow = memo(function BudgetRow({
  progress,
  categoryIcon,
  onEdit,
  onToggleArchive,
  onDelete,
}: BudgetRowProps) {
  const { budget, spent, pct, status, isOrphanCategory } = progress;
  const badge = STATUS_BADGE[status];
  const thresholds = normalizeAlertThresholds(budget.alertThresholds);
  const warningMark = thresholds.find((t) => t < 100) ?? 80;

  return (
    <article className="py-4 sm:py-5 flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="size-10 rounded-xl border border-[#E4E0D8] dark:border-white/10 bg-[#FAF8F5] dark:bg-white/[0.04] flex items-center justify-center shrink-0">
            <AppIcon name={categoryIcon ?? "tag"} className="size-4 text-foreground" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-semibold text-sm text-foreground truncate">{budget.category}</h3>
              <span className={cn("text-[10px] font-mono-tabular px-2 py-0.5 rounded-full border", badge.cls)}>
                {badge.text}
              </span>
              {isOrphanCategory && (
                <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300">
                  <AlertTriangle className="size-3" strokeWidth={1.75} />
                  Categoría sin catálogo
                </span>
              )}
            </div>
            <p className="text-xs text-muted-foreground font-mono-tabular mt-0.5">
              {renderRowSubtitle(progress)}
            </p>
          </div>
        </div>
        <BudgetRowActions budget={budget} onEdit={onEdit} onToggleArchive={onToggleArchive} onDelete={onDelete} />
      </div>

      <div className="space-y-1.5">
        <BudgetProgressBar
          pct={pct}
          status={status}
          categoryLabel={budget.category}
          thresholdMark={warningMark}
        />
        <div className="flex items-center justify-between text-xs font-mono-tabular">
          <span className="text-foreground font-semibold">
            {fmt(spent)} <span className="text-muted-foreground font-normal">de {fmt(budget.amount)}</span>
          </span>
          <span className="text-muted-foreground">{Math.round(pct)}%</span>
        </div>
      </div>
    </article>
  );
});
