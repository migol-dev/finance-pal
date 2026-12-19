import { Link } from "react-router-dom";
import { FixedItem, Goal, MONTHS, fmt, iconFor } from "@/lib/finance";
import { motion } from "@/lib/framer";
import { IconDisplay } from "@/components/app/IconDisplay";
import { Bell, Building2, CheckCircle2, CreditCard, Wallet } from "lucide-react";
import type { DashboardUpcomingCreditDue } from "./hooks/useDashboardMetrics";

interface UpcomingAndGoalsSectionProps {
  activeMonth: number;
  mainGoal: Goal | undefined;
  goalProgress: number;
  upcoming: (FixedItem & { daysLeft: number })[];
  creditUpcoming: DashboardUpcomingCreditDue[];
  cash: number;
  bank: number;
  mask: (s: string) => string;
}

const SECTION_LINK_CLASS =
  "text-xs font-medium text-primary hover:underline underline-offset-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";
const BAR_TRANSITION =
  "transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none";

function GoalCard({
  mainGoal,
  goalProgress,
  mask,
}: Pick<UpcomingAndGoalsSectionProps, "mainGoal" | "goalProgress" | "mask">) {
  if (!mainGoal) return null;
  const remaining = Math.max(0, mainGoal.target - mainGoal.saved);
  return (
    <div className="border border-border-subtle rounded-xl p-4 bg-card space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <IconDisplay icon={iconFor(mainGoal)} size="sm" />
          <div className="min-w-0">
            <h3 className="text-sm font-semibold truncate text-foreground">{mainGoal.name}</h3>
            <p className="text-xs text-muted-foreground">Meta Prioritaria</p>
          </div>
        </div>
        <Link to="/metas" className={`${SECTION_LINK_CLASS} shrink-0`}>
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
          transition={{ duration: 0.6, ease: "easeOut" }}
          className="h-full bg-primary rounded-full"
        />
      </div>
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span className="font-mono-tabular font-medium">{goalProgress}% completado</span>
        <span>
          Faltan:{" "}
          <strong className="text-foreground font-mono-tabular">{mask(fmt(remaining))}</strong>
        </span>
      </div>
    </div>
  );
}

function UpcomingRow({
  item,
  mask,
}: {
  item: FixedItem & { daysLeft: number };
  mask: (s: string) => string;
}) {
  const schedule =
    item.frequency === "weekly" && typeof item.payWeekDay === "number"
      ? ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"][item.payWeekDay]
      : item.payDay
        ? `Día ${item.payDay}`
        : "";
  return (
    <li className="py-2.5 flex items-center gap-3">
      <IconDisplay icon={iconFor(item)} size="sm" />
      <div className="flex-1 min-w-0">
        <p className="font-semibold text-xs truncate text-foreground">{item.concept}</p>
        {schedule && <p className="text-xs text-muted-foreground">{schedule}</p>}
      </div>
      <div className="text-right shrink-0">
        <p className="font-mono-tabular font-semibold text-xs text-foreground">
          {mask(fmt(item.amount))}
        </p>
        <span className="text-xs font-mono-tabular font-medium text-muted-foreground">
          {item.daysLeft === 0 ? "Hoy" : `en ${item.daysLeft}d`}
        </span>
      </div>
    </li>
  );
}

function CreditUpcomingRow({
  item,
  mask,
}: {
  item: DashboardUpcomingCreditDue;
  mask: (s: string) => string;
}) {
  return (
    <li className="py-2.5">
      <Link
        to="/cuentas?grupo=credit"
        className="group flex min-h-[48px] items-center gap-3 rounded-lg transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <CreditCard className="size-4" strokeWidth={1.75} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold text-foreground">{item.name}</p>
          <p className="text-xs text-muted-foreground">Pago para no generar intereses</p>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-mono-tabular text-xs font-semibold text-foreground">
            {mask(fmt(item.amount))}
          </p>
          <span className="font-mono-tabular text-xs font-medium text-muted-foreground">
            {item.daysLeft === 0 ? "Hoy" : `en ${item.daysLeft}d`}
          </span>
        </div>
      </Link>
    </li>
  );
}

type PendingPayment =
  | { kind: "credit"; id: string; daysLeft: number; credit: DashboardUpcomingCreditDue }
  | { kind: "fixed"; id: string; daysLeft: number; fixed: FixedItem & { daysLeft: number } };

