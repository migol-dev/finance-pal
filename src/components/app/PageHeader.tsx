import { memo } from "react";
import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";
import { MonthSwitcher } from "./MonthSwitcher";

export interface PageHeaderProps {
  title: string;
  subtitle?: ReactNode;
  showMonthSwitcher?: boolean;
  actions?: ReactNode;
  backTo?: { label: string; onClick: () => void; ariaLabel?: string };
  className?: string;
}

export const PageHeader = memo(function PageHeader({
  title,
  subtitle,
  showMonthSwitcher = false,
  actions,
  backTo,
  className,
}: PageHeaderProps) {
  return (
    <header
      className={cn(
        "px-4 sm:px-6 lg:px-0 pt-4 pb-5 border-b border-border-subtle",
        className
      )}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2 min-w-0">
          {backTo && (
            <button
              type="button"
              onClick={backTo.onClick}
              aria-label={backTo.ariaLabel}
              className="shrink-0 min-h-[48px] sm:min-h-[40px] inline-flex items-center gap-1.5 -ml-2 px-2 rounded-lg text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <ArrowLeft className="size-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{backTo.label}</span>
            </button>
          )}
          <div className="min-w-0">
            <h1 className="font-display text-xl sm:text-2xl lg:text-[1.75rem] font-semibold tracking-tight text-foreground leading-tight break-words">
              {title}
            </h1>
            {subtitle && (
              <div className="text-xs sm:text-sm text-muted-foreground mt-1 leading-snug">
                {subtitle}
              </div>
            )}
          </div>
        </div>

        {(showMonthSwitcher || actions) && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {showMonthSwitcher && <MonthSwitcher />}
            {actions}
          </div>
        )}
      </div>
    </header>
  );
});
