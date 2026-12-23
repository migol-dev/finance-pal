import { useId, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronDown,
  CreditCard,
  Minus,
  PiggyBank,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { MONTHS, fmt, fmtDate } from "@/lib/finance";
import { cn } from "@/lib/utils";
import type {
  DashboardHeroSummary,
  DashboardWealthBreakdown,
} from "./hooks/useDashboardMetrics";

interface BalanceHeroCardProps {
  activeMonth: number;
  activeYear: number;
  trend: "up" | "down" | "flat";
  formattedPercent: string;
  mask: (s: string) => string;
  heroSummary: DashboardHeroSummary;
  hasInvestmentAccount: boolean;
  wealthBreakdown: DashboardWealthBreakdown;
}

const TREND_BASE =
  "inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-mono-tabular font-semibold border";
const TREND_UP = "bg-primary/10 text-primary border-primary/20";
const TREND_DOWN = "bg-destructive/10 text-destructive border-destructive/20";
const TREND_FLAT = "bg-muted text-muted-foreground border-border-subtle";
const LINK_TRANSITION =
  "transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

function trendTone(trend: BalanceHeroCardProps["trend"]): string {
  if (trend === "up") return TREND_UP;
  if (trend === "down") return TREND_DOWN;
  return TREND_FLAT;
}

function TrendIcon({ trend }: { trend: BalanceHeroCardProps["trend"] }) {
  if (trend === "up") {
    return <ArrowUpRight className="size-3.5" strokeWidth={1.75} aria-hidden="true" />;
  }
  if (trend === "down") {
    return <ArrowDownRight className="size-3.5" strokeWidth={1.75} aria-hidden="true" />;
  }
  return <Minus className="size-3.5" strokeWidth={1.75} aria-hidden="true" />;
}

function trendLabel(trend: BalanceHeroCardProps["trend"]): string {
  if (trend === "up") return "Subió este mes";
  if (trend === "down") return "Bajó este mes";
  return "Sin cambio este mes";
}

interface IndicatorLinkProps {
  to: string;
  icon: typeof Wallet;
  label: string;
  value: string;
  hint?: string;
}

function IndicatorLink({ to, icon: Icon, label, value, hint }: IndicatorLinkProps) {
  return (
    <Link
      to={to}
      className={cn(
        "group flex min-h-[48px] items-center justify-between gap-3 rounded-lg py-3 sm:min-h-[40px] sm:px-4 sm:first:pl-0 sm:last:pr-0 hover:bg-muted/40",
        LINK_TRANSITION,
      )}
    >
      <span className="flex min-w-0 items-center gap-2 text-xs font-medium text-muted-foreground group-hover:text-foreground">
        <Icon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <span className="truncate">{label}</span>
      </span>
      <span className="shrink-0 text-right">
        <span className="block font-mono-tabular text-sm font-semibold text-foreground">
          {value}
        </span>
        {hint && (
          <span className="block text-[11px] font-mono-tabular text-muted-foreground">
            {hint}
          </span>
        )}
      </span>
    </Link>
  );
}

function CreditDueIndicator({
  mask,
  heroSummary,
}: Pick<BalanceHeroCardProps, "mask" | "heroSummary">) {
  const pending = heroSummary.creditDueThisCycle > 0;
  return (
    <IndicatorLink
      to="/cuentas?grupo=credit"
      icon={CreditCard}
      label="Por pagar al corte"
      value={pending ? mask(fmt(heroSummary.creditDueThisCycle)) : "Al corriente"}
      hint={
        pending && heroSummary.nextCreditDueDate
          ? `Vence ${fmtDate(heroSummary.nextCreditDueDate)}`
          : "Sin pagos pendientes"
      }
    />
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 text-xs">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-mono-tabular font-semibold text-foreground">{value}</dd>
    </div>
  );
}

function FullSummary({
  panelId,
  heroSummary,
  wealthBreakdown,
  mask,
}: {
  panelId: string;
  heroSummary: DashboardHeroSummary;
  wealthBreakdown: DashboardWealthBreakdown;
  mask: (s: string) => string;
}) {
  return (
    <dl id={panelId} className="space-y-2 border-t border-border-subtle pt-3 pb-1">
      <DetailRow label="Efectivo" value={mask(fmt(heroSummary.cash))} />
      <DetailRow label="Débito" value={mask(fmt(heroSummary.debitBank))} />
      <DetailRow label="En inversiones" value={mask(fmt(heroSummary.investmentsTotal))} />
      <DetailRow label="Por cobrar" value={mask(fmt(heroSummary.receivables))} />
      <DetailRow
        label="Deuda total tarjetas (incl. MSI)"
        value={mask(fmt(heroSummary.totalCreditDebt))}
      />
      <DetailRow
        label="Otras deudas (Yo debo)"
        value={mask(fmt(heroSummary.yoDeboLiabilities))}
      />
      <DetailRow label="Patrimonio neto" value={mask(fmt(wealthBreakdown.netWorth))} />
    </dl>
  );
}

export function BalanceHeroCard({
  activeMonth,
  activeYear,
  trend,
  formattedPercent,
  mask,
  heroSummary,
  hasInvestmentAccount,
  wealthBreakdown,
}: BalanceHeroCardProps) {
  const [showDetail, setShowDetail] = useState(false);
  const panelId = useId();
  const showInvestments = heroSummary.investmentsTotal > 0 || hasInvestmentAccount;
  const showGoals = heroSummary.goalsSaved > 0;
  const showCredit = heroSummary.creditCardCount > 0;
  const indicatorCount = [showInvestments, showGoals, showCredit].filter(Boolean).length;
  const indicatorGridClass =
    indicatorCount === 3
      ? "sm:grid-cols-3"
      : indicatorCount === 2
        ? "sm:grid-cols-2"
        : "sm:grid-cols-1";

  return (
    <section aria-label="Resumen de tu dinero disponible" className="pt-2">
      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground">Disponible para usar</p>
          <p className="mt-0.5 text-xs text-muted-foreground">Efectivo y cuentas de débito</p>
          <div className="mt-1.5 flex flex-wrap items-baseline gap-3">
            <span className="font-display font-mono-tabular text-4xl font-semibold tracking-tight text-foreground sm:text-5xl lg:text-6xl">
              {mask(fmt(heroSummary.availableMoney))}
            </span>
            <div className={`${TREND_BASE} ${trendTone(trend)}`}>
              <TrendIcon trend={trend} />
              <span>
                {trend === "up" ? "+" : ""}
                {mask(fmt(heroSummary.monthlyNetFlow))}
              </span>
              <span className="opacity-75">
                ({trend === "up" ? "+" : ""}
                {formattedPercent}%)
              </span>
              <span className="sr-only">{trendLabel(trend)}</span>
            </div>
          </div>
        </div>

        <div className="text-right">
          <span className="block text-xs text-muted-foreground">Mes actual</span>
          <span className="font-mono-tabular text-xs font-medium text-foreground">
            {MONTHS[activeMonth]} {activeYear}
          </span>
        </div>
      </div>

      {indicatorCount > 0 && (
        <div
          className={cn(
            "mt-5 divide-y divide-border-subtle border-t border-border-subtle sm:grid sm:divide-x sm:divide-y-0",
            indicatorGridClass,
          )}
        >
          {showInvestments && (
            <IndicatorLink
              to="/cuentas?grupo=investment"
              icon={TrendingUp}
              label="En inversiones"
              value={mask(fmt(heroSummary.investmentsTotal))}
            />
          )}
          {showGoals && (
            <IndicatorLink
              to="/metas"
              icon={PiggyBank}
              label="En metas"
              value={mask(fmt(heroSummary.goalsSaved))}
              hint="Apartado de tu dinero"
            />
          )}
          {showCredit && (
            <CreditDueIndicator mask={mask} heroSummary={heroSummary} />
          )}
        </div>
      )}

      <div className="mt-1">
        <button
          type="button"
          aria-expanded={showDetail}
          aria-controls={panelId}
          onClick={() => setShowDetail((prev) => !prev)}
          className={cn(
            "flex min-h-[48px] w-full items-center justify-between gap-2 rounded-lg text-xs font-medium text-muted-foreground hover:text-foreground sm:min-h-[40px]",
            LINK_TRANSITION,
          )}
        >
          <span>Ver resumen completo</span>
          <ChevronDown
            className={cn(
              "size-4 shrink-0 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
              showDetail && "rotate-180",
            )}
            strokeWidth={1.75}
            aria-hidden="true"
          />
        </button>

        {showDetail && (
          <FullSummary
            panelId={panelId}
            heroSummary={heroSummary}
            wealthBreakdown={wealthBreakdown}
            mask={mask}
          />
        )}
      </div>
    </section>
  );
}
