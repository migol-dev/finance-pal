import type { NotificationPreferences, NotificationRepeatFrequency } from "@/lib/finance";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Plus, Target } from "lucide-react";

const REPEAT_OPTIONS: { value: NotificationRepeatFrequency; label: string }[] = [
  { value: "daily", label: "Diario" },
  { value: "every_3_days", label: "Cada 3 días" },
  { value: "weekly", label: "Semanal" },
  { value: "once", label: "Solo una vez" },
];

const TOLERANCE_OPTIONS: { value: number; label: string; desc: string }[] = [
  { value: 2, label: "Estricto (2%)", desc: "Avisa en cuanto te desvíes ligeramente del plan" },
  { value: 5, label: "Moderado (5%)", desc: "Balance ideal para metas medianas y largas" },
  { value: 10, label: "Flexible (10%)", desc: "Solo avisa cuando el atraso sea considerable" },
];

function formatGoalDayChip(day: number): string {
  if (day === 0) return "El mismo día (0d)";
  if (day === 1) return "1 día antes";
  return `${day} días antes`;
}

interface NotificacionesGoalsAndBudgetsCardProps {
  prefs: NotificationPreferences;
  allGoalDayChips: number[];
  customGoalDay: string;
  onCustomGoalDayChange: (value: string) => void;
  onAddCustomGoalDay: () => void;
  onToggleGoalDay: (day: number) => void;
  onUpdatePref: <K extends keyof NotificationPreferences>(key: K, value: NotificationPreferences[K]) => void;
  onEnableDefaultGoalDays: () => void;
}

export function NotificacionesGoalsAndBudgetsCard({
  prefs,
  allGoalDayChips,
  customGoalDay,
  onCustomGoalDayChange,
  onAddCustomGoalDay,
  onToggleGoalDay,
  onUpdatePref,
  onEnableDefaultGoalDays,
}: NotificacionesGoalsAndBudgetsCardProps) {
  return (
    <div className="rounded-3xl bg-card border border-border/60 p-5 shadow-soft space-y-4">
      <div className="flex items-center gap-3">
        <div className="size-10 rounded-2xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center shrink-0">
          <Target className="size-5" />
        </div>
        <div>
          <h3 className="font-bold text-sm text-foreground">Metas de Ahorro: Límites y Ritmo del Plan</h3>
          <p className="text-xs text-muted-foreground">
            Configura avisos cuando se acerque la fecha límite, vayas atrasado o cruces topes presupuestales
          </p>
        </div>
      </div>

      <div className="border-t border-border/60 pt-4 space-y-4">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="font-medium text-sm">Meta próxima a vencer</p>
              <p className="text-xs text-muted-foreground">Avisar cuando se acerque la fecha límite de una meta</p>
            </div>
            <Switch
              checked={prefs.goalDeadlineReminders}
              onCheckedChange={(v) => {
                if (v && prefs.upcomingDays.length === 0) onEnableDefaultGoalDays();
                else onUpdatePref("goalDeadlineReminders", v);
              }}
            />
          </div>

          {prefs.goalDeadlineReminders && (
            <>
              <div className="flex flex-wrap gap-2 pt-1">
                {allGoalDayChips.map((day) => {
                  const active = prefs.upcomingDays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => onToggleGoalDay(day)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                        active ? "bg-primary text-primary-foreground shadow-sm" : "bg-muted text-muted-foreground hover:bg-muted/70"
                      }`}
                    >
                      {formatGoalDayChip(day)}
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center gap-2 pt-1 max-w-xs">
                <Input
                  type="number"
                  min={0}
                  max={60}
                  placeholder="Otro día (0-60)"
                  value={customGoalDay}
                  onChange={(e) => onCustomGoalDayChange(e.target.value)}
                  className="h-9 rounded-xl text-xs"
                />
                <Button type="button" variant="outline" size="sm" onClick={onAddCustomGoalDay} className="h-9 rounded-xl text-xs font-semibold shrink-0">
                  <Plus className="size-3.5 mr-1" /> Añadir
                </Button>
              </div>
            </>
          )}
        </div>

        <div className="border-t border-border/60 pt-3.5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="font-medium text-sm">Alerta cuando vas atrasado en una meta según el plan</p>
              <p className="text-xs text-muted-foreground">Compara tu ahorro actual contra el progreso esperado entre la fecha de inicio y la fecha límite</p>
            </div>
            <Switch checked={prefs.behindPaceAlert} onCheckedChange={(v) => onUpdatePref("behindPaceAlert", v)} />
          </div>

          {prefs.behindPaceAlert && (
            <div className="rounded-2xl bg-muted/35 p-3.5 space-y-3">
              <div className="space-y-1.5">
                <p className="text-xs font-bold text-foreground">¿Cada cuánto recordar si sigues atrasado?</p>
                <div className="flex flex-wrap gap-1.5">
                  {REPEAT_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => onUpdatePref("behindPaceRepeat", opt.value)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                        prefs.behindPaceRepeat === opt.value
                          ? "bg-primary text-primary-foreground shadow-sm"
                          : "bg-card text-muted-foreground border border-border/60 hover:bg-muted"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-bold text-foreground">Sensibilidad del plan (margen de tolerancia)</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {TOLERANCE_OPTIONS.map((opt) => {
                    const active = prefs.behindPaceTolerancePct === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => onUpdatePref("behindPaceTolerancePct", opt.value)}
                        className={`text-left rounded-xl p-2.5 border transition ${
                          active ? "border-primary bg-primary/10 text-foreground" : "border-border/60 bg-card text-muted-foreground hover:bg-muted/60"
                        }`}
                      >
                        <p className="text-xs font-bold">{opt.label}</p>
                        <p className="text-[11px] opacity-80 mt-0.5">{opt.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="border-t border-border/60 pt-3.5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="font-medium text-sm">Alerta de meta vencida</p>
              <p className="text-xs text-muted-foreground">Notificar si la fecha límite ya pasó y aún falta saldo por ahorrar</p>
            </div>
            <Switch checked={prefs.overdueAlert} onCheckedChange={(v) => onUpdatePref("overdueAlert", v)} />
          </div>

          {prefs.overdueAlert && (
            <div className="rounded-2xl bg-muted/35 p-3.5 space-y-1.5">
              <p className="text-xs font-bold text-foreground">Frecuencia de aviso para metas vencidas</p>
              <div className="flex flex-wrap gap-1.5">
                {REPEAT_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onUpdatePref("overdueRepeat", opt.value)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                      prefs.overdueRepeat === opt.value
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "bg-card text-muted-foreground border border-border/60 hover:bg-muted"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="border-t border-border/60 pt-3.5 flex items-center justify-between gap-3">
          <div>
            <p className="font-medium text-sm">Alertas de presupuestos mensuales (80% y 100%)</p>
            <p className="text-xs text-muted-foreground">
              Aviso local privado al alcanzar el umbral configurado o superar el límite mensual, sin mostrar montos en pantalla bloqueada
            </p>
          </div>
          <Switch checked={prefs.budgetAlertsEnabled ?? true} onCheckedChange={(v) => onUpdatePref("budgetAlertsEnabled", v)} />
        </div>
      </div>
    </div>
  );
}
