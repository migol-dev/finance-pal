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
        "@container/header px-4 sm:px-6 lg:px-0 pt-4 pb-4 sm:pb-5 border-b border-border-subtle",
        className
      )}
    >
      <div className="flex items-center justify-between gap-2 sm:gap-3 flex-nowrap min-w-0">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
          {backTo && (
            <button
              type="button"
              onClick={backTo.onClick}
              aria-label={backTo.ariaLabel ?? backTo.label}
              title={backTo.label}
              className="shrink-0 min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-0 inline-flex items-center justify-center gap-1.5 -ml-2 px-2 rounded-lg text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <ArrowLeft className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span className="hidden sm:inline">{backTo.label}</span>
            </button>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-lg sm:text-2xl lg:text-[1.75rem] font-semibold tracking-tight text-foreground leading-tight truncate">
              {title}
            </h1>
            {subtitle && (
              <div className="hidden sm:block text-xs sm:text-sm text-muted-foreground mt-0.5 leading-snug truncate">
                {subtitle}
              </div>
            )}
          </div>
        </div>

        {(showMonthSwitcher || actions) && (
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 flex-nowrap">
            {showMonthSwitcher && <MonthSwitcher />}
            {actions}
          </div>
        )}
      </div>
    </header>
  );
});
