import { Link } from "react-router-dom";
import { FixedItem, Goal, MONTHS, fmt, iconFor } from "@/lib/finance";
import { motion } from "@/lib/framer";
import { IconDisplay } from "@/components/app/IconDisplay";
import { Bell, Building2, CheckCircle2, Plus, Wallet } from "lucide-react";

interface UpcomingAndGoalsSectionProps {
  activeMonth: number;
  mainGoal: Goal | undefined;
  goalProgress: number;
  upcoming: (FixedItem & { daysLeft: number })[];
  cash: number;
  bank: number;
  mask: (s: string) => string;
  onQuickTx: (type: "expense" | "income") => void;
}

export function UpcomingAndGoalsSection({
  activeMonth,
  mainGoal,
  goalProgress,
  upcoming,
  cash,
  bank,
  mask,
  onQuickTx,
}: UpcomingAndGoalsSectionProps) {
  const liquidityTotal = cash + bank;
  const cashPct = liquidityTotal > 0 ? (cash / liquidityTotal) * 100 : 0;
  const bankPct = liquidityTotal > 0 ? (bank / liquidityTotal) * 100 : 0;

  return (
    <aside className="lg:col-span-5 space-y-6 min-w-0">
      <div className="grid grid-cols-2 gap-3">
        <button
          onClick={() => onQuickTx("expense")}
          aria-label="Registrar gasto rápido"
          className="group p-3.5 rounded-xl border border-[#E4E0D8] dark:border-white/10 bg-card hover:bg-muted/40 transition-all duration-200 active:scale-[0.98] text-left flex items-center gap-3"
        >
          <div className="size-9 rounded-lg bg-destructive/10 text-destructive flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
            <Plus className="size-4.5" strokeWidth={1.75} />
          </div>
          <div className="min-w-0">
            <p className="font-display-v2 text-sm font-bold text-foreground leading-tight">Gasto</p>
            <p className="text-[11px] text-muted-foreground truncate">Registrar egreso</p>
          </div>
        </button>

        <button
          onClick={() => onQuickTx("income")}
          aria-label="Registrar ingreso rápido"
          className="group p-3.5 rounded-xl border border-[#E4E0D8] dark:border-white/10 bg-card hover:bg-muted/40 transition-all duration-200 active:scale-[0.98] text-left flex items-center gap-3"
        >
          <div className="size-9 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
            <Plus className="size-4.5" strokeWidth={1.75} />
          </div>
          <div className="min-w-0">
            <p className="font-display-v2 text-sm font-bold text-foreground leading-tight">Ingreso</p>
            <p className="text-[11px] text-muted-foreground truncate">Registrar entrada</p>
          </div>
        </button>
      </div>

      {mainGoal && (
        <div className="border border-[#E4E0D8] dark:border-white/10 rounded-xl p-4 bg-card/60 backdrop-blur-sm space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 min-w-0">
              <IconDisplay icon={iconFor(mainGoal)} size="sm" />
              <div className="min-w-0">
                <p className="text-xs uppercase tracking-wider font-semibold text-muted-foreground">
                  Meta Prioritaria
                </p>
                <h3 className="font-display-v2 text-sm font-bold truncate text-foreground">
                  {mainGoal.name}
                </h3>
              </div>
            </div>
            <Link to="/metas" className="text-xs font-semibold text-primary hover:underline shrink-0">
              Metas →
            </Link>
          </div>

          <div className="flex items-baseline justify-between text-xs font-mono-tabular">
            <span className="text-foreground font-semibold">{mask(fmt(mainGoal.saved))}</span>
            <span className="text-muted-foreground">de {mask(fmt(mainGoal.target))}</span>
          </div>

          <div className="h-2 rounded-full bg-muted overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${goalProgress}%` }}
              transition={{ duration: 1, ease: "easeOut" }}
              className="h-full bg-primary rounded-full"
            />
          </div>

          <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-0.5">
            <span className="font-mono-tabular font-medium">{goalProgress}% completado</span>
            <span>
              Faltan:{" "}
              <strong className="text-foreground font-mono-tabular">
                {mask(fmt(Math.max(0, mainGoal.target - mainGoal.saved)))}
              </strong>
            </span>
          </div>
        </div>
      )}

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Bell className="size-4 text-warning" strokeWidth={1.5} />
            <h3 className="font-display-v2 text-sm font-bold text-foreground">Próximos Pagos Fijos</h3>
          </div>
          <span className="text-[11px] text-muted-foreground font-mono-tabular">
            {upcoming.length} pendientes
          </span>
        </div>

        {upcoming.length === 0 ? (
          <div className="p-4 border border-[#E4E0D8] dark:border-white/10 rounded-xl text-center space-y-1">
            <p className="text-xs font-semibold text-foreground flex items-center justify-center gap-1">
              <CheckCircle2 className="size-3.5 text-emerald-500" />
              Al día en este mes
            </p>
            <p className="text-[11px] text-muted-foreground">
              No hay pagos fijos programados restantes para {MONTHS[activeMonth]}.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#E4E0D8] dark:divide-white/10 border-t border-b border-[#E4E0D8] dark:border-white/10">
            {upcoming.map((u) => (
              <div key={u.id} className="py-2.5 flex items-center gap-3">
                <IconDisplay icon={iconFor(u)} size="sm" />
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-xs truncate text-foreground">{u.concept}</p>
                  <p className="text-[10px] text-muted-foreground">
                    {u.frequency === "weekly" && typeof u.payWeekDay === "number"
                      ? ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"][u.payWeekDay]
                      : u.payDay
                      ? `Día ${u.payDay}`
                      : ""}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-mono-tabular font-bold text-xs text-foreground">
                    {mask(fmt(u.amount))}
                  </p>
                  <span className="text-[10px] font-mono-tabular font-semibold text-warning">
                    {u.daysLeft === 0 ? "Hoy" : `en ${u.daysLeft}d`}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="border border-[#E4E0D8] dark:border-white/10 rounded-xl p-4 space-y-3 bg-card/40">
        <h3 className="font-display-v2 text-xs uppercase tracking-wider font-bold text-muted-foreground">
          Distribución de Liquidez
        </h3>

        <div className="space-y-3">
          <div>
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="flex items-center gap-1.5 font-medium text-foreground">
                <Wallet className="size-3.5 text-secondary" strokeWidth={1.5} />
                Efectivo
              </span>
              <span className="font-mono-tabular font-bold text-foreground">{mask(fmt(cash))}</span>
            </div>
            <div className="h-1.5 rounded-full bg-muted overflow-hidden">
              <div
                className="h-full rounded-full bg-secondary transition-all duration-300"
                style={{ width: `${cashPct}%` }}
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="flex items-center gap-1.5 font-medium text-foreground">
                <Building2 className="size-3.5 text-primary" strokeWidth={1.5} />
                Cuentas Bancarias
              </span>
              <span className="font-mono-tabular font-bold text-foreground">{mask(fmt(bank))}</span>
            </div>
            <div className="h-1.5 rounded-full bg-muted overflow-hidden">
              <div
                className="h-full rounded-full bg-primary transition-all duration-300"
                style={{ width: `${bankPct}%` }}
              />
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
