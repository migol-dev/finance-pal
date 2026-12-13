import { Link } from "react-router-dom";
import { MONTHS } from "@/lib/finance";
import { MonthSwitcher } from "@/components/app/MonthSwitcher";
import { IconDisplay } from "@/components/app/IconDisplay";
import { BrandLogo } from "@/components/app/BrandLogo";
import { HeaderMoreButton } from "@/components/app/HeaderMoreButton";
import { BarChart3, Eye, EyeOff, Settings, ShieldCheck } from "lucide-react";
import { useDashboardMetrics } from "./hooks/useDashboardMetrics";
import { BalanceHeroCard } from "./BalanceHeroCard";
import { MonthlyStatsGrid } from "./MonthlyStatsGrid";
import { RecentTransactionsSection } from "./RecentTransactionsSection";
import { UpcomingAndGoalsSection } from "./UpcomingAndGoalsSection";
import { BudgetsDashboardWidget } from "@/components/presupuestos/BudgetsDashboardWidget";

export function DashboardV2() {
  const {
    activeYear,
    activeMonth,
    profile,
    openQuickTx,
    hide,
    toggleHide,
    mask,
    monthStats,
    wealthBreakdown,
    upcoming,
    recent,
    mainGoal,
    goalProgress,
    trend,
    formattedPercent,
  } = useDashboardMetrics();

  const greet = profile.name ? `Hola, ${profile.name.split(" ")[0]}` : "Bienvenido";

  return (
    <div className="w-full space-y-6 lg:space-y-8 animate-in fade-in duration-300">
      <header className="px-5 lg:px-0 pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E4E0D8] dark:border-white/10 pb-5">
        <div className="flex items-center gap-3.5">
          <BrandLogo size="md" withText={false} animated />
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display-v2 text-xl sm:text-2xl font-bold tracking-tight text-foreground">
                {greet}
              </h1>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-mono-tabular font-semibold bg-primary/10 text-primary border border-primary/20">
                <ShieldCheck className="size-3" strokeWidth={1.5} />
                v2
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Resumen de tus cuentas en {MONTHS[activeMonth]} {activeYear}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto flex-wrap max-w-full">
          <MonthSwitcher />
          <button
            onClick={toggleHide}
            aria-label={hide ? "Mostrar saldos" : "Ocultar saldos"}
            title={hide ? "Mostrar saldos" : "Ocultar saldos"}
            className="size-11 sm:size-9 min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 rounded-lg border border-[#E4E0D8] dark:border-white/10 bg-card hover:bg-muted/60 flex items-center justify-center text-muted-foreground hover:text-foreground transition-all duration-200 active:scale-[0.96] shrink-0"
          >
            {hide ? <EyeOff className="size-4" strokeWidth={1.5} /> : <Eye className="size-4" strokeWidth={1.5} />}
          </button>
          <Link
            to="/anual"
            aria-label="Resumen anual"
            title="Ir al Resumen Anual"
            className="size-11 sm:size-9 min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 rounded-lg border border-[#E4E0D8] dark:border-white/10 bg-card hover:bg-muted/60 flex items-center justify-center text-muted-foreground hover:text-foreground transition-all duration-200 active:scale-[0.96] shrink-0"
          >
            <BarChart3 className="size-4" strokeWidth={1.5} />
          </Link>
          <Link
            to="/ajustes"
            aria-label="Ir a Ajustes y Perfil"
            title="Ajustes y Perfil"
            className="lg:hidden size-11 min-h-[44px] min-w-[44px] rounded-lg border border-[#E4E0D8] dark:border-white/10 bg-card hover:bg-muted/60 flex items-center justify-center text-muted-foreground hover:text-foreground transition-all duration-200 active:scale-[0.96] shrink-0"
          >
            {profile.avatar ? (
              <IconDisplay icon={profile.avatar} size="xs" className="size-4 shrink-0" />
            ) : (
              <Settings className="size-4" strokeWidth={1.5} />
            )}
          </Link>
          <HeaderMoreButton className="border-[#E4E0D8] dark:border-white/10 rounded-lg" />
        </div>
      </header>

      <div className="px-5 lg:px-0 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <section className="lg:col-span-7 space-y-8 min-w-0">
          <BalanceHeroCard
            activeMonth={activeMonth}
            activeYear={activeYear}
            trend={trend}
            formattedPercent={formattedPercent}
            mask={mask}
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
          cash={wealthBreakdown.cash}
          bank={wealthBreakdown.bank}
          mask={mask}
          onQuickTx={openQuickTx}
        />
      </div>
    </div>
  );
}
