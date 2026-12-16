import { fmt } from "@/lib/finance";
import { AppIcon } from "@/components/icons/AppIcon";
import type { MethodBreakdownRow } from "../types";

interface AnualMetodosTabProps {
  activeYear: number;
  byMethod: MethodBreakdownRow[];
}

export function AnualMetodosTab({ activeYear, byMethod }: AnualMetodosTabProps) {
  return (
    <div className="rounded-xl border border-border-subtle bg-card p-6">
      <h3 className="font-semibold text-base mb-4">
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
                className="p-4 rounded-xl border border-border-subtle bg-surface-subtle space-y-2 font-mono-tabular"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-sans font-semibold flex items-center gap-1.5">
                    <AppIcon name={m.iconId} className="w-3.5 h-3.5 shrink-0 text-primary" />
                    {m.name}
                  </span>
                  <span className="text-xs text-muted-foreground">{pct.toFixed(0)}%</span>
                </div>
                <p className="text-xl font-bold text-foreground">{fmt(m.value)}</p>
                <div className="h-1.5 w-full bg-surface-subtle rounded-full overflow-hidden">
                  <div
                    className="h-full bg-primary rounded-full"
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
