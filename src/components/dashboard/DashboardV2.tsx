import { Link } from "react-router-dom";
import { Eye, EyeOff, BarChart3 } from "lucide-react";
import { MONTHS } from "@/lib/finance";
import { PageHeader } from "@/components/app/PageHeader";
import { PageSkeleton } from "@/components/app/PageSkeleton";
import { useDashboardMetrics } from "./hooks/useDashboardMetrics";
import { BalanceHeroCard } from "./BalanceHeroCard";
import { MonthlyStatsGrid } from "./MonthlyStatsGrid";
import { RecentTransactionsSection } from "./RecentTransactionsSection";
import { UpcomingAndGoalsSection } from "./UpcomingAndGoalsSection";
import { BudgetsDashboardWidget } from "@/components/presupuestos/BudgetsDashboardWidget";

const ACTION_BUTTON_CLASS =
  "inline-flex items-center justify-center min-h-[48px] min-w-[48px] sm:min-h-[40px] sm:min-w-[40px] rounded-lg border border-border-subtle bg-card text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

export function DashboardV2() {
  const {
    isInitialDataReady,
    activeYear,
    activeMonth,
    profile,
    openQuickTx,
    hide,
    toggleHide,
    mask,
    monthStats,
    heroSummary,
    hasInvestmentAccount,
    creditUpcoming,
    wealthBreakdown,
    upcoming,
    recent,
    mainGoal,
    goalProgress,
    trend,
    formattedPercent,
  } = useDashboardMetrics();

  if (isInitialDataReady === false) {
    return <PageSkeleton />;
  }

  const greet = profile.name ? `Hola, ${profile.name.split(" ")[0]}` : "Bienvenido";
  const subtitle = `Resumen de tus cuentas en ${MONTHS[activeMonth]} ${activeYear}`;

  return (
    <div className="w-full space-y-6 lg:space-y-8">
      <PageHeader
        title={greet}
        subtitle={subtitle}
        showMonthSwitcher
        actions={
          <>
            <button
              type="button"
              onClick={toggleHide}
              aria-label={hide ? "Mostrar saldos" : "Ocultar saldos"}
              title={hide ? "Mostrar saldos" : "Ocultar saldos"}
              className={ACTION_BUTTON_CLASS}
            >
              {hide ? (
                <EyeOff className="size-4" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Eye className="size-4" strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>
            <Link
              to="/anual"
              aria-label="Resumen anual"
              title="Ir al Resumen Anual"
              className={ACTION_BUTTON_CLASS}
            >
              <BarChart3 className="size-4" strokeWidth={1.75} aria-hidden="true" />
            </Link>
          </>
        }
      />

      <div className="px-4 sm:px-6 lg:px-0 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <section className="lg:col-span-7 space-y-8 min-w-0">
          <BalanceHeroCard
            activeMonth={activeMonth}
            activeYear={activeYear}
            trend={trend}
            formattedPercent={formattedPercent}
            mask={mask}
            heroSummary={heroSummary}
            hasInvestmentAccount={hasInvestmentAccount}
            wealthBreakdown={wealthBreakdown}
          />

          <MonthlyStatsGrid
            income={monthStats.income}
            expense={monthStats.expense}
            saving={monthStats.saving}
            savingRate={monthStats.savingRate}
            mask={mask}
          />

          <RecentTransactionsSection
            recent={recent}
            mask={mask}
            onQuickExpense={() => openQuickTx("expense")}
          />
          <BudgetsDashboardWidget mask={mask} />
        </section>

        <UpcomingAndGoalsSection
          activeMonth={activeMonth}
          mainGoal={mainGoal}
          goalProgress={goalProgress}
          upcoming={upcoming}
          creditUpcoming={creditUpcoming}
          cash={wealthBreakdown.cash}
          bank={wealthBreakdown.bank}
          mask={mask}
        />
      </div>
    </div>
  );
}
