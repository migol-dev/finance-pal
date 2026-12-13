import { CustomCategory, fmt, iconFor, iconIdFor } from "@/lib/finance";
import { IconDisplay } from "@/components/app/IconDisplay";
import { AppIcon } from "@/components/icons/AppIcon";
import { CATEGORY_COLORS, type CategoryBreakdownRow, type TopConceptRow } from "../types";

interface AnualCategoriasTabProps {
  activeYear: number;
  totalExpense: number;
  byCategory: CategoryBreakdownRow[];
  topConcepts: TopConceptRow[];
  customCategories: CustomCategory[];
}

export function AnualCategoriasTab({
  activeYear,
  totalExpense,
  byCategory,
  topConcepts,
  customCategories,
}: AnualCategoriasTabProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-7 space-y-4">
        <div className="rounded-2xl border border-[#E4E0D8] dark:border-white/10 bg-white dark:bg-[#141413] p-5">
          <h3 className="font-display-v2 text-base font-normal mb-4">
            Gasto por Categoría en {activeYear}
          </h3>
          {byCategory.length === 0 ? (
            <p className="text-xs text-muted-foreground py-8 text-center">
              Sin gastos registrados en {activeYear}
            </p>
          ) : (
            <div className="space-y-3 font-mono-tabular">
              {byCategory.map((c, i) => {
                const pct = totalExpense > 0 ? (c.value / totalExpense) * 100 : 0;
                const color = CATEGORY_COLORS[i % CATEGORY_COLORS.length];
                return (
                  <div key={c.name} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-sans font-medium text-foreground flex items-center gap-2">
                        <span className="size-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
                        <AppIcon
                          name={iconIdFor(c.name, customCategories)}
                          className="w-3.5 h-3.5 shrink-0 text-muted-foreground"
                        />
                        <span>{c.name}</span>
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="font-bold">{fmt(c.value)}</span>
                        <span className="text-[#6E6A63] dark:text-[#8E8D8A] w-9 text-right">
                          {pct.toFixed(0)}%
                        </span>
                      </div>
                    </div>
                    <div className="h-1.5 w-full bg-[#F2EFE9] dark:bg-white/5 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{ width: `${Math.min(100, pct)}%`, backgroundColor: color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="lg:col-span-5 space-y-4">
        <div className="rounded-2xl border border-[#E4E0D8] dark:border-white/10 bg-white dark:bg-[#141413] p-5">
          <h3 className="font-display-v2 text-base font-normal mb-4">
            Top Conceptos Más Recurrentes
          </h3>
          {topConcepts.length === 0 ? (
            <p className="text-xs text-muted-foreground py-8 text-center">
              Aún no hay conceptos variables registrados
            </p>
          ) : (
            <div className="space-y-2.5">
              {topConcepts.map((c) => (
                <div
                  key={c.name}
                  className="flex items-center justify-between p-3 rounded-xl border border-[#E4E0D8]/60 dark:border-white/5 bg-[#FAF8F5] dark:bg-white/[0.02]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <IconDisplay icon={iconFor(c.sample)} className="size-8" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-foreground truncate">{c.name}</p>
                      <p className="text-[11px] text-[#6E6A63] dark:text-[#8E8D8A] font-mono-tabular">
                        {c.count} {c.count === 1 ? "vez" : "veces"}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono-tabular text-xs font-bold text-foreground">
                    {fmt(c.amount)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
