import { cn } from "@/lib/utils";

/** Shared pill-tab styles used across goal cards & future sections.
 *  Keeping these as exported constants so visual regressions are easy to spot. */
export const PILL_TABS_CONTAINER =
  "w-full flex gap-1.5 rounded-xl bg-surface-subtle border border-border-subtle p-1.5 text-xs font-semibold overflow-x-auto no-scrollbar";

export const PILL_TAB_BASE =
  "flex-1 shrink-0 min-h-[48px] sm:min-h-[40px] px-3.5 py-2 rounded-lg whitespace-nowrap transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] text-center select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

export const PILL_TAB_ACTIVE =
  "bg-card text-foreground border border-border-subtle shadow-xs font-bold";
export const PILL_TAB_INACTIVE =
  "text-muted-foreground hover:text-foreground hover:bg-card/60 border border-transparent";

export interface PillTabsProps<T extends string> {
  tabs: readonly T[];
  value: T;
  onChange: (v: T) => void;
  className?: string;
  ariaLabel?: string;
  labels?: Partial<Record<T, string>>;
}

export function PillTabs<T extends string>({
  tabs,
  value,
  onChange,
  className,
  ariaLabel,
  labels,
}: PillTabsProps<T>) {
  return (
    <div role="tablist" aria-label={ariaLabel} className={cn(PILL_TABS_CONTAINER, className)}>
      {tabs.map((t) => {
        const active = value === t;
        const displayLabel = labels?.[t] ?? t;
        return (
          <button
            key={t}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(t)}
            className={cn(PILL_TAB_BASE, active ? PILL_TAB_ACTIVE : PILL_TAB_INACTIVE)}
          >
            {displayLabel}
          </button>
        );
      })}
    </div>
  );
}
