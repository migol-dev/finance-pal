import type { NotificationPreferences } from "@/lib/finance";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Clock, RotateCcw, Sparkles } from "lucide-react";

interface NotificacionesScheduleCardProps {
  prefs: NotificationPreferences;
  scheduledCount: number;
  testing: boolean;
  onUpdatePref: <K extends keyof NotificationPreferences>(key: K, value: NotificationPreferences[K]) => void;
  onTestNotification: () => void;
  onResetDefaults: () => void;
}

export function NotificacionesScheduleCard({
  prefs,
  scheduledCount,
  testing,
  onUpdatePref,
  onTestNotification,
  onResetDefaults,
}: NotificacionesScheduleCardProps) {
  return (
    <>
      <div className="rounded-3xl bg-card border border-border/60 p-5 shadow-soft space-y-4">
        <div className="flex items-center gap-3">
          <div className="size-10 rounded-2xl bg-amber-500/10 text-amber-500 flex items-center justify-center shrink-0">
            <Clock className="size-5" />
          </div>
          <div>
            <h3 className="font-bold text-sm text-foreground">Horario de Envío y Modo Silencioso</h3>
            <p className="text-xs text-muted-foreground">
              Elige a qué hora recibir tus alertas y cuándo posponerlas automáticamente
            </p>
          </div>
        </div>

        <div className="border-t border-border/60 pt-4 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <Label htmlFor="preferred-time-input" className="font-semibold text-sm">
                Hora preferida para tus recordatorios diarios
              </Label>
              <p className="text-xs text-muted-foreground">
                Hora por defecto en la que se programan las alertas de metas y pagos
              </p>
            </div>
            <Input
              id="preferred-time-input"
              type="time"
              value={prefs.preferredTime}
              onChange={(e) => onUpdatePref("preferredTime", e.target.value)}
              className="h-10 w-36 rounded-xl"
            />
          </div>

          <div className="border-t border-border/60 pt-3.5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-semibold text-sm">Activar horario silencioso (No molestar)</p>
                <p className="text-xs text-muted-foreground">
                  Las alertas que caigan en este rango no se pierden: se posponen al finalizar el horario silencioso
                </p>
              </div>
              <Switch
                checked={prefs.quietHoursEnabled}
                onCheckedChange={(v) => onUpdatePref("quietHoursEnabled", v)}
              />
            </div>

            {prefs.quietHoursEnabled && (
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <Label className="text-xs">Inicio</Label>
                  <Input
                    type="time"
                    value={prefs.quietHours.start}
                    onChange={(e) =>
                      onUpdatePref("quietHours", { ...prefs.quietHours, start: e.target.value })
                    }
                    className="h-10 rounded-xl mt-1"
                  />
                </div>
                <div>
                  <Label className="text-xs">Fin</Label>
                  <Input
                    type="time"
                    value={prefs.quietHours.end}
                    onChange={(e) =>
                      onUpdatePref("quietHours", { ...prefs.quietHours, end: e.target.value })
                    }
                    className="h-10 rounded-xl mt-1"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="rounded-3xl bg-card border border-border/60 p-5 shadow-soft space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="font-bold text-sm text-foreground">Cola autónoma de recordatorios</p>
            <p className="text-xs text-muted-foreground">
              Actualmente hay <span className="font-bold text-foreground">{scheduledCount}</span>{" "}
              {scheduledCount === 1 ? "alerta programada" : "alertas programadas"} según tus metas y conceptos fijos
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <Button
            type="button"
            onClick={onTestNotification}
            disabled={testing}
            variant="outline"
            className="flex-1 h-11 rounded-xl text-xs font-semibold"
          >
            <Sparkles className="size-4 mr-2 text-primary" />
            {testing ? "Enviando prueba..." : "Enviar notificación de prueba ahora"}
          </Button>

          <Button
            type="button"
            onClick={onResetDefaults}
            variant="ghost"
            className="h-11 rounded-xl text-xs font-semibold text-muted-foreground hover:text-foreground"
          >
            <RotateCcw className="size-4 mr-2" />
            Restablecer valores recomendados
          </Button>
        </div>
      </div>
    </>
  );
}
