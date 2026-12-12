import { Goal, fmt, iconFor } from "@/lib/finance";
import { IconDisplay } from "@/components/app/IconDisplay";
import { Target } from "lucide-react";

interface AnualMetasTabProps {
  activeYear: number;
  goalsThisYear: { goal: Goal; contribsYear: number }[];
  onNavigateMetas: () => void;
}

export function AnualMetasTab({ activeYear, goalsThisYear, onNavigateMetas }: AnualMetasTabProps) {
  return (
    <div className="rounded-2xl border border-[#E4E0D8] dark:border-white/10 bg-white dark:bg-[#141413] p-6 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-display-v2 text-base font-normal">
          Aportaciones y Conquistas en {activeYear}
        </h3>
        <button onClick={onNavigateMetas} className="text-xs font-semibold text-[#2383E2] hover:underline">
          Ir a Metas →
        </button>
      </div>

      {goalsThisYear.length === 0 ? (
        <div className="text-center py-10 space-y-2">
          <Target className="size-8 mx-auto text-[#6E6A63] dark:text-[#8E8D8A]" strokeWidth={1.5} />
          <p className="text-xs text-[#6E6A63] dark:text-[#8E8D8A]">Aún no has creado metas de ahorro</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {goalsThisYear.map(({ goal, contribsYear }) => {
            const pct = goal.target > 0 ? Math.min(100, (goal.saved / goal.target) * 100) : 0;
            return (
              <button
                key={goal.id}
                type="button"
                aria-label={`Ver meta ${goal.name}`}
                onClick={onNavigateMetas}
                className="w-full text-left p-4 rounded-xl border border-[#E4E0D8] dark:border-white/10 bg-[#FAF8F5] dark:bg-white/[0.02] cursor-pointer hover:border-[#2383E2]/50 active:scale-[0.98] transition space-y-3 min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2383E2]"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <IconDisplay icon={iconFor(goal)} className="size-7" />
                    <p className="font-semibold text-sm truncate text-foreground">{goal.name}</p>
                  </div>
                  <span className="font-mono-tabular text-xs font-bold text-[#1F7A5A]">
                    {Math.round(pct)}%
                  </span>
                </div>

                <div className="h-1.5 w-full bg-[#E4E0D8]/60 dark:bg-white/5 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#1F7A5A] rounded-full transition-all duration-500"
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-xs font-mono-tabular text-[#6E6A63] dark:text-[#8E8D8A] pt-1">
                  <span>Aportado en {activeYear}:</span>
                  <span className="font-bold text-foreground">{fmt(contribsYear)}</span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
