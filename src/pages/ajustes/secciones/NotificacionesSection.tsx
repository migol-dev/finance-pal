import { memo, useState } from "react";
import { useFinanceData } from "@/hooks/useFinanceData";
import { useNotificationScheduler } from "@/hooks/useNotificationScheduler";
import {
  DEFAULT_NOTIFICATION_PREFS,
  NotificationPreferences,
} from "@/lib/finance";
import {
  cancelAllLocalNotifications,
  sendTestNotification,
} from "@/lib/notifications";
import { AjustesHeader } from "../AjustesHeader";
import { SectionProps } from "../types";
import { NotificacionesGoalsAndBudgetsCard } from "./notificaciones/NotificacionesGoalsAndBudgetsCard";
import { NotificacionesScheduleCard } from "./notificaciones/NotificacionesScheduleCard";
import {
  Bell,
  BellRing,
  ShieldAlert,
  ShieldCheck,
  CalendarClock,
  CreditCard,
  Volume2,
  EyeOff,
  Plus,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { logger } from "@/lib/app-error";

const PRESET_GOAL_DAYS = [0, 1, 3, 7, 14, 30];
const PRESET_FIXED_DAYS = [0, 1, 2, 3, 5, 7];

function formatDayChip(day: number): string {
  if (day === 0) return "El mismo día (0d)";
  if (day === 1) return "1 día antes";
  return `${day} días antes`;
}

export const NotificacionesSection = memo(function NotificacionesSection({
  onBack,
}: SectionProps) {
  const { appSettings, setNotificationPrefs } = useFinanceData();
  const prefs = appSettings.notifications;
  const {
    permissionState,
    scheduledCount,
    requestPermission,
    rescheduleNow,
  } = useNotificationScheduler();

  const [customGoalDay, setCustomGoalDay] = useState("");
  const [customFixedDay, setCustomFixedDay] = useState("");
  const [testing, setTesting] = useState(false);

  const updatePref = <K extends keyof NotificationPreferences>(
    key: K,
    value: NotificationPreferences[K],
  ) => {
    setNotificationPrefs({ [key]: value });
    if (key === "enabled" && value === false) {
      cancelAllLocalNotifications().catch((err) => {
        logger.warn("[NotificacionesSection] Cancel all notifications failed", { error: err instanceof Error ? err.message : "unknown_error" });
      });
    }
  };

  const handleToggleMaster = async (enabled: boolean) => {
    updatePref("enabled", enabled);
    if (enabled && permissionState === "prompt") {
      try {
        const res = await requestPermission();
        if (res.status === "granted") {
          toast.success("Permiso de notificaciones concedido");
        }
      } catch (e) {
        logger.warn("Permission request failed", { error: e });
      }
    }
  };

  const handleGrantNow = async () => {
    try {
      const res = await requestPermission();
      if (res.status === "granted") {
        setNotificationPrefs({ enabled: true });
        toast.success("¡Permiso concedido! Tus recordatorios están activos");
      } else if (res.status === "denied") {
        toast.error(
          "El navegador o sistema bloqueó el permiso. Habilítalo desde los ajustes del sitio o de Android.",
        );
      }
    } catch {
      toast.error("No se pudo solicitar el permiso de notificación");
    }
  };

  const toggleGoalDay = (day: number) => {
    const exists = prefs.upcomingDays.includes(day);
    const next = exists
      ? prefs.upcomingDays.filter((d) => d !== day)
      : [...prefs.upcomingDays, day].sort((a, b) => b - a);
    setNotificationPrefs({ upcomingDays: next, goalDeadlineReminders: next.length > 0 });
  };

  const addCustomGoalDay = () => {
    const trimmed = customGoalDay.trim();
    const n = trimmed === "" ? NaN : Math.round(Number(trimmed));
    if (!Number.isFinite(n) || n < 0 || n > 60) {
      toast.error("Ingresa un número de días entre 0 y 60");
      return;
    }
    if (!prefs.upcomingDays.includes(n)) {
      const next = [...prefs.upcomingDays, n].sort((a, b) => b - a);
      setNotificationPrefs({ upcomingDays: next, goalDeadlineReminders: true });
    }
    setCustomGoalDay("");
  };

  const toggleFixedDay = (day: number) => {
    const exists = prefs.fixedUpcomingDays.includes(day);
    const next = exists
      ? prefs.fixedUpcomingDays.filter((d) => d !== day)
      : [...prefs.fixedUpcomingDays, day].sort((a, b) => b - a);
    setNotificationPrefs({ fixedUpcomingDays: next });
  };

  const addCustomFixedDay = () => {
    const trimmed = customFixedDay.trim();
    const n = trimmed === "" ? NaN : Math.round(Number(trimmed));
    if (!Number.isFinite(n) || n < 0 || n > 60) {
      toast.error("Ingresa un número de días entre 0 y 60");
      return;
    }
    if (!prefs.fixedUpcomingDays.includes(n)) {
      const next = [...prefs.fixedUpcomingDays, n].sort((a, b) => b - a);
      setNotificationPrefs({ fixedUpcomingDays: next });
    }
    setCustomFixedDay("");
  };

  const handleTestNotification = async () => {
    setTesting(true);
    try {
      await sendTestNotification(prefs);
      await rescheduleNow();
      toast.success("Notificación de prueba enviada");
    } catch (e: any) {
      toast.error(e?.message || "No se pudo enviar la notificación de prueba");
    } finally {
      setTesting(false);
    }
  };

  const handleResetDefaults = () => {
    setNotificationPrefs(DEFAULT_NOTIFICATION_PREFS);
    toast.success("Preferencias de notificación restablecidas a los valores recomendados");
  };

  const allGoalDayChips = Array.from(
    new Set([...PRESET_GOAL_DAYS, ...prefs.upcomingDays]),
  ).sort((a, b) => a - b);

  const allFixedDayChips = Array.from(
    new Set([...PRESET_FIXED_DAYS, ...prefs.fixedUpcomingDays]),
  ).sort((a, b) => a - b);

  return (
    <div className="space-y-6 pb-8">
      <AjustesHeader
        title="Notificaciones y Avisos"
        description="Personaliza al 100% qué, cómo y cada cuánto recibes alertas de pagos recurrentes y metas"
        icon={Bell}
        iconColorClass="bg-primary/10 text-primary"
        onBack={onBack}
      />

      {/* 1. Tarjeta de Estado del Permiso del Sistema (Web / Android) */}
      <div className="rounded-xl bg-card border border-border/60 p-5 shadow-soft space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`size-11 rounded-xl flex items-center justify-center shrink-0 ${
                permissionState === "granted" && prefs.enabled
                  ? "bg-success/10 text-success"
                  : permissionState === "denied"
                    ? "bg-destructive/10 text-destructive"
                    : "bg-warning/10 text-warning"
              }`}
            >
              {permissionState === "granted" && prefs.enabled ? (
                <ShieldCheck className="size-5.5" />
              ) : permissionState === "denied" ? (
                <ShieldAlert className="size-5.5" />
              ) : (
                <BellRing className="size-5.5" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-bold text-sm text-foreground">
                  Estado del permiso en este dispositivo
                </h3>
                {permissionState === "granted" && prefs.enabled && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-success/15 text-success">
                    <CheckCircle2 className="size-3" /> Activo en este dispositivo
                  </span>
                )}
                {permissionState === "granted" && !prefs.enabled && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-muted text-muted-foreground">
                    Pausado por el usuario
                  </span>
                )}
                {permissionState === "prompt" && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-warning/15 text-warning">
                    <AlertTriangle className="size-3" /> Permiso pendiente
                  </span>
                )}
                {permissionState === "denied" && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-destructive/15 text-destructive">
                    Bloqueado en el navegador/sistema
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                {permissionState === "granted"
                  ? "Finance Pal tiene permiso para enviarte notificaciones automáticas en Web y en la App."
                  : permissionState === "prompt"
                    ? "Concede permiso para recibir alertas en segundo plano incluso cuando no estés mirando la app."
                    : permissionState === "denied"
                      ? "El permiso fue denegado en el navegador o en Android. Habilítalo desde el ícono de candado en la barra de direcciones o en Ajustes > Aplicaciones > Finance Pal."
                      : "Este navegador no soporta la API de notificaciones del sistema."}
              </p>
            </div>
          </div>

          {permissionState === "prompt" && (
            <Button
              type="button"
              size="sm"
              onClick={handleGrantNow}
              className="rounded-xl text-xs font-bold h-9 px-4 shrink-0"
            >
              Conceder permiso ahora
            </Button>
          )}
        </div>
      </div>

      {/* 2. Canales de Entrega y Privacidad */}
      <div className="rounded-xl bg-card border border-border/60 p-5 shadow-soft space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <Bell className="size-5" />
            </div>
            <div>
              <p className="font-bold text-sm text-foreground">Notificaciones activas</p>
              <p className="text-xs text-muted-foreground">
                Interruptor general de alertas y seguimiento financiero
              </p>
            </div>
          </div>
          <Switch
            checked={prefs.enabled}
            onCheckedChange={handleToggleMaster}
            aria-label="Alternar notificaciones"
          />
        </div>

        {prefs.enabled && (
          <div className="border-t border-border/60 pt-4 space-y-3.5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-semibold text-sm">Notificaciones locales en el dispositivo</p>
                <p className="text-xs text-muted-foreground">
                  Funcionan automáticamente sin internet en Android y navegador
                </p>
              </div>
              <Switch
                checked={prefs.localEnabled}
                onCheckedChange={(v) => updatePref("localEnabled", v)}
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-semibold text-sm">Notificaciones Push en segundo plano (nube)</p>
                <p className="text-xs text-muted-foreground">
                  Envío diario autónomo vía Web Push sincronizado con tu cuenta
                </p>
              </div>
              <Switch
                checked={prefs.pushEnabled}
                onCheckedChange={(v) => updatePref("pushEnabled", v)}
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-semibold text-sm">Avisos rápidos dentro de la app</p>
                <p className="text-xs text-muted-foreground">
                  Mostrar confirmaciones visuales mientras usas Finance Pal
                </p>
              </div>
              <Switch
                checked={prefs.inAppToastEnabled}
                onCheckedChange={(v) => updatePref("inAppToastEnabled", v)}
              />
            </div>

            <div className="border-t border-border/60 pt-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="flex items-center justify-between sm:flex-col sm:items-start gap-2 rounded-xl bg-muted/40 p-3 cursor-pointer">
                <div className="flex items-center gap-2">
                  <Volume2 className="size-4 text-primary" />
                  <span className="text-xs font-bold">Sonido de alerta</span>
                </div>
                <Switch
                  checked={prefs.soundEnabled}
                  onCheckedChange={(v) => updatePref("soundEnabled", v)}
                />
              </label>

              <label className="flex items-center justify-between sm:flex-col sm:items-start gap-2 rounded-xl bg-muted/40 p-3 cursor-pointer">
                <div className="flex items-center gap-2">
                  <BellRing className="size-4 text-primary" />
                  <span className="text-xs font-bold">Vibración</span>
                </div>
                <Switch
                  checked={prefs.vibrationEnabled}
                  onCheckedChange={(v) => updatePref("vibrationEnabled", v)}
                />
              </label>

              <label className="flex items-center justify-between sm:flex-col sm:items-start gap-2 rounded-xl bg-muted/40 p-3 cursor-pointer">
                <div className="flex items-center gap-2">
                  <EyeOff className="size-4 text-primary" />
                  <span className="text-xs font-bold">Ocultar montos ($•••)</span>
                </div>
                <Switch
                  checked={prefs.hideAmountsInNotifications}
                  onCheckedChange={(v) => updatePref("hideAmountsInNotifications", v)}
                />
              </label>
            </div>
          </div>
        )}
      </div>

      {prefs.enabled && (
        <>
          {/* 3. Gastos, Ingresos y Ahorros Recurrentes (Conceptos Fijos) */}
          <div className="rounded-xl bg-card border border-border/60 p-5 shadow-soft space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="size-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <CalendarClock className="size-5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-foreground">
                    Gastos, Ingresos y Ahorros Recurrentes
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Avisos automáticos para las 9 frecuencias (semanal, quincenal, mensual, anual, etc.)
                  </p>
                </div>
              </div>
              <Switch
                checked={prefs.fixedItemReminders}
                onCheckedChange={(v) => updatePref("fixedItemReminders", v)}
                aria-label="Alternar recordatorios de pagos fijos"
              />
            </div>

            {prefs.fixedItemReminders && (
              <div className="border-t border-border/60 pt-4 space-y-4">
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    ¿Qué movimientos recurrentes deseas notificar?
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <label className="flex items-center justify-between rounded-xl border border-border/60 bg-muted/30 px-3.5 py-2.5 cursor-pointer">
                      <span className="text-xs font-semibold">Gastos recurrentes</span>
                      <Switch
                        checked={prefs.notifyFixedExpenses}
                        onCheckedChange={(v) => updatePref("notifyFixedExpenses", v)}
                      />
                    </label>
                    <label className="flex items-center justify-between rounded-xl border border-border/60 bg-muted/30 px-3.5 py-2.5 cursor-pointer">
                      <span className="text-xs font-semibold">Ingresos recurrentes</span>
                      <Switch
                        checked={prefs.notifyFixedIncomes}
                        onCheckedChange={(v) => updatePref("notifyFixedIncomes", v)}
                      />
                    </label>
                    <label className="flex items-center justify-between rounded-xl border border-border/60 bg-muted/30 px-3.5 py-2.5 cursor-pointer">
                      <span className="text-xs font-semibold">Ahorros recurrentes</span>
                      <Switch
                        checked={prefs.notifyFixedSavings}
                        onCheckedChange={(v) => updatePref("notifyFixedSavings", v)}
                      />
                    </label>
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    ¿Con cuántos días de anticipación avisar?
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {allFixedDayChips.map((day) => {
                      const active = prefs.fixedUpcomingDays.includes(day);
                      return (
                        <button
                          key={day}
                          type="button"
                          onClick={() => toggleFixedDay(day)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                            active
                              ? "bg-primary text-primary-foreground shadow-sm"
                              : "bg-muted text-muted-foreground hover:bg-muted/70"
                          }`}
                        >
                          {formatDayChip(day)}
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
                      value={customFixedDay}
                      onChange={(e) => setCustomFixedDay(e.target.value)}
                      className="h-9 rounded-xl text-xs"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={addCustomFixedDay}
                      className="h-9 rounded-xl text-xs font-semibold shrink-0"
                    >
                      <Plus className="size-3.5 mr-1" /> Añadir
                    </Button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 pt-1">
                  <div>
                    <p className="font-medium text-sm">
                      Omitir si ya fue registrado manualmente en el periodo
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Evita avisos innecesarios si ya pagaste o cobraste ese concepto antes de la fecha
                    </p>
                  </div>
                  <Switch
                    checked={prefs.skipIfAlreadyRecorded}
                    onCheckedChange={(v) => updatePref("skipIfAlreadyRecorded", v)}
                  />
                </div>
              </div>
            )}
          </div>

          {/* 4. Recordatorios de fecha límite de tarjetas */}
          <div className="rounded-xl bg-card border border-border/60 p-5 shadow-soft space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="size-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <CreditCard className="size-5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-foreground">
                    Recordatorios de fecha límite de tarjetas
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Te avisamos antes del pago para no generar intereses en tus tarjetas de crédito
                  </p>
                </div>
              </div>
              <Switch
                checked={prefs.creditCardReminders ?? true}
                onCheckedChange={(v) => updatePref("creditCardReminders", v)}
                aria-label="Alternar recordatorios de fecha límite de tarjetas"
              />
            </div>
            {(prefs.creditCardReminders ?? true) && (
              <p className="border-t border-border/60 pt-3 text-xs text-muted-foreground">
                Avisos locales programados según tu fecha límite de pago y tus preferencias de privacidad.
              </p>
            )}
          </div>

          {/* 5. Metas de Ahorro y Presupuestos */}
          <NotificacionesGoalsAndBudgetsCard
            prefs={prefs}
            allGoalDayChips={allGoalDayChips}
            customGoalDay={customGoalDay}
            onCustomGoalDayChange={setCustomGoalDay}
            onAddCustomGoalDay={addCustomGoalDay}
            onToggleGoalDay={toggleGoalDay}
            onUpdatePref={updatePref}
            onEnableDefaultGoalDays={() =>
              setNotificationPrefs({
                goalDeadlineReminders: true,
                upcomingDays: [7, 3, 1, 0],
              })
            }
          />

          {/* 6 & 7. Horario Preferido, Silencioso y Diagnóstico */}
          <NotificacionesScheduleCard
            prefs={prefs}
            scheduledCount={scheduledCount}
            testing={testing}
            onUpdatePref={updatePref}
            onTestNotification={handleTestNotification}
            onResetDefaults={handleResetDefaults}
          />
        </>
      )}
    </div>
  );
});

export default NotificacionesSection;
