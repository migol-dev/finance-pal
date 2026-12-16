import { memo, useMemo, useState } from "react";
import { ChevronDown, PieChart } from "lucide-react";
import { DonutChart } from "@/components/charts/DonutChart";
import { computeAccountsDistribution } from "@/lib/distribution";
import { fmt } from "@/lib/finance";
import { cn } from "@/lib/utils";
import type { AccountWithMetrics } from "./useCuentasState";

interface AccountsSummaryStripProps {
  items: AccountWithMetrics[];
  totalLiquidity: number;
  totalCash: number;
  totalBank: number;
  cashPct: number;
  bankPct: number;
}

function MetricBlock({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="min-w-0 py-4 sm:px-5 first:sm:pl-0 last:sm:pr-0">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="mt-1 text-xl sm:text-2xl font-semibold tracking-tight font-mono-tabular text-foreground break-words">
        {value}
      </p>
      <p className="mt-1 text-xs text-muted-foreground font-mono-tabular">{hint}</p>
    </div>
  );
}

function AccountsDistribution({ items }: { items: AccountWithMetrics[] }) {
  const [open, setOpen] = useState(false);

  const distribution = useMemo(() => {
    const accounts = items.map((item) => item.account);
    const balances = Object.fromEntries(items.map((item) => [item.account.id, item.balance]));
    return computeAccountsDistribution(accounts, balances);
  }, [items]);

  if (distribution.slices.length === 0) return null;

  return (
    <div className="border-t border-border-subtle py-3">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className="w-full min-h-[48px] sm:min-h-[40px] flex items-center justify-between gap-3 rounded-lg text-left text-xs font-medium text-muted-foreground hover:text-foreground transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <span className="inline-flex items-center gap-2">
          <PieChart className="size-4" strokeWidth={1.75} aria-hidden="true" />
          <span>Distribución de saldos por cuenta</span>
        </span>
        <ChevronDown
          className={cn(
            "size-4 shrink-0 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]",
            open && "rotate-180",
          )}
          strokeWidth={1.75}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div className="pt-3 space-y-2">
          <DonutChart
            slices={distribution.slices}
            total={distribution.total}
            totalLabel="Saldo positivo total"
            ariaLabel="Distribución de dinero por cuenta"
            emptyMessage="Agrega saldo positivo a tus cuentas para visualizar la distribución."
          />
          {distribution.excludedNegativeCount > 0 && (
            <p className="text-xs text-muted-foreground">
              {distribution.excludedNegativeCount}{" "}
              {distribution.excludedNegativeCount === 1
                ? "cuenta con saldo negativo se omite"
                : "cuentas con saldo negativo se omiten"}{" "}
              del gráfico circular.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export const AccountsSummaryStrip = memo(function AccountsSummaryStrip({
  items,
  totalLiquidity,
  totalCash,
  totalBank,
  cashPct,
  bankPct,
}: AccountsSummaryStripProps) {
  return (
    <section aria-label="Resumen de cuentas" className="border-y border-border-subtle">
      <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-border-subtle">
        <MetricBlock
          label="Liquidez total"
          value={fmt(totalLiquidity)}
          hint={`${items.length} ${items.length === 1 ? "cuenta registrada" : "cuentas registradas"}`}
        />
        <MetricBlock
          label="Efectivo"
          value={fmt(totalCash)}
          hint={`${cashPct.toFixed(1)}% del saldo total`}
        />
        <MetricBlock
          label="Cuentas bancarias"
          value={fmt(totalBank)}
          hint={`${bankPct.toFixed(1)}% del saldo total`}
        />
      </div>
      <AccountsDistribution items={items} />
    </section>
  );
});
