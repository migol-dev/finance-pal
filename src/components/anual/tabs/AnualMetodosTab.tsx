import { fmt } from "@/lib/finance";
import { AppIcon } from "@/components/icons/AppIcon";
import type { MethodBreakdownRow } from "../types";

interface AnualMetodosTabProps {
  activeYear: number;
  byMethod: MethodBreakdownRow[];
}

export function AnualMetodosTab({ activeYear, byMethod }: AnualMetodosTabProps) {
  return (
    <div className="rounded-2xl border border-[#E4E0D8] dark:border-white/10 bg-white dark:bg-[#141413] p-6">
      <h3 className="font-display-v2 text-base font-normal mb-4">
        Distribución por Método de Pago
      </h3>
      {byMethod.length === 0 ? (
        <p className="text-xs text-muted-foreground py-8 text-center">
          Sin métodos de pago registrados en {activeYear}
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {byMethod.map((m) => {
            const total = byMethod.reduce((s, x) => s + x.value, 0);
            const pct = total > 0 ? (m.value / total) * 100 : 0;
            return (
              <div
                key={m.key}
                className="p-4 rounded-xl border border-[#E4E0D8]/70 dark:border-white/5 bg-[#FAF8F5] dark:bg-white/[0.02] space-y-2 font-mono-tabular"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-sans font-semibold flex items-center gap-1.5">
                    <AppIcon name={m.iconId} className="w-3.5 h-3.5 shrink-0 text-primary" />
                    {m.name}
                  </span>
                  <span className="text-xs text-[#6E6A63] dark:text-[#8E8D8A]">{pct.toFixed(0)}%</span>
                </div>
                <p className="text-xl font-bold text-foreground">{fmt(m.value)}</p>
                <div className="h-1.5 w-full bg-[#E4E0D8]/60 dark:bg-white/5 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#2383E2] rounded-full"
                    style={{ width: `${Math.min(100, pct)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