function pendingPayments(
  upcoming: (FixedItem & { daysLeft: number })[],
  creditUpcoming: DashboardUpcomingCreditDue[],
): PendingPayment[] {
  const fixedEntries: PendingPayment[] = upcoming.map((item) => ({
    kind: "fixed",
    id: `fixed-${item.id}`,
    daysLeft: item.daysLeft,
    fixed: item,
  }));
  const creditEntries: PendingPayment[] = creditUpcoming.map((item) => ({
    kind: "credit",
    id: `credit-${item.accountId}`,
    daysLeft: item.daysLeft,
    credit: item,
  }));
  return [...creditEntries, ...fixedEntries].sort((a, b) => a.daysLeft - b.daysLeft);
}

function UpcomingPaymentsSection({
  activeMonth,
  upcoming,
  creditUpcoming,
  mask,
}: Pick<
  UpcomingAndGoalsSectionProps,
  "activeMonth" | "upcoming" | "creditUpcoming" | "mask"
>) {
  const payments = pendingPayments(upcoming, creditUpcoming);
  return (
    <section aria-label="Próximos pagos" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Bell className="size-4 text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
          <h3 className="text-sm font-semibold text-foreground">Próximos pagos</h3>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-3">
          <span className="text-xs text-muted-foreground font-mono-tabular">
            {payments.length} pendientes
          </span>
          <Link to="/fijos" className={SECTION_LINK_CLASS}>
            Ver fijos
          </Link>
          {creditUpcoming.length > 0 && (
            <Link to="/cuentas?grupo=credit" className={SECTION_LINK_CLASS}>
              Ver tarjetas
            </Link>
          )}
        </div>
      </div>

      {payments.length === 0 ? (
        <div className="p-4 border border-border-subtle rounded-xl text-center space-y-1">
          <p className="text-xs font-semibold text-foreground flex items-center justify-center gap-1">
            <CheckCircle2 className="size-3.5 text-primary" aria-hidden="true" />
            Al día en este mes
          </p>
          <p className="text-xs text-muted-foreground">
            No hay pagos programados restantes para {MONTHS[activeMonth]}.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-border-subtle border-y border-border-subtle">
          {payments.map((payment) =>
            payment.kind === "credit" ? (
              <CreditUpcomingRow key={payment.id} item={payment.credit} mask={mask} />
            ) : (
              <UpcomingRow key={payment.id} item={payment.fixed} mask={mask} />
            ),
          )}
        </ul>
      )}
    </section>
  );
}

function LiquidityBreakdown({
  cash,
  bank,
  mask,
}: Pick<UpcomingAndGoalsSectionProps, "cash" | "bank" | "mask">) {
  const liquidityTotal = cash + bank;
  const cashPct = liquidityTotal > 0 ? (cash / liquidityTotal) * 100 : 0;
  const bankPct = liquidityTotal > 0 ? (bank / liquidityTotal) * 100 : 0;

  return (
    <section
      aria-label="Distribución de liquidez"
      className="border border-border-subtle rounded-xl p-4 space-y-3 bg-card"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-foreground">Distribución de Liquidez</h3>
        <Link to="/cuentas" className={SECTION_LINK_CLASS}>
          Ver cuentas
        </Link>
      </div>
      <div className="space-y-3">
        <div>
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="flex items-center gap-1.5 font-medium text-foreground">
              <Wallet className="size-3.5 text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
              Efectivo
            </span>
            <span className="font-mono-tabular font-semibold text-foreground">
              {mask(fmt(cash))}
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-muted overflow-hidden">
            <div className={`h-full rounded-full bg-primary ${BAR_TRANSITION}`} style={{ width: `${cashPct}%` }} />
          </div>
        </div>
        <div>
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="flex items-center gap-1.5 font-medium text-foreground">
              <Building2 className="size-3.5 text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
              Cuentas Bancarias
            </span>
            <span className="font-mono-tabular font-semibold text-foreground">
              {mask(fmt(bank))}
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-muted overflow-hidden">
            <div className={`h-full rounded-full bg-primary ${BAR_TRANSITION}`} style={{ width: `${bankPct}%` }} />
          </div>
        </div>
      </div>
    </section>
  );
}

export function UpcomingAndGoalsSection({
  activeMonth,
  mainGoal,
  goalProgress,
  upcoming,
  creditUpcoming,
  cash,
  bank,
  mask,
}: UpcomingAndGoalsSectionProps) {
  return (
    <aside aria-label="Próximos pagos, metas y liquidez" className="lg:col-span-5 space-y-6 min-w-0">
      <div className="space-y-6">
        <GoalCard mainGoal={mainGoal} goalProgress={goalProgress} mask={mask} />
        <UpcomingPaymentsSection
          activeMonth={activeMonth}
          upcoming={upcoming}
          creditUpcoming={creditUpcoming}
          mask={mask}
        />
        <LiquidityBreakdown cash={cash} bank={bank} mask={mask} />
      </div>
    </aside>
  );
}
