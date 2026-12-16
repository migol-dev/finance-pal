import { Goal, GoalFolder, fmt, fmtDate } from "@/lib/finance";
import { resolveIconId } from "@/lib/icon-ids";
import { IconDisplay } from "@/components/app/IconDisplay";
import { Button } from "@/components/ui/button";
import { CheckCircle2, Clock, Folder, Pin, Target } from "lucide-react";
import { getGoalProgress } from "./goal-helpers";

interface GoalCardsSectionProps {
  totalGoalsCount: number;
  visibleGoals: Goal[];
  goalFolders: GoalFolder[];
  selectedId: string | null;
  showFolderTree: boolean;
  onSelectGoal: (goal: Goal) => void;
  onOpenNewGoal: () => void;
  onResetFilters: () => void;
}

export function GoalCardsSection({
  totalGoalsCount,
  visibleGoals,
  goalFolders,
  selectedId,
  showFolderTree,
  onSelectGoal,
  onOpenNewGoal,
  onResetFilters,
}: GoalCardsSectionProps) {
  return (
    <section
      className={`${showFolderTree ? "lg:col-span-5" : "lg:col-span-7"} space-y-3`}
      aria-label="Lista de metas"
    >
      {totalGoalsCount === 0 ? (
        <div className="rounded-xl border border-dashed border-border-subtle p-10 text-center flex flex-col items-center justify-center">
          <Target className="size-8 text-muted-foreground mb-3" strokeWidth={1.5} />
          <h3 className="font-semibold text-lg font-semibold tracking-tight text-foreground mb-1">
            Sin metas de ahorro aún
          </h3>
          <p className="text-xs text-muted-foreground max-w-sm mb-4 leading-relaxed">
            Crea tu primera meta financiera (un viaje, un fondo de emergencia o un proyecto) y define tu ritmo de ahorro.
          </p>
          <Button
            onClick={onOpenNewGoal}
            className="rounded-xl text-primary-foreground border-0 h-9 text-xs font-medium"
          >
            Crear mi primera meta
          </Button>
        </div>
      ) : visibleGoals.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border-subtle p-8 text-center flex flex-col items-center justify-center">
          <p className="text-xs text-muted-foreground mb-3">
            No se encontraron metas con los filtros seleccionados.
          </p>
          <Button variant="outline" size="sm" onClick={onResetFilters} className="text-xs rounded-lg">
            Restablecer filtros
          </Button>
        </div>
      ) : (
        visibleGoals.map((g) => {
          const { pct, remaining, completed, pace, milestones } = getGoalProgress(g);
          const isSelected = selectedId === g.id;
          const folder = goalFolders.find((f) => f.id === g.folderId);

          return (
            <div
              key={g.id}
              onClick={() => onSelectGoal(g)}
              className={`group cursor-pointer rounded-xl border p-4 transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none active:scale-[0.99] ${
                isSelected
                  ? "border-primary bg-primary/[0.03] ring-1 ring-primary shadow-xs"
                  : "border-border-subtle bg-card hover:border-primary/40 hover:bg-muted/10"
              }`}
            >
              <div className="flex items-start justify-between gap-3 mb-2">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <IconDisplay
                    icon={g.icon ?? { kind: "icon", value: resolveIconId(g.emoji, "target") }}
                    size="md"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h4 className="text-sm font-bold line-clamp-2 break-words text-foreground">{g.name}</h4>
                      {g.pinned && <Pin className="size-3 text-primary fill-primary shrink-0" />}
                      {completed && (
                        <span className="text-[10px] font-bold uppercase bg-success text-white px-2 py-0.2 rounded-full flex items-center gap-0.5 shrink-0">
                          <CheckCircle2 className="size-2.5" /> Cumplida
                        </span>
                      )}
                    </div>
                    {folder && (
                      <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground mt-0.5">
                        <Folder className="size-2.5" />
                        {folder.name}
                      </span>
                    )}
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <p className="text-sm font-bold font-mono-tabular text-foreground">{fmt(g.saved)}</p>
                  <p className="text-[10px] text-muted-foreground">de {fmt(g.target)}</p>
                </div>
              </div>

              <div className="space-y-1.5 mt-3 pt-2.5 border-t border-border-subtle">
                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>
                    Faltan: <span className="font-mono-tabular font-medium text-foreground">{fmt(remaining)}</span>
                  </span>
                  <span className="font-mono-tabular font-bold text-foreground">{pct.toFixed(0)}%</span>
                </div>

                <div className="h-2 rounded-full bg-muted overflow-hidden relative">
                  <div
                    style={{ width: `${pct}%` }}
                    className={`h-full rounded-full transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                      completed ? "bg-success" : "bg-primary"
                    }`}
                  />
                </div>

                <div className="flex items-center justify-between pt-1">
                  {milestones.map((m) => (
                    <span
                      key={m.label}
                      className={`text-[9px] font-mono-tabular px-1.5 py-0.2 rounded-md ${
                        m.reached
                          ? "bg-success/15 text-success font-bold"
                          : "text-muted-foreground/60"
                      }`}
                    >
                      {m.label}
                    </span>
                  ))}
                </div>
              </div>

              {pace && !completed && (
                <div className="flex items-center justify-between text-[11px] mt-2.5 pt-2 border-t border-border-subtle text-muted-foreground">
                  <div className="flex items-center gap-1.5">
                    <Clock className="size-3 text-warning" />
                    <span>
                      Ahorro mensual sugerido:{" "}
                      <span className="font-mono-tabular font-bold text-foreground">{fmt(pace.perMonth)}/mes</span>
                      <span className="sr-only">Ritmo requerido: {fmt(pace.perMonth)}/mes</span>
                    </span>
                  </div>
                  {g.deadline && <span className="text-[10px]">Límite: {fmtDate(g.deadline)}</span>}
                </div>
              )}
            </div>
          );
        })
      )}
    </section>
  );
}
