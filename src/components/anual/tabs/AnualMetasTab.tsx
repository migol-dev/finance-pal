import { Goal, fmt, iconFor, type GoalLifecycleState } from "@/lib/finance";
import { IconDisplay } from "@/components/app/IconDisplay";
import { Target } from "lucide-react";

interface AnualMetasTabProps {
  activeYear: number;
  goalsThisYear: {
    goal: Goal;
    contribsYear: number;
    surplusReceivedYear?: number;
    spentYear?: number;
    lifecycle?: GoalLifecycleState;
  }[];
  onNavigateMetas: () => void;
}

export function AnualMetasTab({ activeYear, goalsThisYear, onNavigateMetas }: AnualMetasTabProps) {
  return (
    <div className="rounded-xl border border-border-subtle bg-card p-6 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-base">
          Aportaciones y Conquistas en {activeYear}
        </h3>
        <button onClick={onNavigateMetas} className="text-xs font-semibold text-primary hover:underline">
          Ir a Metas →
        </button>
      </div>

      {goalsThisYear.length === 0 ? (
        <div className="text-center py-10 space-y-2">
          <Target className="size-8 mx-auto text-muted-foreground" strokeWidth={1.5} />
          <p className="text-xs text-muted-foreground">Aún no has creado metas de ahorro</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {goalsThisYear.map(({ goal, contribsYear, surplusReceivedYear = 0, spentYear = 0, lifecycle }) => {
            const pct = goal.target > 0 ? Math.min(100, (goal.saved / goal.target) * 100) : 0;
            const badgeLabel =
              lifecycle === "finalized"
                ? "Finalizada"
                : lifecycle === "ready"
                  ? "Lista para usar"
                  : null;
            return (
              <button
                key={goal.id}
                type="button"
                aria-label={`Ver meta ${goal.name}`}
                onClick={onNavigateMetas}
                className="w-full text-left p-4 rounded-xl border border-border-subtle bg-surface-subtle cursor-pointer hover:border-primary/50 active:scale-[0.98] transition space-y-3 min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <IconDisplay icon={iconFor(goal)} className="size-7" />
                    <div className="min-w-0">
                      <p className="font-semibold text-sm truncate text-foreground">{goal.name}</p>
                      {badgeLabel && (
                        <span className="text-[10px] font-medium text-success">
                          {badgeLabel}
                        </span>
                      )}
                    </div>
                  </div>
                  <span className="font-mono-tabular text-xs font-bold text-success shrink-0">
                    {Math.round(pct)}%
                  </span>
                </div>

                <div className="h-1.5 w-full bg-surface-subtle rounded-full overflow-hidden">
                  <div
                    className="h-full bg-success rounded-full transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <div className="space-y-1 pt-1 text-xs font-mono-tabular text-muted-foreground">
                  <div className="flex items-center justify-between">
                    <span>Aportado en {activeYear}:</span>
                    <span className="font-bold text-foreground">{fmt(contribsYear)}</span>
                  </div>
                  {surplusReceivedYear > 0 && (
                    <div className="flex items-center justify-between">
                      <span>Recibido por sobrante:</span>
                      <span className="font-semibold text-success">{fmt(surplusReceivedYear)}</span>
                    </div>
                  )}
                  {spentYear > 0 && (
                    <div className="flex items-center justify-between">
                      <span>Canjeado en tu objetivo:</span>
                      <span className="font-semibold text-primary">{fmt(spentYear)}</span>
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
