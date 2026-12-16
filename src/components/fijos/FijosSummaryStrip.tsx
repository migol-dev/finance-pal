import { memo } from "react";
import { FREQ_LABEL, TYPE_LABEL, fmt, fmtDate, type FixedItem } from "@/lib/finance";

interface FijosSummaryStripProps {
  monthlyIncome: number;
  monthlyExpense: number;
  monthlySaving: number;
  nextUpcoming: (FixedItem & { daysLeft: number }) | null;
}

function dueLabel(daysLeft: number): string {
  if (daysLeft === 0) return "Vence hoy";
  if (daysLeft === 1) return "Vence mañana";
  return `Vence en ${daysLeft} días`;
}

function dueDateLabel(daysLeft: number): string {
  const due = new Date();
  due.setDate(due.getDate() + daysLeft);
  return fmtDate(due);
}

function MonthlyMetric({
  label,
  hint,
  value,
}: {
  label: string;
  hint: string;
  value: string;
}) {
  return (
    <div className="min-w-0 py-4 sm:px-5 first:sm:pl-0 last:sm:pr-0">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="mt-1 text-xl sm:text-2xl font-semibold tracking-tight font-mono-tabular text-foreground break-words">
        {value}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}

function UpcomingItem({ item }: { item: FixedItem & { daysLeft: number } }) {
  return (
    <div className="border-t border-border-subtle py-3.5 flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs font-medium text-muted-foreground">Próximo vencimiento</p>
        <p className="mt-1 text-sm font-semibold text-foreground truncate">{item.concept}</p>
        <p className="text-xs text-muted-foreground mt-0.5">
          {TYPE_LABEL[item.type]} · {FREQ_LABEL[item.frequency] ?? item.frequency}
          {typeof item.payDay === "number" && item.frequency !== "weekly"
            ? ` · Día ${item.payDay}`
            : ""}
        </p>
      </div>
      <div className="text-right shrink-0">
        <p className="text-base font-semibold font-mono-tabular text-foreground">
          {fmt(item.amount)}
        </p>
        <p className="text-xs text-muted-foreground font-mono-tabular mt-0.5">
          {dueLabel(item.daysLeft)} · {dueDateLabel(item.daysLeft)}
        </p>
      </div>
    </div>
  );
}

function UpcomingEmpty() {
  return (
    <div className="border-t border-border-subtle py-3.5">
      <p className="text-xs font-medium text-muted-foreground">Próximo vencimiento</p>
      <p className="mt-1 text-sm text-muted-foreground">
        Sin vencimientos próximos con los conceptos activos actuales.
      </p>
    </div>
  );
}

export const FijosSummaryStrip = memo(function FijosSummaryStrip({
  monthlyIncome,
  monthlyExpense,
  monthlySaving,
  nextUpcoming,
}: FijosSummaryStripProps) {
  return (
    <section aria-label="Resumen mensual de conceptos fijos" className="border-y border-border-subtle">
      <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-border-subtle">
        <MonthlyMetric
          label="Ingresos"
          value={fmt(monthlyIncome)}
          hint="Estimado mensual de ingresos fijos activos"
        />
        <MonthlyMetric
          label="Gastos"
          value={fmt(monthlyExpense)}
          hint="Estimado mensual de gastos fijos y variables activos"
        />
        <MonthlyMetric
          label="Ahorros"
          value={fmt(monthlySaving)}
          hint="Estimado mensual de ahorro programado"
        />
      </div>
      {nextUpcoming ? <UpcomingItem item={nextUpcoming} /> : <UpcomingEmpty />}
    </section>
  );
});
